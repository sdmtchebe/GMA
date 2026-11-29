import * as T from 'three';
import sprites from './sprites.js';
import {mesh, roads, solids, signalState, knockDownFixture, range} from './world.js';
import {walking,length} from './navigation.js';
import {onIsland} from './island.js';
import {buildCabin} from './car-interior.js';
import {
  initializeVehicleDamage,damageVehicleInCrash,refreshVehicleMarks,tireSteer,queueVehicleRepair,updateVehicleRepair
} from './vehicle-damage.js';

import {carModels,modelIndex,trafficModels,modelPaint} from './vehicle-models.js';
import {createVehicleRecord,ownerFaces} from './vehicle-registry.js';
import {decorateVehicle} from './vehicle-trim.js';

export {carModels};
const npcSprites=ownerFaces;
export const fullHealth=100;
const pedestrianRecoveryDelay=20;
const playerRecoveryDelay=8;
const attackDamage={
  punch:{points:24,push:2.4,lift:3.0,stagger:0.29},
  kick:{points:40,push:5.1,lift:3.8,stagger:0.43},
  shot:{points:56,push:3.1,lift:2.2,stagger:0}
};
const wheelGeometry=new T.CylinderGeometry(1,1,1,12);
wheelGeometry.rotateZ(Math.PI/2);
const shadeGeometry=new T.CircleGeometry(1,20);
shadeGeometry.rotateX(-Math.PI/2);
const shadeCanvas=document.createElement('canvas');
shadeCanvas.width=64;shadeCanvas.height=64;
const shadeContext=shadeCanvas.getContext('2d');
const gradient=shadeContext.createRadialGradient(32,32,4,32,32,32);
gradient.addColorStop(0,'rgba(12,22,29,.62)');
gradient.addColorStop(0.55,'rgba(12,22,29,.35)');
gradient.addColorStop(1,'rgba(12,22,29,0)');
shadeContext.fillStyle=gradient;
shadeContext.fillRect(0,0,64,64);
const shadeMaterial=new T.MeshBasicMaterial({map:new T.CanvasTexture(shadeCanvas),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
function shadow(parent,w,l,y) {
  const shade=new T.Mesh(shadeGeometry,shadeMaterial);
  shade.position.y=y;
  shade.scale.set(w/2,1,l/2);
  parent.add(shade);
  return shade;
}

export function createCar(scene,kind,x,z,yaw,paint) {
  const model=carModels[kind];
  const {w,l,h}=model;
  const color=paint??modelPaint(model);
  const registration=createVehicleRecord(model,color);
  const body=color.hex;
  const group=new T.Group();
  scene.add(group);
  const radius=model.radius;
  const belt=(model.cabHeight??h)*(model.belt??0.58);
  const floor=radius*0.63;
  shadow(group,w*1.55,l*1.28,0.022);
  mesh(group,'#26363c',0,floor+0.09,0,w*0.94,0.21,l*0.95);
  const cabin=buildCabin(group,model,body,floor,belt);
  const headlights=decorateVehicle(group,model,body,cabin,floor,belt,registration.plate);
  const wheels=[];
  const truck=model.layout==='box'||model.layout==='flatbed';
  const axles=truck?[-0.34,0.245,0.38]:[-0.31,0.31];
  for(const side of [-1,1]) {
    for(const axle of axles) {
      const wheel=new T.Group();
      wheel.position.set(side*w*0.455,radius,axle*l);
      group.add(wheel);
      const thickness=truck?0.34:0.30;
      wheel.tire=mesh(wheel,'#243039',0,0,0,thickness,radius,radius,wheelGeometry);
      mesh(wheel,'#b6c1c1',side*(thickness*0.5+0.002),0,0,0.025,radius*0.55,radius*0.55,wheelGeometry);
      mesh(wheel,'#495c62',side*(thickness*0.5+0.02),0,0,0.022,radius*0.22,radius*0.22,wheelGeometry);
      wheels.push(wheel);
    }
  }
  const car={model,registration,group,wheels,cabin,headlights,x,z,yaw,speed:0,skidX:0,skidZ:0,spin:0,pushed:false,ai:null,driver:null,reserved:false};
  initializeVehicleDamage(car);
  syncCar(car,0);
  return car;
}

export function syncCar(car,dt) {
  car.group.position.set(car.x,0,car.z);
  car.group.rotation.y=-car.yaw;
  for(const wheel of car.wheels) wheel.rotation.x-=car.speed*dt*2.8;
}

export const forward=yaw=>({x:Math.sin(yaw),z:-Math.cos(yaw)});
export const right=yaw=>({x:Math.cos(yaw),z:Math.sin(yaw)});
const yawOf=(x,z)=>Math.atan2(x,-z);

function axes(yaw) {
  const r=right(yaw), f=forward(yaw);
  return [[r.x,r.z],[f.x,f.z]];
}

function boxesOverlap(ax,az,aAxes,aw,al,bx,bz,bAxes,bw,bl,normal=null) {
  const dx=bx-ax,dz=bz-az;
  let shallowest=Infinity;
  for (const [x,z] of [...aAxes,...bAxes]) {
    const a=aw*Math.abs(x*aAxes[0][0]+z*aAxes[0][1])+al*Math.abs(x*aAxes[1][0]+z*aAxes[1][1]);
    const b=bw*Math.abs(x*bAxes[0][0]+z*bAxes[0][1])+bl*Math.abs(x*bAxes[1][0]+z*bAxes[1][1]);
    const offset=x*dx+z*dz;
    const depth=a+b-Math.abs(offset);
    if(depth<=0) return false;
    if(normal&&depth<shallowest) {
      shallowest=depth;
      const sign=offset<0?-1:1;
      normal.x=x*sign;
      normal.z=z*sign;
    }
  }
  return true;
}

const worldAxes=[[1,0],[0,1]];
const playableShore=0.995;
const humanRadius=0.37;
const carWidth=car=>car.model.w*0.52;
const carLength=car=>car.model.l*0.50;
const carReach=car=>Math.hypot(carWidth(car),carLength(car));
function circleBox(x,z,r,bx,bz,basis,hw,hl) {
  const dx=x-bx,dz=z-bz;
  const px=dx*basis[0][0]+dz*basis[0][1];
  const pz=dx*basis[1][0]+dz*basis[1][1];
  const ox=Math.max(0,Math.abs(px)-hw);
  const oz=Math.max(0,Math.abs(pz)-hl);
  return ox*ox+oz*oz<r*r;
}

function openDoorBounds(car) {
  const {door,doorFront,doorRear}=car.cabin;
  const angle=door.rotation.y;
  if(Math.abs(angle)<0.07) return null;
  const side=right(car.yaw), heading=forward(car.yaw);
  const half=(doorRear-doorFront)*0.5;
  const yaw=car.yaw-angle;
  const pane=forward(yaw);
  return {
    x:car.x+side.x*door.position.x-heading.x*doorFront-pane.x*half,
    z:car.z+side.z*door.position.x-heading.z*doorFront-pane.z*half,
    basis:axes(yaw),hw:0.10,hl:half
  };
}

export function fixtureCanStand(box,cars,people,player) {
  for(const car of cars) {
    const reach=carReach(car)+0.40;
    if(Math.abs(box.x-car.x)>reach||Math.abs(box.z-car.z)>reach) continue;
    if(boxesOverlap(box.x,box.z,worldAxes,box.hx+0.18,box.hz+0.18,car.x,car.z,axes(car.yaw),carWidth(car),carLength(car))) return false;
    const door=openDoorBounds(car);
    if(door&&boxesOverlap(box.x,box.z,worldAxes,box.hx,box.hz,door.x,door.z,door.basis,door.hw,door.hl)) return false;
  }
  const near=person=>person.health!==0&&circleBox(person.x,person.z,0.52,box.x,box.z,worldAxes,box.hx,box.hz);
  return (player.car||!near(player))&&!people.some(near);
}
function blockedGround(x,z) {
  if(!onIsland(x,z,playableShore-humanRadius/150)) return true;
  for(const b of solids) {
    if(b.disabled||b.bottom>=2.2||Math.abs(b.x-x)>b.hx+humanRadius||Math.abs(b.z-z)>b.hz+humanRadius) continue;
    if(circleBox(x,z,humanRadius,b.x,b.z,worldAxes,b.hx,b.hz)) return true;
  }
  return false;
}

export function blockedFoot(x,z,cars,pedestrians,ignore=null,allowNpc=false) {
  if(blockedGround(x,z)) return true;
  for(const car of cars) {
    const reach=carReach(car)+humanRadius;
    if(Math.abs(car.x-x)>reach||Math.abs(car.z-z)>reach) continue;
    if(circleBox(x,z,humanRadius,car.x,car.z,axes(car.yaw),carWidth(car),carLength(car))) return true;
    const door=openDoorBounds(car);
    if(door&&circleBox(x,z,humanRadius,door.x,door.z,door.basis,door.hw,door.hl)) return true;
  }
  return !allowNpc&&pedestrians.some(p=>p!==ignore&&!p.knockdown&&length(p.x-x,p.z-z)<humanRadius+0.28);
}

const hardContact={};
function carContact(car,x,z,yaw,cars,people,player,resolveVehicles=false) {
  const basis=axes(yaw), hw=carWidth(car),hl=carLength(car);
  const reach=Math.hypot(hw,hl);
  if(Math.abs(x)>135||Math.abs(z)>135) {
    for(const side of [-1,1]) for(const end of [-1,1]) {
      const dx=basis[0][0]*hw*side+basis[1][0]*hl*end;
      const dz=basis[0][1]*hw*side+basis[1][1]*hl*end;
      if(!onIsland(x+dx,z+dz,playableShore)) return hardContact;
    }
  }
  let fixtureContact=null;
  for(const b of solids) {
    if(b.disabled||b.bottom>=car.model.h+0.1||Math.abs(b.x-x)>b.hx+reach||Math.abs(b.z-z)>b.hz+reach) continue;
    const normal=resolveVehicles?{x:0,z:0}:null;
    if(!boxesOverlap(x,z,basis,hw,hl,b.x,b.z,worldAxes,b.hx,b.hz,normal)) continue;
    if(!b.fixture) return normal?{normal}:hardContact;
    fixtureContact={fixture:b.fixture};
  }
  for(const other of cars) {
    const separation=reach+carReach(other);
    if(other===car||Math.abs(other.x-x)>separation||Math.abs(other.z-z)>separation) continue;
    const normal=resolveVehicles?{x:0,z:0}:null;
    if(boxesOverlap(x,z,basis,hw,hl,other.x,other.z,axes(other.yaw),carWidth(other),carLength(other),normal)) {
      return normal&&!other.reserved?{car:other,normal}:hardContact;
    }
    const door=openDoorBounds(other);
    if(door&&boxesOverlap(x,z,basis,hw,hl,door.x,door.z,door.basis,door.hw,door.hl)) return hardContact;
  }
  if(player&&!player.car&&circleBox(player.x,player.z,humanRadius,x,z,basis,hw,hl)) return hardContact;
  if(fixtureContact) return fixtureContact;
  for(const p of people) {
    if(p.knockdown||p.health===0||Math.abs(p.x-x)>reach+0.7||Math.abs(p.z-z)>reach+0.7) continue;
    if(circleBox(p.x,p.z,0.31,x,z,basis,hw,hl)) return {person:p};
  }
  return null;
}

export function blockedCar(car,x,z,yaw,cars,people,player) {
  return carContact(car,x,z,yaw,cars,people,player)!==null;
}

function velocity(car,yaw=car.yaw) {
  const heading=forward(yaw);
  return {x:heading.x*car.speed+car.skidX,z:heading.z*car.speed+car.skidZ};
}

function setVelocity(car,x,z) {
  const heading=forward(car.yaw);
  car.speed=x*heading.x+z*heading.z;
  car.skidX=x-heading.x*car.speed;
  car.skidZ=z-heading.z*car.speed;
}

export function carMotionSpeed(car) {
  const motion=velocity(car);
  return length(motion.x,motion.z);
}

function collideVehicles(car,other,normal,x,z,yaw,motion) {
  const incoming=velocity(other);
  const closing=(motion.x-incoming.x)*normal.x+(motion.z-incoming.z)*normal.z;
  if(closing<=0.10) return 0;
  const tangent={x:-normal.z,z:normal.x};
  const positionA=x*tangent.x+z*tangent.z;
  const positionB=other.x*tangent.x+other.z*tangent.z;
  const span=(body,heading)=>{
    const r=right(heading), f=forward(heading);
    return carWidth(body)*Math.abs(r.x*tangent.x+r.z*tangent.z)+
      carLength(body)*Math.abs(f.x*tangent.x+f.z*tangent.z);
  };
  const spanA=span(car,yaw),spanB=span(other,other.yaw);
  const contact=(Math.max(positionA-spanA,positionB-spanB)+Math.min(positionA+spanA,positionB+spanB))/2;
  const armA=contact-positionA,armB=contact-positionB;
  const massA=car.model.mass,massB=other.model.mass;
  const inertiaA=massA*(car.model.w**2+car.model.l**2)/12;
  const inertiaB=massB*(other.model.w**2+other.model.l**2)/12;
  const rotationGrip=0.63;
  const impulse=1.12*closing/(1/massA+1/massB+rotationGrip*(armA**2/inertiaA+armB**2/inertiaB));
  damageVehicleInCrash(car,(impulse/massA)*1.85,normal);
  damageVehicleInCrash(other,(impulse/massB)*1.85,{x:-normal.x,z:-normal.z});
  setVelocity(car,motion.x-normal.x*impulse/massA,motion.z-normal.z*impulse/massA);
  setVelocity(other,incoming.x+normal.x*impulse/massB,incoming.z+normal.z*impulse/massB);
  car.spin=T.MathUtils.clamp(car.spin+armA*impulse*rotationGrip/inertiaA,-3.1,3.1);
  other.spin=T.MathUtils.clamp(other.spin-armB*impulse*rotationGrip/inertiaB,-3.1,3.1);
  other.pushed=true;
  return closing;
}

export function driveCarStep(car,turn,dt,cars,people,player,braking=false) {
  const grip=Math.exp(-dt*(braking?8:3.5));
  car.skidX*=grip;
  car.skidZ*=grip;
  car.spin*=Math.exp(-dt*(braking?7:2.8));
  const rotation=turn+car.spin*dt;
  const yaw=car.yaw+rotation;
  const motion=velocity(car,car.yaw+rotation*0.5);
  const speed=length(motion.x,motion.z);
  const x=car.x+motion.x*dt,z=car.z+motion.z*dt;
  let impact=0;
  let contact=carContact(car,x,z,yaw,cars,people,player,true);
  while(contact) {
    if(contact.fixture&&speed>=4.5) {
      const direction={x:motion.x/speed,z:motion.z/speed};
      knockDownFixture(contact.fixture,direction,speed);
      damageVehicleInCrash(car,speed*0.76,direction);
      car.speed*=0.68;
      car.skidX*=0.68;
      car.skidZ*=0.68;
      impact=Math.max(impact,speed*0.74);
    } else if(contact.person&&speed>=3.5) {
      launchPedestrian(contact.person,{x:motion.x/speed,z:motion.z/speed},speed);
      car.speed*=0.86;
      impact=Math.max(impact,speed*0.37);
    } else break;
    contact=carContact(car,x,z,yaw,cars,people,player,true);
  }
  if(contact?.car) {
    const {normal}=contact;
    impact=Math.max(impact,collideVehicles(car,contact.car,normal,x,z,yaw,velocity(car)));
    const inward=motion.x*normal.x+motion.z*normal.z;
    const sx=x-normal.x*Math.max(0,inward)*dt;
    const sz=z-normal.z*Math.max(0,inward)*dt;
    if(!blockedCar(car,sx,sz,car.yaw,cars,people,player)) {
      car.x=sx;
      car.z=sz;
    }
  } else if(contact) {
    const forwardMotion=velocity(car);
    const sx=car.x+forwardMotion.x*dt,sz=car.z+forwardMotion.z*dt;
    if(rotation&&!blockedCar(car,sx,sz,car.yaw,cars,people,player)) {
      car.x=sx;
      car.z=sz;
      car.spin=0;
    } else {
      if(speed>=4.5) {
        const normal=contact.normal??{x:motion.x/speed,z:motion.z/speed};
        const strike=Math.max(0,motion.x*normal.x+motion.z*normal.z);
        damageVehicleInCrash(car,strike,normal);
      }
      car.speed=0;
      car.skidX=0;
      car.skidZ=0;
      car.spin=0;
      impact=Math.max(impact,speed);
    }
  } else {
    car.x=x;
    car.z=z;
    car.yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw));
  }
  return impact;
}

