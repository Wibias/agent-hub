import React, { useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { useAnimate, useReducedMotion } from 'motion/react';

const fault = new URLSearchParams(location.search).get('fault');

function MotionDialog() {
  const opener = useRef(null);
  const title = useRef(null);
  const animation = useRef(null);
  const [dialog, animate] = useAnimate();
  const reduced = useReducedMotion();

  function open() {
    dialog.current.showModal();
    if (fault === 'focus') title.current.focus();
    if (reduced) return;

    const start = fault === 'reverse' ? -64 : 64;
    const shift = fault === 'midframe' ? 64 : 0;
    animation.current = animate(dialog.current, {
      transform: [
        `translate(0px, ${start}px)`,
        `translate(0px, ${start * 0.6}px)`,
        `translate(${shift}px, ${start / 2}px)`,
        `translate(0px, ${start * 0.4}px)`,
        'translate(0px, 0px)',
      ],
    }, { duration: 0.4, times: [0, 0.4, 0.5, 0.6, 1], ease: 'linear' });
  }

  async function close() {
    const [opening] = dialog.current.getAnimations();
    if (fault === 'interrupt' && opening?.playState === 'running') {
      if (opening.playbackRate < 0) return;
      opening.reverse();
      await opening.finished;
    }
    animation.current?.cancel();
    dialog.current.style.removeProperty('transform');
    dialog.current.close();
    opener.current.focus();
    if (fault === 'restore') opener.current.blur();
  }

  return <>
    <button ref={opener} onClick={open} aria-haspopup="dialog">Open dialog</button>
    <dialog ref={dialog} aria-modal="true" aria-labelledby="title" onCancel={event => {
      event.preventDefault();
      close();
    }}>
      <h2 id="title" ref={title} tabIndex={fault === 'focus' ? -1 : undefined}>Motion settings</h2>
      <button onClick={close}>Close dialog</button>
    </dialog>
  </>;
}

createRoot(document.querySelector('main')).render(<MotionDialog />);
