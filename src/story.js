import * as T from 'three';
import {createCar,groundHeight,forward,right,syncCar,setCarDriver,animateCarDriver} from './actors.js';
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
  const success=document.querySelector('#mission-success');
  const building=city.buildings.filter(b=>b.tower&&!b.showroom).sort((a,b)=>Math.hypot(a.x-22,a.z-22)-Math.hypot(b.x-22,b.z-22))[0];
  const roofY=building.h+0.68,front=building.z-building.d/2;
  // The scope sits just beyond the parapet, so its downward view is not
  // occluded by the solid roof when following the street-level chase.
  const eye=new T.Vector3(building.x,roofY+1.7,front-1.0);
  const elevator={x:building.x+building.w*0.27,z:building.z+building.d*0.25};
  const exit={x:building.x-building.w/2-1.8,z:building.z};
  const savedState=saved();
  let stage=savedState?.stage??'chase',age=0,driveTime=0,aimX=0,aimY=0,aimCooldown=0;
  let shotAt=0,saveClock=0,missionCar=null,started=false;
  let hits=0,shotMessage='',shotMessageTime=0,elevatorStart=null,collapsed=false,timeAtLastUpdate=0;
  const crashOrigin=new T.Vector3();
  const ray=new T.Raycaster();
  const point=new T.Vector3(),target=new T.Vector3();
  const group=new T.Group();scene.add(group);
  const helicopter=new T.Group();helicopter.name='Story helicopter';group.add(helicopter);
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
  part(helicopter,steel,0,0.32,3.95,1.45,0.08,0.65);
  for(const side of [-1,1]) {
    part(helicopter,dark,side*0.88,0.12,-0.18,0.035,0.75,1.8);
    part(helicopter,glass,side*0.91,0.24,-0.48,0.04,0.54,0.90);
    part(helicopter,steel,side*0.94,-0.20,-0.45,0.06,0.055,1.12);
    part(helicopter,steel,side*0.94,0.02,-0.44,0.07,0.58,0.06);
    part(helicopter,dark,side*0.61,0.97,0.30,0.10,0.22,0.90);
    for(let i=0;i<4;i++) part(helicopter,steel,side*0.66,1.01,-0.05+i*0.18,0.03,0.12,0.055);
    part(helicopter,new T.MeshBasicMaterial({color:side<0?'#ff5650':'#70ffab',toneMapped:false}),side*0.97,0.03,0.70,0.12,0.12,0.13,ball);
  }
  part(helicopter,dark,0,0.22,-2.15,0.06,0.89,0.05);
  part(helicopter,steel,0,0.61,-1.98,1.15,0.055,0.05);
  part(helicopter,new T.MeshBasicMaterial({color:'#fff1c8',toneMapped:false}),0,-0.40,-2.10,0.24,0.15,0.10);
  const tailRotor=new T.Group();tailRotor.position.set(0.22,0.53,4.1);helicopter.add(tailRotor);
  part(tailRotor,dark,0,0,0,0.08,1.7,0.10);part(tailRotor,dark,0,0,0,0.08,0.10,1.7);
  const rotor=new T.Group();rotor.position.y=1.52;helicopter.add(rotor);
  part(rotor,dark,0,0,0,8.4,0.07,0.22);part(rotor,dark,0,0,0,0.22,0.07,8.4);
  for(const side of [-1,1]) {
    part(helicopter,dark,side*0.75,-0.95,0,0.09,0.08,3.1);
    part(helicopter,steel,side*0.7,-0.55,-0.65,0.08,0.75,0.08);
    part(helicopter,steel,side*0.7,-0.55,0.65,0.08,0.75,0.08);
  }
  const hitMat=new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false});
  const engineHit=part(helicopter,hitMat,0,1.04,0.1,0.90,0.55,0.90,ball);
  engineHit.name='story-engine-target';
  const pilotHit=part(helicopter,hitMat,0.20,0.18,-1.36,0.48,0.48,0.48,ball);
  const chaseCar=createCar(scene,modelIndex['ford-suv'],0,0,Math.PI/2);
  chaseCar.group.name='Story getaway car';
  group.add(chaseCar.group);
  setCarDriver(chaseCar,chaseCar.registration.owner.face);
  const rooftop=new T.Group();scene.add(rooftop);
  part(rooftop,mat('#6c7775'),building.x,roofY-0.11,building.z,building.w-0.5,0.16,building.d-0.5);
  part(rooftop,mat('#45545a'),elevator.x,roofY+1.5,elevator.z-0.65,2.5,3.0,1.4);
  const elevatorInterior=part(rooftop,dark,elevator.x,roofY+1.35,elevator.z+0.075,1.9,2.55,0.06);
  const doors=[];
  for(const side of [-1,1]) {
    const door=part(rooftop,mat('#a5b1ac'),elevator.x+side*0.46,roofY+1.31,elevator.z+0.14,0.89,2.55,0.10);
    doors.push({door,side});
    part(rooftop,mat('#d4dbd0'),elevator.x+side*1.07,roofY+1.38,elevator.z+0.18,0.16,2.75,0.18);
  }
  part(rooftop,mat('#d4dbd0'),elevator.x,roofY+2.75,elevator.z+0.18,2.28,0.15,0.18);
  part(rooftop,mat('#d9dfd0'),elevator.x,roofY+0.06,elevator.z+0.38,2.1,0.08,0.7);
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
  const fireCanvas=document.createElement('canvas');fireCanvas.width=fireCanvas.height=128;
  const fireCtx=fireCanvas.getContext('2d');
  const fireGradient=fireCtx.createRadialGradient(64,64,1,64,64,64);
  fireGradient.addColorStop(0,'rgba(255,255,206,1)');fireGradient.addColorStop(.18,'rgba(255,191,53,.95)');
  fireGradient.addColorStop(.48,'rgba(241,74,15,.70)');fireGradient.addColorStop(1,'rgba(158,32,4,0)');
  fireCtx.fillStyle=fireGradient;fireCtx.fillRect(0,0,128,128);
  const fireTexture=new T.CanvasTexture(fireCanvas);fireTexture.colorSpace=T.SRGBColorSpace;
  const flames=[],smoke=[],debris=[];
  for(let i=0;i<24;i++) {
    const fire=new T.Sprite(new T.SpriteMaterial({map:fireTexture,transparent:true,opacity:0.9,depthWrite:false,toneMapped:false}));blast.add(fire);
    const cloud=part(blast,new T.MeshLambertMaterial({color:i%2?'#4b5050':'#77746b',transparent:true,opacity:0.8,depthWrite:false}),0,0,0,1,1,1,ball);
    const chunk=part(blast,steel,0,0,0,0.6,0.45,0.6);
    flames.push(fire);smoke.push(cloud);debris.push(chunk);
  }
  const collapse=new T.Group();scene.add(collapse);collapse.visible=false;
  const sections=[];
  const sectionMat=new T.MeshStandardMaterial({color:building.wall,roughness:0.85});
  const floorCount=Math.max(5,Math.ceil(building.h/4.2));
  for(let floor=0;floor<floorCount;floor++) for(const sx of [-1,1]) for(const sz of [-1,1]) {
    const section=new T.Group();collapse.add(section);
    const height=building.h/floorCount;
    part(section,sectionMat,0,0,0,building.w*0.48,height*0.96,building.d*0.48);
    for(let j=-1;j<=1;j++) {
      part(section,glass,j*building.w*0.12,0,sz*building.d*0.241,building.w*0.08,height*0.56,0.04);
      part(section,glass,sx*building.w*0.241,0,j*building.d*0.12,0.04,height*0.56,building.d*0.08);
    }
    const a=(floor*4+(sx+1)+(sz+1)*2)*2.399;
    sections.push({section,x:building.x+sx*building.w*0.25,z:building.z+sz*building.d*0.25,
      y:height*(floor+0.5),height,vx:sx*(2.4+floor*0.34)+Math.cos(a)*1.8,vz:sz*(2.4+floor*0.34)+Math.sin(a)*1.8,spin:a});
  }
  const dustCanvas=document.createElement('canvas');dustCanvas.width=dustCanvas.height=128;
  const dustCtx=dustCanvas.getContext('2d');
  const dustGradient=dustCtx.createRadialGradient(64,64,2,64,64,64);
  dustGradient.addColorStop(0,'rgba(105,100,94,.78)');dustGradient.addColorStop(.40,'rgba(151,145,135,.50)');dustGradient.addColorStop(1,'rgba(94,91,86,0)');
  dustCtx.fillStyle=dustGradient;dustCtx.fillRect(0,0,128,128);
  const dustTexture=new T.CanvasTexture(dustCanvas);dustTexture.colorSpace=T.SRGBColorSpace;
  const dust=[];
  for(let i=0;i<42;i++) {
    const puff=new T.Sprite(new T.SpriteMaterial({map:dustTexture,transparent:true,opacity:0,depthWrite:false}));
    blast.add(puff);dust.push(puff);
  }
  const crashEffect=new T.Group();crashEffect.name='Helicopter crash explosion';scene.add(crashEffect);crashEffect.visible=false;
  const crashFire=[],crashSmoke=[],crashFragments=[];
  for(let i=0;i<12;i++) {
    const fire=new T.Sprite(new T.SpriteMaterial({map:fireTexture,transparent:true,depthWrite:false,toneMapped:false}));
    const puff=new T.Sprite(new T.SpriteMaterial({map:dustTexture,transparent:true,depthWrite:false}));
    const fragment=part(crashEffect,dark,0,0,0,0.16+i%3*0.07,0.12,0.32);
    crashEffect.add(fire,puff);crashFire.push(fire);crashSmoke.push(puff);crashFragments.push(fragment);
  }
  function persist(next=stage) {
    try {localStorage.setItem(saveKey,JSON.stringify({stage:next,x:player.x,z:player.z}));} catch {}
  }
  function setStage(next) {
    stage=next;age=0;driveTime=0;document.documentElement.dataset.story=next;
    scope.hidden=next!=='scope'&&next!=='chase';cinematic.hidden=next!=='explosion';
    group.visible=next==='scope'||next==='chase'||next==='crash';
    rooftop.visible=next==='roof'||next==='elevator';
    carMarker.visible=next==='escape';
    blast.visible=next==='explosion';
    collapse.visible=next==='explosion';
    crashEffect.visible=false;
    success.hidden=next!=='success';
    ui.hidden=next==='done'||next==='success';
    subtitle.hidden=true;fade.style.opacity='0';
    if(['roof','escape','done'].includes(next)) persist();
    if(next==='success') persist('done');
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
      stage='chase';aimX=0;aimY=0;hits=0;
    }
    started=true;
    if(stage==='chase') {player.root.visible=false;setStage('chase');}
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
    if(aimCooldown>0) return true;
    aimCooldown=0.7;
    camera.updateMatrixWorld();helicopter.updateMatrixWorld(true);
    ray.setFromCamera(new T.Vector2(0,0),camera);
    screenFlash();
    aimY=Math.min(0.42,aimY+0.012);
    if(ray.intersectObjects([engineHit,pilotHit],false).length) {
      hits++;
      if(hits>=3) {shotAt=timeAtLastUpdate;crashOrigin.copy(helicopter.position);setStage('crash');}
      else {shotMessage='Hit confirmed · '+hits+'/3';shotMessageTime=1.7;}
    } else {
      shotMessage='Missed · lead the moving target';shotMessageTime=1.5;
    }
    return true;
  }
  function screenFlash() {scope.classList.remove('fired');void scope.offsetWidth;scope.classList.add('fired');}
  function interact() {
    if(stage!=='roof') return false;
    if(Math.abs(player.x-elevator.x)<1.15&&player.z>elevator.z+0.28&&player.z<elevator.z+2.2) {
      elevatorStart={x:player.x,z:player.z};setStage('elevator');return true;
    }
    return false;
  }
  function update(dt,time,keys,orbit) {
    timeAtLastUpdate=time;
    if(rebuildIn>0) {rebuildIn-=dt;if(rebuildIn<=0) restoreBuilding();}
    if(!started||stage==='done') {
      if(started) {saveClock+=dt;if(saveClock>5){persist('done');saveClock=0;}}
      return false;
    }
    age+=dt;aimCooldown=Math.max(0,aimCooldown-dt);shotMessageTime=Math.max(0,shotMessageTime-dt);
    rotor.rotation.y+=dt*23;
    tailRotor.rotation.x+=dt*30;
    if(stage==='chase'||stage==='scope'||stage==='crash') {
      // Both vehicles travel east, with the helicopter behind the getaway car.
      const chaseX=building.x-15+(time*2.2)%50;
      helicopter.position.set(chaseX-7+Math.sin(time*1.1)*1.8,8.7+Math.sin(time*1.3)*1.4,1.8+Math.sin(time*0.7)*1.3);
      helicopter.rotation.set(Math.sin(time)*0.07,-Math.PI/2,Math.sin(time*1.5)*0.11);
      chaseCar.x=chaseX;chaseCar.z=1.8;chaseCar.yaw=Math.PI/2;
      chaseCar.speed=12;syncCar(chaseCar,dt);animateCarDriver(chaseCar,camera,time);
      if(stage==='chase') {
        camera.position.copy(eye);
        camera.lookAt(chaseX-3.5,4.8,1.8);
        if(camera.fov!==64){camera.fov=64;camera.updateProjectionMatrix();}
        text(age<3?'Observe the chase':'Keep watching the helicopter',
          age>3&&age<10?'Radio: Porc, they are catching up, shoot down the helicopter now!':'');
        if(age>10.5){aimX=0;aimY=0;setStage('scope');}
        return true;
      }
      if(stage==='scope') {
        camera.position.copy(eye);
        target.set(chaseX-5.0,9.0,1.8);
        const dir=target.clone().sub(eye).normalize();
        const yaw=Math.atan2(dir.x,-dir.z)+aimX,pitch=Math.asin(dir.y)+aimY;
        camera.lookAt(eye.x+Math.sin(yaw)*Math.cos(pitch),eye.y+Math.sin(pitch),eye.z-Math.cos(yaw)*Math.cos(pitch));
        if(camera.fov!==32){camera.fov=32;camera.updateProjectionMatrix();}
        text(shotMessageTime>0?shotMessage:'Shoot the engine or pilot · 3 hits required · '+hits+'/3',
          age<6?'Radio: Porc, they are catching up, shoot down the helicopter now!':'');
      } else {
        engineFire.visible=true;
        engineFire.scale.setScalar(0.8+Math.sin(time*20)*0.17);
        helicopter.position.copy(crashOrigin);
        helicopter.position.x+=age*2.0;
        helicopter.position.y=Math.max(0.42,crashOrigin.y-age*age*3.4);
        helicopter.rotation.z=age*1.4;
        camera.position.copy(eye);camera.lookAt(helicopter.position);
        const impact=Math.sqrt(Math.max(0,crashOrigin.y-0.42)/3.4);
        const blastAge=age-impact;
        if(blastAge>=0) {
          crashEffect.visible=true;
          crashEffect.position.set(crashOrigin.x+impact*2,0.3,crashOrigin.z);
          helicopter.visible=false;
          for(let i=0;i<crashFire.length;i++) {
            const a=i*2.399,spread=Math.min(4,blastAge*(2.2+i%3));
            crashFire[i].position.set(Math.cos(a)*spread,1+blastAge*1.1+(i%3)*0.35,Math.sin(a)*spread);
            const size=Math.min(6,0.8+blastAge*4);crashFire[i].scale.set(size,size,1);
            crashFire[i].material.opacity=Math.max(0,1-blastAge/2.1);
            crashSmoke[i].position.set(Math.cos(a)*spread*0.65,1+blastAge*3+(i%3),Math.sin(a)*spread*0.65);
            const cloud=Math.min(8,1+blastAge*3);crashSmoke[i].scale.set(cloud,cloud,1);
            crashSmoke[i].material.opacity=Math.min(0.8,blastAge*2)*Math.max(0,1-blastAge/3.2);
            crashFragments[i].position.set(Math.cos(a)*blastAge*5,Math.max(0,blastAge*5-blastAge*blastAge*3),Math.sin(a)*blastAge*5);
            crashFragments[i].rotation.set(blastAge*4+i,blastAge*2,blastAge*3);
          }
        }
        text(blastAge>=0?'Helicopter destroyed':'Helicopter hit','Radio: Nice shot!');
        if(age>impact+2.7) {positionRoof();camera.fov=57;camera.updateProjectionMatrix();setStage('roof');}
      }
      return true;
    }
    if(stage==='roof'||stage==='elevator') {
      const up=Number(keys.has('KeyW'))-Number(keys.has('KeyS'));
      const across=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
      player.moving=false;
      if(stage==='roof'&&(up||across)) {
        const f=forward(orbit),r=right(orbit),step=4.3*dt/Math.hypot(up,across);
        let nx=T.MathUtils.clamp(player.x+(f.x*up+r.x*across)*step,building.x-building.w/2+0.8,building.x+building.w/2-0.8);
        let nz=T.MathUtils.clamp(player.z+(f.z*up+r.z*across)*step,building.z-building.d/2+0.8,building.z+building.d/2-0.8);
        const inCabin=(x,z)=>Math.abs(x-elevator.x)<1.6&&z>elevator.z-1.75&&z<elevator.z+0.55;
        if(inCabin(nx,player.z)) nx=player.x;
        if(inCabin(nx,nz)) nz=player.z;
        player.moving=nx!==player.x||nz!==player.z;
        player.x=nx;player.z=nz;
      }
      player.y=roofY;player.root.visible=true;
      const f=forward(orbit);
      camera.position.set(player.x-f.x*5.5,roofY+3.8,player.z-f.z*5.5);
      camera.lookAt(player.x,roofY+1.3,player.z);
      arrow.position.set(elevator.x,roofY+3.8+Math.sin(time*4)*0.12,elevator.z+0.8);
      const near=Math.abs(player.x-elevator.x)<1.15&&player.z>elevator.z+0.28&&player.z<elevator.z+2.2;
      if(stage==='roof') text(near?'Press E to take the elevator':'Go to the elevator · Follow the green marker',
        age<8?'Radio: Now take the elevator and come down, an escape car has been prepared.':'');
      else {
        const open=age<1?T.MathUtils.smoothstep(age,0,1):age<2.6?1:1-T.MathUtils.smoothstep(age,2.6,3.6);
        for(const {door,side} of doors) door.position.x=elevator.x+side*(0.46+open*0.85);
        const walking=T.MathUtils.smoothstep(age,0.95,2.55);
        player.x=T.MathUtils.lerp(elevatorStart.x,elevator.x,walking);
        player.z=T.MathUtils.lerp(elevatorStart.z,elevator.z-0.13,walking);
        player.moving=age>0.95&&age<2.55;
        camera.position.set(elevator.x+3.6,roofY+3.2,elevator.z+6.3);
        camera.lookAt(elevator.x,roofY+1.25,elevator.z);
        text('Taking the elevator');
        fade.style.opacity=String(T.MathUtils.smoothstep(age,3.35,4.25));
        if(age>4.4) {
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
      const t=Math.min(age/9,1);
      if(age>0.65&&!collapsed) {hideBuilding();collapsed=true;}
      collapse.visible=collapsed;
      camera.position.set(building.x+24+10*t,roofY+105+12*t,building.z+31-10*t);
      camera.lookAt(building.x,roofY*0.42,building.z);
      text('','');
      const fall=Math.max(0,age-0.65);
      for(const item of sections) {
        const p=Math.max(0,fall-item.y/building.h*0.4);
        item.section.position.set(item.x+item.vx*p,item.y+5*p-4.9*p*p,item.z+item.vz*p);
        item.section.position.y=Math.max(item.height*0.20,item.section.position.y);
        item.section.rotation.set(p*(0.3+Math.abs(item.vz)*0.12),p*0.23,p*(0.3+Math.abs(item.vx)*0.10));
      }
      for(let i=0;i<flames.length;i++) {
        const delay=(i%6)*0.15,p=Math.max(0,age-delay),a=i*2.399;
        const height=roofY*(0.18+(i%6)*0.14);
        const radius=(i%4)*1.3+Math.min(p*4.5,18);
        flames[i].position.set(building.x+Math.cos(a)*radius,height+Math.sin(a*2)*3+p*2,building.z+Math.sin(a)*radius);
        const size=Math.max(0.01,Math.sin(Math.min(1,p/4.5)*Math.PI)*11+2);
        flames[i].scale.setScalar(size);flames[i].material.opacity=Math.max(0,1-p/4.5);
        smoke[i].position.set(building.x+Math.cos(a)*radius*0.7,height+Math.min(p,6)*6,building.z+Math.sin(a)*radius*0.7);
        smoke[i].scale.setScalar(Math.min(12,1+p*2.6));smoke[i].material.opacity=0;
        debris[i].position.set(building.x+Math.cos(a)*p*7,height+p*10-p*p*2,building.z+Math.sin(a)*p*7);
        debris[i].rotation.set(p*2+i,p*1.4,0);
      }
      for(let i=0;i<dust.length;i++) {
        const p=Math.max(0,age-0.5-(i%7)*0.16),a=i*2.399;
        const radius=Math.min(38,p*(2.4+(i%5)*0.65));
        dust[i].position.set(building.x+Math.cos(a)*radius,2+(i%4)*4+p*2,building.z+Math.sin(a)*radius);
        const size=Math.min(32,5+p*4.3);dust[i].scale.set(size,size,1);
        dust[i].material.opacity=Math.min(0.7,p*1.5)*Math.max(0,1-Math.max(0,p-5)/4);
      }
      cinematic.style.opacity=String(Math.max(0,1-age/0.55)*0.65);
      if(age>9) {camera.fov=57;camera.updateProjectionMatrix();setStage('success');}
      return true;
    }
    if(stage==='success') {
      camera.position.set(building.x+34,roofY+117,building.z+21);
      camera.lookAt(building.x,roofY*0.35,building.z);
      if(age>5) setStage('done');
      return true;
    }
    return false;
  }
  return {begin,update,shoot,moveAim,interact,get stage(){return stage;},get mapCar(){return stage==='escape'&&player.car!==missionCar?missionCar:null;},get blocksControls(){return ['chase','scope','crash','elevator','explosion','success'].includes(stage);},get onRoof(){return stage==='roof'||stage==='elevator';}};
}
