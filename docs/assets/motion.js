// Site motion, from the dostal-tools motion kit (assets/motion-kit.js): the theme spreads from the theme
// button (dark-mode wipe), the hero's last four words decode once, the review-queue demo draws a check when
// its count reaches zero, and sections that start below the fold rise into place once. Every effect has a
// still end state; none runs under prefers-reduced-motion or <html data-motion="reduce">. Without this
// script the page shows the same end state.
import { themeWipe, textDecode, checkmark, drawCheck, whenVisible, reducedMotion } from './motion-kit.js';

const KEY = 'cleanup-tools-theme', root = document.documentElement, order = ['auto', 'light', 'dark'];
const mode = () => root.getAttribute('data-theme') || 'auto';
document.querySelectorAll('[data-theme-btn]').forEach((btn) => {
  const label = (m) => { const l = btn.querySelector('.lbl'); if (l) l.textContent = `Theme: ${m}`; btn.setAttribute('aria-label', `Colour theme: ${m}. Change theme`); };
  label(mode());
  btn.addEventListener('click', (event) => {
    const next = order[(order.indexOf(mode()) + 1) % order.length];
    // apply changes the theme synchronously: the wipe snapshots the page before and after it.
    themeWipe(() => (next === 'auto' ? root.removeAttribute('data-theme') : root.setAttribute('data-theme', next)), { from: event });
    try { next === 'auto' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, next); } catch {}
    label(next);
  });
});

const still = reducedMotion();

// Hero: one short phrase decodes once per load.
const phrase = document.querySelector('[data-decode]');
if (phrase && !still) textDecode(phrase);

// Demo: when the queue is cleared ("0 pending"), a gate has passed, so a check draws beside the count.
const slot = document.getElementById('done-slot');
if (slot) {
  document.addEventListener('queue-state', (e) => {
    slot.replaceChildren();
    if (e.detail.pending !== 0) return;
    const mark = checkmark();
    slot.append(mark);
    drawCheck(mark);
  });
}

// Scroll reveal: only what starts below the fold, so nothing on the first screen ever blinks out.
if (!still) {
  const below = [...document.querySelectorAll('[data-reveal]')].filter((el) => el.getBoundingClientRect().top > innerHeight);
  below.forEach((el) => el.classList.add('rv-wait'));
  below.forEach((el) => whenVisible(el, () => el.classList.replace('rv-wait', 'rv-in'), { threshold: 0.08 }));
  // Anything still waiting when the page is printed shows at once.
  addEventListener('beforeprint', () => below.forEach((el) => el.classList.remove('rv-wait')));
}
