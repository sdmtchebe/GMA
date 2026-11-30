import * as T from 'three';
import {buildCity,solids,updateStreetFixtures,destinations,home,residentialAt} from './world.js';
import {
  buildTraffic, updateTraffic, buildPedestrians, updatePeople, createPerson, loadCharacters,
  animatePerson, animateCarDriver, setCarDriver, driveCarStep, carMotionSpeed,
  fixtureCanStand, blockedFoot, groundHeight, forward, right, syncCar, updatePlayerHealth
} from './actors.js';
import {driving,walking,routeBetween,routeLength,length} from './navigation.js';
import {drawMaps,initMap,toggleMap,mapOpen} from './map.js';
import {initPhone,openPhone,closePhone,phoneOpen} from './phone.js';
import {beginTakeover,advanceTakeover} from './takeover.js';
import {createCombat,toggleCombat,startAttack,combatAimPitch,updateCombat,updateCombatHud,setCombatGraphics} from './combat.js';
import {tireSteer} from './vehicle-damage.js';
import {lookupRegisteredCar,trackingColor} from './vehicle-registry.js';
import {createGraphics} from './graphics.js';
import {createCinematic} from './cinematic.js';
import {buildHome} from './home-interior.js';
import {buildShowroom} from './showroom.js';
import {createLoadingScreen} from './loading.js';
import {createStory} from './story.js';

const host=document.querySelector('#world');
const playView=document.querySelector('#play-view');
const prompt=document.querySelector('#prompt');
const speedDisplay=document.querySelector('#speedometer');
const speedNumber=document.querySelector('#speed');
const carName=document.querySelector('#car-name');
const carPlate=document.querySelector('#car-plate');
const districtName=document.querySelector('#district');
const moveLabel=document.querySelector('#move-label');
const extraKey=document.querySelector('#extra-key');
const extraLabel=document.querySelector('#extra-label');
const jumpControl=document.querySelector('#jump-control');
const healthHud=document.querySelector('#health-hud');
const healthBar=document.querySelector('#health-bar');
const healthValue=document.querySelector('#health-value');
const damageFlash=document.querySelector('#damage-flash');
const knockout=document.querySelector('#knockout');
const graphicsSwitch=document.querySelector('#graphics-switch');
const cinematicSwitch=document.querySelector('#cinematic-switch');
const settingsDialog=document.querySelector('#settings-dialog');
const showSettings=document.querySelector('#show-settings');
const combatHud={
  panel:document.querySelector('#combat-hud'), reticle:document.querySelector('#aim-reticle'),
  mode:document.querySelector('#combat-mode'), detail:document.querySelector('#combat-detail')
};
const clamp=T.MathUtils.clamp;
const keys=new Set();
const controlKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','KeyF','KeyE','KeyM','Space','ShiftLeft','ShiftRight']);
const read=(code,second)=>Number(keys.has(code)||keys.has(second));
const wrap=(radian)=>Math.atan2(Math.sin(radian),Math.cos(radian));
let storyEntered=false;
const overlayOpen=()=>!storyEntered||mapOpen()||phoneOpen()||settingsDialog.open;
const spawn={x:10.15,z:47.0};
let renderer,camera,scene,cars,people,player,marker,combat,graphics,cinematic,house,showroom,story;
let orbit=0.12,pitch=0.31,zoom=9.4,orbitHold=0;
let resumeMouseLook=false;
let time=0,mapClock=0,selected=null,trackedCar=null,route=[],arrived=false;
let currentHint='';
let lastFrame=0;
let renderedRevision=-1, sceneNeedsRender=true;
let visibleDistance=zoom;
let cameraShake=0;
let takeover=null, interactionNote=null;
let storyHadCamera=false;
const loading=createLoadingScreen(restart=>{
  storyEntered=true;
  story.begin(restart);
  lastFrame=0;
  sceneNeedsRender=true;
  refreshPlayControl();
  captureMouse(true);
});
const cameraTarget=new T.Vector3();
const desiredTarget=new T.Vector3();