const lane=3.55;
const stop=13.85;
function trafficPath(points) {
  const sections=[];
  const add=(a,b,crossing=null,samples=1,controlA,controlB)=>{
    const data=[];
    let distance=0, last;
    for(let i=0;i<=samples;i++) {
      const t=i/samples,k=1-t;
      const p=controlA?{
        x:k*k*k*a.x+3*k*k*t*controlA.x+3*k*t*t*controlB.x+t*t*t*b.x,
        z:k*k*k*a.z+3*k*k*t*controlA.z+3*k*t*t*controlB.z+t*t*t*b.z
      }:{x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};
      if(last) distance+=length(p.x-last.x,p.z-last.z);
      data.push({...p,distance});
      last=p;
    }
    sections.push({data,distance,crossing});
  };
  const world=points.map(([i,j])=>({x:roads[i],z:roads[j]}));
  const step=(a,b)=>({x:Math.sign(b.x-a.x),z:Math.sign(b.z-a.z)});
  const onLane=(origin,d,offset)=>({x:origin.x+d.x*offset-d.z*lane,z:origin.z+d.z*offset+d.x*lane});
  for(let i=0;i<world.length;i++) {
    const a=world[i],b=world[(i+1)%world.length],c=world[(i+2)%world.length];
    const incoming=step(a,b),outgoing=step(b,c);
    const from=onLane(a,incoming,stop), enter=onLane(b,incoming,-stop), leave=onLane(b,outgoing,stop);
    add(from,enter);
    add(enter,leave,[...points[(i+1)%world.length],incoming.x?'x':'z'],24,onLane(b,incoming,3),onLane(b,outgoing,-3));
  }
  return sections;
}

