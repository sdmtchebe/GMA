import * as T from 'three';
import {forward,right,damagePedestrian} from './actors.js';
import {mesh,solids} from './world.js';
import {createBloodEffect,burstBlood,updateBlood} from './blood.js';
import {traceVehicle,damageVehicleWithShot} from './vehicle-damage.js';
import {createCombatEffects,meleeEffects,shotEffects,updateCombatEffects} from './combat-effects.js';

const capacity=8;
const reloadLength=1.22;
const attacks={
  punch:{duration:0.36,contact:0.13,range:1.72,cone:0.65},
  kick:{duration:0.56,contact:0.23,range:2.50,cone:0.45},
  shot:{duration:0.27,contact:0}
};
const timeFraction=(value,limit)=>Math.min(1,value/limit);
const aimRay=new T.Ray();
const localRay=new T.Ray();
const box=new T.Box3();
const intersection=new T.Vector3();
const cameraDirection=new T.Vector3();
const target=new T.Vector3();
const muzzlePosition=new T.Vector3();
const unitY=new T.Vector3(0,1,0);
const shoulderPoint=new T.Vector3();
const elbowPoint=new T.Vector3();
const handPoint=new T.Vector3();
const limbDirection=new T.Vector3();
const armGeometry=new T.CylinderGeometry(0.5,0.5,1,7);
const handGeometry=new T.SphereGeometry(0.5,8,6);
const jointStart=new T.Vector3();
const jointMiddle=new T.Vector3();
const jointEnd=new T.Vector3();
const contactPoint=new T.Vector3();

function makeGun(scene) {
  const gun=new T.Group();
  gun.rotation.order='YXZ';
  scene.add(gun);
  mesh(gun,'#29383e',0,0, -0.095,0.096,0.115,0.39);
  const slide=mesh(gun,'#6c858b',0,0.066,-0.11,0.084,0.075,0.42);
  mesh(gun,'#283d42',0,0.071,-0.32,0.059,0.060,0.032);
  mesh(gun,'#23383e',0,-0.093,0.041,0.082,0.19,0.105);
  const magazine=mesh(gun,'#51676c',0,-0.166,0.044,0.067,0.081,0.088);
  const flash=new T.Mesh(new T.IcosahedronGeometry(0.14,0),
    new T.MeshBasicMaterial({color:'#ffd997',toneMapped:false}));
  flash.position.set(0,0.071,-0.39);
  flash.visible=false;
  gun.add(flash);
  const muzzle=new T.Object3D();
  muzzle.position.set(0,0.071,-0.39);
  gun.add(muzzle);
  const hand=mesh(gun,'#aa8068',0.018,-0.09,0.071,0.14,0.15,0.13,handGeometry);
  const gunArm=new T.Group();
  const sleeve=mesh(gunArm,'#23282c',0,0,0,1,1,1,armGeometry);
  const forearm=mesh(gunArm,'#a87d67',0,0,0,1,1,1,armGeometry);
  gunArm.visible=false;
  scene.add(gunArm);
  gun.visible=false;
  return {gun,slide,magazine,flash,muzzle,hand,gunArm,sleeve,forearm};
}

export function createCombat(scene) {
  const weapon=makeGun(scene);
  const strike=new T.Group();
  const arm=mesh(strike,'#a67c61',0,0,0,0.15,0.15,0.58);
  const shoe=mesh(strike,'#34363b',0,0,0,0.20,0.18,0.38);
  strike.visible=false;
  scene.add(strike);
  const path=new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]);
  const tracer=new T.Line(path,new T.LineBasicMaterial({color:'#ffe0a0',transparent:true,depthWrite:false,toneMapped:false}));
  tracer.frustumCulled=false;
  tracer.visible=false;
  scene.add(tracer);
  const impact=new T.Mesh(new T.IcosahedronGeometry(0.115,0),new T.MeshBasicMaterial({
    color:'#ffd997',transparent:true,depthWrite:false,toneMapped:false
  }));
  impact.visible=false;
  scene.add(impact);
  return {
    ...weapon,strike,arm,shoe,tracer,impact,blood:createBloodEffect(scene),
    scene,enhanced:false,effects:null,limbs:null,
    equipped:false, ammo:capacity, attack:null,reload:null,
    shotFlash:0,lastImpact:0,hitMarker:0
  };
}

