import * as T from 'three';
import {mesh,solids} from './world.js';

const X=-110.5,Z=109.5;
const front=4.8,back=-4.8,half=5.75,base=0.17;
const glass=new T.MeshPhongMaterial({color:'#a4d6dc',transparent:true,opacity:0.25,depthWrite:false,side:T.DoubleSide,shininess:100});
const cylinder=new T.CylinderGeometry(0.5,0.5,1,14);
const globe=new T.SphereGeometry(0.5,12,8);
const roofGeometry=new T.ExtrudeGeometry(new T.Shape([
  new T.Vector2(-0.5,0),new T.Vector2(0.5,0),new T.Vector2(0,1)
]),{depth:1,bevelEnabled:false}).translate(0,0,-0.5);

function barrier(x,z,w,d,height=3.4) {
  const collider={x:X+x,z:Z+z,hx:w/2,hz:d/2,height};
  solids.push(collider);
  return collider;
}

export function buildHome(scene) {
  const house=new T.Group();
  house.position.set(X,0,Z);
  scene.add(house);
  const put=(c,x,y,z,w,h,d,g)=>mesh(house,c,x,y,z,w,h,d,g);
  const wall=(x,z,w,d)=>{
    put('#e3b47d',x,1.76,z,w,3.2,d);
    barrier(x,z,w,d);
  };
  put('#b1a38a',0,0.19,0,11.8,0.08,9.9);
  put('#bd9872',0,0.235,0,11.15,0.035,9.2);
  for(let i=-12;i<=12;i++) put(i%2?'#b18d6c':'#c7a47d',i*0.44,0.258,0,0.012,0.008,9.1);
  wall(-half+0.12,0,0.24,9.6);
  wall(half-0.12,0,0.24,9.6);
  wall(0,back+0.12,11.5,0.24);
  for(const side of [-1,1]) {
    barrier(side*3.42,front-0.12,4.65,0.24);
    put('#e3b47d',side*1.80,1.76,front-0.12,1.35,3.2,0.24);
    put('#e3b47d',side*5.12,1.76,front-0.12,1.26,3.2,0.24);
    put('#e3b47d',side*3.55,0.59,front-0.12,2.15,0.86,0.24);
    put('#e3b47d',side*3.55,2.88,front-0.12,2.15,0.96,0.24);
  }
  put('#e3b47d',0,2.91,front-0.12,2.2,0.9,0.24);
  put('#f3e6c9',0,2.46,front-0.30,2.45,0.16,0.16);
  for(const side of [-1,1]) {
    put('#f3e6c9',side*1.12,1.33,front-0.30,0.13,2.25,0.16);
    for(const wx of [-3.55,3.55]) {
      put('#f5e8ce',wx,1.11,front+0.015,1.9,0.10,0.10);
      put('#f5e8ce',wx,2.47,front+0.015,1.9,0.10,0.10);
      const pane=put('#618d91',wx,1.79,front+0.08,1.68,1.22,0.04);
      pane.material=glass;
      put('#f5e8ce',wx,1.79,front+0.11,0.065,1.25,0.06);
      put('#f5e8ce',wx,1.79,front+0.11,1.72,0.065,0.06);
    }
    break;
  }
  // Interior-facing windows sit on the inner wall surface and show the room side of the glass.
  for(const wx of [-3.55,3.55]) {
    put('#e5d8b8',wx,1.11,front-0.255,1.92,0.09,0.055);
    put('#e5d8b8',wx,2.46,front-0.255,1.92,0.09,0.055);
    const pane=put('#789fa3',wx,1.78,front-0.29,1.68,1.22,0.025);
    pane.material=glass;
    put('#f9e9cc',wx,1.78,front-0.32,0.055,1.25,0.035);
    put('#f9e9cc',wx,1.78,front-0.32,1.70,0.055,0.035);
  }
  const roof=new T.Group();
  house.add(roof);
  mesh(roof,'#456b69',0,3.38,0,12.63,2.16,10.61,roofGeometry);
  mesh(roof,'#456b69',0,3.36,0,12.63,0.18,10.61);
  mesh(roof,'#527975',2.9,4.74,-2,0.7,1.23,0.75);
  const ceiling=put('#e9dfc8',0,3.35,0,11.2,0.08,9.3);
  ceiling.visible=false;
  const door=new T.Group();
  door.position.set(-1.02,base,front-0.15);
  house.add(door);
  mesh(door,'#425f5c',1.0,1.09,0,2.0,2.18,0.11);
  mesh(door,'#b8d5c7',1.0,1.55,0.065,1.46,0.75,0.035);
  mesh(door,'#f3e4c4',1.0,1.55,0.089,0.045,0.76,0.04);
  mesh(door,'#d8bf86',1.76,1.04,0.12,0.09,0.09,0.08,globe);
  const doorway=barrier(0,front-0.15,2.0,0.13,2.3);
  const roofCollider=barrier(0,0,12.2,10.1,5.4);
  roofCollider.bottom=3.34;
  put('#bba286',0,0.22,front+0.42,2.3,0.15,0.95);
  put('#665447',0,0.265,3.35,1.45,0.02,0.7);

  // Living area.
  put('#a8b8a7',-2.75,0.27,1.15,4.25,0.025,3.35);
  put('#e6d6ba',-3.6,0.63,2.0,2.75,0.63,0.92);
  put('#d2bda0',-3.6,1.05,2.34,2.75,0.72,0.22);
  for(const side of [-1,1]) {
    put('#d2bda0',-3.6+side*1.25,0.85,2,0.24,0.60,0.96);
    put(side===1?'#cb8b6e':'#7a9f98',-3.6+side*0.65,1.03,2.14,0.67,0.38,0.18);
  }
  barrier(-3.6,2,2.8,1.0,1.4);
  put('#83684f',-3.0,0.66,0.24,1.75,0.13,0.90);
  for(const x of [-3.72,-2.28]) for(const z of [-0.07,0.55]) put('#5e5146',x,0.38,z,0.08,0.56,0.08);
  barrier(-3.0,0.24,1.75,0.90,0.8);
  put('#f6e6c9',-3.1,0.755,0.24,0.45,0.045,0.32);
  put('#536d68',-2.62,0.79,0.13,0.14,0.12,0.14,cylinder);
  put('#5a554a',-5.28,0.65,-1.9,0.65,0.93,2.6);
  barrier(-5.28,-1.9,0.7,2.6,1.2);
  const tv=put('#263438',-5.08,1.54,-1.90,0.11,1.08,1.82);
  const screen=put('#283d43',-5.005,1.54,-1.9,0.025,0.91,1.64);
  const screenMat=new T.MeshBasicMaterial({color:'#283d43'});
  screen.material=screenMat;
  for(let i=0;i<3;i++) put(['#bc7b60','#e1c899','#708b80'][i],-5.00,0.57,-2.65+i*0.55,0.16,0.31,0.31);
  put('#b39d7a',-4.96,1.02,3.9,0.65,1.42,0.65,cylinder);
  const lampBulb=put('#f4d89e',-4.96,2.24,3.9,0.72,0.48,0.72,cylinder);
  lampBulb.material=new T.MeshBasicMaterial({color:'#f4d89e'});
  const lampGlow=new T.PointLight('#ffc887',1.2,8,2);
  lampGlow.position.set(-4.96,2.35,3.9);
  house.add(lampGlow);

  // Kitchen and dining area.
  put('#779289',2.5,0.27,-2.72,5.3,0.025,3.6);
  put('#d9d0ba',3.05,0.65,-4.37,4.75,0.96,0.72);
  put('#9b8870',3.05,1.16,-4.37,4.85,0.12,0.84);
  barrier(3.05,-4.37,4.85,0.82,1.25);
  for(let i=0;i<4;i++) {
    put('#ebe0c9',1.32+i*1.15,0.65,-3.98,1.04,0.78,0.045);
    put('#826e56',1.70+i*1.15,0.76,-3.94,0.08,0.08,0.045);
    put('#e4dbca',1.32+i*1.15,2.35,-4.55,1.03,0.70,0.35);
  }
  put('#a9b7b4',4.75,1.26,-4.28,0.72,0.055,0.46);
  put('#7b8f8d',4.93,1.48,-4.57,0.06,0.42,0.06);
  const fridgeDoor=new T.Group();
  fridgeDoor.position.set(5.25,0.25,-3.60);
  house.add(fridgeDoor);
  put('#c7d4d0',5.12,1.32,-3.94,0.82,2.13,1.05);
  mesh(fridgeDoor,'#dae5de',-0.54,1.05,0,1.08,2.1,0.10);
  mesh(fridgeDoor,'#8ca29d',-0.91,1.18,0.08,0.07,0.48,0.06);
  barrier(5.12,-3.94,0.86,1.1,2.4);
  put('#9b7654',2.1,0.98,0.1,2.0,0.12,1.25);
  for(const sx of [-0.78,0.78]) for(const sz of [-0.43,0.43]) put('#675746',2.1+sx,0.60,0.1+sz,0.1,0.76,0.1);
  barrier(2.1,0.1,2.0,1.25,1.1);
  for(const sx of [-1,1]) {
    put('#d4b68d',2.1+sx*1.42,0.63,0.1,0.66,0.11,0.70);
    put('#bd9b75',2.1+sx*1.73,0.96,0.1,0.12,0.72,0.70);
  }
  put('#f2e2c2',2.1,1.065,0.1,0.34,0.04,0.34,cylinder);
  put('#92a8a2',2.1,1.18,0.1,0.18,0.23,0.18,cylinder);
  put('#7b9d79',2.1,1.39,0.1,0.42,0.37,0.42,globe);

  // Sleeping nook.
  put('#bba89b',3.35,0.45,2.85,3.0,0.44,2.85);
  put('#e5ddd0',3.35,0.72,2.85,2.92,0.18,2.72);
  put('#729491',3.35,0.83,2.48,2.92,0.08,1.9);
  put('#f6ead9',2.68,0.86,3.72,1.05,0.16,0.50);
  put('#f6ead9',4.02,0.86,3.72,1.05,0.16,0.50);
  barrier(3.35,2.85,3.0,2.85,1.0);
  put('#765d49',1.35,0.58,3.8,0.72,0.75,0.65);
  put('#e6c391',1.35,1.02,3.8,0.4,0.19,0.4,cylinder);
  put('#425e59',0,2.12,-4.63,2.0,0.95,0.09);
  put('#c9a978',0,2.12,-4.56,1.74,0.68,0.04);
  put('#86a99c',-0.2,2.12,-4.52,0.9,0.46,0.02);

  const actions=[
    {name:'door',x:0,z:front,label:()=>doorOpen?'Close front door':'Open front door',activate(){
      if(doorOpen&&Math.abs(playerLocal.x)<1.35&&Math.abs(playerLocal.z-front)<0.60) return 'Step clear of the doorway';
      doorOpen=!doorOpen;
      doorway.disabled=doorOpen;
      return doorOpen?'Front door opened':'Front door closed';
    }},
    {name:'tv',x:-4.55,z:-1.9,label:()=>tvOn?'Turn TV off':'Turn TV on',activate(){
      tvOn=!tvOn;
      screenMat.color.set(tvOn?'#6ba8bc':'#283d43');
      return tvOn?'TV on':'TV off';
    }},
    {name:'lamp',x:-4.96,z:3.9,label:()=>lampOn?'Turn lamp off':'Turn lamp on',activate(){
      lampOn=!lampOn;
      lampGlow.visible=lampOn;
      lampBulb.material.color.set(lampOn?'#f4d89e':'#8c8577');
      return lampOn?'Lamp on':'Lamp off';
    }},
    {name:'fridge',x:4.45,z:-3.35,label:()=>fridgeOpen?'Close refrigerator':'Open refrigerator',activate(){
      fridgeOpen=!fridgeOpen;
      return fridgeOpen?'Refrigerator opened':'Refrigerator closed';
    }},
    {name:'bed',x:1.55,z:2.95,label:()=> 'Rest and restore health',activate(player){
      player.health=100;player.recoverIn=0;
      return 'Rested · health restored';
    }}
  ];
  let doorOpen=false,tvOn=false,lampOn=true,fridgeOpen=false;
  const playerLocal={x:0,z:0};
  function nearby(player) {
    playerLocal.x=player.x-X;playerLocal.z=player.z-Z;
    let best=null,bestDistance=1.75;
    for(const action of actions) {
      const distance=Math.hypot(playerLocal.x-action.x,playerLocal.z-action.z);
      if(distance<bestDistance) {best=action;bestDistance=distance;}
    }
    return best;
  }
  return {
    nearby,
    contains(player) {
      return Math.abs(player.x-X)<half-0.15&&player.z>Z+back+0.1&&player.z<Z+front-0.1;
    },
    cameraLimit(target,direction,distance) {
      const bounds=[[target.x,direction.x,X-half+0.35,X+half-0.35],
        [target.z,direction.z,Z+back+0.35,Z+front-0.35],
        [target.y,direction.y,0.42,3.18]];
      for(const [origin,axis,min,max] of bounds) {
        if(axis>0.001) distance=Math.min(distance,(max-origin)/axis);
        else if(axis< -0.001) distance=Math.min(distance,(min-origin)/axis);
      }
      return Math.max(0.8,distance);
    },
    interact(player) {const action=nearby(player);return action?action.activate(player):null;},
    update(player,dt) {
      const inside=Math.abs(player.x-X)<half-0.15&&player.z>Z+back+0.1&&player.z<Z+front-0.1;
      roof.visible=!inside;
      ceiling.visible=inside;
      roofCollider.disabled=inside;
      door.rotation.y=T.MathUtils.lerp(door.rotation.y,doorOpen?-Math.PI*0.48:0,Math.min(1,dt*8));
      fridgeDoor.rotation.y=T.MathUtils.lerp(fridgeDoor.rotation.y,fridgeOpen?1.35:0,Math.min(1,dt*7));
    }
  };
}