function sample(section,s) {
  const data=section.data;
  let k=1;
  while(k<data.length-1&&data[k].distance<s) k++;
  const a=data[k-1],b=data[k];
  const f=T.MathUtils.clamp((s-a.distance)/(b.distance-a.distance),0,1);
  return {x:T.MathUtils.lerp(a.x,b.x,f),z:T.MathUtils.lerp(a.z,b.z,f),yaw:yawOf(b.x-a.x,b.z-a.z)};
}

function ring(left,top,right,bottom,reverse=false) {
  const vertices=[];
  for(let x=left;x<right;x++) vertices.push([x,top]);
  for(let z=top;z<bottom;z++) vertices.push([right,z]);
  for(let x=right;x>left;x--) vertices.push([x,bottom]);
  for(let z=bottom;z>top;z--) vertices.push([left,z]);
  return reverse?vertices.reverse():vertices;
}

export function buildTraffic(scene) {
  const cars=[];
  const layouts=[
    [ring(0,0,4,4),5],[ring(0,0,4,4,true),5],
    [ring(1,1,3,3),4],[ring(1,1,3,3,true),4],
    [ring(0,2,4,3),3],[ring(1,0,2,4,true),3],
    [ring(1,1,4,2),2]
  ];
  let ordinal=0;
  const appearances=new Map();
  for(const [vertices,count] of layouts) {
    const path=trafficPath(vertices);
    for(let i=0;i<count;i++) {
      const index=2*Math.floor(((i+0.32)/count)*(path.length/2));
      const s=5+(ordinal*11)%25;
      const pose=sample(path[index],s);
      const kind=modelIndex[trafficModels[ordinal%trafficModels.length]];
      const model=carModels[kind];
      const heavy=model.layout==='flatbed'||model.layout==='box';
      const variant=(appearances.get(model.id)??0)+1;
      const car=createCar(scene,kind,pose.x,pose.z,pose.yaw,modelPaint(model,variant));
      if(blockedCar(car,pose.x,pose.z,pose.yaw,cars,[],null)) {
        scene.remove(car.group);
      } else {
        car.ai={path,index,s,cruise:heavy?range(7.0,10.8):range(8.8,14.1)};
        setCarDriver(car,car.registration.owner.face);
        appearances.set(model.id,variant);
        cars.push(car);
      }
      ordinal++;
    }
  }
  const parking=[
    ['porsche',6.0,48,0],['toyota-sedan',-5.95,22,Math.PI],['ford-suv',6.0,-49,0],
    ['honda-hatch',47,5.95,Math.PI/2],['toyota-taxi',-41,60,-Math.PI/2],
    ['audi',72,99,0],['ford-pickup',-72.2,-91,Math.PI],['honda-sedan',103,-72,-Math.PI/2],
    ['bmw',-5.95,39,Math.PI],['toyota-pickup',-5.95,-38,Math.PI],
    ['ford-box',-72.5,94,Math.PI],['ford-flatbed',138.6,32,0],
    ['honda-hatch',-138,23,Math.PI],['toyota-sedan',-138,-34,Math.PI],
    ['ford-suv',-60,94,0],['honda-sedan',-60,-94,0],
    ['toyota-pickup',-6,-89,Math.PI],['bmw',72,35,0],
    ['toyota-sedan',138,-90,0],['honda-hatch',138,91,0],
    ['ford-pickup',-90,-138,-Math.PI/2],['audi',36,-138,-Math.PI/2],
    ['toyota-taxi',-92,138,Math.PI/2],['honda-sedan',38,138,Math.PI/2]
  ];
  for(const [id,x,z,yaw] of parking) {
    const car=createCar(scene,modelIndex[id],x,z,yaw);
    if(blockedCar(car,x,z,yaw,cars,[],null)) scene.remove(car.group);
    else {car.parked=true;cars.push(car);}
  }
  return cars;
}