export function setCombatGraphics(state,next) {
  state.enhanced=next;
  if(next&&!state.effects) {
    state.effects=createCombatEffects(state.scene);
    const rig=new T.Group();
    const upper=mesh(rig,'#2d3034',0,0,0,1,1,1,armGeometry);
    const lower=mesh(rig,'#af866d',0,0,0,1,1,1,armGeometry);
    const fist=mesh(rig,'#b48a70',0,0,0,0.17,0.145,0.18,handGeometry);
    const arc=new T.Mesh(new T.RingGeometry(0.76,0.88,19,1,Math.PI*0.72,Math.PI*0.58),
      new T.MeshBasicMaterial({color:'#f5ddad',transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false}));
    arc.rotation.x=-Math.PI/2;
    rig.add(arc);
    state.strike.add(rig);
    state.limbs={rig,upper,lower,fist,arc};
  }
  if(state.effects) state.effects.group.visible=next;
  if(state.limbs) state.limbs.rig.visible=next;
}

export function toggleCombat(state) {
  state.equipped=!state.equipped;
  state.attack=null;
}

export function startAttack(state,button,yaw) {
  if(state.attack||state.reload!==null&&state.equipped) return false;
  if(state.equipped&&(button!==0||state.ammo<=0)) return false;
  if(button!==0&&button!==2) return false;
  const type=state.equipped?'shot':button===0?'punch':'kick';
  state.attack={type,yaw,age:0,contact:false};
  return true;
}

function intersect(ray,x,y,z,hx,top,hz) {
  box.min.set(x-hx,y,z-hz);
  box.max.set(x+hx,top,z+hz);
  const hit=ray.intersectBox(box,intersection);
  return hit?ray.origin.distanceTo(hit):Infinity;
}

function trace(origin,direction,maxDistance,cars,people,minDistance=0.004,detailed=false) {
  aimRay.set(origin,direction);
  let distance=maxDistance,person=null,vehicle=null;
  const accept=value=>value>=minDistance&&value<distance;
  for(const object of solids) {
    if(object.disabled) continue;
    const value=intersect(aimRay,object.x,object.bottom??0,object.z,object.hx,object.height,object.hz);
    if(accept(value)) distance=value;
  }
  for(const car of cars) {
    const r=right(car.yaw),f=forward(car.yaw);
    const dx=origin.x-car.x,dz=origin.z-car.z;
    localRay.origin.set(dx*r.x+dz*r.z,origin.y,-dx*f.x-dz*f.z);
    localRay.direction.set(direction.x*r.x+direction.z*r.z,direction.y,-direction.x*f.x-direction.z*f.z);
    const doorOpen=detailed&&Math.abs(car.cabin.door.rotation.y)>0.10;
    const width=car.model.w*(doorOpen?1.26:0.57);
    const value=intersect(localRay,0,detailed?0:0.09,0,width,car.model.h+(detailed?0.49:0),car.model.l*0.53);
    if(!detailed) {
      if(accept(value)) distance=value;
      continue;
    }
    if(value===Infinity||value>distance) continue;
    const body=traceVehicle(car,origin,direction,minDistance,distance);
    if(body&&accept(body.distance)) {
      distance=body.distance;
      vehicle=body;
    }
  }
  if(direction.y<0) {
    const ground=(0.045-origin.y)/direction.y;
    if(accept(ground)) {
      distance=ground;
      vehicle=null;
    }
  }
  for(const npc of people) {
    if(npc.health===0) continue;
    const down=npc.knockdown?.landed;
    const radius=down?0.63:0.41;
    const top=npc.y+(down?0.52:npc.height);
    const value=intersect(aimRay,npc.x,npc.y+0.10,npc.z,radius,top,radius);
    if(!accept(value)) continue;
    distance=value;
    person=npc;
    vehicle=null;
  }
  return {distance,person,vehicle,hit:distance<maxDistance};
}

function melee(state,player,people,cars,attack) {
  const rule=attacks[attack.type];
  const facing=forward(attack.yaw);
  const from=new T.Vector3(player.x,player.y+1.12,player.z);
  let distance=rule.range, hit=null;
  for(const npc of people) {
    if(npc.health===0||npc.knockdown?.altitude>0.76) continue;
    const dx=npc.x-player.x,dz=npc.z-player.z;
    const range=Math.hypot(dx,dz);
    if(range<0.05||range>distance||(dx*facing.x+dz*facing.z)/range<rule.cone) continue;
    if(attack.type==='punch'&&npc.knockdown?.landed&&range>1.04) continue;
    from.y=player.y+(npc.knockdown?.landed?0.47:1.12);
    const direction=new T.Vector3(dx,0,dz).normalize();
    if(trace(from,direction,Math.max(0.01,range-0.34),cars,[]).hit) continue;
    distance=range;
    hit=npc;
  }
  if(!hit) return;
  damagePedestrian(hit,{x:(hit.x-player.x)/distance,z:(hit.z-player.z)/distance},attack.type);
  if(state.enhanced) {
    const height=hit.knockdown?.landed?0.36:attack.type==='kick'?0.86:1.31;
    meleeEffects(state.effects,contactPoint.set(hit.x,hit.y+height,hit.z),attack.type==='kick');
  }
}

