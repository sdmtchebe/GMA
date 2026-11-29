import * as T from 'three';
import {shoreline,onIsland} from './island.js';

const random=(i,s)=>{const v=Math.sin(i*91.371+s*47.83)*43758.5453;return v-Math.floor(v);};
const dummy=new T.Object3D();
const color=new T.Color();
const tuft=new T.BufferGeometry();
tuft.setAttribute('position',new T.Float32BufferAttribute([
  -0.11,0,0, 0.04,0.52,0.01, 0.04,0,0,
  0,0,-0.10, -0.06,0.39,0.02, 0,0,0.10,
  -0.03,0,-0.04, -0.15,0.30,0.02, 0.04,0,0.03
],3));
tuft.computeVertexNormals();
const pebble=new T.IcosahedronGeometry(1,1);

function instances(parent,geometry,material,items) {
  const mesh=new T.InstancedMesh(geometry,material,items.length);
  for(let i=0;i<items.length;i++) {
    const p=items[i];
    dummy.position.set(p.x,p.y,p.z);
    dummy.rotation.set(0,p.angle,0);
    dummy.scale.set(p.w,p.h,p.d);
    dummy.updateMatrix();
    mesh.setMatrixAt(i,dummy.matrix);
    mesh.setColorAt(i,color.set(p.color));
  }
  mesh.instanceMatrix.needsUpdate=true;
  if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
  mesh.receiveShadow=true;
  parent.add(mesh);
}

export function buildCoastDetail(scene) {
  const group=new T.Group();
  group.name='Coastal ground detail';
  scene.add(group);
  const vertices=[],uvs=[],colors=[],indices=[],grass=[],stones=[];
  const sand=new T.Color('#e1c397'),green=new T.Color('#819d77');
  let vertex=0;
  const rows=8,steps=8;
  for(let edge=0;edge<shoreline.length;edge++) {
    const a=shoreline[edge],b=shoreline[(edge+1)%shoreline.length];
    // Keep the blending strip outside the city streets and sidewalks.
    if(Math.max(Math.abs(a[0]),Math.abs(b[0]))<150&&Math.max(Math.abs(a[1]),Math.abs(b[1]))<150) continue;
    for(let along=0;along<=steps;along++) {
      const t=along/steps,x=T.MathUtils.lerp(a[0],b[0],t),z=T.MathUtils.lerp(a[1],b[1],t);
      for(let row=0;row<=rows;row++) {
        const v=row/rows,scale=T.MathUtils.lerp(0.927,0.977,v);
        vertices.push(x*scale,0.018,z*scale);
        uvs.push((edge+t)*0.65,v);
        const mix=T.MathUtils.smoothstep(v,0.16,0.86);
        const shade=green.clone().lerp(sand,mix);
        colors.push(shade.r,shade.g,shade.b);
      }
    }
    for(let along=0;along<steps;along++) for(let row=0;row<rows;row++) {
      const i=vertex+along*(rows+1)+row;
      indices.push(i,i+rows+1,i+1,i+1,i+rows+1,i+rows+2);
    }
    vertex+=(steps+1)*(rows+1);
    for(let i=0;i<70;i++) {
      const n=edge*97+i,t=random(n,1),x=T.MathUtils.lerp(a[0],b[0],t),z=T.MathUtils.lerp(a[1],b[1],t);
      const grassScale=0.920+random(n,2)*0.045;
      const gx=x*grassScale,gz=z*grassScale;
      if((Math.abs(gx)>142||Math.abs(gz)>142)&&onIsland(gx,gz,0.99)) {
        const size=0.25+random(n,3)*0.50;
        grass.push({x:gx,y:0.026,z:gz,angle:random(n,4)*6.28,w:size,h:size*(0.8+random(n,5)*0.8),d:size,
          color:['#8b9c70','#a6ad7a','#718c67','#c3bc84'][n%4]});
      }
      if(i%2===0) {
        const s=0.958+random(n,8)*0.032,px=x*s,pz=z*s;
        if(!onIsland(px,pz,0.99)) continue;
        const size=0.04+random(n,9)*0.14;
        stones.push({x:px,y:0.025+size*0.16,z:pz,angle:random(n,10)*6.28,w:size,h:size*0.45,d:size*(0.7+random(n,11)),
          color:['#8e8d81','#bbb1a0','#d2c4a6','#777a72'][n%4]});
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const transition=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false});
  transition.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 coastUV;')
      .replace('#include <uv_vertex>','#include <uv_vertex>\ncoastUV=uv;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 coastUV;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        float fleck=fract(sin(dot(floor(coastUV*vec2(480.0,150.0)),vec2(12.9898,78.233)))*43758.5453);
        diffuseColor.rgb*=0.88+fleck*0.20;
        diffuseColor.a*=smoothstep(0.0,0.16,coastUV.y)*(1.0-smoothstep(0.84,1.0,coastUV.y));`);
  };
  const blend=new T.Mesh(geometry,transition);
  blend.receiveShadow=true;
  group.add(blend);
  instances(group,tuft,new T.MeshLambertMaterial({side:T.DoubleSide}),grass);
  instances(group,pebble,new T.MeshLambertMaterial(),stones);
  return group;
}
