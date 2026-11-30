import {roads,blocks,destinations,streetNames,crossNames,home} from './world.js';
import {shoreline,coastalLayers,islandMapSize,onIsland} from './island.js';
import {trackingColor} from './vehicle-registry.js';

const full=document.querySelector('#full-map');
const radar=document.querySelector('#radar');
const dialog=document.querySelector('#map-dialog');
const list=document.querySelector('#destinations');
const clear=document.querySelector('#clear-route');
const show=document.querySelector('#show-map');
const openRadar=document.querySelector('#minimap');
const close=document.querySelector('#close-map');
const info=document.querySelector('#route-info');
const north=document.querySelector('#radar-north');
const trackingSummary=document.querySelector('#tracking-summary');
const trackedPlate=document.querySelector('#tracked-plate');
const trackedDetail=document.querySelector('#tracked-detail');
const base=document.createElement('canvas');
base.width=base.height=768;
const fullSize=islandMapSize;
let onSelect, onClear, onOpen, onClose, lastMapButton;
const features=[];

export function initMap(select,clearRoute,opening,closing){
  onSelect=select;
  onClear=clearRoute;
  onOpen=opening;
  onClose=closing;
  for(const destination of destinations) {
    const button=document.createElement('button');
    button.type='button';
    const dot=document.createElement('span');
    dot.className=destination===home?'destination-dot home-icon':'destination-dot';
    dot.style.background=destination.color;
    button.append(dot,document.createTextNode(destination.name));
    button.addEventListener('click',()=>select(destination));
    list.append(button);
    features.push({destination,button});
  }
  const context=base.getContext('2d');
  paintBase(context,base.width,base.height,0,0,base.width/fullSize,true);
  show.addEventListener('click',()=>openMap(show));
  openRadar.addEventListener('click',()=>openMap(openRadar));
  close.addEventListener('click',closeMap);
  clear.addEventListener('click',()=>onClear());
  dialog.addEventListener('close',()=>lastMapButton?.focus());
  full.addEventListener('click',event=>{
    const rect=full.getBoundingClientRect();
    const rendered=Math.min(rect.width,rect.height);
    const u=(event.clientX-rect.left-(rect.width-rendered)/2)/rendered;
    const v=(event.clientY-rect.top-(rect.height-rendered)/2)/rendered;
    if(u<0||u>1||v<0||v>1) return;
    const x=(u-0.5)*fullSize,z=(v-0.5)*fullSize;
    if(!onIsland(x,z)) return;
    const close=destinations.find(d=>Math.hypot((d.mapX??d.x)-x,(d.mapZ??d.z)-z)<(d===home?8.5:4.5));
    onSelect(close||{name:'Custom waypoint',x,z,color:'#84f7cc'});
  });
}

function openMap(button) {
  if(dialog.open) return;
  lastMapButton=button;
  onOpen();
  dialog.showModal();
}
function closeMap() {
  dialog.close();
  onClose();
}
export function toggleMap() {
  if(dialog.open) closeMap();
  else openMap(show);
}
export const mapOpen=()=>dialog.open;

function drawHome(ctx,x,y,labels) {
  const size=labels?12:9;
  ctx.beginPath();
  ctx.moveTo(x-size,y-1);
  ctx.lineTo(x,y-size);
  ctx.lineTo(x+size,y-1);
  ctx.lineTo(x+size*0.73,y-1);
  ctx.lineTo(x+size*0.73,y+size*0.74);
  ctx.lineTo(x-size*0.73,y+size*0.74);
  ctx.lineTo(x-size*0.73,y-1);
  ctx.closePath();
  ctx.strokeStyle='#17343a';
  ctx.lineWidth=3.4;
  ctx.lineJoin='round';
  ctx.stroke();
  ctx.fillStyle=home.color;
  ctx.fill();
  ctx.fillStyle='#25474b';
  ctx.fillRect(x-size*0.18,y+size*0.15,size*0.36,size*0.60);
  if(labels) {
    ctx.font='800 13px system-ui';
    ctx.textAlign='right';
    ctx.lineWidth=4;
    ctx.strokeText(home.name,x-size-6,y+4);
    ctx.fillStyle=home.color;
    ctx.fillText(home.name,x-size-6,y+4);
  }
}