function shoot(state,player,camera,cars,people) {
  const eye=camera.position;
  camera.getWorldDirection(cameraDirection);
  const facing=forward(state.attack.yaw);
  state.muzzle.getWorldPosition(muzzlePosition);
  const start=cameraDirection.dot(target.set(player.x-eye.x,player.y+1.4-eye.y,player.z-eye.z));
  const aim=trace(eye,cameraDirection,61,cars,people,Math.max(0.004,start+0.1),true);
  target.copy(eye).addScaledVector(cameraDirection,aim.distance).sub(muzzlePosition);
  if(target.x*facing.x+target.z*facing.z<0.15) target.copy(cameraDirection).multiplyScalar(50);
  const range=Math.min(52,target.length()+0.08);
  target.normalize();
  const hit=trace(muzzlePosition,target,range,cars,people,0.004,true);
  const end=muzzlePosition.clone().addScaledVector(target,hit.distance);
  const line=state.tracer.geometry.getAttribute('position');
  line.setXYZ(0,muzzlePosition.x,muzzlePosition.y,muzzlePosition.z);
  line.setXYZ(1,end.x,end.y,end.z);
  line.needsUpdate=true;
  state.shotFlash=0.092;
  state.lastImpact=hit.hit&&!hit.person?0.18:0;
  state.impact.position.copy(end);
  state.impact.material.color.set(hit.vehicle?.kind==='glass'?'#bbeaf6':'#ffd997');
  if(state.enhanced) shotEffects(state.effects,muzzlePosition,end,target,
    hit.vehicle?.kind??(hit.person?'person':hit.hit?'world':'none'));
  if(hit.vehicle) {
    damageVehicleWithShot(hit.vehicle,target);
    state.hitMarker=0.21;
    if(hit.vehicle.kind==='driver') {
      burstBlood(state.blood,end,target);
      state.lastImpact=0;
    }
  }
  if(hit.person) {
    const horizontal=Math.hypot(target.x,target.z)||1;
    damagePedestrian(hit.person,{x:target.x/horizontal,z:target.z/horizontal},'shot');
    burstBlood(state.blood,end,target);
    state.hitMarker=0.22;
  }
  state.ammo--;
}

function poseStrike(state,player) {
  const {attack,strike,arm,shoe}=state;
  strike.visible=Boolean(attack&&attack.type!=='shot');
  player.combatTilt=0;
  if(!strike.visible) return;
  const kick=attack.type==='kick';
  const progress=timeFraction(attack.age,attacks[attack.type].duration);
  const extend=Math.sin(progress*Math.PI);
  strike.position.set(player.x,player.y,player.z);
  strike.rotation.y=-attack.yaw;
  arm.visible=!kick&&!state.enhanced;
  shoe.visible=kick;
  if(kick) {
    shoe.position.set(0.19,0.28+extend*0.51,-0.13-extend*0.80);
    shoe.rotation.x=extend*0.65;
    shoe.scale.z=0.38+extend*0.47;
  } else {
    arm.position.set(0.25,1.32+extend*0.07,-0.06-extend*0.31);
    arm.rotation.x=-0.20*extend;
    arm.scale.z=0.24+extend*0.62;
  }
  if(state.enhanced) {
    const {upper,lower,fist,arc}=state.limbs;
    if(kick) {
      jointStart.set(0.21,0.99,0.05);
      jointMiddle.set(0.22,0.62+extend*0.29,-0.14-extend*0.33);
      jointEnd.set(0.19,0.38+extend*0.48,shoe.position.z+0.07);
    } else {
      jointStart.set(0.24,1.46,0.035);
      jointMiddle.set(0.31,1.20+extend*0.15,-0.04-extend*0.32);
      jointEnd.set(0.25,1.32+extend*0.08,-0.10-extend*0.83);
    }
    drawArmSegment(upper,jointStart,jointMiddle,kick?0.21:0.15);
    drawArmSegment(lower,jointMiddle,jointEnd,kick?0.135:0.117);
    fist.position.copy(jointEnd);
    fist.visible=!kick;
    arc.position.y=kick?0.74:1.37;
    arc.scale.setScalar((kick?1.24:0.89)*(0.77+0.23*extend));
    arc.rotation.z=-0.38+progress*0.68;
    arc.material.opacity=extend*extend*(kick?0.25:0.17);
  }
  player.combatTilt=(kick?0.31:0.19)*extend;
}

