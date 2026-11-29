import * as T from 'three';
import {shoreline,coastalLayers,onIsland} from './island.js';
import {buildCoastDetail} from './coast-detail.js';

export const roads = [-132, -66, 0, 66, 132];
export const streetNames = ['Harbor Ave', 'Juniper Ave', 'Market Ave', 'Cobalt Ave', 'Eastbank Ave'];
export const crossNames = ['Pier St', 'Palm St', 'Central St', 'Mercer St', 'Lookout St'];
const homeLot = {x:-110.5,z:109.5,w:11.5,d:9.6};
const garageLot = {x:-100.6,z:113.35,w:5.4,d:7.7};
export const home = {name:'My House',x:garageLot.x,z:122,mapX:homeLot.x,mapZ:homeLot.z,color:'#ffe2a5'};
export const destinations = [
  { name:'Mercer Market', x:10, z:56, color:'#fdac72', district:[2,2] },
  { name:'Cobalt Towers', x:76, z:-10, color:'#87c9fb', district:[3,1] },
  { name:'Juniper Gardens', x:-56, z:10, color:'#8de2a9', district:[1,2] },
  { name:'Harbor Exchange', x:-76, z:-56, color:'#f5d37f', district:[0,1] },
  { name:'Pier Plaza', x:10, z:-76, color:'#eca7d4', district:[2,0] },
  { name:'Lookout Hotel', x:76, z:122, color:'#b6a9ef', district:[3,3] },
  home,
  {name:'Aurum Motor Gallery',x:44,z:-10,color:'#f7c478'}
];

export const solids = [];
export const blocks = [];
export const signals = [];
const lamps = [];
const materials = new Map();
export const boxGeometry = new T.BoxGeometry();
const cylinder = new T.CylinderGeometry(1, 1, 1, 9);
const windowGeometry=new T.PlaneGeometry(1,1);
const detailTrees=[], detailBuildings=[], detailParks=[];
const crown = new T.IcosahedronGeometry(1, 1);
const coastalRock = new T.IcosahedronGeometry(1, 2);
{
  const positions=coastalRock.attributes.position;
  for(let i=0;i<positions.count;i++) {
    const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
    const irregular=1+0.15*Math.sin(x*9.1+z*4.8)+0.08*Math.cos(y*11.3-z*5.7);
    positions.setXYZ(i,x*irregular,y*irregular,z*irregular);
  }
  coastalRock.computeVertexNormals();
}
const gable = new T.ExtrudeGeometry(
  new T.Shape([new T.Vector2(-0.5,0),new T.Vector2(0.5,0),new T.Vector2(0,1)]),
  {depth:1,bevelEnabled:false}
).translate(0,0,-0.5);
const batches = new Map();
const dummy = new T.Object3D();
let seed = 94253;
function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
}
export const range = (a,b) => a + (b-a)*random();

export function material(color) {
  if (!materials.has(color)) materials.set(color, new T.MeshLambertMaterial({color}));
  return materials.get(color);
}

export function mesh(parent, color, x,y,z,w,h,d, geometry=boxGeometry) {
  const object = new T.Mesh(geometry, material(color));
  object.position.set(x,y,z);
  object.scale.set(w,h,d);
  parent.add(object);
  return object;
}

function batch(color,x,y,z,w,h,d,geometry=boxGeometry,angle=0,surface=null) {
  const key = geometry.id + ':' + color + ':' + surface;
  if (!batches.has(key)) batches.set(key,{geometry,color,surface,matrices:[]});
  dummy.position.set(x,y,z);
  dummy.scale.set(w,h,d);
  dummy.rotation.set(0,angle,0);
  dummy.updateMatrix();
  batches.get(key).matrices.push(dummy.matrix.clone());
}

function solid(x,z,w,d, height=3) {
  const collider={x,z,hx:w/2,hz:d/2,height};
  solids.push(collider);
  return collider;
}

