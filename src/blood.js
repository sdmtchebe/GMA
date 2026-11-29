import * as T from 'three';

const count=40;
const burstSize=13;
const shade=['#d93646','#b5253a','#e54a52','#902236'].map(color=>new T.Color(color));

function roundParticle() {
  const side=16;
  const pixels=new Uint8Array(side*side*4);
  for(let y=0;y<side;y++) for(let x=0;x<side;x++) {
    const index=(y*side+x)*4;
    const radius=Math.hypot((x+0.5)/side*2-1,(y+0.5)/side*2-1);
    pixels[index]=pixels[index+1]=pixels[index+2]=255;
    pixels[index+3]=Math.round(255*T.MathUtils.clamp((1-radius)*2.4,0,1));
  }
  const image=new T.DataTexture(pixels,side,side);
  image.magFilter=T.LinearFilter;
  image.needsUpdate=true;
  return image;
}

export function createBloodEffect(scene) {
  const geometry=new T.BufferGeometry();
  const positions=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  const colors=new T.BufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage);
  for(let i=0;i<count;i++) {
    const color=shade[i%shade.length];
    colors.setXYZW(i,color.r,color.g,color.b,0);
  }
  geometry.setAttribute('position',positions);
  geometry.setAttribute('color',colors);
  const points=new T.Points(geometry,new T.PointsMaterial({
    map:roundParticle(),size:0.145,vertexColors:true,transparent:true,depthWrite:false,toneMapped:false
  }));
  points.visible=false;
  points.frustumCulled=false;
  scene.add(points);
  const drops=Array.from({length:count},()=>({age:0,end:0,x:0,y:0,z:0,vx:0,vy:0,vz:0}));
  return {points,drops,positions,colors,next:0};
}

export function burstBlood(effect,point,direction) {
  for(let i=0;i<burstSize;i++) {
    const drop=effect.drops[effect.next];
    effect.next=(effect.next+1)%count;
    const angle=Math.random()*Math.PI*2;
    const spread=0.42+Math.random()*1.68;
    drop.age=0;
    drop.end=0.29+Math.random()*0.20;
    drop.x=point.x;
    drop.y=point.y;
    drop.z=point.z;
    drop.vx=direction.x*1.15+Math.cos(angle)*spread;
    drop.vy=0.25+Math.random()*2.2;
    drop.vz=direction.z*1.15+Math.sin(angle)*spread;
  }
}

export function updateBlood(effect,dt) {
  let active=false;
  for(let i=0;i<count;i++) {
    const p=effect.drops[i];
    if(p.end===0) continue;
    p.age+=dt;
    p.x+=p.vx*dt;
    p.y+=p.vy*dt;
    p.z+=p.vz*dt;
    p.vy-=7.4*dt;
    if(p.age>=p.end||p.y<0.04) {
      p.end=0;
      effect.colors.setW(i,0);
      continue;
    }
    active=true;
    effect.positions.setXYZ(i,p.x,p.y,p.z);
    effect.colors.setW(i,Math.min(0.91,(1-p.age/p.end)*1.65));
  }
  effect.points.visible=active;
  effect.positions.needsUpdate=true;
  effect.colors.needsUpdate=true;
}
