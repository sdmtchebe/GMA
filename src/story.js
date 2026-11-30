import * as T from 'three';
import {createCar,groundHeight,forward,right,syncCar} from './actors.js';
import {modelIndex} from './vehicle-models.js';

const saveKey='harborline-story-v1';
const box=new T.BoxGeometry();
const ball=new T.SphereGeometry(1,12,8);
const cylinder=new T.CylinderGeometry(1,1,1,12);
const mat=(color)=>new T.MeshLambertMaterial({color});
const steel=mat('#364449'),dark=mat('#1b292d'),glass=new T.MeshPhongMaterial({color:'#6b9eaa',shininess:100}),red=mat('#b54439');
function part(parent,material,x,y,z,w,h,d,geometry=box) {
  const mesh=new T.Mesh(geometry,material);
  mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);return mesh;
}
function saved() {
  try {
    const data=JSON.parse(localStorage.getItem(saveKey));
    return data&&['roof','escape','done'].includes(data.stage)?data:null;
  } catch {return null;}
}

export function createStory(scene,city,camera,player,cars) {
  const ui=document.querySelector('#mission-hud'),objective=document.querySelector('#mission-objective');
  const subtitle=document.querySelector('#mission-subtitle'),scope=document.querySelector('#sniper-scope');
  const cinematic=document.querySelector('#mission-cinematic'),fade=document.querySelector('#mission-fade');
  const building=city.buildings.filter(b=>b.tower&&!b.showroom).sort((a,b)=>Math.hypot(a.x-22,a.z-22)-Math.hypot(b.x-22,b.z-22))[0];
  const roofY=building.h+0.68,front=building.z-building.d/2;
  const eye=new T.Vector3(building.x,roofY+1.7,front+1.4);
  const elevator={x:building.x+building.w*0.27,z:building.z+building.d*0.25};
  const exit={x:building.x-building.w/2-1.8,z:building.z};
  const savedState=saved();
  let stage=savedState?.stage??'scope',age=0,driveTime=0,aimX=0,aimY=0,aimCooldown=0;
  let shotAt=0,saveClock=0,missionCar=null,started=false;
  const ray=new T.Raycaster();
  const point=new T.Vector3(),target=new T.Vector3();
  const group=new T.Group();scene.add(group);
  const helicopter=new T.Group();group.add(helicopter);
  part(helicopter,steel,0,0,0,1.8,1.35,3.3,ball);
  part(helicopter,glass,0,0.15,-1.25,1.45,0.95,1.2,ball);
  const pilot=part(helicopter,mat('#d3a789'),0.25,0.20,-1.38,0.34,0.40,0.32,ball);
  part(helicopter,dark,0,0.86,0.05,1.15,0.65,1.15);
  const engine=part(helicopter,mat('#6f7774'),0,1.08,0.15,1.15,0.45,1.15);
  const engineFire=new T.Group();helicopter.add(engineFire);engineFire.visible=false;
  for(let i=0;i<6;i++) part(engineFire,new T.MeshBasicMaterial({color:i%2?'#ffad35':'#f05c21',toneMapped:false}),
    Math.sin(i*2.4)*0.4,1.35+i*0.18,Math.cos(i*2.4)*0.35,0.24+i*0.03,0.35,0.24+i*0.03,ball);
  part(helicopter,steel,0,0.05,2.65,0.35,0.30,3.35);
  part(helicopter,steel,0,0.53,4.1,0.12,1.15,0.55);
  const rotor=new T.Group();rotor.position.y=1.52;helicopter.add(rotor);
  part(rotor,dark,0,0,0,8.4,0.07,0.22);part(rotor,dark,0,0,0,0.22,0.07,8.4);
  for(const side of [-1,1]) {
    part(helicopter,dark,side*0.75,-0.95,0,0.09,0.08,3.1);
    part(helicopter,steel,side*0.7,-0.55,-0.65,0.08,0.75,0.08);
    part(helicopter,steel,side*0.7,-0.55,0.65,0.08,0.75,0.08);
  }
  const hitMat=new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false});
  const engineHit=part(helicopter,hitMat,0,0.95,0.1,1.65,1.1,1.65,ball);
  engineHit.name='story-engine-target';
  const pilotHit=part(helicopter,hitMat,0.20,0.18,-1.36,0.75,0.75,0.75,ball);
  const teammate=new T.Group();group.add(teammate);
  part(teammate,red,0,0.58,0,1.9,0.68,4.3);
  part(teammate,dark,0,1.08,0.25,1.55,0.65,2.0);
  for(const s of [-1,1]) for(const z of [-1.35,1.35]) {
    const wheel=part(teammate,dark,s*0.98,0.35,z,0.28,0.36,0.36,cylinder);wheel.rotation.z=Math.PI/2;
  }
  const rooftop=new T.Group();scene.add(rooftop);
  part(rooftop,mat('#6c7775'),building.x,roofY-0.11,building.z,building.w-0.5,0.16,building.d-0.5);
  part(rooftop,mat('#45545a'),elevator.x,roofY+1.5,elevator.z-0.65,2.5,3.0,1.4);
  part(rooftop,mat('#a5b1ac'),elevator.x,roofY+1.25,elevator.z+0.07,1.8,2.5,0.08);
  part(rooftop,dark,elevator.x,roofY+1.25,elevator.z+0.13,0.035,2.4,0.04);
  const elevatorLamp=part(rooftop,new T.MeshBasicMaterial({color:'#aaf4d5'}),elevator.x,roofY+2.65,elevator.z+0.15,0.72,0.09,0.04);
  const arrow=new T.Mesh(new T.ConeGeometry(0.38,0.8,4),new T.MeshBasicMaterial({color:'#8ff6ce',toneMapped:false}));
  arrow.rotation.x=Math.PI;rooftop.add(arrow);
  const carMarker=new T.Group();scene.add(carMarker);
  const ring=new T.Mesh(new T.RingGeometry(1.7,1.93,32),new T.MeshBasicMaterial({color:'#3bbdff',side:T.DoubleSide,transparent:true,opacity:0.9,toneMapped:false}));
  ring.rotation.x=-Math.PI/2;ring.position.y=0.13;carMarker.add(ring);
  const pointer=new T.Mesh(new T.OctahedronGeometry(0.35),new T.MeshBasicMaterial({color:'#64d5ff',toneMapped:false}));pointer.position.y=2.8;carMarker.add(pointer);
  const blast=new T.Group();scene.add(blast);blast.visible=false;
  const hiddenBuilding=[];
  let rebuildIn=0;
  function hideBuilding() {
    if(hiddenBuilding.length) return;
    const matrix=new T.Matrix4(),zero=new T.Matrix4().makeScale(0,0,0),position=new T.Vector3();
    for(const {mesh,kind} of city.surfaces) {
      if(!mesh.isInstancedMesh||!['facade','window'].includes(kind)) continue;
      for(let i=0;i<mesh.count;i++) {
        mesh.getMatrixAt(i,matrix);position.setFromMatrixPosition(matrix);
        if(position.y<2||Math.abs(position.x-building.x)>building.w/2+0.12||Math.abs(position.z-building.z)>building.d/2+0.12) continue;
        hiddenBuilding.push({mesh,index:i,matrix:matrix.clone()});
        mesh.setMatrixAt(i,matrix.clone().multiply(zero));
      }
      mesh.instanceMatrix.needsUpdate=true;
    }
    rebuildIn=30;
  }
  function restoreBuilding() {
    for(const item of hiddenBuilding) {item.mesh.setMatrixAt(item.index,item.matrix);item.mesh.instanceMatrix.needsUpdate=true;}
    hiddenBuilding.length=0;
  }
  const flames=[],smoke=[],debris=[];
  for(let i=0;i<24;i++) {
    const fire=part(blast,new T.MeshBasicMaterial({color:i%3===0?'#fff0a3':i%3===1?'#ff8b22':'#e94718',transparent:true,opacity:0.9,depthWrite:false,toneMapped:false}),0,0,0,1,1,1,ball);
    const cloud=part(blast,new T.MeshLambertMaterial({color:i%2?'#4b5050':'#77746b',transparent:true,opacity:0.8,depthWrite:false}),0,0,0,1,1,1,ball);
    const chunk=part(blast,steel,0,0,0,0.6,0.45,0.6);
    flames.push(fire);smoke.push(cloud);debris.push(chunk);
  }
  function persist(next=stage) {
    try {localStorage.setItem(saveKey,JSON.stringify({stage:next,x:player.x,z:player.z}));} catch {}
  }
  function setStage(next) {
    stage=next;age=0;driveTime=0;document.documentElement.dataset.story=next;
    scope.hidden=next!=='scope';cinematic.hidden=next!=='explosion';
    group.visible=next==='scope'||next==='crash';
    rooftop.visible=next==='roof'||next==='elevator';
    carMarker.visible=next==='escape';
    blast.visible=next==='explosion';
    ui.hidden=next==='done';
    subtitle.hidden=true;fade.style.opacity='0';
    if(['roof','escape','done'].includes(next)) persist();
  }
  function prepareCar() {
    if(missionCar) return;
    // An unoccupied, player-owned car avoids the theft animation for the getaway.
    missionCar=createCar(scene,modelIndex['audi'],6,29,0);
    missionCar.playerOwned=true;missionCar.parked=true;
    cars.push(missionCar);
    carMarker.position.set(missionCar.x,0,missionCar.z);
  }
  function positionRoof() {
    player.x=building.x;player.z=front+3.5;player.y=roofY;
    player.jumpHeight=0;player.jumpVelocity=0;player.root.visible=true;
  }
  function begin(restart=false) {
    if(restart) {
      try {localStorage.removeItem(saveKey);} catch {}
      stage='scope';aimX=0;aimY=0;
    }
    started=true;
    if(stage==='scope') {player.root.visible=false;setStage('scope');}
    else if(stage==='roof') {positionRoof();setStage('roof');}
    else if(stage==='escape') {prepareCar();player.x=exit.x;player.z=exit.z;player.y=groundHeight(player.x,player.z);setStage('escape');}
    else {
      if(Number.isFinite(savedState?.x)&&Number.isFinite(savedState?.z)) {player.x=savedState.x;player.z=savedState.z;player.y=groundHeight(player.x,player.z);}
      setStage('done');
    }
  }
  function text(main,line='') {
    objective.textContent=main;
    subtitle.hidden=!line;
    if(line) subtitle.textContent=line;
  }
  function moveAim(dx,dy) {
    if(stage!=='scope') return false;
    aimX=T.MathUtils.clamp(aimX+dx*0.0014,-0.43,0.43);
    aimY=T.MathUtils.clamp(aimY-dy*0.0014,-1.05,0.42);
    return true;
  }
  function shoot() {
    if(stage!=='scope') return false;
    if(age<4||aimCooldown>0) return true;
    aimCooldown=0.35;
    camera.updateMatrixWorld();helicopter.updateMatrixWorld(true);
    ray.setFromCamera(new T.Vector2(0,0),camera);
    if(ray.intersectObjects([engineHit,pilotHit],false).length) {
      shotAt=age;setStage('crash');
    } else {
      screenFlash();
      objective.textContent='Missed — aim at the engine or pilot and fire again';
    }
    return true;
  }
  function screenFlash() {scope.classList.remove('fired');void scope.offsetWidth;scope.classList.add('fired');}
  function interact() {
    if(stage!=='roof') return false;
    if(Math.hypot(player.x-elevator.x,player.z-elevator.z)<2.15) {setStage('elevator');return true;}
    return false;
  }
  function update(dt,time,keys,orbit) {
    if(rebuildIn>0) {rebuildIn-=dt;if(rebuildIn<=0) restoreBuilding();}
    if(!started||stage==='done') {
      if(started) {saveClock+=dt;if(saveClock>5){persist('done');saveClock=0;}}
      return false;
    }
    age+=dt;aimCooldown=Math.max(0,aimCooldown-dt);
    rotor.rotation.y+=dt*23;
    if(stage==='scope'||stage==='crash') {
      const sway=Math.sin((time+shotAt)*0.7)*1.2;
      helicopter.position.set(building.x+sway,roofY-4+Math.sin(time*1.8)*0.2,front-22);
      helicopter.rotation.set(0,Math.PI,Math.sin(time*1.5)*0.045);
      teammate.position.set(building.x+Math.sin(time*0.38)*8,0.08,1.8);
      teammate.rotation.y=Math.PI/2;
      if(stage==='scope') {
        camera.position.copy(eye);
        target.set(building.x,roofY-3.0,front-22);
        const dir=target.clone().sub(eye).normalize();
        const yaw=Math.atan2(dir.x,-dir.z)+aimX,pitch=Math.asin(dir.y)+aimY;
        camera.lookAt(eye.x+Math.sin(yaw)*Math.cos(pitch),eye.y+Math.sin(pitch),eye.z-Math.cos(yaw)*Math.cos(pitch));
        if(camera.fov!==27){camera.fov=27;camera.updateProjectionMatrix();}
        text(age<4?'Hold your position':'Aim at the helicopter’s engine or pilot · Left click to shoot',
          age<6?'Radio: Porc, they are catching up, shoot down the helicopter now!':'');
      } else {
        engineFire.visible=true;
        engineFire.scale.setScalar(0.8+Math.sin(time*20)*0.17);
        helicopter.position.y-=age*age*2.4;
        helicopter.rotation.z=age*1.4;
        camera.position.copy(eye);camera.lookAt(helicopter.position);
        text('Helicopter hit','Radio: Nice shot!');
        if(age>3.2) {positionRoof();camera.fov=57;camera.updateProjectionMatrix();setStage('roof');}
      }
      return true;
    }
    if(stage==='roof'||stage==='elevator') {
      const up=Number(keys.has('KeyW'))-Number(keys.has('KeyS'));
      const across=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
      player.moving=false;
      if(stage==='roof'&&(up||across)) {
        const f=forward(orbit),r=right(orbit),step=4.3*dt/Math.hypot(up,across);
        player.x=T.MathUtils.clamp(player.x+(f.x*up+r.x*across)*step,building.x-building.w/2+0.8,building.x+building.w/2-0.8);
        player.z=T.MathUtils.clamp(player.z+(f.z*up+r.z*across)*step,building.z-building.d/2+0.8,building.z+building.d/2-0.8);
        player.moving=true;
      }
      player.y=roofY;player.root.visible=true;
      const f=forward(orbit);
      camera.position.set(player.x-f.x*5.5,roofY+3.8,player.z-f.z*5.5);
      camera.lookAt(player.x,roofY+1.3,player.z);
      arrow.position.set(elevator.x,roofY+3.8+Math.sin(time*4)*0.12,elevator.z+0.8);
      const near=Math.hypot(player.x-elevator.x,player.z-elevator.z)<2.15;
      if(stage==='roof') text(near?'Press E to take the elevator':'Go to the elevator · Follow the green marker',
        age<8?'Radio: Now take the elevator and come down, an escape car has been prepared.':'');
      else {
        text('Taking the elevator');
        fade.style.opacity=String(Math.sin(Math.min(1,age/2.3)*Math.PI));
        if(age>2.3) {
          player.x=exit.x;player.z=exit.z;player.y=groundHeight(player.x,player.z);
          prepareCar();setStage('escape');
        }
      }
      return true;
    }
    if(stage==='escape') {
      text(player.car===missionCar?'Drive away from the building':'Reach the escape car · Follow the blue marker');
      carMarker.visible=player.car!==missionCar;
      if(player.car===missionCar&&Math.abs(missionCar.speed)>0.8) driveTime+=dt;
      if(driveTime>=3) {setStage('explosion');}
      return false;
    }
    if(stage==='explosion') {
      player.moving=false;
      const t=Math.min(age/7,1);
      if(age>1.1) hideBuilding();
      camera.position.set(building.x+56+14*t,roofY+70+16*t,building.z+63-18*t);
      camera.lookAt(building.x,roofY*0.42,building.z);
      text('','');
      for(let i=0;i<flames.length;i++) {
        const delay=(i%6)*0.15,p=Math.max(0,age-delay),a=i*2.399;
        const height=roofY*(0.18+(i%6)*0.14);
        const radius=(i%4)*1.3+Math.min(p*4.5,18);
        flames[i].position.set(building.x+Math.cos(a)*radius,height+Math.sin(a*2)*3+p*2,building.z+Math.sin(a)*radius);
        const size=Math.max(0.01,Math.sin(Math.min(1,p/3)*Math.PI)*6+1);
        flames[i].scale.setScalar(size);flames[i].material.opacity=Math.max(0,1-p/3);
        smoke[i].position.set(building.x+Math.cos(a)*radius*0.7,height+Math.min(p,6)*6,building.z+Math.sin(a)*radius*0.7);
        smoke[i].scale.setScalar(Math.min(12,1+p*2.6));smoke[i].material.opacity=Math.max(0,0.75-Math.max(0,p-4)*0.25);
        debris[i].position.set(building.x+Math.cos(a)*p*7,height+p*10-p*p*2,building.z+Math.sin(a)*p*7);
        debris[i].rotation.set(p*2+i,p*1.4,0);
      }
      cinematic.style.opacity=String(Math.max(0,1-age/1.2)*0.8);
      if(age>7) {camera.fov=57;camera.updateProjectionMatrix();setStage('done');}
      return true;
    }
    return false;
  }
  return {begin,update,shoot,moveAim,interact,get stage(){return stage;},get mapCar(){return stage==='escape'&&player.car!==missionCar?missionCar:null;},get blocksControls(){return ['scope','crash','elevator','explosion'].includes(stage);},get onRoof(){return stage==='roof'||stage==='elevator';}};
}
