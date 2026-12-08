import { mountHeroWarble } from './hero-warble.mjs';
import { approach, chapterProgress } from './scroll-motion.mjs';
import { createStoryMorph } from './story-morph.mjs';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const header = document.querySelector('.header');
const hero = document.querySelector('.hero');
const contact = document.querySelector('.contact');
const surfaces = [...document.querySelectorAll('[data-surface]')];
const dialog = document.querySelector('#menu-dialog');
const menuButton = document.querySelector('#menu-toggle');
const soundButton = document.querySelector('#sound-toggle');
const initialHash = location.hash;
let hasInteracted = false;
for (const event of ['wheel', 'pointerdown', 'touchstart', 'keydown']) {
  addEventListener(event, () => { hasInteracted = true; }, { once: true, passive: true });
}
addEventListener('portfolio:layout-ready', () => {
  if (hasInteracted || !initialHash || location.hash !== initialHash) return;
  const destination = document.getElementById(initialHash.slice(1));
  if (destination) requestAnimationFrame(() => {
    if (!hasInteracted) destination.scrollIntoView({ block: 'start', behavior: 'instant' });
  });
});

// Native dialog supplies focus trapping, Escape, and focus restoration.
menuButton.hidden = false;
soundButton.hidden = false;
document.documentElement.classList.add('effects-ready');
menuButton.addEventListener('click', () => dialog.showModal());
dialog.querySelector('.menu-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});
dialog.querySelectorAll('a').forEach(link => link.addEventListener('click', () => dialog.close()));

const menuSound = document.querySelector('[data-sound-mirror]');
menuSound.addEventListener('click', () => soundButton.click());

// Sounds are synthesized locally and require an explicit opt-in.
let audio;
let soundOn = false;
function playTone(frequency = 520) {
  if (!soundOn || !audio || audio.state !== 'running') return;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(frequency, audio.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.72, audio.currentTime + 0.09);
  gain.gain.setValueAtTime(0.035, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.12);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime + 0.13);
}
soundButton.addEventListener('click', async () => {
  try {
    if (!soundOn) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      audio ||= new Audio();
      await audio.resume();
    }
    soundOn = !soundOn;
    soundButton.setAttribute('aria-pressed', String(soundOn));
    soundButton.setAttribute('aria-label', soundOn ? 'Turn sound off' : 'Turn sound on');
    if (soundOn) playTone(680);
    else await audio?.suspend();
  } catch {
    soundOn = false;
    soundButton.setAttribute('aria-pressed', 'false');
    soundButton.setAttribute('aria-label', 'Turn sound on');
  }
  menuSound.setAttribute('aria-pressed', String(soundOn));
  menuSound.querySelector('span').textContent = soundOn ? 'On' : 'Off';
});
document.addEventListener('click', event => {
  if (event.target.closest('a, button, summary') && !event.target.closest('#sound-toggle')) playTone(480);
});

// The archive remains a set of regular details elements when JavaScript is off.
const filters = [...document.querySelectorAll('[data-filter]')];
const rows = [...document.querySelectorAll('.archive-row')];
function filterArchive(filter) {
  let count = 0;
  filters.forEach(item => item.setAttribute('aria-pressed', String(item.dataset.filter === filter)));
  rows.forEach(row => {
    row.hidden = filter !== 'all' && row.dataset.category !== filter;
    if (!row.hidden) count++;
    else row.open = false;
  });
  document.querySelector('.archive-count').textContent = `${count} ${count === 1 ? 'project' : 'projects'}`;
}
filters.forEach(button => button.addEventListener('click', () => filterArchive(button.dataset.filter)));

// A gallery link must reveal its project even when an archive filter hid it.
function revealArchiveTarget(hash = location.hash) {
  let id;
  try { id = decodeURIComponent(hash.slice(1)); } catch { return; }
  const target = document.getElementById(id);
  const row = target?.closest('.archive-row');
  if (!row) return;
  if (row.hidden) filterArchive('all');
  row.open = true;
  requestAnimationFrame(() => target.scrollIntoView({ block: 'start', behavior: 'instant' }));
}
addEventListener('hashchange', () => revealArchiveTarget());
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (link) revealArchiveTarget(link.hash);
});
revealArchiveTarget();

// All animation reads native scroll position; wheel, keyboard, and touch stay native.
let scrollFrame = 0;
let updateStory = () => {};
function updateScroll() {
  scrollFrame = 0;
  const heroBounds = hero.getBoundingClientRect();
  hero.style.setProperty('--hero-scroll', String(clamp(-heroBounds.top / heroBounds.height)));
  const contactBounds = contact.getBoundingClientRect();
  contact.style.setProperty('--contact-progress', String(clamp((innerHeight - contactBounds.top) / innerHeight)));
  let tone = 'dark';
  for (const surface of surfaces) {
    const bounds = surface.getBoundingClientRect();
    if (bounds.top <= 75 && bounds.bottom > 75) tone = surface.dataset.surface;
  }
  header.dataset.tone = tone;
  updateStory();
}
function queueScroll() {
  if (!scrollFrame) scrollFrame = requestAnimationFrame(updateScroll);
}
addEventListener('scroll', queueScroll, { passive: true });
addEventListener('resize', queueScroll, { passive: true });
updateScroll();

