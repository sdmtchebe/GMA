import * as T from 'three';

const textures=new Map();
const shadowTint=new T.Color('#829cac');
const textureScale={asphalt:0.28,paving:0.16,facade:0.26,siding:0.65,roof:0.43,grass:0.55,paint:0.66,sand:0.48,coastalGrass:0.44,rock:0.8};
const n=(x,y)=>(Math.imul(x+23,374761393)^Math.imul(y+39,668265263))>>>0;
const hash=(x,y)=>{
  let value=n(x,y);
  value=Math.imul(value^(value>>>13),1274126177);
  return ((value^(value>>>16))>>>0)/4294967295;
};
const wrap=(value,period)=>(value%period+period)%period;
const smooth=f=>f*f*(3-2*f);

function noise(x,y,period) {
  const ix=Math.floor(x),iy=Math.floor(y);
  const x0=wrap(ix,period),x1=wrap(ix+1,period),y0=wrap(iy,period),y1=wrap(iy+1,period);
  const fx=smooth(x-ix),fy=smooth(y-iy);
  return T.MathUtils.lerp(T.MathUtils.lerp(hash(x0,y0),hash(x1,y0),fx),
    T.MathUtils.lerp(hash(x0,y1),hash(x1,y1),fx),fy);
}

function texturePixel(kind,x,y,size) {
  const u=x/size,v=y/size;
  const fine=hash(x,y), weather=noise(8*u,8*v,8), broad=noise(3*u,3*v,3);
  let value=0.72;
  if(kind==='asphalt') {
    const stone=fine>0.88?0.22:fine<0.15?-0.16:0;
    const seam=Math.abs(noise(6*u,6*v,6)-0.51);
    value=0.63+weather*0.20+broad*0.07+stone-(seam<0.013&&fine<0.72?0.18:0);
  } else if(kind==='paving') {
    const row=Math.floor(v*4);
    const column=Math.floor(u*4);
    const rx=(u*4)%1,ry=(v*4)%1;
    const joint=rx<0.017||ry<0.017;
    const bevel=rx<0.043||ry<0.043;
    value=joint?0.43:0.69+hash(column,row)*0.13+fine*0.09+weather*0.05+(bevel?0.15:0);
  } else if(kind==='facade') {
    const split=(v*9)%1,vertical=(u*4)%1;
    value=0.65+fine*0.08+weather*0.15-(split<0.028||vertical<0.014?0.15:0);
  } else if(kind==='siding'||kind==='roof') {
    const row=Math.floor(v*7);
    const strip=(v*7)%1;
    const tongue=(u*4+(row%2)*0.5)%1;
    value=0.68+fine*0.09+weather*0.10+strip*0.08-(strip<0.064||(kind==='roof'&&tongue<0.024)?0.24:0);
  } else if(kind==='grass') {
    value=0.56+fine*0.17+weather*0.17+broad*0.12+(fine>0.95?0.11:0);
  } else if(kind==='coastalGrass') {
    value=0.49+fine*0.12+weather*0.22+broad*0.16+(fine>0.96?0.09:0);
  } else if(kind==='sand') {
    const ripples=Math.sin(u*78+noise(u*7,v*7,7)*3.8+v*18);
    value=0.70+weather*0.12+broad*0.08+fine*0.07+ripples*0.035-(fine<0.03?0.13:0);
  } else if(kind==='rock') {
    const fleck=fine>0.92?0.19:fine<0.12?-0.13:0;
    value=0.48+weather*0.24+broad*0.16+fleck;
  } else if(kind==='paint') {
    value=weather<0.36&&fine<0.42?0.20:0.87+fine*0.10;
  } else if(kind==='clouds') {
    value=noise(5*u,5*v,5)*0.58+noise(11*u,11*v,11)*0.27+noise(23*u,23*v,23)*0.15;
  }
  return Math.round(T.MathUtils.clamp(value,0,1)*255);
}

function textureFor(kind) {
  if(textures.has(kind)) return textures.get(kind);
  const size=kind==='clouds'?256:128;
  const pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const i=(y*size+x)*4;
    const value=texturePixel(kind,x,y,size);
    pixels[i]=pixels[i+1]=pixels[i+2]=value;
    pixels[i+3]=255;
  }
  const texture=new T.DataTexture(pixels,size,size);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.anisotropy=4;
  texture.needsUpdate=true;
  textures.set(kind,texture);
  return texture;
}

