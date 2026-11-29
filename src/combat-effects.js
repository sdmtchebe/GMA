import * as T from 'three';

const up=new T.Vector3(0,1,0);
const ray=new T.Vector3();
const start=new T.Vector3();
const middle=new T.Vector3();
const colors=new Map();

function tint(value) {
  if(!colors.has(value)) colors.set(value,new T.Color(value));
  return colors.get(value);
}

function spriteTexture(flare=false) {
  const side=32,pixels=new Uint8Array(side*side*4);
  for(let y=0;y<side;y++) for(let x=0;x<side;x++) {
    const px=(x+0.5)/side*2-1,py=(y+0.5)/side*2-1;
    const r=Math.hypot(px,py),i=(y*side+x)*4;
    const glow=Math.max(0,1-r);
    const star=flare?Math.max(0,1-r)**1.6*Math.max(0,1-Math.min(Math.abs(px),Math.abs(py))*9)*0.70:0;
    pixels[i]=pixels[i+1]=pixels[i+2]=255;
    pixels[i+3]=Math.round(Math.min(1,glow**(flare?1.35:1.9)*1.18+star)*255);
  }
  const texture=new T.DataTexture(pixels,side,side);
  texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

function particlePool(parent,texture,count,size,blending) {
  const geometry=new T.BufferGeometry();
  const positions=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  const tints=new T.BufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',positions);
  geometry.setAttribute('color',tints);
  const points=new T.Points(geometry,new T.PointsMaterial({
    map:texture,size,blending,vertexColors:true,transparent:true,depthWrite:false,toneMapped:false
  }));
  points.frustumCulled=false;
  points.visible=false;
  parent.add(points);
  const items=Array.from({length:count},()=>({age:0,life:0}));
  return {items,points,positions,tints,index:0,visible:false};
}

function emit(pool,origin,dx,dy,dz,life,tone,gravity,fade) {
  const item=pool.items[pool.index];
  pool.index=(pool.index+1)%pool.items.length;
  Object.assign(item,{age:0,life,x:origin.x,y:origin.y,z:origin.z,dx,dy,dz,tone,gravity,fade});
  pool.visible=true;
}

function stepPool(pool,dt) {
  if(!pool.visible) return;
  let active=false;
  for(let i=0;i<pool.items.length;i++) {
    const p=pool.items[i];
    if(!p.life) continue;
    p.age+=dt;
    p.x+=p.dx*dt;
    p.y+=p.dy*dt;
    p.z+=p.dz*dt;
    p.dy-=p.gravity*dt;
    if(p.age>=p.life||p.y<-0.1) {
      p.life=0;
      pool.tints.setW(i,0);
      continue;
    }
    active=true;
    const color=tint(p.tone);
    pool.positions.setXYZ(i,p.x,p.y,p.z);
    pool.tints.setXYZW(i,color.r,color.g,color.b,p.fade*(1-p.age/p.life));
  }
  pool.visible=pool.points.visible=active;
  pool.positions.needsUpdate=true;
  pool.tints.needsUpdate=true;
}

export function createCombatEffects(scene) {
  const group=new T.Group();
  group.visible=false;
  scene.add(group);
  const mist=spriteTexture();
  const bloom=spriteTexture(true);
  const smoke=particlePool(group,mist,44,0.38,T.NormalBlending);
  const sparks=particlePool(group,bloom,84,0.13,T.AdditiveBlending);
  const flash=new T.Sprite(new T.SpriteMaterial({
    map:bloom,color:'#ffba61',blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false
  }));
  flash.visible=false;
  group.add(flash);
  const streak=new T.Mesh(new T.CylinderGeometry(0.014,0.020,1,5),new T.MeshBasicMaterial({
    color:'#ffd59b',blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false
  }));
  streak.visible=false;
  group.add(streak);
  return {group,smoke,sparks,flash,streak,flashAge:0,streakAge:0,rayFrom:new T.Vector3(),rayTo:new T.Vector3()};
}

export function shotEffects(effects,origin,impact,direction,kind) {
  effects.flashAge=0.107;
  effects.streakAge=0.102;
  effects.flash.position.copy(origin);
  effects.flash.material.rotation=(Math.random()-0.5)*Math.PI/2;
  effects.rayFrom.copy(origin);
  effects.rayTo.copy(impact);
  for(let i=0;i<7;i++) {
    emit(effects.smoke,origin,direction.x*(0.66+i*0.14)+(Math.random()-0.5)*0.65,
      direction.y*0.23+0.25+Math.random()*0.58,direction.z*(0.66+i*0.14)+(Math.random()-0.5)*0.65,
      0.43+Math.random()*0.28,i%2?'#a49684':'#c4b6a1',-0.18,0.37);
  }
  for(let i=0;i<6;i++) {
    emit(effects.sparks,origin,direction.x*(1.7+i*0.37)+(Math.random()-0.5)*1.7,
      direction.y*1.6+(Math.random()-0.35)*1.2,direction.z*(1.7+i*0.37)+(Math.random()-0.5)*1.7,
      0.10+Math.random()*0.14,i%2?'#ffb954':'#fbe6b3',3.4,0.75);
  }
  if(kind==='none'||kind==='person'||kind==='driver') return;
  const hue=kind==='glass'?'#c2f4ff':'#f3c388';
  for(let i=0;i<13;i++) {
    emit(effects.sparks,impact,-direction.x*1.3+(Math.random()-0.5)*4.1,
      0.38+Math.random()*2.6,-direction.z*1.3+(Math.random()-0.5)*4.1,
      0.14+Math.random()*0.28,hue,8.1,0.90);
  }
  for(let i=0;i<4;i++) {
    emit(effects.smoke,impact,(Math.random()-0.5)*1.7,0.4+Math.random()*0.95,(Math.random()-0.5)*1.7,
      0.32+Math.random()*0.25,kind==='glass'?'#aec7cb':'#988676',0.5,0.28);
  }
}

export function meleeEffects(effects,impact,kick) {
  for(let i=0;i<(kick?10:6);i++) {
    const direction=Math.random()*Math.PI*2;
    const speed=0.4+Math.random()*2.4;
    emit(effects.smoke,impact,Math.cos(direction)*speed,0.13+Math.random()*0.75,Math.sin(direction)*speed,
      0.20+Math.random()*0.26,'#c3ac8f',1.3,0.34);
  }
}

export function updateCombatEffects(effects,dt) {
  stepPool(effects.smoke,dt);
  stepPool(effects.sparks,dt);
  effects.flashAge=Math.max(0,effects.flashAge-dt);
  effects.streakAge=Math.max(0,effects.streakAge-dt);
  const f=effects.flashAge/0.107;
  effects.flash.visible=f>0;
  effects.flash.material.opacity=f*0.84;
  effects.flash.scale.setScalar(0.43+f*0.53);
  effects.streak.visible=effects.streakAge>0;
  if(effects.streak.visible) {
    const progress=1-effects.streakAge/0.102;
    ray.subVectors(effects.rayTo,effects.rayFrom);
    const fullLength=ray.length();
    if(fullLength<0.04) {
      effects.streak.visible=false;
      return;
    }
    ray.normalize();
    const distance=fullLength*progress*0.79;
    const streakLength=Math.min(8.4,fullLength-distance);
    start.copy(effects.rayFrom).addScaledVector(ray,distance);
    middle.copy(start).addScaledVector(ray,streakLength*0.5);
    effects.streak.position.copy(middle);
    effects.streak.quaternion.setFromUnitVectors(up,ray);
    effects.streak.scale.set(1,streakLength,1);
    effects.streak.material.opacity=(1-progress)*0.80;
  }
}
