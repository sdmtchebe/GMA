import * as T from 'three';
import {mesh} from './world.js';
import {recordVehicleRepair} from './vehicle-registry.js';

const clamp=T.MathUtils.clamp;
const repairDelay=18;
const bodyGeometry=new T.BoxGeometry(1,1,1,5,3,5);
const smallDisc=new T.CircleGeometry(0.047,9);
const holeRim=new T.RingGeometry(0.046,0.064,9);
const holeMaterial=new T.MeshBasicMaterial({color:'#111c22',side:T.DoubleSide});
const rimMaterial=new T.MeshBasicMaterial({color:'#b7c9c3',side:T.DoubleSide});
const tornRubber=new T.MeshLambertMaterial({color:'#172126'});
const chippedGlass=new T.MeshBasicMaterial({
  color:'#96d0e1',opacity:0.55,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true
});
const brokenLamp=new T.MeshLambertMaterial({color:'#303b3c'});
const crackMaterial=new T.LineBasicMaterial({color:'#d9f4f5',transparent:true,opacity:0.82,depthWrite:false});
const raycaster=new T.Raycaster();
const worldPoint=new T.Vector3();
const worldNormal=new T.Vector3();
const localNormal=new T.Vector3();
const inverseRotation=new T.Quaternion();
const normalMatrix=new T.Matrix3();
const facingAxis=new T.Vector3(0,0,1);
const bodyProfiles={
  porsche:{front:[0.23,0.096,0.11],rear:[0.17,0.063,0.10]},
  audi:{front:[0.18,0.071,0.027],rear:[0.14,0.043,0.040]},
  bmw:{front:[0.13,0.055,0.036],rear:[0.10,0.045,0.045]},
  sedan:{front:[0.083,0.034,0.028],rear:[0.075,0.026,0.032]},
  hatch:{front:[0.11,0.034,0.051],rear:[0.038,0.017,0.022]}
};

function preparePanel(panel,profile,front,isHood=false) {
  panel.geometry=bodyGeometry.clone();
  const position=panel.geometry.getAttribute('position');
  if(profile) {
    const [taper,slope,rounded]=profile;
    for(let i=0;i<position.count;i++) {
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
      const towardEnd=front?0.5-z:0.5+z;
      const outer=towardEnd*towardEnd;
      const fall=slope*outer*(isHood?1:(y+0.5)**1.45)/panel.scale.y;
      position.setXYZ(i,x*(1-taper*outer),y-fall,z+(front?1:-1)*rounded*outer*(Math.abs(x)*2)**2);
    }
    panel.geometry.computeVertexNormals();
  }
  panel.userData.originalPositions=position.clone();
}

export function initializeVehicleDamage(car) {
  const {cabin,group,wheels}=car;
  for(const [name,pane] of Object.entries(cabin.windows)) {
    pane.userData.damagePart={kind:'glass',name};
  }
  for(const wheel of wheels) {
    wheel.originalTire={height:wheel.position.y,radius:wheel.tire.scale.y,material:wheel.tire.material};
    for(const part of wheel.children) part.userData.damagePart={kind:'wheel',wheel};
  }
  const profile=bodyProfiles[car.model.layout];
  preparePanel(cabin.nose,profile?.front,true);
  preparePanel(cabin.hoodSheet,profile?.front,true,true);
  preparePanel(cabin.tail,profile?.rear,false);
  preparePanel(cabin.leftPanel);
  preparePanel(cabin.rightPanel);
  const targets=[];
  group.traverse(object=>{
    if(!object.isMesh||!object.visible||(object.material.transparent&&!object.userData.damagePart)) return;
    targets.push(object);
  });
  car.damage={
    targets,marks:[],zones:{front:0,rear:0,left:0,right:0},flats:0,pull:0,tireAge:0,
    uncontrolled:null,repairIn:null,waitingTraffic:null,trafficRetry:0
  };
}

export function queueVehicleRepair(car) {
  car.damage.repairIn=repairDelay;
}