function nearbyCar() {
  let closest=null,best=3.75;
  for(const car of cars) {
    const dx=player.x-car.x,dz=player.z-car.z;
    const r=right(car.yaw),f=forward(car.yaw);
    const side=Math.abs(dx*r.x+dz*r.z)-car.model.w*0.5;
    const end=Math.abs(dx*f.x+dz*f.z)-car.model.l*0.43;
    const dist=length(Math.max(0,side),Math.max(0,end));
    if(dist<best) {
      closest=car;
      best=dist;
    }
  }
  return closest;
}

function interaction() {
  if(takeover||player.health===0||player.jumpHeight>0.05) return;
  if(player.car) {
    const car=player.car;
    if(carMotionSpeed(car)>2.1) {
      orbitHold=Math.max(orbitHold,0.15);
      return;
    }
    const r=right(car.yaw),f=forward(car.yaw);
    const clearance=car.model.w/2+0.69;
    const exitOffsets=[
      [clearance,0],[-clearance,0],[clearance,0.85],[-clearance,0.85],
      [0,-car.model.l/2-0.67],[0,car.model.l/2+0.67]
    ];
    for(const [side,along] of exitOffsets) {
      const x=car.x+r.x*side+f.x*along,z=car.z+r.z*side+f.z*along;
      if(blockedFoot(x,z,cars,people)) continue;
      player.car=null;
      setCarDriver(car,null);
      player.x=x;player.z=z;player.y=groundHeight(x,z);
      player.root.visible=true;
      car.speed=0;
      car.skidX=0;
      car.skidZ=0;
      car.spin=0;
      car.pushed=false;
      cameraTarget.set(x,player.y+1.30,z);
      updateRoute();
      return;
    }
    interactionNote={text:'No room to exit',until:time+1.6};
    return;
  }
  const car=nearbyCar();
  if(!car) return;
  if(car.driver||!car.playerOwned) {
    takeover=beginTakeover(player,car,cars,people);
    if(!takeover) interactionNote={text:'Need room by the driver’s door',until:time+1.6};
    else {
      interactionNote=null;
      keys.clear();
    }
    return;
  }
  car.ai=null;
  car.pushed=false;
  player.car=car;
  setCarDriver(car,'mainfront');
  player.root.visible=false;
  player.x=car.x;player.z=car.z;
  orbitHold=0;
  cameraTarget.set(car.x,car.model.h*0.84+0.35,car.z);
  updateRoute();
}

function setHint(key,label) {
  const next=key+'|'+label;
  if(next===currentHint) return;
  currentHint=next;
  prompt.hidden=!label;
  if(!label) return;
  const cap=document.createElement('kbd');
  cap.textContent=key;
  prompt.replaceChildren(cap,document.createTextNode(label));
}

function updateHud() {
  const car=player.car;
  const carNearby=car?null:nearbyCar();
  const homeAction=car||takeover?null:house.nearby(player);
  if(player.health===0) setHint('','');
  else if(car) {
    const pace=carMotionSpeed(car);
    setHint('F',takeover?.label??(interactionNote?.until>time?interactionNote.text:pace>2.1?'Slow down to exit':'Exit '+car.model.name));
    const speed=String(Math.round(pace*3.6)).padStart(2,'0');
    if(speedNumber.textContent!==speed) speedNumber.textContent=speed;
    carName.textContent=car.model.name;
    carPlate.textContent=car.registration.plate;
  } else {
    const promptText=takeover?.label??(interactionNote?.until>time?interactionNote.text:
      homeAction?homeAction.label():carNearby?(carNearby.driver||!carNearby.playerOwned?'Steal ':'Drive ')+carNearby.model.name+' · '+carNearby.registration.plate:'');
    const noteActive=interactionNote?.until>time;
    setHint(promptText?(noteActive?(interactionNote.key??'F'):homeAction&&!takeover?'E':'F'):'',promptText);
  }
  if(speedDisplay.hidden===Boolean(car)) {
    speedDisplay.hidden=!car;
    moveLabel.textContent=car?'Drive':'Move';
    extraKey.textContent=car?'Space':'Shift';
    extraLabel.textContent=car?'Brake':'Sprint';
    jumpControl.hidden=Boolean(car);
  }
  let nearest=destinations[0];
  for(const d of destinations) if(length(d.x-player.x,d.z-player.z)<length(nearest.x-player.x,nearest.z-player.z)) nearest=d;
  const labels=['Market District','Cobalt Quarter','Juniper District','Harbor Exchange','Pier District','Eastbank','West Cove','Cobalt Quarter'];
  const district=residentialAt(player.x,player.z)?'West Cove':labels[destinations.indexOf(nearest)];
  if(districtName.textContent!==district) districtName.textContent=district;
  if(healthBar.value!==player.health) {
    healthBar.value=player.health;
    healthValue.textContent=Math.ceil(player.health);
    healthHud.classList.toggle('low',player.health<=28);
  }
  damageFlash.style.opacity=Math.min(0.64,player.hurt*1.35);
  knockout.hidden=player.health>0;
}

