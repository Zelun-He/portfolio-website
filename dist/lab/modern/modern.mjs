import { COIL, clamp, sceneFor, framesFor, advanceEdge, travelForProject, positionForTravel, runwayForProjects, handoffForTravel, expandFinalFrame } from './showcase-geometry.mjs';
import { mountPortfolioMist } from './showcase-mist.mjs';
import { makeSurfaces, createCanvasRenderer, createGLRenderer } from './showcase-renderer.mjs';
import { needsGalleryFrame } from './gallery-resources.mjs';
import { approach, shouldRenderFrame } from './scroll-motion.mjs';

// Semantic project entries remain the content source for both views of the work.
const work = document.querySelector('.showcase');
const stage = work.querySelector('.gallery-stage');
const canvas = stage.querySelector('.gallery-canvas');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
mountPortfolioMist();
const articles = [...document.querySelectorAll('[data-gallery-order]')]
  .sort((a,b) => Number(a.dataset.galleryOrder)-Number(b.dataset.galleryOrder));
const projects = articles.map(article => ({
  closing: article.dataset.galleryKind === 'closing',
  title: article.querySelector('h3').textContent,
  type: article.dataset.type,
  description: article.querySelector('.project-description').textContent,
  link: article.querySelector('.project-link').href,
  label: article.dataset.linkLabel,
  image: new URL(article.dataset.galleryImage || article.querySelector('img').src, location.href).href,
  detail: `#${article.id}`,
  detailLabel: article.classList.contains('case-study') ? 'Engineering notes ↗' : 'Project details ↗'
}));