function tree(x,z,color='#519779') {
  detailTrees.push({x,z,color});
  batch('#385d56',x,0.185,z,2.5,0.024,2.5,cylinder,0,'treebed');
  batch('#76514b',x,1.35,z,0.22,2.5,0.22,cylinder);
  batch(color,x,3.1,z,1.65,1.55,1.53,crown,range(0,Math.PI),'canopy');
  batch('#83b889',x-0.48,3.85,z-0.32,0.97,0.96,0.95,crown,0,'canopy');
  solid(x,z,0.48,0.48,4.5);
}

function signTexture(title, subtitle='', ink='#ffedc8', bg='#204854') {
  const canvas = document.createElement('canvas');
  canvas.width=640;
  canvas.height=subtitle ? 172 : 108;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=bg;
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.strokeStyle=ink;
  ctx.lineWidth=3;
  ctx.strokeRect(8,8,624,canvas.height-16);
  ctx.fillStyle=ink;
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.font='bold 58px system-ui';
  ctx.fillText(title,320,subtitle ? 64 : 56,590);
  if (subtitle) {
    ctx.font='700 27px system-ui';
    ctx.fillText(subtitle,320,123,590);
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  return texture;
}

function sign(scene,title,x,y,z,w,h,yaw=0,subtitle='',ink,bg) {
  const plane=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:signTexture(title,subtitle,ink,bg),side:T.DoubleSide}));
  plane.position.set(x,y,z);
  plane.rotation.y=yaw;
  scene.add(plane);
}

function tower(x,z,w,d,h,style,showroom=false) {
  const [wall,glass,trim]=style;
  batch('#376167',x,0.156,z,w+1.6,0.034,d+1.6);
  if(showroom) {
    const galleryHeight=5.7;
    batch(wall,x,(h+galleryHeight)/2+0.15,z,w,h-galleryHeight,d,boxGeometry,0,'facade');
  } else batch(wall,x,h/2+0.15,z,w,h,d,boxGeometry,0,'facade');
  detailBuildings.push({x,z,w,d,h,wall,trim,tower:true,showroom});
  if(showroom) {
    // Keep the upper tower solid while leaving the gallery floor walkable.
    const upper=solid(x,z,w,d,h+1);
    upper.bottom=5.7;
  } else solid(x,z,w,d,h+1);
  batch(trim,x,h+0.3,z,w+0.45,0.45,d+0.45);
  batch(wall,x,h+1.08,z,w*0.33,1.5,d*0.45);
  if (h>45) {
    batch(trim,x+w*0.14,h+3.95,z,0.105,4.3,0.105);
    batch('#ef8469',x+w*0.14,h+6.12,z,0.26,0.21,0.26);
  }
  const floor=2.95;
  for (let y=showroom?6.70:3.75;y<h-0.6;y+=floor) {
    batch(trim,x,y-1.06,z,w+0.07,0.13,d+0.07);
    for (const side of [-1,1]) {
      const nx=Math.floor((w-1)/2.05);
      const nz=Math.floor((d-1)/2.05);
      const color=()=>random()<0.115?'#ffd58f':random()<0.18?'#a2d0ca':glass;
      for (let i=0;i<nx;i++) batch(color(),x+(i-(nx-1)/2)*2.05,y,z+side*(d/2+0.015),1.63,1.79,1,windowGeometry,side===1?0:Math.PI,'window');
      for (let i=0;i<nz;i++) batch(color(),x+side*(w/2+0.015),y,z+(i-(nz-1)/2)*2.05,1.63,1.79,1,windowGeometry,side*Math.PI/2,'window');
    }
  }
  if(!showroom) {
    batch('#294b55',x,1.18,z+d/2+0.04,Math.min(w*0.48,6.8),2.1,0.1);
    batch(trim,x,2.44,z+d/2+0.49,Math.min(w*0.55,7.4),0.2,1);
  }
}

const houseStyles=[
  ['#e5b579','#456b69','#fdf1d6'],['#adc4c7','#41586e','#f3efdf'],
  ['#d49786','#744e54','#fff1d8'],['#b5bd91','#65735c','#fff0d2'],
  ['#c5b3ca','#65546b','#f7ead8'],['#d9c9a8','#9b6052','#fbefcd']
];