const detailVertex=`
  varying vec3 vDetailWorld;
  varying vec3 vDetailNormal;
  varying vec2 vDetailUv;
`;
const captureDetail=`
  #include <begin_vertex>
  vec4 detailPoint=vec4(transformed,1.0);
  vec3 detailNormal=objectNormal;
  #ifdef USE_INSTANCING
    detailPoint=instanceMatrix*detailPoint;
    detailNormal=mat3(instanceMatrix)*detailNormal;
  #endif
  vDetailWorld=(modelMatrix*detailPoint).xyz;
  vDetailNormal=normalize(mat3(modelMatrix)*detailNormal);
  vDetailUv=uv;
`;
const facadeDetail=`
  vec3 planeWeights=abs(normalize(vDetailNormal));
  vec2 detailCoords=planeWeights.y>0.55?vDetailWorld.xz:(planeWeights.x>0.55?vDetailWorld.zy:vDetailWorld.xy);
  float grain=texture2D(uSurface,detailCoords*uSurfaceScale).r;
  diffuseColor.rgb*=mix(0.54,1.27,grain);
`;
const windowDetail=`
  vec2 glassUv=vDetailUv;
  float glassEdge=smoothstep(0.025,0.065,min(min(glassUv.x,1.0-glassUv.x),min(glassUv.y,1.0-glassUv.y)));
  float strip=sin((vDetailWorld.y*0.11+glassUv.y*0.26+vDetailWorld.x*0.027)*4.2);
  float skyLine=smoothstep(0.31,0.93,glassUv.y);
  vec3 reflectColor=mix(vec3(0.19,0.38,0.46),vec3(0.64,0.69,0.64),skyLine);
  float edgeTone=mix(0.39,1.06,glassEdge);
  diffuseColor.rgb=(diffuseColor.rgb*mix(0.58,1.30,glassUv.y)+reflectColor*(0.10+strip*0.042))*edgeTone;
  if(diffuseColor.r>diffuseColor.b*1.37) diffuseColor.rgb+=vec3(0.19,0.089,0.024)*glassEdge;
`;

export function detailedSurface(kind,base) {
  if(!textureScale[kind]&&kind!=='window') return base;
  const mat=base.clone();
  mat.customProgramCacheKey=()=>kind==='window'?'harborline-glass':'harborline-surface';
  mat.onBeforeCompile=shader=>{
    if(kind!=='window') {
      shader.uniforms.uSurface={value:textureFor(kind)};
      shader.uniforms.uSurfaceScale={value:textureScale[kind]};
    }
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>'+detailVertex)
      .replace('#include <begin_vertex>',captureDetail);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>'+detailVertex+'uniform sampler2D uSurface;uniform float uSurfaceScale;')
      .replace('#include <color_fragment>','#include <color_fragment>\n'+(kind==='window'?windowDetail:facadeDetail));
  };
  return mat;
}

