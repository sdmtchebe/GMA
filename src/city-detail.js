import * as T from 'three';
import {roads} from './world.js';

const box=new T.BoxGeometry(1,1,1);
const disc=new T.CylinderGeometry(0.5,0.5,1,18);
const leaf=new T.IcosahedronGeometry(1,2);
const branchGeometry=new T.CylinderGeometry(0.30,0.5,1,7);
const branchAxis=new T.Vector3(0,1,0);
const leafCards=(()=>{
  const vertices=[],uv=[];
  for(const angle of [0,Math.PI/2]) {
    const c=Math.cos(angle),s=Math.sin(angle);
    for(const [x,y,u,v] of [[-0.5,-0.5,0,0],[0.5,-0.5,1,0],[0.5,0.5,1,1],[-0.5,-0.5,0,0],[0.5,0.5,1,1],[-0.5,0.5,0,1]]) {
      vertices.push(x*c,y,x*s);
      uv.push(u,v);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.computeVertexNormals();
  return geometry;
})();

function foliageTexture() {
  const size=128, pixels=new Uint8Array(size*size*4);
  const leaves=[];
  for(let i=0;i<38;i++) {
    const angle=i*2.399;
    const r=Math.sqrt((i+0.5)/38)*0.43;
    leaves.push({x:0.5+Math.cos(angle)*r,y:0.5+Math.sin(angle)*r,
      angle:angle*0.7,rx:0.052+pseudo(i,1)*0.033,ry:0.090+pseudo(i,3)*0.045,
      light:0.70+pseudo(i,2)*0.28});
  }
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const u=(x+0.5)/size,v=(y+0.5)/size;
    let value=0,alpha=0;
    for(const leaf of leaves) {
      const dx=u-leaf.x,dy=v-leaf.y,c=Math.cos(leaf.angle),s=Math.sin(leaf.angle);
      const lx=(dx*c-dy*s)/leaf.rx,ly=(dx*s+dy*c)/leaf.ry;
      const shape=lx*lx+ly*ly;
      if(shape>1) continue;
      const vein=Math.abs(lx)<0.07?0.10:0;
      const shade=leaf.light+(1-shape)*0.13+vein;
      if(shade>value) {value=shade;alpha=Math.min(1,(1-shape)*8);}
    }
    const i=(y*size+x)*4;
    pixels[i]=Math.min(255,value*209);pixels[i+1]=Math.min(255,value*249);pixels[i+2]=Math.min(255,value*185);
    pixels[i+3]=Math.round(alpha*255);
  }
  const texture=new T.DataTexture(pixels,size,size);
  texture.colorSpace=T.SRGBColorSpace;
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}
const edge=new T.IcosahedronGeometry(1,0);
const hull=new T.CapsuleGeometry(0.5,1,3,10).rotateX(Math.PI/2);
const markings=new T.ShapeGeometry(new T.Shape([
  new T.Vector2(-0.12,-0.49),new T.Vector2(0.12,-0.49),new T.Vector2(0.12,0.13),
  new T.Vector2(0.28,0.13),new T.Vector2(0,0.50),new T.Vector2(-0.28,0.13),new T.Vector2(-0.12,0.13)
])).rotateX(-Math.PI/2);

const shopSigns=[
  ['MERCER MARKET','#24464d','#ffe7ac'],
  ['HARBOR COFFEE','#5d403d','#f6dcab'],
  ['PARKSIDE BOOKS','#35574e','#e6ddbd'],
  ['EASTBANK DELI','#6c4243','#ffe5c4'],
  ['JUNIPER BAKERY','#6b4e45','#ffe4b7'],
  ['COBALT STUDIO','#2e435e','#d1e8d9']
];
const pseudo=(index,salt)=>{
  const n=Math.sin(index*12.9898+salt*78.233)*43758.5453;
  return n-Math.floor(n);
};

function buildBatch(parent,geometry,entries,material,cast=false) {
  const mesh=new T.InstancedMesh(geometry,material,entries.length);
  const temp=new T.Object3D();
  const color=new T.Color();
  for(let i=0;i<entries.length;i++) {
    const item=entries[i];
    temp.position.set(item.x,item.y,item.z);
    temp.rotation.y=item.angle??0;
    if(item.direction) temp.quaternion.setFromUnitVectors(branchAxis,item.direction);
    temp.scale.set(item.w,item.h,item.d);
    temp.updateMatrix();
    mesh.setMatrixAt(i,temp.matrix);
    if(item.color) mesh.setColorAt(i,color.set(item.color));
  }
  mesh.instanceMatrix.needsUpdate=true;
  if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
  mesh.castShadow=cast;
  mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}

function boxAt(items,color,x,y,z,w,h,d,angle=0) {
  items.push({color,x,y,z,w,h,d,angle});
}

function shopMaterial(index) {
  const [text,background,ink]=shopSigns[index];
  const canvas=document.createElement('canvas');
  canvas.width=512;
  canvas.height=96;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=background;
  ctx.fillRect(0,0,512,96);
  ctx.fillStyle=ink;
  ctx.fillRect(16,13,480,2);
  ctx.fillRect(16,81,480,2);
  ctx.font='800 49px Georgia';
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.fillText(text,256,48,462);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  return new T.MeshBasicMaterial({map});
}

function store(parent,boxes,glow,building,index,yaw,x,z,span,signs,logotype) {
  const {trim}=building;
  const faceX=Math.sin(yaw),faceZ=Math.cos(yaw);
  const axisX=Math.cos(yaw),axisZ=-Math.sin(yaw);
  const set=(items,c,u,y,v,w,h,d)=>boxAt(items,c,
    x+axisX*u+faceX*v,y,z+axisZ*u+faceZ*v,w,h,d,yaw);
  const bays=span>16.5?4:3;
  const gap=Math.min(3.55,(span-1.6)/bays);
  set(boxes,'#33444a',0,1.39,0.012,gap*bays+0.14,2.54,0.037);
  for(let b=0;b<bays;b++) {
    const center=(b-(bays-1)/2)*gap;
    const warm=(index+b)%3===1;
    set(boxes,warm?'#a47a57':'#395962',center,1.43,0.038,gap-0.20,2.24,0.035);
    set(boxes,trim,center,0.46,0.065,gap-0.15,0.105,0.16);
    set(boxes,trim,center,2.25,0.064,gap-0.11,0.075,0.12);
    set(boxes,trim,center,1.43,0.063,0.044,2.15,0.11);
    set(boxes,trim,center+gap/2-0.055,1.44,0.065,0.115,2.40,0.14);
    if(warm) {
      set(glow,'#e9bf85',center+gap*0.17,2.12,0.060,gap*0.30,0.046,0.025);
      set(boxes,'#735448',center-gap*0.18,0.79,0.078,gap*0.22,0.45,0.026);
      for(let shelf=0;shelf<3;shelf++) {
        set(boxes,'#67554b',center+gap*0.17,0.76+shelf*0.32,0.069,gap*0.33,0.035,0.035);
        for(let jar=0;jar<3;jar++) set(boxes,['#738461','#edc08e','#bb7960'][jar],
          center+gap*(0.07+jar*0.09),0.85+shelf*0.32,0.077,0.13,0.16,0.045);
      }
    }
  }
  set(boxes,trim,0,2.71,0.48,gap*bays+0.26,0.13,0.93);
  for(let k=-bays*2;k<=bays*2;k++) {
    set(boxes,k%2?'#b6a383':'#586c6d',k*gap*0.22,2.79,0.50,gap*0.22,0.033,0.94);
  }
  set(boxes,'#49545a',0,2.88,0.062,gap*bays+0.35,0.22,0.18);
  set(boxes,'#6b7776',span*0.42,0.53,0.09,0.60,0.69,0.13);
  set(boxes,'#424f53',span*0.42,0.70,0.17,0.46,0.034,0.025);
  if(!logotype) return;
  const sign=new T.Mesh(new T.PlaneGeometry(Math.min(5.3,gap*1.43),0.83),signs[index%signs.length]);
  sign.position.set(x+faceX*0.08,3.10,z+faceZ*0.08);
  sign.rotation.y=yaw;
  parent.add(sign);
}

function spreadTrees(parent,city,boxes,metal) {
  const canopies=[],shrubs=[],branches=[],foliage=[],bark=[];
  for(const [index,tree] of city.trees.entries()) {
    const {x,z,color}=tree;
    const crownHeight=3.64+pseudo(index,4)*0.27;
    boxAt(canopies,new T.Color(color).multiplyScalar(0.70),x,crownHeight,z,1.03,1.03,1.03,pseudo(index,4)*3.2);
    for(let b=0;b<9;b++) {
      const angle=b*2.40+index*0.26;
      const radius=0.95+pseudo(index,b+1)*0.54;
      const top=2.85+pseudo(index,b+9)*1.35;
      const dx=Math.cos(angle)*radius,dz=Math.sin(angle)*radius;
      const rise=top-1.85;
      const direction=new T.Vector3(dx,rise,dz);
      const length=direction.length();
      branches.push({color:b%2?'#71614d':'#5b4a3d',x:x+dx*0.5,y:1.85+rise*0.5,z:z+dz*0.5,
        w:0.13,h:length,d:0.13,direction:direction.normalize()});
    }
    for(let b=0;b<60;b++) {
      const angle=b*2.399+index*0.39;
      const vertical=pseudo(index,b+81)*2-1;
      const ring=Math.sqrt(Math.max(0,1-vertical*vertical))*(0.52+pseudo(index,b+43)*1.20);
      const height=crownHeight+vertical*1.34;
      const size=0.66+pseudo(index,b+117)*0.36;
      const leafColor=new T.Color(color).lerp(new T.Color(b%3===0?'#c7bf81':'#83a77a'),0.20+pseudo(index,b+9)*0.28);
      boxAt(foliage,leafColor,x+Math.cos(angle)*ring,height,z+Math.sin(angle)*ring,size,size*1.18,size,angle);
    }
    for(let b=0;b<7;b++) {
      const angle=b*Math.PI*2/7;
      boxAt(bark,b%2?'#6e5745':'#8a6e55',x+Math.cos(angle)*0.205,1.30,z+Math.sin(angle)*0.205,
        0.035,2.20-pseudo(index,b+7)*0.5,0.035,angle);
    }
    if(index%5!==0||Math.abs(x)>129||Math.abs(z)>129) continue;
    for(let b=0;b<4;b++) {
      const angle=b*Math.PI/2+0.6;
      boxAt(shrubs,b%2?'#5e866d':'#77986a',x+Math.cos(angle)*0.78,0.26,z+Math.sin(angle)*0.78,0.24,0.25,0.27,b*0.75);
    }
  }
  for(const block of city.buildings.filter(item=>!item.tower)) {
    for(const side of [-1,1]) {
      const x=block.x+side*block.w*0.34;
      const z=block.z+block.d/2+1.0;
      boxAt(boxes,'#907462',x,0.23,z,1.6,0.16,0.52);
      for(let i=0;i<3;i++) boxAt(shrubs,i===1?'#9ab078':'#61895e',x+(i-1)*0.42,0.40,z,0.30,0.22,0.26,i);
    }
  }
  const greens=new T.MeshLambertMaterial();
  const canopyMesh=buildBatch(parent,leaf,canopies,greens,true);
  buildBatch(parent,edge,shrubs,greens);
  buildBatch(parent,branchGeometry,branches,new T.MeshLambertMaterial());
  buildBatch(parent,box,bark,new T.MeshLambertMaterial());
  buildBatch(parent,leafCards,foliage,new T.MeshLambertMaterial({
    map:foliageTexture(),side:T.DoubleSide,alphaTest:0.42,depthWrite:true
  }));
  return canopyMesh;
}

// Extra small leaf clusters add depth to tree silhouettes in Ultra without
// introducing thousands of separate draw calls.
export function buildUltraDetail(scene,city) {
  const group=new T.Group();
  group.name='Ultra foliage';
  const leaves=[];
  for(const [index,tree] of city.trees.entries()) {
    const height=3.64+pseudo(index,4)*0.27;
    for(let i=0;i<32;i++) {
      const a=i*2.399+index*0.39;
      const v=pseudo(index,i+201)*2-1;
      const radius=Math.sqrt(1-v*v)*(0.9+pseudo(index,i+239)*0.82);
      const size=0.42+pseudo(index,i+301)*0.25;
      const color=new T.Color(tree.color).lerp(new T.Color(i%3?'#9ab78a':'#d0c68f'),0.18+pseudo(index,i+270)*0.27);
      boxAt(leaves,color,tree.x+Math.cos(a)*radius,height+v*1.36,tree.z+Math.sin(a)*radius,size,size*1.25,size,a);
    }
  }
  buildBatch(group,leafCards,leaves,new T.MeshLambertMaterial({map:foliageTexture(),side:T.DoubleSide,alphaTest:0.42,depthWrite:true}));
  group.visible=false;
  scene.add(group);
  return group;
}

function roadDetails(parent,boxes,metal) {
  const arrows=[];
  for(let vi=0;vi<roads.length;vi++) for(let hi=0;hi<roads.length;hi++) {
    const x=roads[vi],z=roads[hi];
    const manholeX=x+1.50,manholeZ=z+1.27;
    boxAt(metal,'#3b4548',manholeX,0.030,manholeZ,0.82,0.027,0.82);
    boxAt(metal,'#566265',manholeX,0.049,manholeZ,0.68,0.012,0.68);
    for(const stripe of [-1,0,1]) boxAt(boxes,'#313f45',manholeX+stripe*0.135,0.055,manholeZ,0.027,0.005,0.47);
    if((vi+hi)%2!==0) continue;
    if(hi<4) boxAt(arrows,'#d1c8ae',x+3.45,0.034,z+18.7,0.95,1,2.20);
    if(vi<4) boxAt(arrows,'#d1c8ae',x+18.7,0.034,z-3.45,0.95,1,2.20,Math.PI/2);
  }
  for(const road of roads) for(let i=0;i<roads.length-1;i++) {
    const mid=(roads[i]+roads[i+1])/2;
    for(const side of [-1,1]) {
      const x=road+side*7.25,z=mid+side*13;
      boxAt(boxes,'#37464b',x,0.032,z,0.39,0.034,1.13);
      for(let j=-2;j<=2;j++) boxAt(boxes,'#76817e',x,0.051,z+j*0.17,0.31,0.009,0.055);
      const y=0.029;
      for(const gap of [-10,10]) {
        boxAt(boxes,'#c9bea6',road+side*6.76,y,mid+gap,0.96,0.010,0.067);
        boxAt(boxes,'#c9bea6',road+side*6.33,y,mid+gap+side*0.30,0.058,0.010,0.60);
      }
    }
  }
  buildBatch(parent,markings,arrows,new T.MeshLambertMaterial());
}

function waterfront(parent,boxes,metal) {
  const shells=[];
  for(const [x,z,heading,paint,scale] of [
    [170,69,0.36,'#ddd3ab',1.1],[177,79,0.19,'#8b5e55',0.88],[-26,202,-0.45,'#aac5c8',1.03],
    [-178,56,0.12,'#6e858d',0.91]
  ]) {
    const move=(along)=>[x+Math.sin(heading)*along,z+Math.cos(heading)*along];
    boxAt(shells,paint,x,-0.17,z,2.12*scale,0.76,4.55*scale,heading);
    boxAt(shells,'#2a424d',x,0.03,z,1.86*scale,0.24,4.0*scale,heading);
    const [cx,cz]=move(0.74);
    boxAt(boxes,'#d6d6c2',cx,0.60,cz,1.38*scale,0.90,1.76*scale,heading);
    boxAt(boxes,'#56777f',cx,0.79,cz,1.40*scale,0.26,1.78*scale,heading);
    boxAt(boxes,paint,cx,1.08,cz,1.57*scale,0.12,1.91*scale,heading);
    boxAt(boxes,'#7a807a',cx,1.41,cz,0.065,0.65,0.066,heading);
    for(const side of [-1,1]) {
      const [bx,bz]=move(side*3.60);
      boxAt(metal,'#d08e62',bx+1.9,-0.34,bz,0.36,0.44,0.35);
    }
  }
  buildBatch(parent,hull,shells,new T.MeshLambertMaterial());
}

export function buildCityDetail(scene,city) {
  const detail=new T.Group();
  detail.name='Enhanced city detail';
  scene.add(detail);
  const boxes=[],metal=[],glow=[];
  const signs=shopSigns.map((_,index)=>shopMaterial(index));
  for(const [index,building] of city.buildings.entries()) {
    if(!building.tower||building.showroom) continue;
    const {x,z,w,d,h}=building;
    const market=Math.abs(x-22)<2&&Math.abs(z-44)<2;
    const style=market?0:1+index%5;
    if(index%2===0||market) store(detail,boxes,glow,building,style,-Math.PI/2,x-w/2-0.02,z,d,signs,market||index%4===0);
    if(index%2===1||market) store(detail,boxes,glow,building,style,0,x,z+d/2+0.02,w,signs,!market&&index%4===1);
    for(const side of [-1,1]) {
      boxAt(boxes,building.trim,x+side*(w*0.5+0.022),h*0.51,z,0.085,h*0.95,0.13);
      boxAt(boxes,building.trim,x, h*0.51,z+side*(d*0.5+0.022),0.13,h*0.95,0.085);
      boxAt(boxes,'#475d61',x+side*w*0.38,2.86,z+d*0.5+0.11,0.11,0.12,0.22);
    }
    boxAt(boxes,'#718083',x+w*0.15,h+0.62,z-d*0.19,2.35,0.71,1.38);
    boxAt(boxes,'#40565d',x+w*0.15,h+1.02,z-d*0.19,2.04,0.11,1.19);
    if(index%3===0) {
      boxAt(boxes,'#5b6d71',x-w*0.29,h+0.48,z+d*0.28,2.4,0.58,1.80);
      boxAt(metal,'#394d53',x-w*0.29,h+0.81,z+d*0.28,1.2,0.064,1.2);
    }
  }
  const canopies=spreadTrees(detail,city,boxes,metal);
  roadDetails(detail,boxes,metal);
  waterfront(detail,boxes,metal);
  const lit=new T.MeshBasicMaterial();
  buildBatch(detail,box,glow,lit);
  buildBatch(detail,box,boxes,new T.MeshLambertMaterial());
  buildBatch(detail,disc,metal,new T.MeshLambertMaterial());
  detail.visible=false;
  return {detail,canopies};
}