function paintBase(ctx,w,h,centerX,centerZ,scale,labels){
  const X=x=>w/2+(x-centerX)*scale;
  const Z=z=>h/2+(z-centerZ)*scale;
  const rect=(x,z,rw,rh,fill)=>{
    ctx.fillStyle=fill;
    ctx.fillRect(X(x),Z(z),rw*scale,rh*scale);
  };
  ctx.fillStyle='#173c48';
  ctx.fillRect(0,0,w,h);
  for(const layer of coastalLayers){
    ctx.beginPath();
    shoreline.forEach(([x,z],i)=>{
      if(i===0) ctx.moveTo(X(x*layer.scale),Z(z*layer.scale));
      else ctx.lineTo(X(x*layer.scale),Z(z*layer.scale));
    });
    ctx.closePath();
    ctx.fillStyle=layer.map;
    ctx.fill();
  }
  rect(-141,-141,282,282,'#22343e');
  for(const block of blocks){
    const {x,z,green,houses}=block;
    rect(x-25,z-25,50,50,green?'#316451':houses?'#485c54':'#355460');
    if(green) {
      rect(x-19,z-1,38,2,'#547761');
      rect(x-1,z-19,2,38,'#547761');
    } else if(houses) {
      rect(x-20.9,z-20.9,41.8,41.8,'#59745d');
      for(const lot of houses) rect(lot.x-lot.w/2,lot.z-lot.d/2,lot.w,lot.d,'#bbab84');
    } else for(const i of [-1,1])for(const j of [-1,1]) {
      rect(x+i*11-8,z+j*11-8,16,16,'#29434f');
    }
  }
  for(const r of roads) {
    rect(r-6.8,-138,13.6,276,'#445760');
    rect(-138,r-6.8,276,13.6,'#445760');
  }
  ctx.strokeStyle='#8d9c9a6b';
  ctx.lineWidth=Math.max(0.9,scale*0.29);
  ctx.setLineDash([3*scale,3*scale]);
  ctx.beginPath();
  for(const r of roads)for(let i=0;i<4;i++) {
    ctx.moveTo(X(r),Z(roads[i]+9));ctx.lineTo(X(r),Z(roads[i+1]-9));
    ctx.moveTo(X(roads[i]+9),Z(r));ctx.lineTo(X(roads[i+1]-9),Z(r));
  }
  ctx.stroke();
  ctx.setLineDash([]);
  if(labels) {
    ctx.fillStyle='#c0cfcc';
    ctx.font='600 11px system-ui';
    ctx.textAlign='center';
    for(let i=0;i<5;i++){
      ctx.fillText(streetNames[i],X(roads[i]),Z(-141));
      ctx.fillText(crossNames[i],X(-101),Z(roads[i])+4);
    }
    ctx.fillStyle='#9ec5c8';
    ctx.font='700 12px system-ui';
    ctx.fillText('WEST COVE',X(-171),Z(63));
    ctx.fillText('EAST POINT',X(181),Z(54));
    ctx.fillText('SOUTH BEACH',X(-6),Z(203));
    ctx.fillStyle='#9ce7d0';
    ctx.font='800 14px system-ui';
    ctx.fillText('↑ N',w-30,45);
  }
  for(const d of destinations) {
    if(d===home) {
      drawHome(ctx,X(home.mapX),Z(home.mapZ),labels);
      continue;
    }
    ctx.fillStyle=d.color;
    ctx.beginPath();
    ctx.arc(X(d.x),Z(d.z),labels?5.5:4.3,0,Math.PI*2);
    ctx.fill();
  }
}

function drawTrackedCar(ctx,x,z,plate) {
  ctx.save();
  ctx.translate(x,z);
  ctx.rotate(Math.PI/4);
  ctx.fillStyle='#1f3941';
  ctx.strokeStyle=trackingColor;
  ctx.lineWidth=3;
  ctx.fillRect(-7,-7,14,14);
  ctx.strokeRect(-7,-7,14,14);
  ctx.fillStyle=trackingColor;
  ctx.fillRect(-2,-2,4,4);
  ctx.restore();
  if(plate) {
    ctx.font='800 13px ui-monospace,monospace';
    ctx.textAlign='center';
    ctx.strokeStyle='#183139';
    ctx.lineWidth=4;
    ctx.strokeText(plate,x,z-15);
    ctx.fillStyle=trackingColor;
    ctx.fillText(plate,x,z-15);
  }
}

