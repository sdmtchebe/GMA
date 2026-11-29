import * as T from 'three';
import {solids} from './world.js';

const box=new T.BoxGeometry();
const tire=new T.CylinderGeometry(0.5,0.5,1,24).rotateZ(Math.PI/2);
const chrome=new T.MeshStandardMaterial({color:'#d2d3ca',metalness:0.88,roughness:0.23});
const rubber=new T.MeshStandardMaterial({color:'#1a2225',roughness:0.91});
const glass=new T.MeshPhysicalMaterial({color:'#759aa3',metalness:0.1,roughness:0.1,transparent:true,opacity:0.38,depthWrite:false,side:T.DoubleSide});
const gold=new T.MeshStandardMaterial({color:'#d2a969',metalness:0.8,roughness:0.28});
const black=new T.MeshStandardMaterial({color:'#192529',metalness:0.35,roughness:0.39});
const head=new T.MeshBasicMaterial({color:'#fff2d3',toneMapped:false});
const tail=new T.MeshBasicMaterial({color:'#e85851',toneMapped:false});
const floorMat=new T.MeshStandardMaterial({color:'#d8cfc0',roughness:0.21,metalness:0.18});
const pedestalMat=new T.MeshStandardMaterial({color:'#252e30',roughness:0.28,metalness:0.55});
const frontFace=new T.CylinderGeometry(0.5,0.5,1,32);
function part(parent,mat,x,y,z,w,h,d,geometry=box) {
  const item=new T.Mesh(geometry,mat);
  item.position.set(x,y,z);
  item.scale.set(w,h,d);
  parent.add(item);
  return item;
}
function wedge(parent,material,w,h,depth,y,z,roof=false) {
  const geometry=new T.BufferGeometry();
  const upper=roof?0.73:0.85;
  geometry.setAttribute('position',new T.Float32BufferAttribute([
    -w/2,0,-depth/2,w/2,0,-depth/2,w/2,0,depth/2,-w/2,0,depth/2,
    -w*upper/2,h,-depth*0.30,w*upper/2,h,-depth*0.30,w*upper/2,h,depth*0.34,-w*upper/2,h,depth*0.34
  ],3));
  geometry.setIndex([0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]);
  geometry.computeVertexNormals();
  const object=new T.Mesh(geometry,material);
  object.position.set(0,y,z);
  parent.add(object);
}
function wheel(parent,side,z,radius) {
  const x=side*0.94;
  part(parent,rubber,x,radius,z,0.29,radius*2,radius*2,tire);
  part(parent,chrome,x+side*0.152,radius,z,0.02,radius*1.44,radius*1.44,tire);
  part(parent,black,x+side*0.165,radius,z,0.02,radius*1.09,radius*1.09,tire);
  for(let i=0;i<10;i++) {
    const angle=i*Math.PI/5;
    const spoke=part(parent,chrome,x+side*0.179,radius+Math.cos(angle)*radius*0.32,
      z+Math.sin(angle)*radius*0.32,0.018,radius*0.44,0.035);
    spoke.rotation.x=angle;
  }
  part(parent,gold,x+side*0.19,radius,z,0.025,radius*0.23,radius*0.23,tire);
}
function makeCar(parent,type,x,z) {
  const car=new T.Group();
  car.position.set(x,0.29,z);
  car.rotation.y=Math.PI;
  parent.add(car);
  const sport=type==='ferrari';
  const premium=type==='rolls';
  const color=sport?'#bd1730':premium?'#e5dcc8':'#687484';
  const paint=new T.MeshPhysicalMaterial({
    color,emissive:color,emissiveIntensity:0.23,metalness:0.42,roughness:sport?0.18:0.24,clearcoat:1,clearcoatRoughness:0.09
  });
  const length=sport?4.45:5.0, width=sport?2.03:1.98;
  const belt=sport?0.64:0.84;
  const radius=sport?0.36:0.39;
  part(car,black,0,0.27,0,width*0.93,0.15,length*0.94);
  wedge(car,paint,width,belt-0.30,length,0.30,0);
  const roofHeight=sport?0.54:0.74;
  const cabinDepth=sport?1.72:2.56;
  const cabinZ=sport?0.03:0.24;
  wedge(car,glass,width*0.82,roofHeight,cabinDepth,belt,cabinZ,true);
  part(car,paint,0,belt+roofHeight-0.035,cabinZ+0.03,width*0.63,0.07,cabinDepth*0.62);
  for(const side of [-1,1]) {
    wheel(car,side,-length*0.30,radius);
    wheel(car,side,length*0.30,radius);
    part(car,head,side*width*0.32,belt-0.17,-length*0.48,width*(sport?0.22:0.20),sport?0.075:0.13,0.04);
    part(car,tail,side*width*0.33,belt-0.18,length*0.48,width*0.18,0.09,0.04);
    part(car,chrome,side*width*0.47,belt-0.09,0,0.035,0.025,length*0.56);
    part(car,paint,side*width*0.48,belt+0.09,-0.35,0.23,0.10,0.19);
    for(const seatZ of [-0.12,0.70]) {
      part(car,new T.MeshStandardMaterial({color:premium?'#d5b88d':'#c49b76',roughness:0.73}),
        side*0.37,belt+0.14,cabinZ+seatZ,0.45,0.35,0.18);
    }
  }
  if(sport) {
    part(car,black,0,0.40,-length*0.495,width*0.70,0.18,0.04);
    part(car,gold,0,0.61,-length*0.51,0.10,0.10,0.02);
    part(car,black,0,0.49,length*0.47,width*0.73,0.12,0.06);
    part(car,black,0,belt+0.10,length*0.43,width*0.86,0.06,0.22);
  } else {
    part(car,black,0,0.58,-length*0.498,width*(premium?0.39:0.53),0.48,0.05);
    for(let i=-5;i<=5;i++) part(car,chrome,i*(premium?0.060:0.075),0.58,-length*0.51,0.018,0.41,0.025);
    part(car,chrome,0,0.86,-length*0.49,0.12,0.18,0.08,frontFace);
    part(car,chrome,0,0.88,length*0.48,width*0.37,0.035,0.025);
  }
}
function label(text,color='#e8d5a9') {
  const canvas=document.createElement('canvas');
  canvas.width=768;canvas.height=128;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#20282a';ctx.fillRect(0,0,768,128);
  ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='600 58px Georgia';ctx.fillText(text,384,64,724);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  return new T.MeshBasicMaterial({map:texture});
}
export function buildShowroom(scene,city) {
  const building=city.buildings.find(item=>item.showroom);
  const {x,z,w,d}=building;
  const gallery=new T.Group();
  gallery.position.set(x,0,z);
  scene.add(gallery);
  const windowZ=d/2-0.075;
  const doorX=w/2-1.65,doorWidth=2.35;
  const barrier=(lx,lz,width,depth,height=5.7)=>{
    const collider={x:x+lx,z:z+lz,hx:width/2,hz:depth/2,height};
    solids.push(collider);
    return collider;
  };
  barrier(-w/2+0.12,0,0.24,d);
  barrier(w/2-0.12,0,0.24,d);
  barrier(0,-d/2+0.12,w,0.24);
  const leftEdge=-w/2,rightEdge=w/2;
  const doorLeft=doorX-doorWidth/2,doorRight=doorX+doorWidth/2;
  barrier((leftEdge+doorLeft)/2,windowZ,doorLeft-leftEdge,0.18);
  barrier((doorRight+rightEdge)/2,windowZ,rightEdge-doorRight,0.18);
  const doorway=barrier(doorX,windowZ,doorWidth,0.18,2.8);
  part(gallery,floorMat,0,0.20,0,w-0.15,0.14,d-0.15);
  part(gallery,new T.MeshStandardMaterial({color:'#342f2b',roughness:0.8}),0,2.85,-d/2+0.18,w-0.3,5.5,0.20);
  part(gallery,new T.MeshStandardMaterial({color:'#55544b',roughness:0.75}),-w/2+0.12,2.85,0,0.24,5.5,d);
  part(gallery,new T.MeshStandardMaterial({color:'#55544b',roughness:0.75}),w/2-0.12,2.85,0,0.24,5.5,d);
  part(gallery,black,0,5.58,0,w,0.18,d);
  for(let i=-4;i<=4;i++) part(gallery,chrome,i*w/9,0.279,0,0.012,0.012,d-0.3);
  const spacing=Math.min(4.7,(w-3)/2.4);
  for(const [i,type] of ['rolls','ferrari','maybach'].entries()) {
    const px=(i-1)*spacing,pz=windowZ-3.25;
    part(gallery,pedestalMat,px,0.24,pz,2.8,0.14,5.65);
    part(gallery,gold,px,0.315,pz,2.78,0.025,5.63);
    part(gallery,pedestalMat,px,0.334,pz,2.69,0.025,5.54);
    barrier(px,pz,2.8,5.65,1.5);
    makeCar(gallery,type,px,pz);
    const name=new T.Mesh(new T.PlaneGeometry(2.35,0.32),label(
      type==='rolls'?'ROLLS-ROYCE':type==='maybach'?'MAYBACH':'FERRARI'));
    name.position.set(px,0.49,windowZ-0.30);
    gallery.add(name);
  }
  const paneMaterial=new T.MeshPhysicalMaterial({
    color:'#c3e1dd',metalness:0.15,roughness:0.08,transparent:true,opacity:0.12,depthWrite:false,side:T.DoubleSide
  });
  function paneSegment(start,end) {
    const pane=new T.Mesh(new T.PlaneGeometry(end-start,5.1),paneMaterial);
    pane.position.set((start+end)/2,2.90,windowZ);
    gallery.add(pane);
  }
  paneSegment(leftEdge+0.19,doorLeft);
  paneSegment(doorRight,rightEdge-0.19);
  paneSegment(doorLeft,doorRight); // Upper transom is masked by the doors below.
  const transom=gallery.children[gallery.children.length-1];
  transom.scale.y=(5.1-2.55)/5.1;
  transom.position.y=4.175;
  for(let i=-2;i<=2;i++) {
    const xx=i*(w-0.55)/4;
    if(xx>doorLeft-0.08&&xx<doorRight+0.08) continue;
    part(gallery,chrome,xx,2.90,windowZ+0.015,0.09,5.2,0.10);
  }
  part(gallery,black,(leftEdge+doorLeft)/2,0.33,windowZ,doorLeft-leftEdge,0.25,0.18);
  part(gallery,black,(doorRight+rightEdge)/2,0.33,windowZ,rightEdge-doorRight,0.25,0.18);
  part(gallery,black,0,5.52,windowZ,w,0.29,0.18);
  for(const side of [-1,1]) part(gallery,chrome,doorX+side*doorWidth/2,1.65,windowZ,0.10,2.95,0.16);
  part(gallery,chrome,doorX,3.05,windowZ,doorWidth,0.12,0.16);
  part(gallery,gold,doorX,0.27,windowZ,doorWidth,0.035,0.46);
  const doors=[];
  for(const side of [-1,1]) {
    const panel=new T.Group();
    panel.position.set(doorX+side*doorWidth/4,0,windowZ+0.04);
    gallery.add(panel);
    part(panel,paneMaterial,0,1.62,0,doorWidth/2-0.05,2.72,0.045);
    for(const edge of [-1,1]) part(panel,chrome,edge*(doorWidth/4-0.04),1.62,0.04,0.055,2.74,0.07);
    part(panel,chrome,0,0.28,0.04,doorWidth/2,0.07,0.07);
    part(panel,chrome,0,2.98,0.04,doorWidth/2,0.07,0.07);
    part(panel,gold,-side*0.13,1.35,0.09,0.05,0.52,0.07);
    doors.push({panel,side});
  }
  const marquee=new T.Mesh(new T.PlaneGeometry(Math.min(w-0.8,12),0.94),label('A U R U M   M O T O R   G A L L E R Y'));
  marquee.position.set(0,5.05,windowZ+0.11);
  gallery.add(marquee);
  for(let i=-2;i<=2;i++) {
    part(gallery,head,i*2.8,5.45,windowZ-2.7,1.6,0.025,0.10);
    part(gallery,head,i*2.8,5.45,windowZ-5.4,1.6,0.025,0.10);
  }
  // Reception, finishes and planting give the gallery a lived-in interior.
  for(let i=-3;i<=3;i++) part(gallery,gold,i*2,2.9,-d/2+0.32,0.025,5.0,0.04);
  const backSign=new T.Mesh(new T.PlaneGeometry(Math.min(8,w-2),0.75),label('A U R U M   ·   M O T O R   G A L L E R Y'));
  backSign.position.set(0,3.95,-d/2+0.32);
  gallery.add(backSign);
  for(let i=-3;i<=3;i++) part(gallery,chrome,0,0.282,i*(d-1)/7,w-0.4,0.012,0.012);
  for(const side of [-1,1]) {
    const px=side*(w/2-0.7),pz=-d/2+0.85;
    part(gallery,pedestalMat,px,0.48,pz,0.62,0.65,0.62);
    for(let j=0;j<5;j++) {
      const leaf=part(gallery,new T.MeshStandardMaterial({color:j%2?'#426d4f':'#698c61',roughness:0.9}),
        px+Math.sin(j*2.4)*0.17,1.1+j*0.10,pz+Math.cos(j*2.4)*0.17,0.28,0.75,0.12);
      leaf.rotation.z=(j-2)*0.21;
    }
  }
  const interiorLight=new T.HemisphereLight('#fff6e3','#b18e67',1.0);
  gallery.add(interiorLight);
  let opening=0;
  return {
    contains(player) {return Math.abs(player.x-x)<w/2-0.15&&Math.abs(player.z-z)<d/2-0.15;},
    cameraLimit(target,direction,distance) {
      const bounds=[[target.x,direction.x,x-w/2+0.3,x+w/2-0.3],
        [target.z,direction.z,z-d/2+0.3,z+d/2-0.3],[target.y,direction.y,0.4,5.25]];
      for(const [origin,axis,min,max] of bounds) {
        if(axis>0.001) distance=Math.min(distance,(max-origin)/axis);
        else if(axis< -0.001) distance=Math.min(distance,(min-origin)/axis);
      }
      return Math.max(0.8,distance);
    },
    update(player,dt) {
      const near=!player.car&&Math.abs(player.x-(x+doorX))<1.8&&Math.abs(player.z-(z+windowZ))<2.5;
      opening=T.MathUtils.lerp(opening,near?1:0,Math.min(1,dt*5));
      doorway.disabled=near||opening>0.65;
      for(const {panel,side} of doors) panel.position.x=doorX+side*(doorWidth/4+opening*doorWidth*0.48);
    }
  };
}