function rejoinTraffic(car,cars,people,player) {
  const ai=car.ai;
  if(!ai) return;
  let closest;
  for(const offset of [-1,0,1]) {
    const index=(ai.index+offset+ai.path.length)%ai.path.length;
    const section=ai.path[index];
    for(let i=1;i<section.data.length;i++) {
      const a=section.data[i-1], b=section.data[i];
      const dx=b.x-a.x, dz=b.z-a.z;
      const t=T.MathUtils.clamp(((car.x-a.x)*dx+(car.z-a.z)*dz)/(dx*dx+dz*dz),0,1);
      const s=T.MathUtils.lerp(a.distance,b.distance,t);
      const pose=sample(section,s);
      const distance=length(car.x-pose.x,car.z-pose.z);
      if(distance>0.68||(closest&&distance>=closest.distance)||Math.cos(pose.yaw-car.yaw)<0.92) continue;
      closest={pose,index,s,distance};
    }
  }
  if(!closest||blockedCar(car,closest.pose.x,closest.pose.z,closest.pose.yaw,cars,people,player)) {
    car.damage.waitingTraffic=ai;
    if(car.damage.repairIn===null) queueVehicleRepair(car);
    car.ai=null;
    return;
  }
  Object.assign(car,closest.pose);
  ai.index=closest.index;
  ai.s=closest.s;
}

