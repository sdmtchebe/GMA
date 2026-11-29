import * as T from 'three';

const unit=new T.BoxGeometry();
const round=new T.CylinderGeometry(1,1,1,32);
const rim=new T.TorusGeometry(1,0.065,8,40);
const tuft=new T.BufferGeometry();
tuft.setAttribute('position',new T.Float32BufferAttribute([
  -0.12,0,0, 0.01,0.37,0, 0.05,0,0,
  0,0,-0.11, 0.03,0.30,0.02, 0,0,0.10,
  -0.03,0,-0.03, -0.15,0.23,-0.03, 0.02,0,0.03
],3));
tuft.computeVertexNormals();
const green=new T.MeshLambertMaterial({side:T.DoubleSide});
const soil=new T.MeshLambertMaterial({color:'#615846'});
const stone=new T.MeshStandardMaterial({color:'#c9c0af',roughness:0.87});
const stoneLight=new T.MeshStandardMaterial({color:'#e4d8c2',roughness:0.72});
const wood=new T.MeshStandardMaterial({color:'#a5784e',roughness:0.78});
const metal=new T.MeshStandardMaterial({color:'#33484a',metalness:0.55,roughness:0.45});
const basinWater=new T.MeshPhongMaterial({color:'#5ca5ad',specular:'#e8f5e7',shininess:105,transparent:true,opacity:0.90});
const jetMat=new T.LineBasicMaterial({color:'#d5f8f5',transparent:true,opacity:0.8,depthWrite:false});
const dropMat=new T.MeshBasicMaterial({color:'#e3f9f4',transparent:true,opacity:0.83,depthWrite:false});
const matrix=new T.Object3D();
const tint=new T.Color();
const random=(i,s)=>{const v=Math.sin(i*91.371+s*47.83)*43758.5453;return v-Math.floor(v);};

function part(parent,geometry,material,x,y,z,w,h,d,angle=0) {
  const item=new T.Mesh(geometry,material);
  item.position.set(x,y,z);
  item.rotation.y=angle;
  item.scale.set(w,h,d);
  item.receiveShadow=true;
  parent.add(item);
  return item;
}
function ring(parent,material,x,y,z,r,thickness=0.065) {
  const geometry=thickness===0.065?rim:new T.TorusGeometry(1,thickness,7,40);
  const item=part(parent,geometry,material,x,y,z,r,r,r);
  item.rotation.x=Math.PI/2;
  return item;
}
function instance(parent,geometry,material,entries) {
  const mesh=new T.InstancedMesh(geometry,material,entries.length);
  entries.forEach((e,i)=>{
    matrix.position.set(e.x,e.y,e.z);
    matrix.rotation.set(0,e.angle,0);
    matrix.scale.set(e.scale,e.scale,e.scale);
    matrix.updateMatrix();
    mesh.setMatrixAt(i,matrix.matrix);
    mesh.setColorAt(i,tint.set(e.color));
  });
  mesh.instanceMatrix.needsUpdate=true;
  if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
  parent.add(mesh);
}
function bench(parent,x,z,face) {
  const group=new T.Group();
  group.position.set(x,0.17,z);
  if(face<0) group.rotation.y=Math.PI;
  parent.add(group);
  for(let i=0;i<4;i++) part(group,unit,wood,0,0.49,(i-1.5)*0.145,1.93,0.065,0.12);
  for(let i=0;i<3;i++) part(group,unit,wood,0,0.83+i*0.16,0.29,1.93,0.115,0.065);
  for(const side of [-1,1]) {
    part(group,unit,metal,side*0.77,0.25,0,0.09,0.50,0.47);
    part(group,unit,metal,side*0.77,0.80,0.30,0.075,0.78,0.075);
    part(group,unit,metal,side*0.87,0.67,0,0.075,0.075,0.64);
    part(group,unit,metal,side*0.87,0.55,-0.24,0.075,0.27,0.075);
    for(let row=0;row<3;row++) part(group,round,metal,side*0.78,0.83+row*0.16,0.255,0.025,0.012,0.025);
  }
}
function fountain(parent,x,z) {
  const group=new T.Group();
  group.position.set(x,0,z);
  parent.add(group);
  part(group,round,stone,0,0.32,0,3.95,0.30,3.95);
  part(group,round,stoneLight,0,0.50,0,3.74,0.15,3.74);
  part(group,round,basinWater,0,0.59,0,3.50,0.05,3.50);
  ring(group,stoneLight,0,0.61,0,3.72);
  ring(group,stone,0,0.63,0,3.60,0.025);
  part(group,round,stone,0,0.78,0,0.62,0.40,0.62);
  part(group,round,stoneLight,0,1.05,0,0.42,0.31,0.42);
  part(group,round,stone,0,1.26,0,1.09,0.15,1.09);
  part(group,round,basinWater,0,1.35,0,0.95,0.035,0.95);
  ring(group,stoneLight,0,1.39,0,1.02,0.04);
  part(group,round,stoneLight,0,1.57,0,0.27,0.39,0.27);
  const drops=[];
  const dropGeometry=new T.SphereGeometry(0.048,7,5);
  for(let j=0;j<8;j++) {
    const angle=j*Math.PI/4;
    const points=[];
    for(let i=0;i<=22;i++) {
      const t=i/22,r=0.20+t*2.45;
      points.push(new T.Vector3(Math.cos(angle)*r,1.73+2.0*t-2.95*t*t,Math.sin(angle)*r));
    }
    group.add(new T.Line(new T.BufferGeometry().setFromPoints(points),jetMat));
    for(let n=0;n<3;n++) {
      const drop=new T.Mesh(dropGeometry,dropMat);
      group.add(drop);
      drops.push({drop,angle,offset:(n/3+j*0.071)%1});
    }
  }
  const plume=new T.Line(new T.BufferGeometry().setFromPoints([
    new T.Vector3(0,1.73,0),new T.Vector3(0,2.38,0),new T.Vector3(0,2.85,0)
  ]),jetMat);
  group.add(plume);
  const ripples=[];
  for(let i=0;i<3;i++) ripples.push(ring(group,jetMat,0,0.635,0,0.55+i*0.55,0.012));
  return {drops,ripples};
}

