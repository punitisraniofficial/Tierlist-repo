const intro = document.getElementById('ruvviIntro');
const stage = document.getElementById('introStage');
const skip = document.getElementById('skipIntro');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

if (typeof intro?.showModal === 'function' && !reducedMotion.matches) {
  const initialFocus = document.activeElement;
  let fallback;
  const dismiss = () => { if (intro.open) intro.close(); };
  skip.addEventListener('click', dismiss);
  intro.addEventListener('close', () => {
    window.clearTimeout(fallback);
    if (initialFocus && initialFocus !== document.body) initialFocus.focus({preventScroll:true});
    else if (document.activeElement === document.body) document.getElementById('title')?.focus({preventScroll:true});
  }, {once:true});
  intro.showModal();
  stage.classList.add('playing');
  // The supplied gloss sweep ends at 2.45 s. Hold the settled logo briefly.
  fallback = window.setTimeout(dismiss, 2850);
}
