const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- La sagola: il piombo scende con la pagina e segna la profondità ---------- */
const sagola = document.querySelector('.sagola');
const profondita = document.getElementById('profondita');
const FONDO = 120; // metri a fine pagina

function sonda() {
  const max = document.documentElement.scrollHeight - innerHeight;
  const p = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
  sagola.style.setProperty('--sonda', `${Math.round(80 + p * (innerHeight - 160))}px`);
  profondita.textContent = Math.round(p * FONDO);
}

if (sagola && profondita) {
  let raf = 0;
  const pianifica = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; sonda(); }); };
  addEventListener('scroll', pianifica, { passive: true });
  addEventListener('resize', pianifica);
  sonda();
}

/* ---------- Comparse ---------- */
const targets = document.querySelectorAll('.hero-copy > *, .tratto-testo, .finestra, .sec-head, .quote li, .final > *');
targets.forEach((el) => el.classList.add('rv'));
if (reduce || !('IntersectionObserver' in window)) {
  targets.forEach((el) => el.classList.add('in'));
} else {
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: 0.12 });
  targets.forEach((el) => io.observe(el));
}

/* ---------- Video di presentazione nel popup ----------
   I pulsanti compaiono solo se il video esiste. Al clic si sceglie la versione
   adatta allo schermo (16:9 orizzontale, 4:5 verticale) e la riproduzione parte
   con l'audio: il clic del visitatore lo consente. Alla chiusura si ferma. */
const demoBtns = document.querySelectorAll('[data-demo]');
const modal = document.getElementById('demo-modal');
const video = document.getElementById('demo-video');
const tall = window.matchMedia('(max-aspect-ratio: 1/1)');

fetch(video.dataset.wide, { method: 'HEAD' })
  .then((r) => { if (r.ok) demoBtns.forEach((b) => { b.hidden = false; }); })
  .catch(() => {});

function pickVersion() {
  const kind = tall.matches ? 'tall' : 'wide';
  const src = video.dataset[kind];
  if (video.getAttribute('src') !== src) {
    video.src = src;
    video.poster = video.dataset[kind + 'Poster'];
  }
}

demoBtns.forEach((btn) => btn.addEventListener('click', () => {
  pickVersion();
  modal.showModal();
  video.currentTime = 0;
  video.muted = false;
  // Se il browser rifiuta l'audio, parte comunque senza: il volume resta nei comandi
  video.play().catch(() => { video.muted = true; video.play().catch(() => {}); });
}));
const closeDemo = () => modal.close();
modal.querySelector('[data-close]').addEventListener('click', closeDemo);
modal.addEventListener('click', (e) => { if (e.target === modal) closeDemo(); });
modal.addEventListener('close', () => video.pause());