export function residentialAt(x,z) {
  return (x>=-132&&x<-66&&z>=0&&z<=132)||(x>=-66&&x<0&&z>=66&&z<=132);
}

function cottage({x,z,w,d},style,front,height) {
  const [wall,roof,trim]=style;
  const face=z+front*d/2;
  const base=0.165;
  batch('#ad9c83',x,0.194,z,w+0.68,0.06,d+0.68);
  batch(wall,x,base+height/2,z,w,height,d,boxGeometry,0,'siding');
  detailBuildings.push({x,z,w,d,h:height+0.95,wall,trim,tower:false});
  batch(roof,x,base+height,z,w+1.13,2.16,d+1.01,gable,0,'roof');
  batch(roof,x,base+height,z,w+1.13,0.18,d+1.01);
  batch(roof,x+w*0.25,base+height+1.36,z-d*0.2,0.69,1.23,0.75);
  solid(x,z,w,d,height+2.33);
  batch('#566c6c',x,1.28,face+front*0.069,1.16,2.14,0.11);
  batch(trim,x,2.48,face+front*0.11,1.71,0.13,0.27);
  batch('#c0a98f',x,0.22,face+front*0.48,2.3,0.17,0.98);
  batch(roof,x,2.77,face+front*0.56,2.64,0.20,1.16);
  for(const side of [-1,1]) {
    const wx=x+side*w*0.295;
    batch(trim,wx,1.82,face+front*0.058,2.1,1.45,0.10);
    batch('#4b7580',wx,1.82,face+front*0.119,1.76,1.18,0.044);
    batch(trim,wx,1.82,face+front*0.148,0.07,1.18,0.042);
    batch(trim,wx,1.02,face+front*0.16,2.15,0.13,0.29);
    batch(trim,x+side*(w*0.5+0.055),1.85,z,0.11,1.46,2.18);
    batch('#4b7580',x+side*(w*0.5+0.121),1.85,z,0.04,1.18,1.84);
  }
}

function garage({x,z,w,d}) {
  const wall=0.25, height=2.82, top=0.174+height;
  const [paint,roof,trim]=houseStyles[0];
  batch('#a8a3a0',x,0.184,z,w,0.058,d);
  for (const side of [-1,1]) {
    const edge=x+side*(w-wall)/2;
    batch(paint,edge,0.165+height/2,z,wall,height,d);
    solid(edge,z,wall,d,top);
    batch(trim,edge,1.41,z+d/2+0.025,0.34,2.56,0.12);
    batch('#e2d8bd',x+side*1.35,0.217,z+0.3,0.055,0.014,4.7);
  }
  batch(paint,x,0.165+height/2,z-d/2+wall/2,w,height,wall);
  solid(x,z-d/2+wall/2,w,wall,top);
  batch(trim,x,top-0.23,z+d/2-0.035,w,0.46,0.21);
  batch('#d8c398',x,2.60,z+0.52,w-0.62,0.12,0.15);
  batch(roof,x,top,z,w+0.48,0.19,d+0.42);
  batch(roof,x,top,z,w+0.48,1.29,d+0.42,gable);
  solid(x,z,w+0.48,d+0.42,top+1.29).bottom=top-0.25;
}

