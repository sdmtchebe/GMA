import * as T from 'three';
import {buildCityDetail,buildUltraDetail} from './city-detail.js';
import {fixtureDetails} from './light-details.js';
import {buildParkDetails} from './park-detail.js';
import {detailedSurface,enhancedSky,enhancedWater,enhancedCarMaterial} from './visual-materials.js';

const storeKey='harborline-graphics';
const scales=[0.66,0.76,0.88,1];
const shadowBox=new T.BoxGeometry(1,1,1);
const matrix=new T.Matrix4();
const position=new T.Vector3();
const rotation=new T.Quaternion();
const dimensions=new T.Vector3();
const axisY=new T.Vector3(0,1,0);

function settings() {
  try {const value=localStorage.getItem(storeKey);return ['normal','enhanced','ultra'].includes(value)?value:'enhanced';} catch {return 'enhanced';}
}

function writeSettings(mode) {
  try {localStorage.setItem(storeKey,mode);} catch {}
}

function shadowInstances(scene,count) {
  const material=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false});
  const mesh=new T.InstancedMesh(shadowBox,material,count);
  mesh.castShadow=true;
  mesh.frustumCulled=false;
  mesh.visible=false;
  scene.add(mesh);
  return mesh;
}

function setShadow(mesh,index,x,y,z,w,h,d,yaw=0) {
  position.set(x,y,z);
  rotation.setFromAxisAngle(axisY,yaw);
  dimensions.set(w,h,d);
  mesh.setMatrixAt(index,matrix.compose(position,rotation,dimensions));
}