function restoreTraffic(car,cars,people,player,dt) {
  const {damage,driver}=car;
  const waiting=damage.waitingTraffic;
  if((!waiting&&!driver?.dead)||damage.repairIn!==null||car.reserved||car.pushed) return;
  if(damage.trafficRetry>0) {
    damage.trafficRetry-=dt;
    return;
  }
  if(waiting) {
    let closest=null;
    for(let index=0;index<waiting.path.length;index++) {
      const road=waiting.path[index];
      if(road.crossing) continue;
      const [start,end]=road.data;
      const dx=end.x-start.x,dz=end.z-start.z;
      const near=T.MathUtils.clamp(((car.x-start.x)*dx+(car.z-start.z)*dz)/road.distance,4,road.distance-4);
      for(const offset of [0,-9,9,-18,18]) {
        const s=T.MathUtils.clamp(near+offset,4,road.distance-4);
        const pose=sample(road,s);
        const distance=length(pose.x-car.x,pose.z-car.z);
        if(closest&&distance>=closest.distance) continue;
        if(length(pose.x-player.x,pose.z-player.z)<3.5||blockedCar(car,pose.x,pose.z,pose.yaw,cars,people,player)) continue;
        closest={pose,index,s,distance};
      }
    }
    if(!closest) {
      damage.trafficRetry=1;
      return;
    }
    Object.assign(car,closest.pose);
    waiting.index=closest.index;
    waiting.s=closest.s;
    car.ai=waiting;
    damage.waitingTraffic=null;
    car.speed=0;
    syncCar(car,0);
  }
  if(driver?.dead) setCarDriver(car,driver.key);
}

function updatePushedCar(car,cars,people,player,time,dt) {
  const steps=Math.ceil(dt*110);
  const uncontrolled=car.damage.uncontrolled;
  if(uncontrolled) uncontrolled.age+=dt;
  for(let step=0;step<steps;step++) {
    const interval=dt/steps;
    const drag=uncontrolled&&uncontrolled.age<2.2?0.64:1.95;
    car.speed*=Math.exp(-interval*drag);
    const pull=tireSteer(car,time)*Math.min(1,Math.abs(car.speed)/6)*Math.sign(car.speed);
    const drift=uncontrolled?uncontrolled.side*(0.27+0.25*Math.sin(time*4.2))*Math.min(1,Math.abs(car.speed)/4):0;
    driveCarStep(car,(pull+drift)*interval,interval,cars,people,player);
  }
  if(carMotionSpeed(car)<0.28&&Math.abs(car.spin)<0.13) {
    car.pushed=false;
    car.speed=0;
    car.skidX=0;
    car.skidZ=0;
    car.spin=0;
    car.damage.uncontrolled=null;
    rejoinTraffic(car,cars,people,player);
  }
  syncCar(car,dt);
}

function swerveTrafficPose(car,pose,time) {
  if(!car.damage.flats||Math.abs(car.speed)<0.3) return pose;
  const sway=tireSteer(car,time)*Math.min(1,car.damage.tireAge*3.4);
  const side=right(pose.yaw);
  const offset=sway*Math.min(2.2,Math.abs(car.speed)*0.45);
  return {x:pose.x+side.x*offset,z:pose.z+side.z*offset,yaw:pose.yaw+sway*0.48};
}

export function updateTraffic(cars,people,player,time,dt) {
  for(const car of cars) {
    updateVehicleRepair(car,dt);
    if(car.damage.flats) car.damage.tireAge+=dt;
    if(player.car===car) continue;
    restoreTraffic(car,cars,people,player,dt);
    if(car.pushed) {
      updatePushedCar(car,cars,people,player,time,dt);
      continue;
    }
    const ai=car.ai;
    if(!ai) continue;
    const section=ai.path[ai.index];
    const nextIndex=(ai.index+1)%ai.path.length;
    const next=ai.path[nextIndex];
    const remaining=section.distance-ai.s;
    const red=next.crossing&&signalState(...next.crossing,time)!==2;
    const stoppingGap=Math.max(0.42,carLength(car)-1.68);
    let target=section.crossing?Math.min(8.3,ai.cruise):ai.cruise;
    if(car.damage.flats) target*=Math.max(0.42,0.81-car.damage.flats*0.09);
    if(red) target=Math.min(target,Math.sqrt(Math.max(0,remaining-stoppingGap)*11));
    const look=Math.min(6,1.35+car.speed*0.39);
    const checkOffset=red?Math.min(look,Math.max(0,remaining-stoppingGap)):look;
    const checkS=ai.s+checkOffset;
    const straightAhead=checkS>section.distance?sample(next,checkS-section.distance):sample(section,checkS);
    const ahead=swerveTrafficPose(car,straightAhead,time);
    if(blockedCar(car,ahead.x,ahead.z,ahead.yaw,cars,people,player)) target=0;
    const step=(target>car.speed?3.4:12.0)*dt;
    car.speed+=T.MathUtils.clamp(target-car.speed,-step,step);
    let s=ai.s+car.speed*dt,index=ai.index;
    if(red&&s>=section.distance-stoppingGap) {
      s=Math.max(ai.s,section.distance-stoppingGap);
      car.speed=0;
    }
    if(s>section.distance) {
      s-=section.distance;
      index=nextIndex;
    }
    const pose=swerveTrafficPose(car,sample(ai.path[index],s),time);
    if(!blockedCar(car,pose.x,pose.z,pose.yaw,cars,people,player)){
      ai.s=s;
      ai.index=index;
      Object.assign(car,pose);
    } else car.speed=0;
    syncCar(car,dt);
  }
}

const spriteTextures=new Map();
const spriteMasks=new Map();
const seatedMaterials=new Map();
export async function loadCharacters(){
  const loader=new T.TextureLoader();
  await Promise.all(Object.entries(sprites).map(async ([key,value])=>{
    const texture=await loader.loadAsync(value.url);
    texture.colorSpace=T.SRGBColorSpace;
    texture.anisotropy=4;
    spriteTextures.set(key,texture);
    const canvas=document.createElement('canvas');
    const size=64;
    canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(ctx) {
      ctx.drawImage(texture.image,0,0,size,size);
      spriteMasks.set(key,{size,data:ctx.getImageData(0,0,size,size).data});
    }
  }));
}

