const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const boot = $('#boot');
const main = $('#main');
const personal = $('#personal');
const video = $('#video');
const frame = $('#plutoFrame');
const handoff = $('#handoff');
const fallback = $('#heroFallback');
let siteShown = false;
let heroWatchdog;
let introWatchdog;
let autoScrollTimer;
let revealStarted = null;
function mountPluto() {
  frame.src = 'hero.html';
}
function setScrollLock(locked) {
  document.body.classList.toggle('lock-scroll', locked);
}
function scrollBehavior() {
  return document.body.classList.contains('no-motion') ? 'instant' : 'smooth';
}
function beginReveal() {
  clearTimeout(autoScrollTimer);
  revealStarted = performance.now();
  setScrollLock(false);
}
function finishReveal() {
  if (revealStarted === null) return;
  // Keep the original 6.5 s cue and leave time to see a late-rendered portrait.
  const remaining = Math.max(3450, 6500 - (performance.now() - revealStarted));
  clearTimeout(autoScrollTimer);
  autoScrollTimer = setTimeout(() => {
    if (personal.getBoundingClientRect().top >= innerHeight * 0.8) {
      personal.scrollIntoView({
        behavior: scrollBehavior()
      });
    }
  }, remaining);
}
function backToDots() {
  clearTimeout(autoScrollTimer);
  revealStarted = null;
  window.scrollTo({
    top: 0,
    behavior: 'instant'
  });
  setScrollLock(true);
}
function showFallback() {
  clearTimeout(heroWatchdog);
  if (!fallback.hidden) return;
  handoff.hidden = true;
  frame.style.display = 'none';
  fallback.hidden = false;
  if (revealStarted !== null) {
    fallback.classList.add('revealed');
    $('#fallbackReveal').textContent = 'Back to dots';
    finishReveal();
  }
}
function showSite() {
  if (siteShown) return;
  siteShown = true;
  clearTimeout(introWatchdog);
  video.pause();
  boot.classList.add('hidden');
  main.classList.remove('hidden');
  personal.classList.remove('hidden');
  window.scrollTo({
    top: 0,
    behavior: 'instant'
  });
  setScrollLock(true);
  heroWatchdog = setTimeout(showFallback, 18000);
  try {
    mountPluto();
  } catch (error) {
    showFallback();
  }
}
function watchIntro() {
  // A buffering pause must not consume the time reserved for normal playback.
  clearTimeout(introWatchdog);
  introWatchdog = setTimeout(showSite, 34000);
}
function beginIntro() {
  video.muted = true;
  video.classList.remove('hidden');
  watchIntro();
  video.play().catch(showSite);
}
video.addEventListener('ended', showSite, {
  once: true
});
video.addEventListener('error', showSite, {
  once: true
});
video.addEventListener('timeupdate', () => {
  if (!siteShown && !video.paused) watchIntro();
});
window.addEventListener('message', event => {
  if (event.source !== frame.contentWindow || !fallback.hidden) return;
  const data = event.data || {};
  switch (data.type) {
    case 'p1-hero-loading':
      handoff.hidden = true;
      break;
    case 'p1-hero-ready':
      clearTimeout(heroWatchdog);
      handoff.hidden = true;
      break;
    case 'p1-hero-failed':
      showFallback();
      break;
    case 'p1-reveal-click':
      beginReveal();
      break;
    case 'p1-reveal-done':
      finishReveal();
      break;
    case 'p1-back':
      backToDots();
      break;
    case 'p1-wheel':
      if (!document.body.classList.contains('lock-scroll')) {
        window.scrollBy({
          top: Number(data.delta) || 0,
          behavior: 'instant'
        });
      }
      break;
  }
});
$('#fallbackReveal').onclick = event => {
  const revealed = fallback.classList.toggle('revealed');
  event.currentTarget.textContent = revealed ? 'Back to dots' : 'Reveal';
  if (revealed) {
    beginReveal();
    finishReveal();
  } else {
    backToDots();
  }
};
$('#back').onclick = () => main.scrollIntoView({
  behavior: scrollBehavior()
});
$$('.pill span').forEach(el => {
  let s = el.textContent;
  el.replaceChildren(...[...s].map(c => {
    let n = document.createElement('span');
    n.textContent = c;
    return n;
  }));
});
$$('.pill').forEach(a => a.onclick = () => {
  $$('.pill').forEach(b => b.classList.remove('active'));
  a.classList.add('active');
});
$$('.anime').forEach(b => b.addEventListener('click', () => {
  if (document.body.classList.contains('no-motion') || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  let p = document.createElement('span');
  p.className = 'pop';
  p.textContent = '✦ POW!';
  b.append(p);
  setTimeout(() => p.remove(), 600);
}));
$$('[data-go]').forEach(b => b.onclick = () => document.getElementById(b.dataset.go).scrollIntoView());
$$('[data-filter]').forEach(b => b.onclick = () => {
  $$('[data-filter]').forEach(f => f.setAttribute('aria-pressed', String(f === b)));
  $$('.project').forEach(p => p.classList.toggle('hidden', b.dataset.filter !== 'all' && p.dataset.type !== b.dataset.filter));
});
$('#motion').onclick = e => {
  let v = e.currentTarget.getAttribute('aria-checked') === 'true';
  e.currentTarget.setAttribute('aria-checked', String(!v));
  document.body.classList.toggle('no-motion', v);
  document.documentElement.style.scrollBehavior = v ? 'auto' : '';
};
const data = {
  "ascii": ["Untitled ASCII world", "Status: In progress. An open-world game using an ASCII-art visual style. The title, gameplay details, engine and playable build have not been announced yet."],
  "void": ["Void Astroids", "Status: Paused. My first attempt at making a game. Development has stopped for now; further project details and media may be added later."]
};
$$('[data-dialog]').forEach(b => b.onclick = () => {
  let [t, d] = data[b.dataset.dialog];
  $('#modalTitle').textContent = t;
  $('#modalText').textContent = d;
  $('#modal').showModal();
});
$('#close').onclick = () => $('#modal').close();
if (matchMedia('(prefers-reduced-motion:reduce)').matches) {
  document.body.classList.add('no-motion');
  $('#motion').setAttribute('aria-checked', 'false');
}
const route = new URLSearchParams(location.search).get('view');
if (route) {
  showSite();
  if (route === 'portfolio') {
    setScrollLock(false);
    requestAnimationFrame(() => personal.scrollIntoView({
      behavior: 'instant'
    }));
  }
} else {
  beginIntro();
}