function walk(dt) {
  const up=read('KeyW')-read('KeyS');
  const across=read('KeyD','ArrowRight')-read('KeyA','ArrowLeft');
  player.moving=false;
  if(up||across) {
    const pace=read('ShiftLeft','ShiftRight')?8.2:4.65;
    const f=forward(orbit),r=right(orbit);
    const factor=pace*dt/Math.hypot(up,across);
    const dx=(f.x*up+r.x*across)*factor,dz=(f.z*up+r.z*across)*factor;
    const x=player.x,z=player.z;
    if(!blockedFoot(x+dx,z,cars,people)) player.x+=dx;
    if(!blockedFoot(player.x,z+dz,cars,people)) player.z+=dz;
    player.moving=player.x!==x||player.z!==z;
  }
  const ground=groundHeight(player.x,player.z);
  if(player.jumpHeight>0||player.jumpVelocity>0) {
    player.jumpVelocity-=18*dt;
    player.jumpHeight=Math.max(0,player.jumpHeight+player.jumpVelocity*dt);
    if(player.jumpHeight===0) player.jumpVelocity=0;
  }
  player.y=ground+player.jumpHeight;
}

function approach(value,target,delta) {
  return value+clamp(target-value,-delta,delta);
}

function drive(dt) {
  const car=player.car;
  const model=car.model;
  const throttle=read('KeyW')-read('KeyS');
  const steer=read('KeyD','ArrowRight')-read('KeyA','ArrowLeft');
  const handbrake=keys.has('Space');
  if(handbrake) car.speed=approach(car.speed,0,27*dt);
  else if(throttle>0) {
    const tireLimit=Math.max(0.48,1-car.damage.flats*0.16);
    car.speed=approach(car.speed,model.top*tireLimit,(car.speed<0?21:model.accel)*dt);
  }
  else if(throttle<0) car.speed=approach(car.speed,-8.5,(car.speed>0?22:model.accel*0.68)*dt);
  else car.speed=approach(car.speed,0,(2.0+Math.abs(car.speed)*0.08)*dt);
  const magnitude=Math.abs(car.speed);
  const grip=clamp(1.25-magnitude/model.top*0.7,0.47,1);
  const pull=tireSteer(car,time)*Math.min(1.25,magnitude/5.5)*(handbrake?0.62:1);
  const turn=(steer*Math.min(1,magnitude/2.9)*model.steering*grip+pull)*Math.sign(car.speed)*dt;
  const impact=driveCarStep(car,turn,dt,cars,people,player,handbrake);
  if(impact>=3) cameraShake=Math.max(cameraShake,Math.min(1,impact*0.055));
  syncCar(car,dt);
  player.x=car.x;player.z=car.z;
  if(orbitHold<=0&&Math.abs(car.speed)>0.7) orbit=wrap(orbit+wrap(car.yaw-orbit)*(1-Math.exp(-2.8*dt)));
}

function clearRoute() {
  selected=null;
  trackedCar=null;
  route=[];
  arrived=false;
  marker.visible=false;
  redrawMap();
}

function selectDestination(destination) {
  selected=destination;
  trackedCar=null;
  marker.children[0].material.color.set('#51f6c3');
  arrived=false;
  updateRoute();
  redrawMap();
}

function trackVehicle(car) {
  trackedCar=car;
  selected=null;
  arrived=false;
  marker.children[0].material.color.set(trackingColor);
  updateRoute();
  redrawMap();
}

