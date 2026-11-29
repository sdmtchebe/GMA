import * as T from 'three';
import {mesh} from './world.js';

const badges=new Map();
const headlamp=new T.SphereGeometry(0.5,14,8);
const dark='#29383f';

function badgeMaterial(make) {
  if(badges.has(make)) return badges.get(make);
  const canvas=document.createElement('canvas');
  canvas.width=256;
  canvas.height=80;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle={Toyota:'#982e37',Honda:'#364d58',Ford:'#245475',Porsche:'#72543c',Audi:'#29343e',BMW:'#325a76'}[make];
  ctx.fillRect(1,7,254,66);
  ctx.strokeStyle='#ede5ce';
  ctx.lineWidth=3;
  ctx.strokeRect(5,11,246,58);
  ctx.font='900 44px system-ui';
  ctx.fillStyle='#fff5e0';
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.fillText(make.toUpperCase(),128,41,226);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  const material=new T.MeshBasicMaterial({map:texture,transparent:true,alphaTest:0.35,depthWrite:false});
  badges.set(make,material);
  return material;
}

function wordmark(parent,make,x,y,z,w,h,angle=0) {
  const label=new T.Mesh(new T.PlaneGeometry(w,h),badgeMaterial(make));
  label.position.set(x,y,z);
  label.rotation.y=angle;
  parent.add(label);
}

function addPlates(group,plate,w,frontZ,rearZ,frontY,rearY) {
  const canvas=document.createElement('canvas');
  canvas.width=320;
  canvas.height=97;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#f6edd6';
  ctx.fillRect(0,0,320,97);
  ctx.fillStyle='#35766f';
  ctx.fillRect(0,0,320,20);
  ctx.fillStyle='#f5fff6';
  ctx.textAlign='center';
  ctx.font='800 15px system-ui';
  ctx.fillText('H A R B O R L I N E',160,15,286);
  ctx.fillStyle='#19353c';
  ctx.font='900 54px monospace';
  ctx.fillText(plate,160,76,285);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  const material=new T.MeshBasicMaterial({map:texture});
  for(const [z,y,angle] of [[frontZ,frontY,Math.PI],[rearZ,rearY,0]]) {
    const face=new T.Mesh(new T.PlaneGeometry(w,w*0.303),material);
    face.position.set(0,y,z);
    face.rotation.y=angle;
    face.userData.plate=plate;
    group.add(face);
  }
}

function decorateCargo(group,model,paint,cabin,belt) {
  const {layout,w,h}=model;
  if(layout!=='pickup'&&layout!=='box'&&layout!=='flatbed') return;
  const {cargoFront:front,cargoBack:back,cargoDeck:deck}=cabin;
  const depth=back-front, middle=(front+back)/2;
  mesh(group,dark,0,deck+0.024,middle,w*0.91,0.072,depth);
  if(layout==='pickup') {
    const wall=belt-deck+0.08;
    for(const side of [-1,1]) {
      mesh(group,paint,side*w*0.452,deck+wall/2,middle,w*0.096,wall,depth);
      mesh(group,'#4e6064',side*w*0.452,deck+wall,middle,w*0.10,0.039,depth);
    }
    mesh(group,paint,0,deck+wall*0.52,back-0.07,w,wall,0.15);
    mesh(group,paint,0,deck+wall*0.55,front,w,wall,0.10);
    return;
  }
  const base=deck+0.10;
  if(layout==='box') {
    const boxHeight=h-base;
    const shade=new T.Color(paint).lerp(new T.Color('#f0e8d6'),0.53);
    mesh(group,'#'+shade.getHexString(),0,base+boxHeight/2,middle,w*0.98,boxHeight,depth);
    mesh(group,'#788e90',0,base+0.06,back+0.014,w,0.12,0.06);
    mesh(group,'#9aa9a2',0,base+boxHeight/2,back+0.014,0.065,boxHeight-0.10,0.055);
    for(const side of [-1,1]) {
      mesh(group,'#94a4a1',side*w*0.492,base+0.14,middle,0.035,0.20,depth);
      mesh(group,'#94a4a1',side*w*0.492,h-0.11,middle,0.035,0.16,depth);
      wordmark(group,model.make,side*w*0.495,base+boxHeight*0.62,middle,Math.min(depth*0.49,1.40),0.42,side*Math.PI/2);
    }
    return;
  }
  mesh(group,'#857866',0,base-0.025,middle,w*0.86,0.10,depth-0.06);
  for(const side of [-1,1]) {
    for(const t of [0.12,0.5,0.88]) {
      mesh(group,paint,side*w*0.44,base+0.28,front+t*depth,0.12,0.55,0.16);
    }
    mesh(group,'#6c655b',side*w*0.445,base+0.44,middle,0.10,0.12,depth*0.93);
  }
  mesh(group,'#74675a',0,base+0.33,front+0.16,w*0.76,0.59,0.22);
}

