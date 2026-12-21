import React, { useEffect, useRef, useState } from 'react';
import { MotionConfig, motion } from 'motion/react';

export function Action({ defect, theme = 'light', initialPending = false }) {
  const [status, setStatus] = useState(initialPending ? 'Saving' : 'Ready');
  const timer = useRef();
  useEffect(() => () => clearTimeout(timer.current), []);
  const pending = status === 'Saving';

  function save() {
    if (pending) return;
    setStatus('Saving');
    timer.current = setTimeout(() => setStatus('Saved'), 600);
  }

  return (
    <MotionConfig reducedMotion="user">
      <section data-fixture className="fixture p-6" data-defect={defect} data-theme={theme}>
        <h1 className="mb-3 text-lg font-bold">Profile settings</h1>
        <div data-layout className="flex items-center gap-action">
          <motion.button
            type="button"
            className={`action rounded bg-action px-4 py-2 text-action-size ${defect === 'override' ? 'bg-[#346080]!' : ''}`}
            whileTap={{ scale: 0.98 }}
            aria-disabled={pending || undefined}
            aria-busy={pending || undefined}
            onClick={save}
          >
            {defect === 'name' ? <span aria-hidden="true">✓</span> : 'Save changes'}
          </motion.button>
          <span role="status">{pending && defect === 'loading' ? '' : status}</span>
        </div>
      </section>
    </MotionConfig>
  );
}