function updateRoute() {
  const point={x:player.x,z:player.z};
  if(trackedCar) {
    const sameVehicle=player.car===trackedCar;
    const current={x:trackedCar.x,z:trackedCar.z};
    const distance=length(point.x-current.x,point.z-current.z);
    route=sameVehicle||distance<4.5?[]:routeBetween(point,current,player.car?driving:walking);
    if(route.length) route.push(current);
    marker.position.set(current.x,trackedCar.model.h+0.12,current.z);
    marker.visible=!sameVehicle;
    return;
  }
  if(!selected) return;
  const onHomeDrive=selected===home&&Math.abs(point.x-home.x)<2.3&&Math.abs(point.z-home.z)<12;
  route=onHomeDrive?[point,home]:routeBetween(point,selected,player.car?driving:walking);
  if(selected===home&&player.car&&!onHomeDrive) route.push(home);
  const end=route.at(-1);
  const direct=length(player.x-end.x,player.z-end.z);
  if(direct<(player.car?5.8:2.8)) arrived=true;
  marker.position.set(end.x,groundHeight(end.x,end.z)+0.08,end.z);
  marker.visible=!arrived;
}

function redrawMap() {
  drawMaps(player,player.car?.yaw??orbit,arrived?[]:route,selected,routeLength(route),cars,arrived,trackedCar,story?.mapCar);
}

function cameraClearance(direction,limit) {
  let nearest=limit;
  for(const box of solids) {
    if(box.disabled||Math.abs(box.x-cameraTarget.x)>box.hx+limit+1||Math.abs(box.z-cameraTarget.z)>box.hz+limit+1) continue;
    let near=0,far=nearest;
    const bounds=[
      [cameraTarget.x,direction.x,box.x-box.hx-0.24,box.x+box.hx+0.24],
      [cameraTarget.y,direction.y,box.bottom??0,box.height+0.16],
      [cameraTarget.z,direction.z,box.z-box.hz-0.24,box.z+box.hz+0.24]
    ];
    for(const [point,slope,min,max] of bounds) {
      if(Math.abs(slope)<0.00001) {
        if(point<min||point>max) far=-1;
        continue;
      }
      const first=(min-point)/slope,last=(max-point)/slope;
      near=Math.max(near,Math.min(first,last));
      far=Math.min(far,Math.max(first,last));
    }
    if(far>=near) nearest=Math.min(nearest,Math.max(0.7,near-0.27));
  }
  return nearest;
}

const direction=new T.Vector3();
const viewpoint=new T.Vector3();
function updateCamera(dt) {
  const car=player.car;
  const aiming=combat.equipped&&!car&&!takeover&&player.health>0;
  const followHeight=car?car.model.h*0.82+0.44:player.y+(aiming?1.13:1.49);
  desiredTarget.set(player.x,followHeight,player.z);
  if(aiming) {
    const shoulder=right(orbit);
    desiredTarget.x+=shoulder.x*0.63;
    desiredTarget.z+=shoulder.z*0.63;
  }
  if(takeover&&!takeover.path.length&&!takeover.manualLook) {
    const subject=takeover.car;
    desiredTarget.x=T.MathUtils.lerp(player.x,subject.x,0.50);
    desiredTarget.z=T.MathUtils.lerp(player.z,subject.z,0.50);
    orbit=wrap(orbit+wrap(subject.yaw+1.12-orbit)*(1-Math.exp(-dt*6)));
  }
  cameraTarget.lerp(desiredTarget,1-Math.exp(-dt*14));
  const f=forward(orbit);
  const limit=zoom*(car?1.19+Math.min(0.36,Math.abs(car.speed)*0.007):aiming?0.60:1);
  direction.set(-f.x*Math.cos(pitch),Math.sin(pitch),-f.z*Math.cos(pitch));
  const groundLimit=direction.y<0?(cameraTarget.y-0.37)/-direction.y:limit;
  const interior=!car?(house.contains(player)?house:showroom.contains(player)?showroom:null):null;
  const inside=Boolean(interior);
  const roomLimit=inside?interior.cameraLimit(cameraTarget,direction,Math.min(limit,3.7)):limit;
  const allowed=cameraClearance(direction,Math.min(limit,groundLimit,roomLimit));
  visibleDistance=allowed<visibleDistance?allowed:T.MathUtils.lerp(visibleDistance,allowed,1-Math.exp(-dt*5.7));
  player.image.visible=!(inside&&visibleDistance<2.3);
  camera.position.copy(cameraTarget).addScaledVector(direction,visibleDistance);
  viewpoint.copy(cameraTarget).addScaledVector(new T.Vector3(f.x,0,f.z),1.8);
  viewpoint.y+=0.22;
  cameraShake*=Math.exp(-dt*9.5);
  viewpoint.y+=Math.sin(time*36)*cameraShake*0.28;
  if(aiming) {
    const angle=combatAimPitch(pitch);
    viewpoint.copy(camera.position);
    viewpoint.x+=f.x*34;
    viewpoint.y+=Math.tan(angle)*34;
    viewpoint.z+=f.z*34;
  }
  camera.lookAt(viewpoint);
  camera.rotateZ(Math.sin(time*32)*cameraShake*0.073);
}