export function enhancedCarMaterial(base,glass=false) {
  const material=new T.MeshPhongMaterial({
    color:base.color, specular:glass?'#f3e4ce':'#ccb7a0', shininess:glass?102:78,
    side:base.side,transparent:base.transparent,opacity:base.opacity,
    depthWrite:base.depthWrite,forceSinglePass:base.forceSinglePass
  });
  material.customProgramCacheKey=()=>glass?'harborline-auto-glazing':'harborline-auto-paint';
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <envmap_fragment>',`
      #include <envmap_fragment>
      vec3 glance=normalize(vViewPosition);
      vec3 reflected=inverseTransformDirection(reflect(-glance,normal),viewMatrix);
      float facing=1.0-clamp(dot(glance,normal),0.0,1.0);
      float skyAmount=smoothstep(-0.16,0.47,reflected.y);
      vec3 sheen=mix(vec3(0.16,0.22,0.26),vec3(0.60,0.66,0.69),skyAmount);
      float line=1.0-smoothstep(0.02,0.17,abs(reflected.y-0.07));
      outgoingLight+=sheen*(${glass?'0.12+facing*facing*0.46':'0.048+facing*facing*0.19'}+line*0.028);
    `);
  };
  return material;
}

export function enhancedSky(cinematic=false) {
  return new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,fog:false,
    uniforms:{cloudMap:{value:textureFor('clouds')},clock:{value:0},cinematic:{value:cinematic?1:0}},
    vertexShader:'varying vec3 vSky;void main(){vSky=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`
      uniform sampler2D cloudMap;
      uniform float clock;
      uniform float cinematic;
      varying vec3 vSky;
      void main(){
        vec3 dir=normalize(vSky);
        float h=max(0.0,dir.y);
        vec3 sunDir=normalize(vec3(-0.70,0.32,-0.64));
        float sun=max(0.0,dot(dir,sunDir));
        vec3 base=mix(vec3(0.93,0.58,0.36),vec3(0.12,0.34,0.58),smoothstep(-0.03,0.65,dir.y));
        base=mix(base,vec3(0.44,0.59,0.68),smoothstep(0.04,0.31,dir.y)*0.32);
        float angle=atan(dir.z,dir.x)/6.283185+0.5;
        vec2 uv=vec2(angle*3.0+clock*0.0013,h*3.8);
        float noise=texture2D(cloudMap,uv).r;
        float cloud=smoothstep(0.52,0.69,noise)*smoothstep(0.025,0.10,h)*(1.0-smoothstep(0.43,0.82,h));
        vec3 cloudTone=mix(vec3(0.49,0.47,0.53),vec3(1.0,0.79,0.60),0.29+sun*0.57);
        base=mix(base,cloudTone,cloud*0.60);
        base+=vec3(0.59,0.29,0.105)*pow(sun,12.0);
        base+=vec3(1.0,0.86,0.47)*(pow(sun,140.0)*0.52+smoothstep(0.99855,0.99915,sun)*0.72);
        if(cinematic>0.5) {
          vec3 blue=mix(vec3(0.94,0.70,0.54),vec3(0.13,0.33,0.59),smoothstep(-0.02,0.72,dir.y));
          blue=mix(blue,vec3(0.62,0.69,0.72),exp(-abs(dir.y)*15.0)*0.55);
          vec2 drift=vec2(clock*0.0007,clock*0.00012);
          float broad=texture2D(cloudMap,vec2(angle*2.0,h*2.6)+drift).r;
          float detail=texture2D(cloudMap,vec2(angle*5.0,h*7.0)-drift*0.7).r;
          float wisps=smoothstep(0.49,0.69,broad*0.78+detail*0.22);
          wisps*=smoothstep(0.015,0.09,h)*(1.0-smoothstep(0.60,0.94,h));
          vec3 silver=mix(vec3(0.52,0.55,0.60),vec3(1.0,0.87,0.72),0.48+sun*0.45);
          blue=mix(blue,silver,wisps*0.70);
          blue+=vec3(0.72,0.38,0.16)*pow(sun,16.0);
          blue+=vec3(1.0,0.85,0.59)*(pow(sun,180.0)*0.72+smoothstep(0.9988,0.9993,sun)*1.1);
          base=blue;
        }
        gl_FragColor=vec4(base,1.0);
        #include <colorspace_fragment>
      }`
  });
}

export function enhancedWater() {
  return new T.ShaderMaterial({
    uniforms:{clock:{value:0},waveMap:{value:textureFor('clouds')},haze:{value:shadowTint}},
    vertexShader:`
      varying vec3 vSea;
      void main(){
        vec4 pt=vec4(position,1.0);
        #ifdef USE_INSTANCING
          pt=instanceMatrix*pt;
        #endif
        vec4 world=modelMatrix*pt;
        vSea=world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      uniform float clock;
      uniform sampler2D waveMap;
      uniform vec3 haze;
      varying vec3 vSea;
      void main(){
        vec2 p=vSea.xz;
        vec3 view=normalize(cameraPosition-vSea);
        float noise=texture2D(waveMap,p*0.017+vec2(clock*0.008,-clock*0.004)).r;
        float ripple=texture2D(waveMap,p*0.065+vec2(-clock*0.016,clock*0.013)).r;
        float wave=sin(p.x*0.59+p.y*0.82+clock*1.4+noise*7.0)+sin(p.x*0.21-p.y*1.37+clock*1.8)*0.42;
        float fine=sin(p.x*2.7+p.y*1.9+clock*2.1+ripple*6.0)*0.5+0.5;
        vec3 sea=mix(vec3(0.038,0.19,0.235),vec3(0.155,0.39,0.45),noise*0.61+wave*0.095+0.19);
        float fresnel=pow(1.0-max(0.0,view.y),3.0);
        sea=mix(sea,vec3(0.50,0.66,0.70),fresnel*0.66);
        float sun=pow(max(0.0,dot(normalize(-view.xz),normalize(vec2(-0.70,-0.64)))),11.0);
        sea+=vec3(0.47,0.27,0.15)*smoothstep(1.12,1.40,wave)*fresnel*sun;
        sea+=vec3(0.20,0.32,0.31)*smoothstep(0.80,0.96,fine)*smoothstep(0.48,0.73,ripple)*(0.18+fresnel*0.42);
        sea=mix(sea,haze,smoothstep(98.0,360.0,distance(cameraPosition,vSea))*0.82);
        gl_FragColor=vec4(sea,1.0);
        #include <colorspace_fragment>
      }`
  });
}