function residentialBlock(scene,block,isHome,index) {
  const {x,z}=block;
  block.houses=[];
  batch('#8ba87a',x,0.174,z,41.8,0.02,41.8,boxGeometry,0,'grass');
  batch('#9fb58a',x,0.188,z,0.28,0.013,42);
  batch('#9fb58a',x,0.189,z,42,0.013,0.28);
  for(const side of [-1,1]) for(const front of [-1,1]) {
    const mine=isHome&&side===-1&&front===1;
    const lot=mine?homeLot:{x:x+side*11.3,z:z+front*11,w:9.3+(index+side+front+4)%3,d:8.5};
    const style=houseStyles[mine?0:(index+side*2+front+6)%houseStyles.length];
    block.houses.push(lot);
    if(!mine) cottage(lot,style,front,3.2+(index%2===0?0.42:0));
    const porch=lot.z+front*(lot.d/2+0.33);
    const street=z+front*24.65;
    batch('#c6bbac',lot.x,0.199,(porch+street)/2,1.46,0.021,Math.abs(street-porch));
    const yardX=x+side*18.5,yardZ=z+front*18.9;
    tree(yardX,yardZ,front===1?'#8caa73':'#638f79');
    batch('#5e845e',lot.x+side*2.2,0.435,porch,0.56,0.35,0.59,crown);
  }
  if(!isHome) return;
  block.houses.push(garageLot);
  garage(garageLot);
  const front=garageLot.z+garageLot.d*0.5;
  const curb=z+25.15;
  batch('#b4ada4',garageLot.x,0.198,(front+curb)/2,garageLot.w-0.34,0.018,curb-front+0.09);
  batch('#5f6155',homeLot.x+2.1,0.94,z+23.45,0.11,1.54,0.14);
  sign(scene,'MY HOUSE',homeLot.x+2.1,1.78,z+23.45,3.16,0.92,0,'LOOKOUT ST','#ffe2a5','#254e50');
}

function benches(x,z,rotated) {
  batch('#937963',x,0.62,z,rotated?0.62:2,0.15,rotated?2:0.62,boxGeometry,0,'parkfeature');
  for(const side of [-1,1]) batch('#334d58',x+(rotated?0:side*0.73),0.33,z+(rotated?side*0.73:0),0.14,0.53,0.14,boxGeometry,0,'parkfeature');
  solid(x,z,rotated?0.62:2,rotated?2:0.62,0.72);
}

function park(x,z,plaza) {
  detailParks.push({x,z,plaza});
  batch(plaza?'#d8b5a3':'#7baf82',x,0.179,z,41,0.07,41,boxGeometry,0,plaza?'paving':'grass');
  batch('#d8c2a7',x,0.221,z,3,0.015,40);
  batch('#d8c2a7',x,0.222,z,40,0.016,3);
  batch('#d7c8b9',x,0.4,z,4.08,0.45,4.08,cylinder,0,'parkfeature');
  batch('#5cbeca',x,0.645,z,3.77,0.06,3.77,cylinder,0,'parkfeature');
  batch('#376e76',x,0.9,z,0.62,0.55,0.62,cylinder,0,'parkfeature');
  batch('#a2dee0',x,1.34,z,0.42,0.57,0.42,crown,0,'parkfeature');
  solid(x,z,6.3,6.3,1.6);
  for(const i of [-1,1]) for(const j of [-1,1]) {
    tree(x+i*14,z+j*14,plaza?'#ca806c':'#5c9d75');
    tree(x+i*17,z+j*6);
    benches(x+i*6,z+j*3.1,false);
  }
}

const litColors=['#ff3d55','#ffd264','#57ffae'];
const darkColors=['#4d2831','#5c502d','#244943'];
const lightsGeometry=new T.SphereGeometry(1,10,7);
const fallenFixtures=new Set();
const fixtureResetDelay=12;

function signalHead(scene,x,z,yaw,axis,intersection) {
  const group=new T.Group();
  group.position.set(x,0,z);
  group.rotation.y=yaw;
  scene.add(group);
  mesh(group,'#273e45',0,2.05,0,0.11,4.1,0.11,cylinder);
  mesh(group,'#23373e',0,3.62,0,0.53,1.07,0.33);
  const bulbs=litColors.map((_,i)=>{
    const bulb=new T.Mesh(lightsGeometry,new T.MeshBasicMaterial({color:darkColors[i]}));
    bulb.position.set(0,3.95-i*0.32,0.207);
    bulb.scale.set(0.119,0.119,0.053);
    group.add(bulb);
    return bulb;
  });
  const collider=solid(x,z,0.27,0.27,4.2);
  const signal={axis,intersection,bulbs,group,collider,state:-1,fall:null};
  collider.fixture=signal;
  signals.push(signal);
}