export function decorateVehicle(group,model,paint,cabin,floor,belt,plate) {
  const {layout,w,l,make}=model;
  const truck=layout==='box'||layout==='flatbed';
  const front=-l*0.484;
  const rear=l*0.484;
  const tall=truck||layout==='pickup';
  const lamps=tall?0.20:0.115;
  const height=truck?floor+0.31:belt-0.095;
  const headZ=front-(truck?0.016:0.024);
  const tailY=truck?floor+0.23:belt-0.097;
  decorateCargo(group,model,paint,cabin,belt);
  const lights=[];

  for(const side of [-1,1]) {
    const x=side*w*(layout==='porsche'?0.30:0.34);
    if(layout==='porsche') {
      const light=mesh(group,'#fff0c6',x,height+0.105,headZ+0.105,w*0.153,0.17,0.22,headlamp);
      light.rotation.x=0.35;
      lights.push({side,mesh:light,material:light.material});
    } else {
      const light=mesh(group,'#fff1ca',x,height,headZ+(layout==='audi'?0.038:0),w*(layout==='bmw'?0.19:0.22),lamps,0.065);
      if(layout==='audi') light.rotation.z=side*0.13;
      if(layout==='bmw') mesh(group,'#3f5a61',x,height-0.036,headZ-0.02,w*0.17,0.032,0.045);
      lights.push({side,mesh:light,material:light.material});
    }
    mesh(group,'#ef5960',side*w*0.334,tailY,rear+0.023,w*(tall?0.16:0.23),tall?0.15:0.095,0.065);
    mesh(group,paint,side*w*0.505,belt+0.14,cabin.doorFront+0.12,0.24,0.095,0.17);
  }
  if(layout==='bmw') {
    for(const side of [-1,1]) mesh(group,dark,side*w*0.077,height-0.035,headZ-0.002,w*0.13,0.18,0.055);
  } else {
    const mouth=layout==='audi'?0.49:truck?0.54:0.39;
    mesh(group,dark,0,height-(layout==='porsche'?0.11:0.02),headZ, w*mouth,layout==='audi'?0.25:tall?0.23:0.14,0.074);
    if(layout==='audi'||tall) mesh(group,'#829193',0,height+0.037,headZ-0.047,w*mouth*0.89,0.021,0.024);
  }
  if(layout==='porsche'||layout==='audi') mesh(group,'#e85c64',0,tailY+0.008,rear+0.034,w*0.69,0.047,0.051);
  if(layout==='audi') mesh(group,dark,0,belt-0.24,rear+0.024,w*0.78,0.079,0.08);
  if(model.taxi) mesh(group,'#fff2a3',0,cabin.height+0.09,cabin.seatZ,0.38,0.16,0.25);
  addPlates(group,plate,truck?0.66:0.57,headZ-0.057,rear+0.061,floor+0.19,floor+0.18);
  wordmark(group,make,0,tailY+0.112,rear+0.050,w*0.31,0.125);
  wordmark(group,make,0,height+0.155,headZ-0.052,w*0.22,0.098,Math.PI);
  return lights;
}