function setupStory() {
  if (reducedMotion.matches) {
    document.documentElement.classList.remove('story-pending');
    return;
  }
  const section = document.querySelector('.story');
  const stage = document.querySelector('.story-stage');
  const chapters = [...document.querySelectorAll('.story-chapter')];
  const buttons = [...document.querySelectorAll('[data-chapter]')];
  const lastChapter = Math.max(1, chapters.length - 1);
  const controls = document.querySelector('.story-controls');
  const canvas = document.querySelector('.story-canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    document.documentElement.classList.remove('story-pending');
    return;
  }
  document.documentElement.classList.add('story-enhanced');
  document.documentElement.classList.remove('story-pending');
  controls.hidden = false;
  let selected = -1;
  let progress = 0;
  let targetProgress = 0;
  let frame = 0;
  let visible = false;
  let width = 1;
  let height = 1;
  let tick = 0;
  let lastTime = 0;
  let active = true;
  const count = innerWidth < 700 ? 560 : 960;
  const shapes = createStoryMorph(count);
  const counter = document.querySelector('.story-position');
  function syncChapters(){
    const index=Math.round(progress);
    for(const [i,chapter] of chapters.entries()){
      const distance=i-progress;
      chapter.style.opacity=String(clamp(1-Math.abs(distance)*1.8));
      chapter.style.transform=`translateY(${distance*70}px)`;
      if(index!==selected){
        chapter.classList.toggle('is-active',i===index);
        chapter.setAttribute('aria-hidden',String(i!==index));
      }
    }
    if(index!==selected){
      selected=index;
      buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
      counter.firstChild.textContent=`0${index+1} `;
    }
  }
  function draw(time) {
    frame = 0;
    if (!active || !visible || document.hidden) return;
    // Stay in sync with the display and ease discrete wheel updates over time.
    const dt=Math.min((time-(lastTime||time-16.7))/1000,.05);
    lastTime=time;tick+=dt;
    const next=approach(progress,targetProgress,dt,22);
    if(next!==progress){progress=next;syncChapters();}
    ctx.clearRect(0, 0, width, height);
    // Move the same dots backward through the butterfly, chrysalis, and caterpillar.
    // The number of forms is independent of the number of experience chapters.
    const shapeProgress = progress / lastChapter * (shapes.length - 1);
    const from = Math.min(shapes.length - 2, Math.floor(shapeProgress));
    const to = from + 1;
    const mix = clamp(shapeProgress - from);
    const eased = mix * mix * (3 - 2 * mix);
    const size = Math.min(width, height) * 0.41;
    const flutter = (1 - clamp(shapeProgress)) * .06 * (.5 + .5 * Math.sin(tick * 3.2));
    const crawl = clamp(shapeProgress - 1);
    const scatter = Math.sin(Math.PI * eased) * .025;
    // Four batched fills avoid a color change and a draw call for every dot.
    for (let group = 0; group < 4; group++) {
      ctx.fillStyle = `rgba(235,235,235,${.44 + group * .085})`;
      ctx.beginPath();
      for (let i = group; i < count; i += 4) {
        const a = shapes[from][i];
        const b = shapes[to][i];
        let x = a[0] + (b[0] - a[0]) * eased;
        let y = a[1] + (b[1] - a[1]) * eased;
        x = x * (1 - flutter) + Math.sin(i * 8.37 + tick) * scatter;
        y += Math.cos(i * 4.11 + tick * .6) * scatter +
          Math.sin(tick * 2.5 + x * 5) * .012 * crawl;
        const z = a[2] + (b[2] - a[2]) * eased;
        const radius = .95 + (i % 5) * .16 + (z + .2) * .42;
        ctx.moveTo(width * .5 + x * size + radius, height * .48 + y * size);
        ctx.arc(width * .5 + x * size, height * .48 + y * size, radius, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    // A single outlined eye identifies the caterpillar's head as it settles.
    const eyeOpacity = clamp((shapeProgress - 1.5) * 2);
    if (eyeOpacity) {
      ctx.beginPath();
      ctx.arc(width * .5 + .86 * size, height * .48 + .025 * size,
        Math.max(2.8, size * .024), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(25,25,25,${eyeOpacity})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(235,235,235,${eyeOpacity * .8})`;
      ctx.lineWidth = Math.max(1, size * .005);
      ctx.stroke();
    }
    frame = requestAnimationFrame(draw);
  }
  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  updateStory = () => {
    if (!active) return;
    const bounds = section.getBoundingClientRect();
    const range = Math.max(1, section.offsetHeight - stage.offsetHeight);
    const rawProgress = clamp((-bounds.top / range - 0.06) / 0.88) * lastChapter;
    targetProgress=chapterProgress(rawProgress,lastChapter);
    // Do not animate offscreen; start in the right chapter upon reentry.
    if(!visible){progress=targetProgress;syncChapters();}
  };
  buttons.forEach(button => button.addEventListener('click', () => {
    const top = scrollY + section.getBoundingClientRect().top;
    const range = Math.max(1, section.offsetHeight - stage.offsetHeight);
    scrollTo({ top: top + range * (0.06 + Number(button.dataset.chapter) / lastChapter * 0.88), behavior: 'smooth' });
  }));
  const observer = new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    if (visible && active && !frame) {
      progress=targetProgress;syncChapters();lastTime=0;
      frame=requestAnimationFrame(draw);
    }
    else if (!visible) { cancelAnimationFrame(frame); frame = 0; }
  });
  observer.observe(stage);
  const resizer = new ResizeObserver(resize);
  resizer.observe(canvas);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(frame); frame = 0; }
    else if (active && visible && !frame) { lastTime = 0; frame = requestAnimationFrame(draw); }
  });
  reducedMotion.addEventListener('change', event => {
    if (!event.matches) return;
    active = false;
    cancelAnimationFrame(frame);
    observer.disconnect();
    resizer.disconnect();
    document.documentElement.classList.remove('story-enhanced');
    controls.hidden = true;
    chapters.forEach(chapter => {
      chapter.style.removeProperty('opacity');
      chapter.style.removeProperty('transform');
      chapter.removeAttribute('aria-hidden');
    });
  });
  resize();
  updateStory();
}

setupStory();
mountHeroWarble(hero);
queueScroll();