function shardGeometry(pane) {
  const position=pane.geometry.getAttribute('position');
  const points=Array.from({length:4},(_,i)=>new T.Vector3().fromBufferAttribute(position,i));
  const middle=points.reduce((center,p)=>center.add(p),new T.Vector3()).multiplyScalar(0.25);
  const vertices=[];
  for(let edge=0;edge<4;edge++){
    const a=points[edge],b=points[(edge+1)%4];
    for(let i=0;i<5;i++) {
      const from=a.clone().lerp(b,i/5);
      const to=a.clone().lerp(b,(i+1)/5);
      const tip=from.clone().lerp(to,0.33+(i%3)*0.16).lerp(middle,0.06+(i*7+edge)%6*0.039);
      vertices.push(...from.toArray(),...to.toArray(),...tip.toArray());
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  return geometry;
}

export function shatterWindow(car,name) {
  const pane=car.cabin.windows[name];
  if(!pane?.visible) return false;
  if(pane.userData.cracks) {
    pane.userData.cracks.removeFromParent();
    pane.userData.cracks.geometry.dispose();
    delete pane.userData.cracks;
  }
  const shards=new T.Mesh(shardGeometry(pane),chippedGlass);
  pane.parent.add(shards);
  pane.visible=false;
  pane.userData.shards=shards;
  return true;
}

function crackWindow(car,name) {
  const pane=car.cabin.windows[name];
  if(!pane.visible||pane.userData.cracks) return;
  const position=pane.geometry.getAttribute('position');
  const corners=Array.from({length:4},(_,i)=>new T.Vector3().fromBufferAttribute(position,i));
  const center=corners.reduce((sum,p)=>sum.add(p),new T.Vector3()).multiplyScalar(0.25);
  const normal=new T.Vector3().subVectors(corners[1],corners[0]).cross(new T.Vector3().subVectors(corners[3],corners[0])).normalize().multiplyScalar(0.004);
  const vertices=[];
  for(let i=0;i<14;i++) {
    const a=corners[i%4],b=corners[(i+1)%4];
    const rim=a.clone().lerp(b,(i*0.371)%1);
    const mid=center.clone().lerp(rim,0.42+(i%3)*0.06);
    vertices.push(...center.clone().add(normal).toArray(),...mid.clone().add(normal).toArray(),
      ...mid.clone().add(normal).toArray(),...rim.clone().add(normal).toArray());
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  const cracks=new T.LineSegments(geometry,crackMaterial);
  pane.parent.add(cracks);
  pane.userData.cracks=cracks;
}

function breakHeadlight(car,side) {
  for(const lamp of car.headlights) {
    if(side&&lamp.side!==side) continue;
    lamp.broken=true;
    lamp.mesh.material=brokenLamp;
    lamp.mesh.scale.y*=0.65;
  }
}

function driverPixel(car,hit) {
  if(!car.driver.alphaMask||!hit.uv) return true;
  const {size,data}=car.driver.alphaMask;
  const index=(coordinate)=>clamp(Math.floor(coordinate*size),0,size-1);
  return data[(index(1-hit.uv.y)*size+index(hit.uv.x))*4+3]>=75;
}

export function traceVehicle(car,origin,direction,minDistance,maxDistance) {
  car.group.updateWorldMatrix(true,true);
  raycaster.set(origin,direction);
  raycaster.near=minDistance;
  raycaster.far=maxDistance;
  const targets=car.damage.targets.filter(part=>part.visible);
  const driver=car.driver;
  if(driver&&!driver.dead&&driver.image.visible) targets.push(driver.image);
  const collisions=raycaster.intersectObjects(targets,false);
  for(const hit of collisions) {
    if(driver&&hit.object===driver.image) {
      if(driverPixel(car,hit)) return {...hit,kind:'driver',car};
    } else {
      const part=hit.object.userData.damagePart;
      return {...hit,...part,kind:part?.kind??'body',car};
    }
  }
  return null;
}

function updateMark(car,entry) {
  const {mark,surface,point,normal}=entry;
  worldPoint.copy(point);
  surface.localToWorld(worldPoint);
  normalMatrix.getNormalMatrix(surface.matrixWorld);
  worldNormal.copy(normal).applyNormalMatrix(normalMatrix);
  car.group.getWorldQuaternion(inverseRotation).invert();
  localNormal.copy(worldNormal).applyQuaternion(inverseRotation);
  worldPoint.addScaledVector(worldNormal,0.017);
  mark.position.copy(car.group.worldToLocal(worldPoint));
  mark.quaternion.setFromUnitVectors(facingAxis,localNormal);
}

export function refreshVehicleMarks(car) {
  if(!car.damage.marks.length) return;
  car.group.updateWorldMatrix(true,true);
  for(const mark of car.damage.marks) updateMark(car,mark);
}

function addMark(hit,mark) {
  const {car,object}=hit;
  const entry={
    mark,
    surface:object,
    point:object.worldToLocal(hit.point.clone()),
    normal:hit.face.normal.clone()
  };
  car.group.add(mark);
  car.damage.marks.push(entry);
  if(car.damage.marks.length>24) car.group.remove(car.damage.marks.shift().mark);
  updateMark(car,entry);
}

function addBulletHole(hit) {
  const mark=new T.Group();
  mark.add(new T.Mesh(smallDisc,holeMaterial));
  mark.add(new T.Mesh(holeRim,rimMaterial));
  addMark(hit,mark);
}

function deflateWheel(car,wheel) {
  if(wheel.flat) return;
  wheel.flat=true;
  wheel.position.y-=wheel.tire.scale.y*0.22;
  wheel.tire.scale.y*=0.75;
  wheel.tire.scale.z*=0.75;
  wheel.tire.material=tornRubber;
  car.damage.flats++;
  car.damage.pull+=wheel.position.x<0?-1:1;
}

function loseDriver(car,shot) {
  if(!car.driver||car.driver.dead) return;
  car.driver.dead=true;
  if(car.ai) car.damage.waitingTraffic=car.ai;
  car.ai=null;
  if(Math.abs(car.speed)<0.45) return;
  const side=shot.x*Math.cos(car.yaw)+shot.z*Math.sin(car.yaw)<0?-1:1;
  car.damage.uncontrolled={age:0,side};
  car.spin+=side*0.83;
  car.pushed=true;
}

export function damageVehicleWithShot(hit,direction) {
  queueVehicleRepair(hit.car);
  if(hit.kind==='glass') shatterWindow(hit.car,hit.name);
  else if(hit.kind==='wheel') deflateWheel(hit.car,hit.wheel);
  else if(hit.kind==='driver') loseDriver(hit.car,direction);
  else addBulletHole(hit);
}

function buckle(panel,zone,severity,side) {
  const base=panel.userData.originalPositions;
  const position=panel.geometry.getAttribute('position');
  for(let i=0;i<position.count;i++) {
    const x=base.getX(i),y=base.getY(i),z=base.getZ(i);
    const front=zone==='front';
    const end=front||zone==='rear';
    const angle=end?(front?0.5-z:0.5+z):0.5+side*x;
    const strength=severity*angle*angle;
    const fold=Math.sin((end?x:z)*9.1+side*1.2)*strength;
    position.setXYZ(i,
      x+(end?-x*strength*0.16:-side*strength*0.29),
      y+fold*(end?0.24:0.15),
      z+(end?(front?1:-1)*strength*(0.2+Math.abs(x)*0.22):fold*0.10)
    );
  }
  position.needsUpdate=true;
  panel.geometry.computeVertexNormals();
  panel.geometry.computeBoundingSphere();
  panel.geometry.computeBoundingBox();
}

function scrape(car,zone,side) {
  const {w,h,l}=car.model;
  const end=zone==='front'||zone==='rear';
  const front=zone==='front';
  const x=end?side*w*0.23:side*(w/2+0.62);
  const z=end?(front?-1:1)*(l/2+0.62):l*0.15;
  const origin=car.group.localToWorld(new T.Vector3(x,h*0.43,z));
  const dir=new T.Vector3(end?0:-side,0,end?(front?1:-1):0);
  dir.transformDirection(car.group.matrixWorld);
  const hit=traceVehicle(car,origin,dir,0.01,1.8);
  if(hit?.kind!=='body') return;
  const mark=new T.Group();
  for(let i=0;i<3;i++) {
    const line=mesh(mark,i%2?'#d2b79b':'#544849',0.015*i,i*0.056,0,0.28+i*0.068,0.017,0.011);
    line.rotation.z=0.13+i*0.04;
  }
  addMark(hit,mark);
}

export function damageVehicleInCrash(car,impact,normal) {
  if(impact<4.5) return;
  queueVehicleRepair(car);
  const fore=normal.x*Math.sin(car.yaw)-normal.z*Math.cos(car.yaw);
  const lateral=normal.x*Math.cos(car.yaw)+normal.z*Math.sin(car.yaw);
  const side=lateral<0?-1:1;
  const zone=Math.abs(fore)>=0.64?(fore>0?'front':'rear'):(side<0?'left':'right');
  const prior=car.damage.zones[zone];
  const severity=clamp(prior+(impact-3)*0.074,0,1.28);
  if(severity===prior) return;
  car.damage.zones[zone]=severity;
  const {cabin}=car;
  if(zone==='front') {
    buckle(cabin.nose,zone,severity,side);
    buckle(cabin.hoodSheet,zone,severity,side);
    cabin.hood.rotation.x=clamp((severity-0.20)*0.55,0,0.57);
    cabin.hood.rotation.z=(side*0.092)*severity;
    if(severity>=0.36) breakHeadlight(car,severity>0.75?0:side);
    if(severity>=0.80) shatterWindow(car,'windshield');
    else if(severity>=0.43) crackWindow(car,'windshield');
  } else if(zone==='rear') {
    buckle(cabin.tail,zone,severity,side);
    if(severity>=0.88) shatterWindow(car,'rear');
  } else {
    buckle(zone==='left'?cabin.leftPanel:cabin.rightPanel,zone,severity,side);
    if(severity>=0.83) {
      shatterWindow(car,zone);
      if(zone==='left'&&severity>1.1) shatterWindow(car,'leftRear');
    }
  }
  if(prior===0||prior<0.67&&severity>=0.67) scrape(car,zone,side);
  refreshVehicleMarks(car);
}

export function updateVehicleRepair(car,dt) {
  const {damage,cabin}=car;
  if(damage.repairIn===null) return;
  damage.repairIn=Math.max(0,damage.repairIn-dt);
  if(damage.repairIn>0||car.reserved) return;
  damage.repairIn=null;
  if(damage.flats||damage.marks.length||Object.values(damage.zones).some(Boolean)||
     Object.values(cabin.windows).some(pane=>!pane.visible)) recordVehicleRepair(car.registration);
  for(const panel of [cabin.nose,cabin.hoodSheet,cabin.tail,cabin.leftPanel,cabin.rightPanel]) {
    const attribute=panel.geometry.getAttribute('position');
    attribute.copy(panel.userData.originalPositions);
    attribute.needsUpdate=true;
    panel.geometry.computeVertexNormals();
    panel.geometry.computeBoundingSphere();
    panel.geometry.computeBoundingBox();
  }
  cabin.hood.rotation.set(0,0,0);
  for(const pane of Object.values(cabin.windows)) {
    if(pane.userData.cracks) {
      pane.userData.cracks.removeFromParent();
      pane.userData.cracks.geometry.dispose();
      delete pane.userData.cracks;
    }
    const shards=pane.userData.shards;
    if(shards) {
      shards.removeFromParent();
      shards.geometry.dispose();
      delete pane.userData.shards;
    }
    pane.visible=true;
  }
  for(const entry of damage.marks) entry.mark.removeFromParent();
  damage.marks.length=0;
  for(const zone of Object.keys(damage.zones)) damage.zones[zone]=0;
  for(const wheel of car.wheels) {
    if(!wheel.flat) continue;
    const {height,radius,material}=wheel.originalTire;
    wheel.position.y=height;
    wheel.tire.scale.y=radius;
    wheel.tire.scale.z=radius;
    wheel.tire.material=material;
    wheel.flat=false;
  }
  damage.flats=0;
  for(const lamp of car.headlights) if(lamp.broken) {
    lamp.mesh.material=lamp.material;
    lamp.mesh.scale.y/=0.65;
    lamp.broken=false;
  }
  damage.pull=0;
  damage.tireAge=0;
}

export function tireSteer(car,time) {
  const {flats,pull}=car.damage;
  if(!flats) return 0;
  return clamp(pull*0.19,-0.42,0.42)+Math.sin(time*5.4+car.model.w)*Math.min(0.54,0.30+flats*0.075);
}