function refreshPlayControl() {
  playView.hidden=overlayOpen()||document.pointerLockElement===host;
  playView.textContent=document.fullscreenElement?'Resume mouse look':'Play fullscreen';
}

function captureMouse(fullscreen) {
  host.focus({preventScroll:true});
  // Pointer lock must be requested before fullscreen consumes the input gesture.
  if(document.pointerLockElement!==host) {
    const lock=host.requestPointerLock?.();
    lock?.catch(refreshPlayControl);
  }
  if(fullscreen&&!document.fullscreenElement) {
    const full=document.documentElement.requestFullscreen?.();
    full?.catch(refreshPlayControl);
  }
}

function openOverlayView() {
  keys.clear();
  resumeMouseLook=document.pointerLockElement===host;
  if(resumeMouseLook) document.exitPointerLock();
  playView.hidden=true;
}

function closeOverlayView() {
  if(resumeMouseLook) captureMouse(false);
  resumeMouseLook=false;
  refreshPlayControl();
}

function switchGraphics() {
  graphics.toggle();
  setCombatGraphics(combat,graphics.enabled);
}

function bindControls() {
  window.addEventListener('keydown',event=>{
    if(!storyEntered) return;
    if(settingsDialog.open) {
      if(event.code==='Escape') {event.preventDefault();settingsDialog.close();}
      return;
    }
    if(event.code==='ArrowUp'&&!mapOpen()) {
      event.preventDefault();
      if(!event.repeat) openPhone();
      return;
    }
    if(event.code==='ArrowDown'&&phoneOpen()) {
      event.preventDefault();
      if(!event.repeat) closePhone();
      return;
    }
    if(phoneOpen()) return;
    if(event.code==='KeyH'&&!mapOpen()) {
      event.preventDefault();
      if(!event.repeat) cinematic.toggle();
      return;
    }
    if(event.code==='KeyG'&&!mapOpen()) {
      event.preventDefault();
      if(!event.repeat) switchGraphics();
      return;
    }
    if(story.blocksControls) {event.preventDefault();return;}
    if(story.onRoof) {
      if(event.code==='KeyE'&&!event.repeat) {event.preventDefault();story.interact();return;}
      if(['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight'].includes(event.code)) {
        event.preventDefault();keys.add(event.code);
      }
      return;
    }
    if(event.code==='Tab'&&!mapOpen()&&!player.car&&!takeover&&player.health>0&&
       (document.pointerLockElement===host||event.target===host||event.target===document.body)) {
      event.preventDefault();
      if(!event.repeat) toggleCombat(combat);
      return;
    }
    if(!controlKeys.has(event.code)) return;
    if(event.code==='KeyM'&&!event.repeat) {
      event.preventDefault();
      keys.clear();
      toggleMap();
      redrawMap();
      return;
    }
    if(mapOpen()||(event.code==='Space'&&!player.car&&event.target instanceof HTMLButtonElement)) return;
    event.preventDefault();
    if(event.code==='Space'&&!event.repeat&&!player.car&&!takeover&&player.health>0&&player.jumpHeight===0) {
      player.jumpVelocity=6.2;
      player.jumpHeight=0.001;
    }
    if(event.code==='KeyF'&&!event.repeat) interaction();
    if(event.code==='KeyE'&&!event.repeat&&!player.car&&!takeover&&player.health>0) {
      const result=house.interact(player);
      if(result) interactionNote={text:result,until:time+1.4,key:'E'};
    }
    keys.add(event.code);
  });
  window.addEventListener('keyup',event=>keys.delete(event.code));
  window.addEventListener('blur',()=>keys.clear());
  document.addEventListener('visibilitychange',()=>keys.clear());
  graphicsSwitch.addEventListener('change',event=>{
    if(event.target.matches('input[name="graphics"]')) {
      graphics.setMode(event.target.value);
      setCombatGraphics(combat,graphics.enabled);
    }
  });
  cinematicSwitch.addEventListener('click',()=>cinematic.toggle());
  showSettings.addEventListener('click',()=>{
    if(overlayOpen()) return;
    openOverlayView();
    settingsDialog.showModal();
  });
  document.querySelector('#close-settings').addEventListener('click',()=>settingsDialog.close());
  settingsDialog.addEventListener('close',()=>{closeOverlayView();if(!document.pointerLockElement) showSettings.focus();});
  playView.addEventListener('click',()=>captureMouse(true));
  host.addEventListener('click',()=>{
    if(!overlayOpen()&&document.pointerLockElement!==host) captureMouse(true);
  });
  host.addEventListener('pointerdown',event=>{
    if(overlayOpen()||takeover||player.car||player.health===0||document.pointerLockElement!==host) return;
    if(event.button===0&&story.shoot()) {event.preventDefault();return;}
    if(story.onRoof||story.blocksControls) return;
    if(startAttack(combat,event.button,orbit)) event.preventDefault();
  });
  host.addEventListener('contextmenu',event=>{
    if(document.pointerLockElement===host) event.preventDefault();
  });
  document.addEventListener('mousemove',event=>{
    if(document.pointerLockElement!==host||overlayOpen()||(!event.movementX&&!event.movementY)) return;
    if(story.moveAim(event.movementX,event.movementY)) return;
    orbit=wrap(orbit+event.movementX*0.0038);
    pitch=clamp(pitch+event.movementY*0.0034,-0.31,1.10);
    orbitHold=3.5;
    if(takeover) takeover.manualLook=true;
  });
  document.addEventListener('pointerlockchange',()=>{
    const locked=document.pointerLockElement===host;
    host.classList.toggle('mouse-look',locked);
    if(locked&&overlayOpen()) document.exitPointerLock();
    refreshPlayControl();
  });
  document.addEventListener('pointerlockerror',refreshPlayControl);
  document.addEventListener('fullscreenchange',()=>{
    resize();
    refreshPlayControl();
  });
  host.addEventListener('wheel',event=>{
    event.preventDefault();
    zoom=clamp(zoom+Math.sign(event.deltaY)*0.9,5.0,18.0);
  },{passive:false});
  document.querySelector('#map-dialog').addEventListener('close',()=>{
    keys.clear();
    redrawMap();
    refreshPlayControl();
  });
}