export function createGraphics(renderer,scene,city,host,button,cars) {
  const options=[...button.querySelectorAll('input[name="graphics"]')];
  const {sky,ambient,sunlight}=city;
  const normalSky=sky.material;
  const normalOrder=sky.renderOrder;
  let mode='normal',enabled=false,assembled=false,revision=0;
  let enhancedSkyMaterial,cinematicSkyMaterial,cinematic=false,water,detail,ultraDetail,buildings,dynamic,lights,parkDetails;
  let tier=scales.length-1,fastWindows=0,windowTime=0,frames=0,shadowClock=0;
  let shadowX=Infinity,shadowZ=Infinity;
  const {
    color:originalFog,near:normalFogNear,far:normalFogFar
  }=scene.fog;
  const fogColor=originalFog.clone();
  const materials=city.surfaces.map(({mesh,kind})=>({mesh,kind,normal:['sand','coastalGrass','rock'].includes(kind)?detailedSurface(kind,mesh.material):mesh.material,enhanced:null}));
  const receiving=[];
  const carFinishes=[];
  for(const car of cars) {
    car.group.traverse(obj=>{
      if(obj.isMesh&&!obj.material.transparent&&obj.material.isMeshLambertMaterial) receiving.push(obj);
    });
    const {nose,tail,hoodSheet,leftPanel,rightPanel,windows}=car.cabin;
    for(const mesh of [nose,tail,hoodSheet,leftPanel,rightPanel,...Object.values(windows)]) {
      carFinishes.push({mesh,normal:mesh.material,glass:mesh.material.transparent});
    }
  }
  scene.add(sunlight.target);
  sunlight.shadow.mapSize.set(1024,1024);
  const shadowCamera=sunlight.shadow.camera;
  Object.assign(shadowCamera,{left:-51,right:51,top:51,bottom:-51,near:0.5,far:246});
  shadowCamera.updateProjectionMatrix();
  sunlight.shadow.bias=-0.00032;
  sunlight.shadow.normalBias=0.13;
  sunlight.shadow.radius=2;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;

  function assembleEnhanced() {
    detail=buildCityDetail(scene,city).detail;
    lights=fixtureDetails(city,cars);
    parkDetails=buildParkDetails(scene,city);
    enhancedSkyMaterial=enhancedSky();
    water=enhancedWater();
    for(const pair of materials) {
      pair.enhanced=pair.kind==='water'?water:detailedSurface(pair.kind,pair.normal);
    }
    const finishCache=new Map();
    for(const pair of carFinishes) {
      if(!finishCache.has(pair.normal)) finishCache.set(pair.normal,enhancedCarMaterial(pair.normal,pair.glass));
      pair.enhanced=finishCache.get(pair.normal);
    }
    buildings=shadowInstances(scene,city.buildings.length);
    city.buildings.forEach((building,i)=>{
      setShadow(buildings,i,building.x,building.h*0.5,building.z,building.w*0.994,building.h,building.d*0.994);
    });
    buildings.instanceMatrix.needsUpdate=true;
    dynamic=shadowInstances(scene,cars.length+32);
    dynamic.instanceMatrix.setUsage(T.DynamicDrawUsage);
    assembled=true;
  }

  function resize() {
    const dpr=globalThis.devicePixelRatio||1;
    const area=Math.max(1,host.clientWidth*host.clientHeight);
    const ratio=enabled?Math.min(dpr,mode==='ultra'?2:1.55,Math.sqrt((mode==='ultra'?3_700_000:2_150_000)/area))*scales[tier]:Math.min(dpr,1.65);
    renderer.setPixelRatio(ratio);
    renderer.setSize(host.clientWidth,host.clientHeight,false);
  }

  function setMode(next,remember=true) {
    if(!['normal','enhanced','ultra'].includes(next)) return;
    mode=next;
    enabled=mode!=='normal';
    const ultra=mode==='ultra';
    for(const pair of materials) if(['sand','coastalGrass','rock'].includes(pair.kind)) pair.mesh.material=pair.normal;
    if(enabled&&!assembled) assembleEnhanced();
    if(ultra&&!ultraDetail) ultraDetail=buildUltraDetail(scene,city);
    if(ultraDetail) ultraDetail.visible=ultra;
    if(assembled) {
      detail.visible=buildings.visible=dynamic.visible=enabled;
      lights.setEnabled(enabled);
      parkDetails.group.visible=enabled;
      for(const pair of materials) {
        pair.mesh.material=enabled?pair.enhanced:pair.normal;
        pair.mesh.receiveShadow=enabled&&pair.kind!=='water'&&pair.kind!=='canopy';
        pair.mesh.visible=!enabled||!['canopy','treebed','parkfeature'].includes(pair.kind);
      }
      for(const pair of carFinishes) pair.mesh.material=enabled?pair.enhanced:pair.normal;
    }
    for(const mesh of receiving) mesh.receiveShadow=enabled;
    if(ultra&&!cinematicSkyMaterial) cinematicSkyMaterial=enhancedSky(true);
    sky.material=cinematic||ultra?cinematicSkyMaterial:enabled?enhancedSkyMaterial:normalSky;
    sky.renderOrder=cinematic||enabled?30:normalOrder;
    ambient.color.set(enabled?'#d2e9fa':'#e2f4ff');
    ambient.groundColor.set(enabled?'#8f756d':'#9f817c');
    ambient.intensity=ultra?1.52:enabled?1.68:2.15;
    sunlight.color.set(enabled?'#ffcb98':'#ffdbb1');
    sunlight.intensity=ultra?2.95:enabled?2.7:2.1;
    sunlight.castShadow=enabled;
    if(!enabled) {
      sunlight.target.position.set(0,0,0);
      sunlight.position.set(-70,105,45);
    }
    scene.fog.color.copy(enabled?new T.Color('#a4b7bf'):fogColor);
    scene.fog.near=ultra?105:enabled?76:normalFogNear;
    scene.fog.far=ultra?390:enabled?316:normalFogFar;
    renderer.toneMappingExposure=ultra?1.0:enabled?1.05:1.22;
    const shadowSize=ultra?2048:1024;
    if(sunlight.shadow.mapSize.x!==shadowSize) {
      sunlight.shadow.map?.dispose();
      sunlight.shadow.map=null;
      sunlight.shadow.mapSize.set(shadowSize,shadowSize);
    }
    const span=ultra?62:51;
    Object.assign(shadowCamera,{left:-span,right:span,top:span,bottom:-span});
    shadowCamera.updateProjectionMatrix();
    sunlight.shadow.normalBias=ultra?0.075:0.13;
    renderer.shadowMap.enabled=enabled;
    renderer.shadowMap.needsUpdate=enabled;
    for(const option of options) option.checked=option.value===mode;
    document.documentElement.dataset.graphics=mode;
    tier=scales.length-1;
    fastWindows=0;
    windowTime=0;
    frames=0;
    shadowClock=0;
    shadowX=shadowZ=Infinity;
    revision++;
    resize();
    if(remember) writeSettings(mode);
  }

  function sampleFrame(rawDelta) {
    if(rawDelta<=0||rawDelta>0.25) return;
    frames++;
    windowTime+=rawDelta;
    if(windowTime<1.30) return;
    const mean=windowTime/frames;
    frames=0;
    windowTime=0;
    if(mean>0.0245&&tier>0) {
      tier--;
      fastWindows=0;
      resize();
    } else if(mean<0.0182&&tier<scales.length-1) {
      fastWindows++;
      if(fastWindows>=4) {
        tier++;
        fastWindows=0;
        resize();
      }
    } else fastWindows=0;
  }

  function update(time,rawDelta,dt,player,people,live) {
    if(cinematicSkyMaterial&&(cinematic||mode==='ultra')) cinematicSkyMaterial.uniforms.clock.value=time;
    if(!enabled) return;
    lights.update();
    parkDetails.update(time);
    enhancedSkyMaterial.uniforms.clock.value=time;
    water.uniforms.clock.value=time;
    if(live) sampleFrame(rawDelta);
    shadowClock+=dt;
    const x=Math.round(player.x/0.7)*0.7;
    const z=Math.round(player.z/0.7)*0.7;
    const deadline=tier<2?0.13:0.076;
    if(shadowClock<deadline&&Math.abs(shadowX-x)+Math.abs(shadowZ-z)<3.5) return;
    shadowClock=0;
    shadowX=x;
    shadowZ=z;
    sunlight.target.position.set(x,0,z);
    sunlight.target.updateMatrixWorld();
    sunlight.position.set(x-93,74,z-75);
    let count=0;
    for(const car of cars) {
      const range=mode==='ultra'?62:52;
      if(Math.abs(car.x-x)>range||Math.abs(car.z-z)>range) continue;
      const {h,w,l}=car.model;
      const body=Math.min(1.12,h*0.59);
      setShadow(dynamic,count++,car.x,body*0.55,car.z,w*0.96,body,l*0.97,-car.yaw);
    }
    for(const p of [player,...people]) {
      if(count>=dynamic.instanceMatrix.count||!p.root.visible||p.knockdown||Math.abs(p.x-x)>24||Math.abs(p.z-z)>24) continue;
      setShadow(dynamic,count++,p.x,p.height*0.48,p.z,0.46,p.height*0.84,0.33);
    }
    dynamic.count=count;
    dynamic.instanceMatrix.needsUpdate=true;
    renderer.shadowMap.needsUpdate=true;
  }

  return {
    resize,update,
    init:()=>setMode(settings(),false),
    toggle:()=>setMode(mode==='normal'?'enhanced':mode==='enhanced'?'ultra':'normal'),
    setMode,
    setCinematic(next) {
      cinematic=next;
      if((cinematic||mode==='ultra')&&!cinematicSkyMaterial) cinematicSkyMaterial=enhancedSky(true);
      sky.material=cinematic||mode==='ultra'?cinematicSkyMaterial:enabled?enhancedSkyMaterial:normalSky;
      sky.renderOrder=cinematic||enabled?30:normalOrder;
      revision++;
    },
    get enabled(){return enabled;},
    get revision(){return revision;}
  };
}
