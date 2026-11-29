import {
  blockedFoot, ejectCarDriver, forward, groundHeight, right, setCarDriver
} from './actors.js';
import {length} from './navigation.js';
import {shatterWindow,queueVehicleRepair} from './vehicle-damage.js';
import * as T from 'three';

const openingEnd=0.48;
const pullEnd=0.96;
const entryEnd=1.45;
const ignitionEnd=2.65;
const closingEnd=3.13;
const doorAngle=-1.20;
const smooth=value=>{
  const t=Math.min(1,Math.max(0,value));
  return t*t*(3-2*t);
};
const distance=(a,b)=>length(a.x-b.x,a.z-b.z);

function carPoint(car,side,back) {
  const r=right(car.yaw),f=forward(car.yaw);
  return {x:car.x+r.x*side-f.x*back,z:car.z+r.z*side-f.z*back};
}

function safePath(player,car,position,cars,people) {
  const side=car.model.w*0.5+0.96;
  const r=right(car.yaw);
  const playerSide=(player.x-car.x)*r.x+(player.z-car.z)*r.z>0?1:-1;
  const end=car.model.l*0.5+0.82;
  const paths=[[position]];
  for(const sign of [-1,1]) {
    paths.push([carPoint(car,playerSide*side,sign*end),carPoint(car,-side,sign*end),position]);
  }
  let best=null,bestDistance=Infinity;
  for(const path of paths) {
    let from=player,total=0,clear=true;
    for(const to of path) {
      const segment=distance(from,to);
      const steps=Math.max(1,Math.ceil(segment/0.24));
      for(let i=1;i<=steps;i++) {
        const x=from.x+(to.x-from.x)*i/steps,z=from.z+(to.z-from.z)*i/steps;
        if(blockedFoot(x,z,cars,people,null,true)) {
          clear=false;
          break;
        }
      }
      if(!clear) break;
      total+=segment;
      from=to;
    }
    if(clear&&total<bestDistance) {
      best=path;
      bestDistance=total;
    }
  }
  return best;
}

export function beginTakeover(player,car,cars,people) {
  if(car.reserved) return null;
  const {doorFront,doorRear,seatZ}=car.cabin;
  const out=car.model.w*0.50;
  const stance=carPoint(car,-out-1.12,seatZ+0.39);
  const pullFrom=carPoint(car,-out-0.53,seatZ+0.14);
  const otherCars=cars.filter(other=>other!==car);
  for(const angle of [0.40,0.80,1.20]) {
    const edge=(doorRear-doorFront)*0.91;
    const point=carPoint(car,-out-Math.sin(angle)*edge,doorFront+Math.cos(angle)*edge);
    if(blockedFoot(point.x,point.z,otherCars,people,null,true)) return null;
  }
  if(blockedFoot(pullFrom.x,pullFrom.z,cars,people,null,true)) return null;
  const path=safePath(player,car,stance,cars,people);
  if(!path) return null;
  const action={car,path,stance,pullFrom,previousAI:car.ai,elapsed:0,wait:0,label:'Approaching driver’s door',
    driverOut:false,seated:false,empty:!car.driver,broken:false};
  car.ai=null;
  car.speed=0;
  car.skidX=0;
  car.skidZ=0;
  car.spin=0;
  car.pushed=false;
  car.reserved=true;
  return action;
}

function movePerson(player,point) {
  player.x=point.x;
  player.z=point.z;
  player.y=groundHeight(point.x,point.z);
}

function moveToDoor(action,player,cars,people,dt) {
  const to=action.path[0];
  const remaining=distance(player,to);
  const fraction=remaining>0?Math.min(1,5.3*dt/remaining):1;
  const next={
    x:player.x+(to.x-player.x)*fraction,
    z:player.z+(to.z-player.z)*fraction
  };
  if(blockedFoot(next.x,next.z,cars,people,null,true)) {
    player.moving=false;
    action.wait+=dt;
    if(action.wait>0.80) {
      action.car.reserved=false;
      action.car.ai=action.previousAI;
      return 'blocked';
    }
    return 'active';
  }
  action.wait=0;
  player.moving=remaining>0.025;
  movePerson(player,next);
  if(fraction===1) action.path.shift();
  return 'active';
}