function resize() {
  graphics.resize();
  camera.aspect=host.clientWidth/Math.max(1,host.clientHeight);
  camera.updateProjectionMatrix();
  sceneNeedsRender=true;
}

function frame(now) {
  const elapsed=lastFrame?(now-lastFrame)/1000:1/60;
  const dt=Math.min(0.055,elapsed);
  lastFrame=now;
  if(!overlayOpen()) {
    time+=dt;
    orbitHold=Math.max(0,orbitHold-dt);
    const storyCamera=story.update(dt,time,keys,orbit);
    if(storyHadCamera&&!storyCamera) {
      if(story.stage==='escape') orbit=-Math.PI/2;
      cameraTarget.set(player.x,player.y+1.49,player.z);
      visibleDistance=zoom;
    }
    storyHadCamera=storyCamera;
    if(storyCamera) {
      animatePerson(player,camera,dt);
      updateHud();
      updateCombatHud(combat,combatHud,false);
    } else {
    if(takeover) {
      const result=advanceTakeover(takeover,scene,player,cars,people,dt);
      if(result!=='active') {
        if(result==='blocked') interactionNote={text:'The driver’s door is blocked',until:time+1.6};
        else orbitHold=Math.max(orbitHold,0.7);
        takeover=null;
        updateRoute();
      }
    } else if(player.health>0) {
      const steps=Math.ceil(dt*110);
      for(let i=0;i<steps;i++){
        if(player.car) drive(dt/steps);
        else walk(dt/steps);
      }
    } else player.moving=false;
    house.update(player,dt);
    showroom.update(player,dt);
    updateTraffic(cars,people,player,time,dt);
    updatePeople(people,cars,player,time,dt,!takeover);
    if(updatePlayerHealth(player,cars,people,spawn,dt)) {
      keys.clear();
      cameraTarget.set(player.x,player.y+1.45,player.z);
      updateRoute();
    }
    updateStreetFixtures(time,dt,collider=>fixtureCanStand(collider,cars,people,player));
    updateCamera(dt);
    const onFoot=!player.car&&!takeover&&player.health>0;
    updateCombat(combat,player,camera,cars,people,orbit,pitch,onFoot,dt);
    for(const car of cars) animateCarDriver(car,camera,time);
    for(const person of people) animatePerson(person,camera,dt);
    animatePerson(player,camera,dt);
    updateHud();
    updateCombatHud(combat,combatHud,onFoot);
    if(marker.visible) {
      const pulse=1+Math.sin(time*3.7)*0.12;
      marker.scale.set(pulse,1,pulse);
      marker.children[1].position.y=1.65+0.16*Math.sin(time*3.7);
    }
    }
  } else if(mapOpen()&&trackedCar) {
    time+=dt;
    updateTraffic(cars,people,player,time,dt);
    updateStreetFixtures(time,dt,collider=>fixtureCanStand(collider,cars,people,player));
    for(const car of cars) animateCarDriver(car,camera,time);
  }
  mapClock+=dt;
  if(mapClock>0.11) {
    if(!overlayOpen()||(mapOpen()&&trackedCar)) updateRoute();
    redrawMap();
    mapClock=0;
  }
  const playing=!overlayOpen();
  if(playing||mapOpen()&&trackedCar||sceneNeedsRender||renderedRevision!==graphics.revision) {
    graphics.update(time,elapsed,dt,player,people,playing);
    cinematic.render(scene,camera);
    renderedRevision=graphics.revision;
    sceneNeedsRender=false;
  }
  requestAnimationFrame(frame);
}

