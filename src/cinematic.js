import * as T from 'three';

// A single, resolution-aware pass keeps the cinematic look inexpensive enough
// to use alongside the game's adaptive resolution and shadow settings.
export function createCinematic(renderer,button,invalidate) {
  const key='harborline-cinematic';
  let enabled=false;
  try { enabled=localStorage.getItem(key)==='on'; } catch {}
  const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:true});
  target.samples=2;
  const size=new T.Vector2();
  const uniforms={image:{value:target.texture},texel:{value:new T.Vector2(1,1)}};
  const material=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 vUv;
      void main() { vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`,
    fragmentShader:`
      uniform sampler2D image;
      uniform vec2 texel;
      varying vec2 vUv;
      vec3 highlight(vec3 c) { return max(c-vec3(0.85),vec3(0.0)); }
      void main() {
        vec3 c=texture2D(image,vUv).rgb;
        vec3 n=texture2D(image,vUv+vec2(0.0,texel.y)).rgb;
        vec3 s=texture2D(image,vUv-vec2(0.0,texel.y)).rgb;
        vec3 e=texture2D(image,vUv+vec2(texel.x,0.0)).rgb;
        vec3 w=texture2D(image,vUv-vec2(texel.x,0.0)).rgb;
        vec3 glow=(highlight(n)+highlight(s)+highlight(e)+highlight(w))*0.055;
        c=max(vec3(0.0),c+(c-(n+s+e+w)*0.25)*0.16)+glow;
        c*=vec3(1.035,1.005,0.975);
        float luminance=dot(c,vec3(0.2126,0.7152,0.0722));
        c=mix(vec3(luminance),c,1.09);
        vec2 edge=(vUv-0.5)*vec2(1.0,0.85);
        c*=1.0-0.20*smoothstep(0.13,0.60,dot(edge,edge));
        gl_FragColor=vec4(c,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const screen=new T.Scene();
  screen.add(new T.Mesh(new T.PlaneGeometry(2,2),material));
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  function updateButton() {
    button.querySelector('strong').textContent=enabled?'On':'Off';
    button.setAttribute('aria-pressed',String(enabled));
    button.title=(enabled?'Turn off':'Turn on')+' cinematic shader (H)';
    document.documentElement.dataset.cinematic=enabled?'on':'off';
  }
  function toggle() {
    enabled=!enabled;
    try { localStorage.setItem(key,enabled?'on':'off'); } catch {}
    updateButton();
    invalidate(enabled);
  }
  function render(scene,worldCamera) {
    if(!enabled) { renderer.render(scene,worldCamera); return; }
    renderer.getDrawingBufferSize(size);
    if(target.width!==size.x||target.height!==size.y) {
      target.setSize(size.x,size.y);
      uniforms.texel.value.set(1/size.x,1/size.y);
    }
    renderer.setRenderTarget(target);
    renderer.render(scene,worldCamera);
    renderer.setRenderTarget(null);
    renderer.render(screen,camera);
  }
  updateButton();
  invalidate(enabled);
  button.disabled=false;
  return {toggle,render};
}