function lampPost(scene,x,z) {
  const group=new T.Group();
  group.position.set(x,0,z);
  scene.add(group);
  mesh(group,'#314851',0,2.45,0,0.10,4.65,0.10,cylinder);
  mesh(group,'#314851',-0.65,4.66,0,1.4,0.08,0.08);
  const lamp=mesh(group,'#ffe4a9',-1.32,4.63,0,0.48,0.12,0.26);
  lamp.material=new T.MeshBasicMaterial({color:'#ffe4a9'});
  const collider=solid(x,z,0.23,0.23,4.7);
  collider.fixture={group,collider,lamp,fall:null};
  lamps.push(collider.fixture);
}

export function signalState(ix,iz,axis,time) {
  const phase=(time+(ix*1.9+iz*2.7))%24;
  const offset=axis==='z'?phase:(phase+12)%24;
  return offset<9.7?2:offset<11.4?1:0;
}

export function knockDownFixture(fixture,direction,speed) {
  fixture.collider.disabled=true;
  fixture.fall={
    axis:new T.Vector3(direction.z,0,-direction.x),
    upright:fixture.group.quaternion.clone(),
    age:0,
    duration:T.MathUtils.clamp(0.62-speed*0.008,0.32,0.56)
  };
  fallenFixtures.add(fixture);
  fixture.bulbs?.forEach((bulb,i)=>bulb.material.color.set(darkColors[i]));
  fixture.lamp?.material.color.set('#626664');
}

const tilt=new T.Quaternion();
export function updateStreetFixtures(time,dt=0,canRestore=()=>true) {
  for(const fixture of fallenFixtures) {
    const fall=fixture.fall;
    fall.age+=dt;
    const progress=Math.min(1,fall.age/fall.duration);
    tilt.setFromAxisAngle(fall.axis,1.52*progress*progress);
    fixture.group.quaternion.multiplyQuaternions(tilt,fall.upright);
    if(fall.age<fixtureResetDelay||!canRestore(fixture.collider)) continue;
    fixture.group.quaternion.copy(fall.upright);
    fixture.collider.disabled=false;
    fixture.fall=null;
    fixture.state=-1;
    fixture.lamp?.material.color.set('#ffe4a9');
    fallenFixtures.delete(fixture);
  }
  for (const signal of signals) {
    if(signal.fall) continue;
    const state=signalState(...signal.intersection,signal.axis,time);
    if (state===signal.state) continue;
    signal.state=state;
    for(let i=0;i<3;i++) signal.bulbs[i].material.color.set(i===state?litColors[i]:darkColors[i]);
  }
}

function buildShore(scene) {
  const shoreSurfaces=[];
  batch('#558e9f',0,-0.62,0,1000,0.25,1000,boxGeometry,0,'water');
  for(const layer of coastalLayers) {
    const outline=new T.Shape();
    shoreline.forEach(([x,z],i)=>{
      if(i===0) outline.moveTo(x*layer.scale,-z*layer.scale);
      else outline.lineTo(x*layer.scale,-z*layer.scale);
    });
    outline.closePath();
    const geometry=layer.height===0
      ? new T.ExtrudeGeometry(outline,{depth:0.34,bevelEnabled:false}).translate(0,0,-0.34)
      : new T.ShapeGeometry(outline);
    const shore=new T.Mesh(geometry,material(layer.terrain));
    shore.rotation.x=-Math.PI/2;
    shore.position.y=layer.height;
    scene.add(shore);
    if(layer.scale===1) shoreSurfaces.push({mesh:shore,kind:'sand'});
    if(layer.scale===0.947) shoreSurfaces.push({mesh:shore,kind:'coastalGrass'});
  }
  batch('#494c59',0,0.003,0,282,0.018,282,boxGeometry,0,'asphalt');

  for(let i=0;i<440;i++) {
    const x=range(-265,265),z=range(-245,245);
    if(onIsland(x,z,1.055)) continue;
    batch(i%4===0?'#99c1c5':'#75a5b0',x,-0.478,z,range(1.5,8),0.015,range(0.055,0.17));
  }
  for(let i=0;i<shoreline.length;i++) {
    const [sx,sz]=shoreline[i];
    if(i%3===0) {
      for(let k=0;k<3;k++) {
        const x=sx*0.992+range(-2.4,2.4),z=sz*0.992+range(-2.4,2.4);
        const size=range(0.45,1.9);
        batch(k===0?'#74776f':'#99978a',x,size*0.17,z,size,size*0.45,size*0.82,coastalRock,range(0,Math.PI),'rock');
        if(onIsland(x,z,0.996)) solid(x,z,size*1.3,size*1.1,size*0.62);
      }
    }
    if(i%2===0) {
      const x=sx*0.921,z=sz*0.921;
      if(Math.abs(x)>144||Math.abs(z)>144) tree(x,z,i%4===0?'#638e73':'#549478');
    }
  }

  // A low, hazy mainland across the water gives the coast a horizon.
  batch('#7c9b9f',-17,-0.22,-313,203,0.43,23,crown);
  for(let i=0;i<16;i++){
    const x=range(-191,160),z=range(-328,-302),h=range(9,55);
    batch(i%2?'#7e96a2':'#959aa4',x,h/2-0.5,z,range(7,16),h,range(9,15));
  }
  return shoreSurfaces;
}