export function setCarDriver(car,key) {
  if(key==='mainfront') car.damage.waitingTraffic=null;
  if(car.driver&&car.driver.key===key&&!car.driver.dead) return;
  if(car.driver) {
    car.group.remove(car.driver.image);
    car.driver.image.geometry.dispose();
    car.driver=null;
  }
  if(!key) return;
  if(!seatedMaterials.has(key)) {
    seatedMaterials.set(key,new T.MeshBasicMaterial({
      map:spriteTextures.get(key)??null,side:T.DoubleSide,alphaTest:0.28
    }));
  }
  const crop=0.50;
  const height=Math.min(0.94,car.cabin.height*0.54);
  const width=Math.min(car.model.w*0.39,height*sprites[key].aspect/(1-crop));
  const geometry=new T.PlaneGeometry(width,height);
  const uv=geometry.getAttribute('uv');
  for(let i=0;i<uv.count;i++) uv.setY(i,T.MathUtils.lerp(crop,1,uv.getY(i)));
  const image=new T.Mesh(geometry,seatedMaterials.get(key));
  const x=-car.model.w*0.255, y=car.cabin.height-0.10-height*0.5;
  image.position.set(x,y,car.cabin.seatZ);
  car.group.add(image);
  car.driver={image,key,x,y,dead:false,alphaMask:spriteMasks.get(key)};
}

export function animateCarDriver(car,camera,time) {
  refreshVehicleMarks(car);
  if(!car.driver) return;
  const driver=car.driver;
  const {image,x,y}=driver;
  const {w}=car.model;
  const activity=car.cabin.hotwire??0;
  const flicker=Math.sin(time*24);
  if(driver.dead&&driver.deathTime===undefined) driver.deathTime=time;
  const slump=driver.dead?Math.min(1,(time-driver.deathTime)*3.4):0;
  image.position.set(x+activity*w*0.065+slump*0.16,y-activity*(0.09+flicker*0.014)-slump*0.28,car.cabin.seatZ-activity*0.20);
  image.rotation.y=Math.atan2(camera.position.x-car.x,camera.position.z-car.z)+car.yaw;
  image.rotation.z=activity*(0.34+flicker*0.06)-slump*1.12;
  const lamp=car.cabin.dashLight;
  lamp.visible=activity>0.15&&flicker>0.28;
  if(lamp.visible) lamp.scale.setScalar(0.88+flicker*0.70);
}

export function createPerson(scene,key,x,z,height,flip=false) {
  const root=new T.Group();
  scene.add(root);
  const contactShadow=shadow(root,Math.max(0.78,height*0.53),0.79,0.025);
  const image=new T.Mesh(new T.PlaneGeometry(height*sprites[key].aspect,height),
    new T.MeshBasicMaterial({map:spriteTextures.get(key),side:T.DoubleSide,alphaTest:0.28}));
  image.position.y=height*0.5;
  if(flip) image.scale.x=-1;
  root.add(image);
  const person={root,image,contactShadow,x,z,height,phase:range(0,6.2),moving:false,y:0.17,health:fullHealth};
  root.position.set(x,0.17,z);
  return person;
}

export function animatePerson(person,camera,dt) {
  if(!person.root.visible) return;
  const hit=person.knockdown;
  person.phase+=dt*(person.moving?10.6:2.2);
  const bob=Math.abs(Math.sin(person.phase))*(person.moving?0.09:0.012);
  person.root.position.set(person.x,person.y,person.z);
  person.contactShadow.position.y=hit?0.025-hit.altitude:0.025-(person.jumpHeight??0);
  const settle=hit?.landed?Math.min(1,hit.downTime*8):0;
  person.image.position.y=T.MathUtils.lerp(person.height*0.5+bob,0.24,settle);
  person.image.rotation.y=Math.atan2(camera.position.x-person.x,camera.position.z-person.z);
  person.image.rotation.z=hit?hit.roll:(person.poseTilt??0)+(person.combatTilt??0)+
    (person.moving?Math.sin(person.phase)*0.042:0);
}

export function buildPedestrians(scene,playerSpawn) {
  const people=[];
  for(let i=0;i<40;i++) {
    const start=walking.nodes[(i*19+8)%walking.nodes.length];
    const sidewalks=start.links.filter(link=>!link.crossing);
    const link=sidewalks[i%sidewalks.length];
    let distance=range(5,39);
    let t=distance/link.cost;
    const spawnX=T.MathUtils.lerp(start.x,link.to.x,t);
    const spawnZ=T.MathUtils.lerp(start.z,link.to.z,t);
    if(length(spawnX-playerSpawn.x,spawnZ-playerSpawn.z)<1.8) {
      distance+=distance<22?4:-4;
      t=distance/link.cost;
    }
    const height=[2.15,2.05,2.16,2.03][i%4];
    const p=createPerson(scene,npcSprites[i%npcSprites.length],T.MathUtils.lerp(start.x,link.to.x,t),T.MathUtils.lerp(start.z,link.to.z,t),height,i%3===0);
    p.start=start;p.link=link;p.walkSpeed=range(1.18,2.16);p.progress=distance;p.wait=0;p.crossing=false;p.ordinal=i;
    p.fightsBack=retaliates(i);
    people.push(p);
  }
  return people;
}

export function groundHeight(x,z) {
  const onSidewalk=(value)=>value>-124&&value<124&&Math.abs(value-Math.round(value/66)*66)>8.0;
  return onSidewalk(x)&&onSidewalk(z)?0.17:0.036;
}

function retaliates(ordinal) {
  return Math.floor(ordinal/npcSprites.length)%2===0;
}

function closestSidewalk(position) {
  let nearest=Infinity;
  let result=null;
  for(const edge of walking.edges) {
    const {a,b,cost}=edge;
    const link=a.links.find(candidate=>candidate.to===b);
    if(link.crossing) continue;
    const dx=b.x-a.x,dz=b.z-a.z;
    const progress=T.MathUtils.clamp(((position.x-a.x)*dx+(position.z-a.z)*dz)/cost,0,cost);
    const x=a.x+dx*progress/cost,z=a.z+dz*progress/cost;
    const distance=length(position.x-x,position.z-z);
    if(distance>=nearest) continue;
    nearest=distance;
    result={start:a,link,progress,x,z};
  }
  return result;
}