function overlays(ctx,w,h,centerX,centerZ,scale,point,yaw,route,plotCars,track,radarView=false){
  const X=x=>w/2+(x-centerX)*scale;
  const Z=z=>h/2+(z-centerZ)*scale;
  if(plotCars) for(const car of plotCars) {
    ctx.fillStyle='#d7e3dba3';
    ctx.fillRect(X(car.x)-2,Z(car.z)-2,4,4);
  }
  const end=route.at(-1);
  if(end){
    ctx.beginPath();
    ctx.moveTo(X(route[0].x),Z(route[0].z));
    for(const p of route.slice(1)) ctx.lineTo(X(p.x),Z(p.z));
    ctx.lineJoin='round';
    ctx.lineCap='round';
    ctx.lineWidth=10;
    ctx.strokeStyle='#163b3c';
    ctx.stroke();
    ctx.lineWidth=5;
    ctx.strokeStyle=track?trackingColor:'#80f4c7';
    ctx.stroke();
    if(!track) {
      ctx.beginPath();
      ctx.arc(X(end.x),Z(end.z),8,0,Math.PI*2);
      ctx.fillStyle='#163b3c';
      ctx.fill();
      ctx.lineWidth=3.5;
      ctx.stroke();
    }
  }
  if(track&&!radarView) {
    const x=Math.max(15,Math.min(w-15,X(track.x)));
    const z=Math.max(22,Math.min(h-15,Z(track.z)));
    drawTrackedCar(ctx,x,z,plotCars?null:track.registration.plate);
  }
  ctx.save();
  ctx.translate(X(point.x),Z(point.z));
  ctx.rotate(yaw);
  ctx.beginPath();
  ctx.moveTo(0,-12);ctx.lineTo(8,7);ctx.lineTo(0,4);ctx.lineTo(-8,7);ctx.closePath();
  ctx.fillStyle='#fff7de';
  ctx.strokeStyle='#142831';
  ctx.lineWidth=2.7;
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

let active;
export function drawMaps(point,yaw,route,target,remaining,cars,arrived,track,missionCar=null) {
  const ctx=radar.getContext('2d');
  const {width:w,height:h}=radar;
  const scale=2.55;
  ctx.fillStyle='#173c48';
  ctx.fillRect(0,0,w,h);
  ctx.save();
  ctx.translate(w/2,h/2);
  ctx.rotate(-yaw);
  ctx.translate(-w/2,-h/2);
  paintBase(ctx,w,h,point.x,point.z,scale,false);
  overlays(ctx,w,h,point.x,point.z,scale,point,yaw,route,cars,track,true);
  ctx.restore();
  if(track) {
    const dx=(track.x-point.x)*scale,dz=(track.z-point.z)*scale;
    const x=w/2+Math.cos(yaw)*dx+Math.sin(yaw)*dz;
    const z=h/2-Math.sin(yaw)*dx+Math.cos(yaw)*dz;
    drawTrackedCar(ctx,Math.max(15,Math.min(w-15,x)),Math.max(15,Math.min(h-15,z)),null);
  }
  if(missionCar) {
    const dx=(missionCar.x-point.x)*scale,dz=(missionCar.z-point.z)*scale;
    const x=Math.max(12,Math.min(w-12,w/2+Math.cos(yaw)*dx+Math.sin(yaw)*dz));
    const y=Math.max(12,Math.min(h-12,h/2-Math.sin(yaw)*dx+Math.cos(yaw)*dz));
    missionDot(ctx,x,y);
  }
  north.style.transform='rotate('+(-yaw)+'rad)';
  if(dialog.open) {
    const big=full.getContext('2d');
    big.drawImage(base,0,0);
    overlays(big,full.width,full.height,0,0,full.width/fullSize,point,yaw,route,null,track);
    if(missionCar) missionDot(big,full.width/2+missionCar.x*full.width/fullSize,full.height/2+missionCar.z*full.height/fullSize);
  }
  const distance=track?Math.round(Math.hypot(track.x-point.x,track.z-point.z)):0;
  const label=track?'Live · '+track.registration.plate+' · '+distance+' m':
    target?(arrived?'Arrived · '+target.name:target.name+' · '+Math.round(remaining)+' m'):'Select a destination';
  if(info.textContent!==label) info.textContent=label;
  trackingSummary.hidden=!track;
  if(track) {
    const caption='Live · '+track.registration.plate;
    const detail=track.model.name+' · '+distance+' m away';
    if(trackedPlate.textContent!==caption) trackedPlate.textContent=caption;
    if(trackedDetail.textContent!==detail) trackedDetail.textContent=detail;
  }
  if((track??target)!==active) {
    active=track??target;
    clear.disabled=!active;
    clear.textContent=track?'Stop tracking':'Clear route';
    for(const {destination,button} of features) {
      button.classList.toggle('active',destination===active);
      button.setAttribute('aria-pressed',String(destination===active));
    }
  }
}

function missionDot(ctx,x,y) {
  ctx.save();ctx.beginPath();ctx.arc(x,y,8,0,Math.PI*2);
  ctx.fillStyle='#39bfff';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#e5faff';ctx.stroke();ctx.restore();
}