export function buildCity(scene) {
  scene.background=new T.Color('#a6d1df');
  scene.fog=new T.Fog('#abcdd5',100,350);
  const sky=new T.Mesh(new T.SphereGeometry(640,32,18),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{top:{value:new T.Color('#70abbc')},horizon:{value:new T.Color('#f8d4b6')},sun:{value:new T.Color('#fff1ba')}},
    vertexShader:'varying vec3 direction; void main(){ direction=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader:`uniform vec3 top; uniform vec3 horizon; uniform vec3 sun; varying vec3 direction;
      void main(){ vec3 dir=normalize(direction); float high=smoothstep(-0.04,0.55,dir.y);
      float disc=max(0.0,dot(dir,normalize(vec3(-0.56,0.25,-0.79))));
      vec3 col=mix(horizon,top,high); col=mix(col,sun,pow(disc,23.0)*0.56+smoothstep(0.9988,0.9993,disc)*0.4);
      gl_FragColor=vec4(col,1.0);
      #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder=-10;
  scene.add(sky);
  const ambient=new T.HemisphereLight('#e2f4ff','#9f817c',2.15);
  scene.add(ambient);
  const sunlight=new T.DirectionalLight('#ffdbb1',2.1);
  sunlight.position.set(-70,105,45);
  scene.add(sunlight);

  const styles=[
    ['#597982','#325b6b','#a0b4a9'],['#b2796e','#576174','#dfaa87'],
    ['#72798d','#3a5166','#b3a1a3'],['#6c998f','#365f66','#a4c5ac'],
    ['#beab8d','#596c75','#e3c6a2'],['#59728d','#3d556e','#839fb6'],
    ['#8f829e','#525873','#bba3b4']
  ];
  for(let row=0;row<4;row++) for(let col=0;col<4;col++) {
    const x=roads[col]+33,z=roads[row]+33;
    const green=(col===1&&row===2)||(col===2&&row===0);
    const block={x,z,green};
    blocks.push(block);
    batch('#c2b5a9',x,0.075,z,50,0.15,50);
    batch('#d6cbb9',x,0.156,z,49.55,0.018,49.55,boxGeometry,0,'paving');
    if(green) park(x,z,row===0);
    else if(residentialAt(x,z)) residentialBlock(scene,block,col===0&&row===3,col+row);
    else {
      for(const sx of [-1,1]) for(const sz of [-1,1]) {
        const w=range(14.8,18.9), d=range(14.8,18.7);
        let h=range(13.5,49)+(col===2||col===3?8:0);
        if(col===2&&row===2&&sx===-1&&sz===1) h=14;
        if(col===3&&row===1&&sx===1&&sz===-1) h=70;
        const style=styles[Math.floor(range(0,styles.length))];
        tower(x+sx*11,z+sz*11,w,d,h,style,col===2&&row===1&&sx===1&&sz===1);
      }
      tree(x-22,z+3);
      tree(x+22,z-3);
      tree(x+4,z+22);
      tree(x-4,z-22);
    }
    for(let t=-18;t<=18;t+=4) {
      for(const side of [-1,1]) {
        batch('#bcb0a5',x+t,0.17,z+side*23,0.045,0.012,3.6);
        batch('#bcb0a5',x+side*23,0.17,z+t,3.6,0.012,0.045);
      }
    }
  }
  for(const coord of roads) {
    for(let i=0;i<4;i++) {
      const mid=(roads[i]+roads[i+1])/2;
      for(let step=-20;step<=20;step+=5){
        batch('#dfbc78',coord,0.026,mid+step,0.13,0.012,2.55,boxGeometry,0,'paint');
        batch('#dfbc78',mid+step,0.026,coord,2.55,0.012,0.13,boxGeometry,0,'paint');
      }
      for(const offset of [-7.3,7.3]) {
        batch('#9a9891',coord+offset,0.024,mid,0.09,0.012,48);
        batch('#9a9891',mid,0.024,coord+offset,48,0.012,0.09);
      }
      const lx=coord+8.6,lz=mid+12;
      lampPost(scene,lx,lz);
    }
  }
  for(let ix=0;ix<5;ix++) for(let iz=0;iz<5;iz++) {
    const x=roads[ix],z=roads[iz];
    for(const side of [-1,1]) {
      const hasZ=iz+(side===1?1:-1)>=0&&iz+(side===1?1:-1)<5;
      const hasX=ix+(side===1?1:-1)>=0&&ix+(side===1?1:-1)<5;
      if(hasZ) {
        for(let k=-6.25;k<=6.25;k+=1.25) batch('#e5dec7',x+k,0.032,z+side*10.1,0.62,0.012,3.2,boxGeometry,0,'paint');
        batch('#d9dbce',x+side*3.65,0.034,z+side*13.35,7.1,0.015,0.2);
        signalHead(scene,x+side*8.8,z+side*7.9,side>0?0:Math.PI,'z',[ix,iz]);
      }
      if(hasX) {
        for(let k=-6.25;k<=6.25;k+=1.25) batch('#e5dec7',x+side*10.1,0.032,z+k,3.2,0.012,0.62,boxGeometry,0,'paint');
        batch('#d9dbce',x+side*13.35,0.034,z-side*3.65,0.2,0.015,7.1);
        signalHead(scene,x+side*7.9,z-side*8.8,side*Math.PI/2,'x',[ix,iz]);
      }
    }
    batch('#304951',x+9.7,1.7,z+9.7,0.09,3.4,0.09,cylinder);
    sign(scene,streetNames[ix].toUpperCase(),x+9.7,3.34,z+9.7,2.65,0.43,0);
    sign(scene,crossNames[iz].toUpperCase(),x+9.7,3.75,z+9.7,2.52,0.43,Math.PI/2);
  }
  for(const item of destinations) {
    if(!item.district) continue;
    const [col,row]=item.district;
    const x=roads[col]+33,z=roads[row]+55;
    batch('#254654',x-2.02,1.09,z,0.09,2.16,0.10);
    batch('#254654',x+2.02,1.09,z,0.09,2.16,0.10);
    sign(scene,item.name.toUpperCase(),x,2.27,z,4.85,1.31,0,'HARBORLINE',item.color);
  }
  sign(scene,'MERCER MARKET',21,4.35,54.6,10.5,2.2,0,'FRESH GOODS · EST. 1988','#ffe2b5','#874d54');

  const shoreSurfaces=buildShore(scene);
  buildCoastDetail(scene);

  const surfaces=[...shoreSurfaces];
  for(const {geometry,color,surface,matrices} of batches.values()){
    const group=new T.InstancedMesh(geometry,material(color),matrices.length);
    matrices.forEach((matrix,i)=>group.setMatrixAt(i,matrix));
    group.instanceMatrix.needsUpdate=true;
    scene.add(group);
    if(surface) surfaces.push({mesh:group,kind:surface});
  }
  batches.clear();
  return {ambient,sunlight,sky,surfaces,trees:detailTrees,buildings:detailBuildings,parks:detailParks,signals,lamps};
}