export function ejectCarDriver(scene,car,position,people) {
  const person=createPerson(scene,car.driver.key,position.x,position.z,2.05);
  if(car.driver.dead) {
    person.health=0;
    person.recoverIn=pedestrianRecoveryDelay;
  }
  const {start,link,progress}=closestSidewalk(position);
  Object.assign(person,{start,link,progress});
  person.y=groundHeight(position.x,position.z);
  person.ordinal=people.length;
  person.fightsBack=retaliates(person.ordinal);
  person.walkSpeed=range(1.28,1.72);
  person.wait=0;
  person.crossing=false;
  const side=right(car.yaw);
  launchPedestrian(person,{x:-side.x,z:-side.z},5.3);
  person.knockdown.vy=2.9;
  person.knockdown.spin*=0.73;
  people.push(person);
  setCarDriver(car,null);
  return person;
}

function launchPedestrian(p,motion,speed) {
  const pace=T.MathUtils.clamp(speed*0.78,4,15);
  const side=p.ordinal%2===0?1:-1;
  p.knockdown={
    vx:motion.x*pace+motion.z*side*0.95,
    vz:motion.z*pace-motion.x*side*0.95,
    vy:T.MathUtils.clamp(4.6+speed*0.26,5.5,11.8),
    altitude:0,
    roll:0,
    spin:side*T.MathUtils.clamp(3.7+speed*0.23,4.4,9.6),
    landed:false,
    downTime:0
  };
  p.moving=false;
}

export function damagePedestrian(person,direction,type) {
  if(person.health===0) return false;
  const attack=attackDamage[type];
  person.health=Math.max(0,(person.health??fullHealth)-attack.points);
  person.recoverIn=pedestrianRecoveryDelay;
  if(person.health>0&&person.fightsBack) {
    person.fight={remaining:18,cooldown:0.16,windup:0,stagger:attack.stagger};
    if(attack.stagger>0&&!person.knockdown) return true;
  } else {
    person.fight=null;
    if(person.health>0) person.flee=6;
  }
  if(!person.knockdown) {
    launchPedestrian(person,direction,5);
    person.knockdown.vx=direction.x*attack.push;
    person.knockdown.vz=direction.z*attack.push;
    person.knockdown.vy=attack.lift;
  } else {
    const hit=person.knockdown;
    hit.vx=direction.x*attack.push*0.55;
    hit.vz=direction.z*attack.push*0.55;
    hit.vy=type==='kick'?1.55:type==='shot'?0.85:0.55;
    hit.landed=false;
    hit.downTime=0;
    hit.altitude=0.02;
    hit.spin=(person.ordinal%2===0?1:-1)*(type==='kick'?3.0:1.5);
  }
  return true;
}

function recoverPedestrian(p,cars,people,player) {
  const {start,link}=p;
  const {to,cost}=link;
  const along=((p.x-start.x)*(to.x-start.x)+(p.z-start.z)*(to.z-start.z))/cost;
  const candidates=link.crossing?[0,cost]:[T.MathUtils.clamp(along,0,cost),p.progress,0,cost];
  const positions=candidates.map(progress=>({
    progress,
    x:T.MathUtils.lerp(start.x,to.x,progress/cost),
    z:T.MathUtils.lerp(start.z,to.z,progress/cost)
  })).sort((a,b)=>length(a.x-p.x,a.z-p.z)-length(b.x-p.x,b.z-p.z));
  for(const {x,z,progress} of positions) {
    if(blockedFoot(x,z,cars,people,p)||(!player.car&&length(player.x-x,player.z-z)<0.74)) continue;
    p.x=x;
    p.z=z;
    p.y=groundHeight(x,z);
    p.progress=progress;
    if(progress===cost) {
      p.start=to;
      p.link=to.links.find(next=>!next.crossing);
      p.progress=0;
    }
    p.crossing=false;
    p.wait=0.18;
    p.knockdown=null;
    return true;
  }
  return false;
}

function updateKnockdown(p,dt) {
  const hit=p.knockdown;
  if(hit.landed) {
    hit.downTime+=dt;
    hit.roll=T.MathUtils.lerp(hit.roll,hit.restAngle,Math.min(1,dt*12));
    return;
  }
  const x=p.x+hit.vx*dt,z=p.z+hit.vz*dt;
  if(blockedGround(x,p.z)) hit.vx*=-0.29;
  else p.x=x;
  if(blockedGround(p.x,z)) hit.vz*=-0.29;
  else p.z=z;
  hit.roll+=hit.spin*dt;
  hit.altitude+=hit.vy*dt;
  hit.vy-=17.5*dt;
  if(hit.altitude<=0) {
    hit.altitude=0;
    hit.landed=true;
    hit.restAngle=Math.PI/2+Math.round((hit.roll-Math.PI/2)/Math.PI)*Math.PI;
    hit.vx*=0.22;
    hit.vz*=0.22;
  }
  p.y=groundHeight(p.x,p.z)+hit.altitude;
}

function canReach(from,to,cars) {
  for(const t of [0.32,0.68]) {
    const x=T.MathUtils.lerp(from.x,to.x,t),z=T.MathUtils.lerp(from.z,to.z,t);
    if(blockedFoot(x,z,cars,[],null,true)) return false;
  }
  return true;
}

function moveToward(p,target,cars,player,pace,dt,stop=0) {
  const dx=target.x-p.x,dz=target.z-p.z;
  const distance=length(dx,dz);
  const stride=Math.min(pace*dt,distance-stop);
  if(stride<0.005) return;
  const angle=Math.atan2(dz,dx);
  for(const detour of [0,0.60,-0.60,1.20,-1.20]) {
    const x=p.x+Math.cos(angle+detour)*stride,z=p.z+Math.sin(angle+detour)*stride;
    if(length(player.x-x,player.z-z)<0.67||blockedFoot(x,z,cars,[],null,true)) continue;
    p.x=x;
    p.z=z;
    p.y=groundHeight(x,z);
    p.moving=true;
    return;
  }
}

function damagePlayer(player,from) {
  if(player.health===0||player.hurt>0||player.invulnerable>0) return;
  player.health=Math.max(0,(player.health??fullHealth)-14);
  player.hurt=0.48;
  player.recoverIn=playerRecoveryDelay;
  if(player.health>0) return;
  player.jumpHeight=0;
  player.jumpVelocity=0;
  const dx=player.x-from.x,dz=player.z-from.z;
  const distance=length(dx,dz)||1;
  launchPedestrian(player,{x:dx/distance,z:dz/distance},4);
  player.knockdown.vy=2.35;
}

