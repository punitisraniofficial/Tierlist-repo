const intro = document.getElementById('ruvviIntro');
const stage = document.getElementById('introStage');
const skip = document.getElementById('skipIntro');
const replay = document.getElementById('replayIntro');
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');

if (intro && stage && skip && replay) {
  let autoPending = !reducedMotion?.matches;
  let previousFocus, frame, fallback;
  let useOverlay = false;
  const page = [document.querySelector('body > header'), document.querySelector('main')].filter(Boolean);
  const isOpen = () => intro.hasAttribute('open');
  const resetPlayback = () => {
    window.cancelAnimationFrame(frame);
    window.clearTimeout(fallback);
    stage.classList.remove('playing');
  };
  const dismiss = () => {
    if (!isOpen()) return;
    resetPlayback();
    if (useOverlay) {
      intro.removeAttribute('open');
      page.forEach(element => element.removeAttribute('inert'));
      intro.dispatchEvent(new Event('close'));
    } else {
      intro.close();
    }
    const nextFocus = previousFocus && previousFocus !== document.body
      ? previousFocus : document.getElementById('title');
    nextFocus?.focus({preventScroll:true});
  };
  const startWhenPainted = () => {
    resetPlayback();
    // Let the newly opened dialog paint before kicking off its SVG animations.
    frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(() => {
        if (!isOpen() || document.hidden) return;
        stage.classList.add('playing');
        fallback = window.setTimeout(dismiss, 2850);
      });
    });
  };
  const open = () => {
    if (isOpen() || document.hidden) return;
    autoPending = false;
    previousFocus = document.activeElement;
    try {
      intro.showModal();
    } catch {
      useOverlay = true;
      intro.setAttribute('open', '');
      intro.setAttribute('aria-modal', 'true');
      page.forEach(element => element.setAttribute('inert', ''));
    }
    skip.focus({preventScroll:true});
    startWhenPainted();
  };

  replay.hidden = false;
  replay.addEventListener('click', open);
  skip.addEventListener('click', dismiss);
  intro.addEventListener('cancel', event => {
    event.preventDefault();
    dismiss();
  });
  intro.addEventListener('keydown', event => {
    if (event.key === 'Escape' && useOverlay) {
      event.preventDefault();
      dismiss();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) resetPlayback();
    else if (isOpen()) startWhenPainted();
    else if (autoPending && !reducedMotion?.matches) open();
  });
  if (autoPending) open();
}
