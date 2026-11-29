import * as T from 'three';

const imageSize=64;
const data=new Uint8Array(imageSize*imageSize*4);
for(let y=0;y<imageSize;y++) for(let x=0;x<imageSize;x++) {
  const dx=(x+0.5)/imageSize*2-1,dy=(y+0.5)/imageSize*2-1;
  const r=Math.hypot(dx,dy);
  const glow=Math.max(0,1-r);
  const cross=Math.max(0,1-Math.min(Math.abs(dx),Math.abs(dy))*18)*glow;
  const i=(y*imageSize+x)*4;
  data[i]=data[i+1]=data[i+2]=255;
  data[i+3]=Math.round(255*Math.min(1,glow**3*0.68+cross*0.16));
}
const texture=new T.DataTexture(data,imageSize,imageSize);
texture.magFilter=T.LinearFilter;
texture.needsUpdate=true;
const materials=new Map();
const materialsFor=color=>{
  if(!materials.has(color)) materials.set(color,new T.SpriteMaterial({
    map:texture,color,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:0.75,toneMapped:false
  }));
  return materials.get(color);
};
function flare(parent,color,x,y,z,size) {
  const sprite=new T.Sprite(materialsFor(color));
  sprite.position.set(x,y,z);
  sprite.scale.set(size,size,1);
  parent.add(sprite);
  return sprite;
}

export function fixtureDetails(city,cars) {
  const groups=[];
  for(const signal of city.signals) {
    const group=new T.Group();
    signal.group.add(group);
    const shades=[];
    for(let i=0;i<3;i++) {
      const visor=new T.Mesh(new T.CylinderGeometry(0.15,0.15,0.15,12,1,true,0,Math.PI),
        new T.MeshLambertMaterial({color:'#172d32',side:T.DoubleSide}));
      visor.rotation.z=Math.PI/2;
      visor.rotation.y=Math.PI/2;
      visor.position.set(0,3.95-i*0.32,0.25);
      group.add(visor);
      shades.push(flare(group,['#ff3548','#ffd060','#63ffb2'][i],0,3.95-i*0.32,0.27,0.48));
    }
    groups.push({group,signal,shades});
  }
  for(const lamp of city.lamps) {
    const group=new T.Group();
    lamp.group.add(group);
    const frame=new T.Mesh(new T.BoxGeometry(0.62,0.09,0.36),new T.MeshLambertMaterial({color:'#354e50'}));
    frame.position.set(-1.32,4.72,0);
    group.add(frame);
    const glow=flare(group,'#ffe0a1',-1.32,4.60,0,1.05);
    groups.push({group,lamp,glow});
  }
  for(const car of cars) {
    const group=new T.Group();
    car.group.add(group);
    const {w,l,layout}=car.model;
    const truck=layout==='box'||layout==='flatbed';
    const belt=car.cabin.height*(car.model.belt??0.58);
    const floor=car.model.radius*0.63;
    const headY=truck?floor+0.31:belt-0.095;
    const rearY=truck?floor+0.23:belt-0.097;
    const headlights=[];
    for(const side of [-1,1]) {
      const glow=flare(group,'#fff0c6',side*w*(layout==='porsche'?0.30:0.34),headY,-l*0.49,0.68);
      flare(group,'#ff5258',side*w*0.334,rearY,l*0.50,0.43);
      const lens=new T.Mesh(new T.BoxGeometry(w*0.19,0.025,0.025),
        new T.MeshBasicMaterial({color:'#fff9e3',toneMapped:false}));
      lens.position.set(side*w*0.34,headY,-l*0.50);
      group.add(lens);
      headlights.push({side,glow,lens});
    }
    groups.push({group,car,headlights});
  }
  return {
    setEnabled(enabled) {for(const item of groups) item.group.visible=enabled;},
    update() {
      for(const item of groups) {
        if(item.signal) for(let i=0;i<3;i++) item.shades[i].visible=!item.signal.fall&&item.signal.state===i;
        if(item.lamp) item.glow.visible=!item.lamp.fall;
        if(item.car) for(const light of item.headlights) {
          const intact=!item.car.headlights.find(headlight=>headlight.side===light.side).broken;
          light.glow.visible=light.lens.visible=intact;
        }
      }
    }
  };
}