async function start() {
  renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.22;
  renderer.setClearColor('#a6d1df');
  host.append(renderer.domElement);
  scene=new T.Scene();
  camera=new T.PerspectiveCamera(57,1,0.15,770);
  const city=buildCity(scene);
  showroom=buildShowroom(scene,city);
  house=buildHome(scene);
  await loadCharacters();
  cars=buildTraffic(scene);
  people=buildPedestrians(scene,spawn);
  player=createPerson(scene,'mainfront',spawn.x,spawn.z,2.13);
  player.jumpHeight=0;
  player.jumpVelocity=0;
  story=createStory(scene,city,camera,player,cars);
  combat=createCombat(scene);
  graphics=createGraphics(renderer,scene,city,host,graphicsSwitch,cars);
  graphics.init();
  cinematic=createCinematic(renderer,cinematicSwitch,enabled=>{graphics.setCinematic(enabled);sceneNeedsRender=true;});
  setCombatGraphics(combat,graphics.enabled);
  graphicsSwitch.disabled=false;
  cameraTarget.set(player.x,1.66,player.z);
  marker=new T.Group();
  const color=new T.MeshBasicMaterial({color:'#51f6c3',side:T.DoubleSide,toneMapped:false});
  const ring=new T.Mesh(new T.RingGeometry(1.35,1.52,32),color);
  ring.rotation.x=-Math.PI/2;
  const pointer=new T.Mesh(new T.OctahedronGeometry(0.38),color);
  pointer.position.y=1.65;
  marker.add(ring,pointer);
  marker.visible=false;
  scene.add(marker);
  initMap(selectDestination,clearRoute,openOverlayView,closeOverlayView);
  initPhone(openOverlayView,closeOverlayView,name=>{
    const destination=destinations.find(item=>item.name===name);
    if(destination) selectDestination(destination);
  },{
    lookup:plate=>lookupRegisteredCar(cars,plate),
    track:trackVehicle,
    isTracking:car=>trackedCar===car,
    stop:clearRoute
  });
  bindControls();
  resize();
  window.addEventListener('resize',resize);
  updateStreetFixtures(time);
  updateCamera(1);
  redrawMap();
  loading.ready();
  healthHud.hidden=false;
  refreshPlayControl();
  requestAnimationFrame(frame);
}

// Let the loading artwork paint before the world is constructed.
requestAnimationFrame(()=>setTimeout(()=>start().catch(error=>{
  console.error(error);
  loading.fail();
}),0));