export function buildParkDetails(scene,city) {
  const group=new T.Group();
  group.name='Park details';
  scene.add(group);
  const grass=[],flowers=[],fountains=[];
  for(const [index,tree] of city.trees.entries()) {
    const nearPark=city.parks.some(park=>Math.abs(tree.x-park.x)<21&&Math.abs(tree.z-park.z)<21);
    const ground=nearPark?0.225:0.17;
    part(group,round,nearPark?soil:stone,tree.x,ground+0.018,tree.z,1.08,0.055,1.08);
    part(group,round,soil,tree.x,ground+0.051,tree.z,0.88,0.025,0.88);
    ring(group,nearPark?stone:metal,tree.x,ground+0.067,tree.z,0.98,0.022);
    for(let j=0;j<14;j++) {
      const angle=j*2.399+index, radius=0.44+random(index,j)*0.41;
      grass.push({x:tree.x+Math.cos(angle)*radius,y:ground+0.07,z:tree.z+Math.sin(angle)*radius,
        angle,scale:0.40+random(index,j+18)*0.35,color:j%3?'#648557':'#93a86e'});
    }
  }
  for(const [p,park] of city.parks.entries()) {
    if(!park.plaza) {
      for(let i=0;i<480;i++) {
        const dx=(random(i,p+5)*2-1)*19.7,dz=(random(i,p+26)*2-1)*19.7;
        if(Math.abs(dx)<2.0||Math.abs(dz)<2.0||Math.hypot(dx,dz)<5.1) continue;
        if(Math.abs(Math.abs(dx)-6)<1.6&&Math.abs(Math.abs(dz)-3.1)<1.1) continue;
        const scale=0.35+random(i,p+43)*0.54;
        grass.push({x:park.x+dx,y:0.225,z:park.z+dz,angle:random(i,p+66)*Math.PI,scale,
          color:['#648a60','#80a66c','#a1b77a','#6f9569'][i%4]});
        if(i%17===0) flowers.push({x:park.x+dx,y:0.32,z:park.z+dz,angle:0,scale:0.09,
          color:['#f4ddad','#e3b6a1','#fff0d4'][i%3]});
      }
    }
    for(const i of [-1,1]) for(const j of [-1,1]) bench(group,park.x+i*6,park.z+j*3.1,j);
    fountains.push(fountain(group,park.x,park.z));
  }
  instance(group,tuft,green,grass);
  instance(group,new T.SphereGeometry(1,6,4),green,flowers);
  group.visible=false;
  return {
    group,
    update(time) {
      for(const f of fountains) {
        for(const {drop,angle,offset} of f.drops) {
          const t=(time*0.62+offset)%1,r=0.20+t*2.45;
          drop.position.set(Math.cos(angle)*r,1.73+2*t-2.95*t*t,Math.sin(angle)*r);
        }
        f.ripples.forEach((r,i)=>{
          const scale=0.40+((time*0.43+i/3)%1)*2.65;
          r.scale.setScalar(scale);
        });
      }
    }
  };
}