function fightPlayer(p,player,cars,dt) {
  const fight=p.fight;
  const distance=length(player.x-p.x,player.z-p.z);
  fight.cooldown=Math.max(0,fight.cooldown-dt);
  p.poseTilt=0;
  if(fight.stagger>0) {
    p.poseTilt=-0.27*Math.min(1,fight.stagger/0.18);
    fight.stagger-=dt;
    return;
  }
  if(fight.windup>0) {
    fight.windup-=dt;
    p.poseTilt=0.33*Math.sin((1-Math.max(0,fight.windup)/0.38)*Math.PI);
    if(fight.windup<=0) {
      if(distance<1.47&&canReach(p,player,cars)) damagePlayer(player,p);
      fight.cooldown=0.80;
    }
    return;
  }
  if(distance<1.33&&canReach(p,player,cars)) {
    if(fight.cooldown<=0) fight.windup=0.38;
    return;
  }
  moveToward(p,player,cars,player,3.85,dt,0.86);
  p.diverted=true;
}

export function updatePlayerHealth(player,cars,people,spawn,dt) {
  player.hurt=Math.max(0,(player.hurt??0)-dt);
  player.invulnerable=Math.max(0,(player.invulnerable??0)-dt);
  if(player.health>0) {
    if(player.health<fullHealth) {
      player.recoverIn=Math.max(0,(player.recoverIn??playerRecoveryDelay)-dt);
      if(player.recoverIn===0) player.health=Math.min(fullHealth,player.health+20*dt);
    }
    return false;
  }
  updateKnockdown(player,dt);
  if(player.knockdown.downTime<2.75) return false;
  for(const offset of [0,-2.5,2.5,-5,5,-8,8]) {
    const z=spawn.z+offset;
    if(blockedFoot(spawn.x,z,cars,people)) continue;
    player.x=spawn.x;
    player.z=z;
    player.y=groundHeight(spawn.x,z);
    player.health=fullHealth;
    player.recoverIn=0;
    player.knockdown=null;
    player.invulnerable=2.2;
    return true;
  }
  return false;
}

export function updatePeople(people,cars,player,time,dt,canFight=true) {
  for(const p of people){
    p.moving=false;
    if(p.recoverIn>0) p.recoverIn=Math.max(0,p.recoverIn-dt);
    if(p.health>0&&p.recoverIn===0) {
      p.health=fullHealth;
      p.recoverIn=null;
    }
    if(p.flee>0) p.flee-=dt;
    p.poseTilt=0;
    if(p.fight) {
      p.fight.remaining-=dt;
      if(!canFight||player.car||player.health===0||p.fight.remaining<=0||length(player.x-p.x,player.z-p.z)>35) p.fight=null;
    }
    if(p.knockdown) {
      updateKnockdown(p,dt);
      if(p.health===0&&p.recoverIn===0&&p.knockdown.landed&&recoverPedestrian(p,cars,people,player)) {
        p.health=fullHealth;
        p.recoverIn=null;
        p.fight=null;
        p.flee=0;
        p.diverted=false;
      }
      if(p.knockdown&&p.health!==0&&p.knockdown.landed&&p.knockdown.downTime>(p.fight?0.82:1.55)) {
        if(p.fight&&!blockedFoot(p.x,p.z,cars,people,p)) {
          p.knockdown=null;
          p.diverted=true;
        } else recoverPedestrian(p,cars,people,player);
      }
      continue;
    }
    if(p.fight) {
      fightPlayer(p,player,cars,dt);
      continue;
    }
    if(p.diverted) {
      const sidewalk=closestSidewalk(p);
      if(length(sidewalk.x-p.x,sidewalk.z-p.z)>0.13) {
        moveToward(p,sidewalk,cars,player,2.0,dt);
        p.wait=p.moving?0:(p.wait??0)+dt;
        if(p.wait<1.5) continue;
        recoverPedestrian(p,cars,people,player);
      } else {
        const {start,link,progress}=sidewalk;
        Object.assign(p,{start,link,progress,x:sidewalk.x,z:sidewalk.z,crossing:false,wait:0});
      }
      p.diverted=false;
    }
    if(p.wait>0) {
      p.wait-=dt;
      continue;
    }
    const {to,cost,crossing}=p.link;
    if(crossing&&!p.crossing) {
      const [ix,iz,axis]=crossing;
      const safe=signalState(ix,iz,axis,time)===2 && signalState(ix,iz,axis,time+5.5)===2;
      const clear=!cars.some(c=>Math.abs(c.x-(p.x+to.x)/2)<7&&Math.abs(c.z-(p.z+to.z)/2)<7);
      if(!safe||!clear) {
        p.wait=0.35;
        continue;
      }
      p.crossing=true;
    }
    const speed=crossing?3.9:p.flee>0?3.6:p.walkSpeed;
    const progress=Math.min(cost,p.progress+speed*dt);
    const t=progress/cost;
    const x=T.MathUtils.lerp(p.start.x,to.x,t),z=T.MathUtils.lerp(p.start.z,to.z,t);
    if(blockedFoot(x,z,cars,people,p,true)) continue;
    if(!player.car&&length(player.x-x,player.z-z)<0.66) {
      if(!crossing&&p.progress>1.4) {
        const back=to.links.find(link=>link.to===p.start);
        p.start=to;p.progress=cost-p.progress;p.link=back;p.wait=0.4;
      }
      continue;
    }
    p.x=x;p.z=z;p.y=groundHeight(x,z);p.progress=progress;p.moving=true;
    if(progress<cost) continue;
    const options=to.links.filter(link=>link.to!==p.start);
    const sidewalks=options.filter(link=>!link.crossing);
    const crosses=options.filter(link=>link.crossing);
    const choices=crosses.length&&range(0,1)<0.17?crosses:sidewalks;
    p.link=choices.length?choices[Math.floor(range(0,choices.length))]:options[0];
    p.start=to;p.progress=0;p.crossing=false;p.wait=range(0.02,0.62);
  }
}