async function enhanceGallery() {
  const root = document.documentElement;
  if (motion.matches || projects.length < 2) { root.classList.remove('gallery-pending'); return; }
  let renderer, surfaces=[], aspects=[], scene, observer, resizer, preloader;
  const lifecycle=new AbortController();
  const profiling=new URLSearchParams(location.search).has('gallery-profile');
  const samples=[];let renderCount=0;
  function recordSubmit(milliseconds){
    if(!profiling)return;
    samples.push(milliseconds);if(samples.length>300)samples.shift();renderCount++;
    const sorted=[...samples].sort((a,b)=>a-b);
    stage.dataset.galleryProfile=JSON.stringify({renderer:stage.dataset.renderer,renderCount,sampleCount:samples.length,
      submitP50Ms:sorted[Math.floor((sorted.length-1)*.5)],submitP95Ms:sorted[Math.floor((sorted.length-1)*.95)],
      textureEstimateBytes:Number(canvas.dataset.textureEstimateBytes)||0,textureCount:Number(canvas.dataset.textureCount)||0,
      cssWidth:scene?.width,cssHeight:scene?.height,bufferWidth:canvas.width,bufferHeight:canvas.height});
  }
  let raf=0, visible=false, destroyed=false, position=COIL.entry, target=COIL.entry;
  let clock=0,last=0,spin=0,selected=-1,handoff=0;
  let edge={position:COIL.entry,velocity:0};
  // Keep one continuous scroll rate through the entrance and every project.
  work.style.setProperty('--gallery-runway',String(runwayForProjects(projects.length)));
  work.style.setProperty('--gallery-last',String(travelForProject(projects.length-1)));
  const topBar=stage.querySelector('.gallery-top');
  const ease = value => { value=clamp(value); return value*value*(3-2*value); };
  const accent = stage.querySelector('.work-title-accent');
  const accentText = accent.textContent;
  const letters = [...accentText].map((character,index) => {
    const span=document.createElement('span');span.className='work-title-char';
    if (character !== ' ') span.dataset.char=character;
    span.style.setProperty('--spark-drift',`${((index*7)%5-2)*.07}em`);
    span.textContent=character;span.setAttribute('aria-hidden','true');return span;
  });
  accent.setAttribute('aria-label',accentText);accent.replaceChildren(...letters);
  const readout=stage.querySelector('.gallery-readout');

  function dispose() {
    if(destroyed)return;destroyed=true;
    lifecycle.abort();cancelAnimationFrame(raf);observer?.disconnect();resizer?.disconnect();preloader?.disconnect();
    motion.removeEventListener('change',onMotion);
    removeEventListener('scroll',onScroll);removeEventListener('resize',onScroll);document.removeEventListener('visibilitychange',visibility);
    renderer?.destroy();surfaces.forEach(({surface})=>{surface.width=surface.height=1;});
    accent.textContent=accentText;accent.removeAttribute('aria-label');
    [readout,topBar].forEach(el=>el.inert=false);
    topBar.hidden=false;
    delete work.dataset.frontVisible;
    delete work.dataset.finalExpanded;
    root.classList.remove('gallery-pending','gallery-enhanced');
    readout.hidden=true;canvas.hidden=true;root.style.removeProperty('--gallery-final-height');
  }
  function onMotion(event){if(event.matches)dispose();}
  motion.addEventListener('change',onMotion);
  function select(index) {
    if(index===selected)return;selected=index;const project=projects[index];
    readout.hidden=project.closing;
    stage.querySelector('#active-type').textContent=project.type;
    stage.querySelector('#active-title').textContent=project.title;
    stage.querySelector('#active-description').textContent=project.description;
    const link=stage.querySelector('#active-link');link.href=project.link;link.textContent=`${project.label} ↗`;
    const detail=stage.querySelector('#active-case-study');detail.href=project.detail;
    detail.textContent=project.detailLabel;
  }
  function updateTarget() {
    const bounds=work.getBoundingClientRect();
    const travel=-bounds.top;
    const height=stage.offsetHeight;
    target=positionForTravel(travel/height,projects.length);
    stage.style.setProperty('--work-heading-alpha',String(1-ease((target-(projects.length-1-.8))/.5)));
    handoff=handoffForTravel(travel/height,projects.length);
    work.toggleAttribute('data-final-expanded',handoff>=1);
    stage.style.setProperty('--gallery-expand',String(handoff));
    stage.style.setProperty('--work-rise',String(ease((travel/height+.55)/.55)));
    const writing=clamp((travel/height+.04)/.57);
    letters.forEach((letter,index)=>{
      const phase=clamp(writing*(letters.length+2)-index);
      const flare=Math.sin(Math.PI*phase);
      letter.style.setProperty('--letter-reveal',String(ease(phase)));
      letter.style.setProperty('--letter-visibility',String(clamp(phase*5)));
      letter.style.setProperty('--letter-heat',String(flare*flare));
      letter.style.setProperty('--letter-spark',String(flare**4));
    });
    const front=ease((travel/height-.72)/.65)*(1-ease(handoff*3));
    stage.style.setProperty('--work-front',String(front));
    const frontVisible=front>.05;
    work.toggleAttribute('data-front-visible',frontVisible);
    readout.inert=!frontVisible;
  }
  function draw(now) {
    raf=0;
    if(destroyed||!visible||document.hidden)return;
    if(!shouldRenderFrame(now,last,stage.dataset.renderer)){queue();return;}
    const dt=Math.min((now-(last||now-16.7))/1000,0.05);last=now;clock+=dt;
    updateTarget();
    if(handoff>=1){position=target;edge={position,velocity:0};spin=0;renderer.suspend?.();return;}
    const before=position;
    position=approach(position,target,dt,20);
    if(Math.abs(target-position)<0.0001)position=target;
    edge=advanceEdge(edge,position,dt);
    const velocity=(position-before)/Math.max(dt,0.001);
    const demand=clamp(velocity/5,-1,1),rate=Math.abs(demand)>Math.abs(spin)?7:2.2;
    spin+=(demand-spin)*(1-Math.exp(-rate*dt));
    select(clamp(Math.round(position),0,projects.length-1));
    const frames=framesFor(scene,projects.length,position,clock,spin,position-edge.position,aspects)
      .map(frame=>({...frame,translucent:projects[frame.index].closing}));
    const started=performance.now();
    try{renderer.draw(expandFinalFrame(scene,frames,projects.length-1,handoff,aspects.at(-1)));}
    catch{dispose();return;}
    recordSubmit(performance.now()-started);
    if(needsGalleryFrame(position,target,edge,spin))queue();
  }
  function onScroll(){updateTarget();queue();}
  function queue(){if(!raf&&!destroyed&&renderer&&visible&&!document.hidden)raf=requestAnimationFrame(draw);}
  function visibility(){if(document.hidden){cancelAnimationFrame(raf);raf=0;renderer?.suspend?.();}else{last=0;queue();}}
  function resize(){
    if(destroyed||!renderer)return;
    root.style.setProperty('--gallery-stage-height',`${stage.offsetHeight}px`);
    const bounds=stage.getBoundingClientRect();if(!bounds.width||!bounds.height)return;
    scene=sceneFor(bounds.width,bounds.height);
    root.style.setProperty('--gallery-final-height',`${bounds.width*COIL.finalShare/aspects.at(-1)}px`);
    renderer.resize(scene);queue();
  }
  updateTarget();
  addEventListener('scroll',onScroll,{passive:true});
  addEventListener('resize',onScroll,{passive:true});
  try {
    // Do not decode gallery images or allocate a GL context while the reader is in the hero.
    await new Promise(resolve=>{
      preloader=new IntersectionObserver(entries=>{
        if(entries.some(entry=>entry.isIntersecting)){preloader.disconnect();resolve();}
      },{rootMargin:'600px 0px'});
      lifecycle.signal.addEventListener('abort',resolve,{once:true});preloader.observe(stage);
    });
    if(destroyed)return;
    surfaces=await makeSurfaces(projects,{signal:lifecycle.signal});
    if(destroyed){surfaces.forEach(({surface})=>{surface.width=surface.height=1;});return;}
    aspects=surfaces.map(({aspect})=>aspect);
    if(motion.matches){dispose();return;}
    renderer=createGLRenderer(canvas,surfaces);
    if(!renderer){renderer=await createCanvasRenderer(stage,surfaces);canvas.hidden=true;stage.dataset.renderer='canvas-mesh';}
    else{canvas.hidden=false;stage.dataset.renderer='webgl';}
    canvas.addEventListener('webglcontextlost',async event=>{
      event.preventDefault();if(destroyed)return;
      try {
        renderer.destroy();renderer=await createCanvasRenderer(stage,surfaces);
        if(destroyed){renderer.destroy();return;}renderer.resize(scene);
        canvas.hidden=true;stage.dataset.renderer='canvas-mesh';queue();
      }catch{dispose();}
    },{once:true});
    if(motion.matches){dispose();return;}
    stage.addEventListener('showcase:renderer-error',dispose,{once:true});
    root.classList.add('gallery-enhanced');root.classList.remove('gallery-pending');
    readout.hidden=false;select(0);resize();
    observer=new IntersectionObserver(entries=>{
      visible=entries[0].isIntersecting;
      if(visible){updateTarget();position=target;edge={position,velocity:0};last=0;queue();}
      else{cancelAnimationFrame(raf);raf=0;renderer.suspend?.();}
    });observer.observe(stage);
    resizer=new ResizeObserver(resize);resizer.observe(stage);
    document.addEventListener('visibilitychange',visibility);
    
    dispatchEvent(new Event('portfolio:layout-ready'));
  }catch{dispose();}
}
enhanceGallery();
