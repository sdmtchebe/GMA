export function createLoadingScreen(onPlay) {
  const screen=document.querySelector('#loading-screen');
  const slides=[...screen.querySelectorAll('.loading-image')];
  const status=document.querySelector('#loading-status');
  const progress=document.querySelector('#loading-progress');
  const play=document.querySelector('#story-play');
  const started=performance.now();
  const minimum=4500;
  let ready=false,failed=false,active=true,index=0;
  const background=setInterval(()=>{
    if(!active) return;
    slides[index].classList.remove('active');
    index=(index+1)%slides.length;
    slides[index].classList.add('active');
    screen.dataset.slide=String(index+1);
  },10000);
  function update(now) {
    if(!active||failed) return;
    const elapsed=now-started;
    const fraction=Math.min(0.92,0.92*elapsed/minimum);
    progress.style.width=(ready&&elapsed>=minimum?100:fraction*100)+'%';
    if(ready&&elapsed>=minimum) {
      status.textContent='Your story starts here';
      play.disabled=false;
      screen.classList.add('ready');
      return;
    }
    requestAnimationFrame(update);
  }
  function enter() {
    if(play.disabled||!active) return;
    active=false;
    clearInterval(background);
    screen.hidden=true;
    document.body.classList.remove('loading');
    for(const child of document.body.children) if(child!==screen) child.inert=false;
    onPlay();
  }
  for(const child of document.body.children) if(child!==screen) child.inert=true;
  play.addEventListener('click',enter);
  window.addEventListener('keydown',event=>{
    if(!active||event.code!=='Enter') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    enter();
  },true);
  requestAnimationFrame(update);
  return {
    ready(){ready=true;},
    fail(){failed=true;status.textContent='Harborline could not start. Please use a browser with WebGL 2 enabled.';screen.classList.add('failed');}
  };
}