function drawArmSegment(segment,start,end,width) {
  limbDirection.subVectors(end,start);
  const distance=limbDirection.length();
  segment.position.copy(start).lerp(end,0.5);
  segment.quaternion.setFromUnitVectors(unitY,limbDirection.normalize());
  segment.scale.set(width,distance+0.025,width);
}

function poseGun(state,player,yaw,pitch) {
  const {gun,magazine}=state;
  const facing=forward(yaw),side=right(yaw);
  const recoil=state.attack?.type==='shot'?Math.max(0,1-state.attack.age*7):0;
  const loading=state.reload===null?0:Math.min(1,state.reload/reloadLength);
  const lift=state.reload===null?0:Math.sin(Math.PI*loading);
  const floatMag=state.reload===null?0:Math.max(0,Math.sin(Math.PI*(loading-0.075)/0.85));
  gun.position.set(
    player.x+side.x*(0.37-lift*0.09)+facing.x*(0.31-recoil*0.075),
    player.y+1.43-lift*0.33,
    player.z+side.z*(0.37-lift*0.09)+facing.z*(0.31-recoil*0.075)
  );
  gun.rotation.set(pitch+recoil*0.15-lift*0.76,-yaw,lift*0.39);
  magazine.position.set(floatMag*0.075,-0.166-floatMag*0.22,0.044+floatMag*0.05);
  magazine.rotation.z=-floatMag*0.32;
  state.slide.position.z=-0.11+(state.enhanced?recoil*0.096:0);
  shoulderPoint.set(player.x+side.x*0.245,player.y+1.45,player.z+side.z*0.245);
  elbowPoint.set(player.x+side.x*0.36+facing.x*0.11,player.y+1.23-lift*0.13,
    player.z+side.z*0.36+facing.z*0.11);
  state.hand.getWorldPosition(handPoint);
  drawArmSegment(state.sleeve,shoulderPoint,elbowPoint,0.138);
  drawArmSegment(state.forearm,elbowPoint,handPoint,0.10);
  player.combatTilt=-lift*0.18;
  state.flash.visible=state.shotFlash>0.030;
}

export function combatAimPitch(pitch) {
  return T.MathUtils.clamp(0.18-pitch,-0.79,0.61);
}

export function updateCombat(state,player,camera,cars,people,yaw,pitch,enabled,dt) {
  state.shotFlash=Math.max(0,state.shotFlash-dt);
  state.lastImpact=Math.max(0,state.lastImpact-dt);
  state.hitMarker=Math.max(0,state.hitMarker-dt);
  if(!enabled) state.attack=null;
  if(state.reload!==null) {
    state.reload+=dt;
    if(state.reload>=reloadLength) {
      state.ammo=capacity;
      state.reload=null;
    }
  }
  const attack=state.attack;
  if(attack) {
    attack.age+=dt;
    if(!attack.contact&&attack.age>=attacks[attack.type].contact) {
      if(attack.type==='shot') {
        poseGun(state,player,yaw,combatAimPitch(pitch));
        shoot(state,player,camera,cars,people);
      } else melee(state,player,people,cars,attack);
      attack.contact=true;
    }
    if(attack.age>=attacks[attack.type].duration) state.attack=null;
  }
  if(state.ammo===0&&!state.attack&&state.reload===null) state.reload=0;
  state.gun.visible=enabled&&state.equipped;
  state.gunArm.visible=state.gun.visible;
  poseStrike(state,player);
  if(state.gun.visible) poseGun(state,player,yaw,combatAimPitch(pitch));
  state.tracer.visible=state.shotFlash>0&&!state.enhanced;
  state.tracer.material.opacity=timeFraction(state.shotFlash,0.06)*0.84;
  state.impact.visible=state.lastImpact>0;
  state.impact.material.opacity=timeFraction(state.lastImpact,0.14);
  if(state.impact.visible) state.impact.scale.setScalar(0.7+(0.18-state.lastImpact)*4);
  updateBlood(state.blood,dt);
  if(state.effects) updateCombatEffects(state.effects,dt);
}

export function updateCombatHud(state,hud,enabled) {
  hud.panel.hidden=!enabled;
  hud.reticle.hidden=!enabled||!state.equipped;
  hud.reticle.classList.toggle('hit',state.hitMarker>0);
  const mode=state.equipped?'Pistol':'Hands';
  const details=state.equipped?(state.reload!==null?'Reloading…':'LMB Fire · '+state.ammo+' / '+capacity):'LMB Punch · RMB Kick';
  if(hud.mode.textContent!==mode) hud.mode.textContent=mode;
  if(hud.detail.textContent!==details) hud.detail.textContent=details;
}
