import { IS_TOUCH, goImmersive } from '../core/Device';
import { useEffect, useState } from 'react';
import { app, director } from '../core/Director';
import { useStore } from './hooks';

const TIPS = [
  'Crouching tightens your spread and makes your footsteps almost silent.',
  'Sprinting is loud. Enemies hear running footsteps from much further away.',
  'Red barrels explode when shot. Use them against grouped enemies.',
  'The underpass connects both sides of the boulevard below street level.',
  'Hostiles share what they see. If one spots you, expect the rest to converge.',
  'Glass shatters. Windows are not cover.',
  'Hold your breath and wait for the bolt to cycle — the RS-338 rewards patience.',
  'Health regenerates after five seconds without taking damage.',
];

export function LoadingScreen() {
  const st = useStore(app);
  const [tip, setTip] = useState(() => Math.floor(Math.random() * TIPS.length));
  useEffect(() => {
    const id = setInterval(() => setTip((t) => (t + 1) % TIPS.length), 5000);
    return () => clearInterval(id);
  }, []);
  const ready = st.phase === 'ready';
  useEffect(() => {
    if (!ready) return;
    const go = () => {
      goImmersive();
      director.enterMenu();
    };
    window.addEventListener('keydown', go, { once: true });
    window.addEventListener('mousedown', go, { once: true });
    window.addEventListener('touchend', go, { once: true });
    return () => {
      window.removeEventListener('touchend', go);
      window.removeEventListener('keydown', go);
      window.removeEventListener('mousedown', go);
    };
  }, [ready]);
  return (
    <div className={'loading' + (ready ? ' ready' : '')}>
      <div className="loading-bg" />
      <div className="loading-center">
        <div className="logo">
          <span className="logo-main">BLACKOUT</span>
          <span className="logo-sub">TACTICAL OPERATIONS</span>
        </div>
      </div>
      <div className="loading-bottom">
        {st.error ? (
          <div className="loading-error">FAILED TO START: {st.error}</div>
        ) : ready ? (
          <div className="press-any">{IS_TOUCH ? 'TAP TO CONTINUE' : 'PRESS ANY KEY TO CONTINUE'}</div>
        ) : (
          <>
            <div className="loading-label">
              <span>{st.loadLabel.toUpperCase()}</span>
              <span>{Math.round(st.loadProgress * 100)}%</span>
            </div>
            <div className="loading-bar">
              <div className="loading-fill" style={{ width: `${st.loadProgress * 100}%` }} />
            </div>
          </>
        )}
        <div className="loading-tip">
          <span className="tip-tag">INTEL</span> {TIPS[tip]}
        </div>
      </div>
    </div>
  );
}
