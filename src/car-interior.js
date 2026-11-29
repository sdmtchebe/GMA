import * as T from 'three';
import {mesh} from './world.js';

const {lerp}=T.MathUtils;
const dark='#2b363a';
const seatColor='#47565a';
const glassMaterials=new Map();
const steeringWheel=new T.TorusGeometry(0.135,0.021,7,12);
const sportRoof=new T.BoxGeometry(1,1,1,5,2,5);
const roofPositions=sportRoof.getAttribute('position');
for(let i=0;i<roofPositions.count;i++) {
  const x=roofPositions.getX(i),y=roofPositions.getY(i),z=roofPositions.getZ(i);
  roofPositions.setXYZ(i,x*(1-0.15*(Math.abs(z)*2)**3),y+0.32*(1-4*x*x)*(1-4*z*z),z);
}
sportRoof.computeVertexNormals();

function glassMaterial(tint) {
  if(!glassMaterials.has(tint)) {
    const color=new T.Color(tint).lerp(new T.Color('#a1cede'),0.67);
    glassMaterials.set(tint,new T.MeshBasicMaterial({
      color, transparent:true, opacity:0.28, depthWrite:false,
      side:T.DoubleSide, forceSinglePass:true
    }));
  }
  return glassMaterials.get(tint);
}

function windowPane(parent,material,points,offsetX=0,offsetZ=0) {
  const geometry=new T.BufferGeometry();
  const positions=points.flatMap(([x,y,z])=>[x-offsetX,y,z-offsetZ]);
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setIndex([0,1,2,0,2,3]);
  geometry.computeVertexNormals();
  const pane=new T.Mesh(geometry,material);
  parent.add(pane);
  return pane;
}

export function buildCabin(group,model,paint,floor,belt) {
  const {w,l,h,glass,roof}=model;
  const height=model.cabHeight??h;
  const truck=model.layout==='box'||model.layout==='flatbed';
  const pickup=model.layout==='pickup';
  const sport=['porsche','audi','bmw'].includes(model.layout);
  const lower={x:w*0.442,y:belt+0.055,z:l*(model.cabinCenter??0.04),depth:l*roof};
  const upper={
    x:w*(truck?0.415:0.375),y:height-0.07,
    z:l*(model.roofCenter??0.065),depth:l*roof*(model.roofStretch??0.72)
  };
  const rearSplit=truck?0.84:0.63;
  const zAt=(row,t)=>row.z+(t-0.5)*row.depth;
  const point=(row,side,t)=>[side*row.x,row.y,zAt(row,t)];
  const sidePane=(side,a,b)=>[point(lower,side,a),point(lower,side,b),point(upper,side,b),point(upper,side,a)];
  const doorFront=zAt(lower,0);
  const doorRear=zAt(lower,rearSplit);
  const hingeX=-w*0.494;
  const door=new T.Group();
  door.position.set(hingeX,0,doorFront);
  group.add(door);
  const doorWidth=doorRear-doorFront;
  const bodyLow=floor;
  const bodyHigh=belt+0.068;
  const shell=(parent,from,to,x,width,zOffset=0,top=bodyHigh)=>
    mesh(parent,paint,x,(bodyLow+top)/2,(from+to)/2-zOffset,width,top-bodyLow,to-from);
  const frontEnd=-l*0.485;
  const nose=shell(group,frontEnd,doorFront,0,w,0,bodyHigh-0.065);
  const cargoFront=zAt(lower,1)+0.06;
  const cargoBack=l*0.485;
  const cargoDeck=truck?floor+0.36:bodyHigh-0.27;
  const tail=shell(group,doorRear,l*0.485,0,w,0,truck||pickup?cargoDeck:bodyHigh);
  const rightPanel=shell(group,doorFront,doorRear,w*0.44,w*0.12);
  const leftPanel=shell(door,doorFront+0.025,doorRear-0.025,0.044,0.14,doorFront);
  const hood=new T.Group();
  hood.position.set(0,bodyHigh-0.031,doorFront);
  group.add(hood);
  const hoodLength=doorFront-frontEnd;
  const hoodSheet=mesh(hood,paint,0,0,-hoodLength/2,w*0.985,0.064,hoodLength);
  mesh(group,dark,0,bodyHigh-0.061,doorFront-hoodLength*0.55,w*0.63,0.029,hoodLength*0.72);
  mesh(door,dark,0.012,belt+0.024,doorWidth*0.81,0.042,0.04,0.22);
  mesh(group,dark,w*0.512,belt+0.024,lerp(doorFront,doorRear,0.81),0.032,0.038,0.22);
  mesh(group,dark,0,belt-0.042,doorFront+0.075,w*0.82,0.19,0.16);

  mesh(group,paint,0,height-0.032,upper.z,w*(truck?0.87:0.78),sport?0.11:0.082,upper.depth*1.06,sport?sportRoof:undefined);
  const glassTint=glassMaterial(glass);
  const windows={
    windshield:windowPane(group,glassTint,[point(lower,-1,0),point(lower,1,0),point(upper,1,0),point(upper,-1,0)]),
    rear:windowPane(group,glassTint,[point(lower,1,1),point(lower,-1,1),point(upper,-1,1),point(upper,1,1)]),
    right:windowPane(group,glassTint,sidePane(1,0,1)),
    leftRear:windowPane(group,glassTint,sidePane(-1,rearSplit,1)),
    left:windowPane(door,glassTint,sidePane(-1,0,rearSplit),hingeX,doorFront)
  };
  const seatZ=lerp(doorFront,doorRear,0.55);
  for(const side of [-1,1]) {
    const seatX=side*w*0.255;
    mesh(group,seatColor,seatX,belt-0.16,seatZ,w*0.25,0.14,l*0.11);
    mesh(group,seatColor,seatX,belt-0.015,seatZ+l*0.065,w*0.24,0.36,0.14);
  }
  const wheel=mesh(group,dark,-w*0.256,belt+0.095,doorFront+0.31,1,1,1,steeringWheel);
  wheel.rotation.x=-0.53;
  const dashPosition={x:-w*0.24,y:belt+0.095,z:doorFront+0.18};
  const dashLight=new T.Mesh(new T.SphereGeometry(0.062,6,4),
    new T.MeshBasicMaterial({color:'#ffc86c',toneMapped:false}));
  dashLight.position.set(dashPosition.x,dashPosition.y,dashPosition.z);
  dashLight.visible=false;
  group.add(dashLight);
  return {height,door,doorFront,doorRear,seatZ,dashLight,hood,hoodSheet,nose,tail,leftPanel,rightPanel,windows,
    cargoFront,cargoBack,cargoDeck};
}