export function advanceTakeover(action,scene,player,cars,people,dt) {
  if(action.path.length) return moveToDoor(action,player,cars,people,dt);

  const car=action.car, cabin=car.cabin;
  action.elapsed+=dt;
  let t=action.elapsed;
  player.moving=false;

  if(action.empty) {
    const hitEnd=0.60,reachEnd=1.02;
    if(t<hitEnd) {
      action.label='Breaking the window';
      const strike=Math.sin(Math.min(1,t/hitEnd)*Math.PI);
      player.poseTilt=-0.33*strike;
      if(!action.elbow) {
        const arm=new T.Group();
        const sleeve=new T.Mesh(new T.BoxGeometry(0.14,0.16,0.44),new T.MeshLambertMaterial({color:'#242b2d'}));
        const forearm=new T.Mesh(new T.BoxGeometry(0.12,0.13,0.38),new T.MeshLambertMaterial({color:'#b28870'}));
        sleeve.position.z=-0.16;
        forearm.position.set(0.13,0,-0.37);
        forearm.rotation.y=-0.9;
        arm.add(sleeve,forearm);
        scene.add(arm);
        action.elbow=arm;
      }
      const r=right(car.yaw);
      action.elbow.position.set(player.x+r.x*0.3,player.y+1.38,player.z+r.z*0.3);
      action.elbow.rotation.y=-car.yaw-Math.PI/2;
      action.elbow.rotation.z=-0.30+strike*0.75;
      if(!action.broken&&t>=0.28) {
        action.broken=true;
        if(shatterWindow(car,'left')) queueVehicleRepair(car);
      }
      return 'active';
    }
    if(t<reachEnd) {
      action.label='Unlocking the door';
      player.poseTilt=-0.22;
      if(action.elbow) {
        const r=right(car.yaw);
        action.elbow.position.set(player.x+r.x*0.62,player.y+1.15,player.z+r.z*0.62);
        action.elbow.rotation.z=-0.54;
      }
      return 'active';
    }
    if(action.elbow) {
      scene.remove(action.elbow);
      action.elbow.traverse(object=>{
        object.geometry?.dispose();
        object.material?.dispose();
      });
      action.elbow=null;
    }
    t-=reachEnd;
  }

  if(t<openingEnd) {
    action.label='Opening driver’s door';
    cabin.door.rotation.y=doorAngle*smooth(t/openingEnd);
    player.poseTilt=-0.19*smooth(t/openingEnd);
  } else if(t<pullEnd) {
    action.label=action.empty?'Opening the door':'Pulling the driver out';
    cabin.door.rotation.y=doorAngle;
    player.poseTilt=0.23*Math.sin((t-openingEnd)/(pullEnd-openingEnd)*Math.PI);
    if(!action.empty&&!action.driverOut&&t>=openingEnd+0.12) {
      ejectCarDriver(scene,car,action.pullFrom,people);
      action.driverOut=true;
    }
  } else if(t<entryEnd) {
    action.label='Getting in';
    const ratio=smooth((t-pullEnd)/(entryEnd-pullEnd));
    const seat=carPoint(car,-car.model.w*0.255,cabin.seatZ);
    movePerson(player,{
      x:action.stance.x+(seat.x-action.stance.x)*ratio,
      z:action.stance.z+(seat.z-action.stance.z)*ratio
    });
    player.image.scale.y=1-0.37*ratio;
    player.poseTilt=-0.37*ratio;
  } else if(t<ignitionEnd) {
    if(!action.seated) {
      action.seated=true;
      setCarDriver(car,'mainfront');
      player.root.visible=false;
      player.image.scale.y=1;
      player.poseTilt=0;
      player.car=car;
      player.x=car.x;
      player.z=car.z;
    }
    action.label='Hotwiring…';
    cabin.hotwire=smooth((t-entryEnd)*5);
  } else {
    action.label='Closing the door';
    cabin.hotwire=0;
    cabin.door.rotation.y=doorAngle*(1-smooth((t-ignitionEnd)/(closingEnd-ignitionEnd)));
  }

  if(t<closingEnd) return 'active';
  cabin.door.rotation.y=0;
  car.playerOwned=true;
  car.parked=false;
  car.reserved=false;
  return 'finished';
}
