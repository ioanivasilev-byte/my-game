import { useEffect } from 'react';
import { director } from '../core/Director';
import { filmUi } from '../systems/IntroFilm';
import { audio } from '../audio/AudioEngine';
import { useStore } from './hooks';
import { AccountForm } from './AccountForm';
import { seenBefore } from '../core/FirstVisit';

/** Captions over the first-visit film. */
export function Intro() {
  const f = useStore(filmUi);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (['Escape', 'Enter', 'Space'].includes(e.code)) {
        e.preventDefault();
        director.endIntro();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  return (
    <div className="intro">
      <div key={'cut' + f.shot} className="intro-cut" />
      {f.title && (
        <div key={f.shot} className="intro-cap">
          <b>{f.title}</b>
          {f.sub && <span>{f.sub}</span>}
        </div>
      )}
      {f.logo && (
        <div className="intro-title">
          <div className="logo">
            <span className="logo-main">BLACKOUT</span>
            <span className="logo-sub">TACTICAL OPERATIONS</span>
          </div>
        </div>
      )}
      <button className="btn" onClick={() => (audio.ui('click'), director.endIntro())}>
        SKIP
      </button>
    </div>
  );
}

/** Make an account or sign in, right after the film. */
export function Welcome() {
  // somebody signing in to an existing account has played before
  const done = (isNew: boolean) => (isNew ? director.firstSteps() : director.toMenu());
  return (
    <div className="welcome">
      <div className="welcome-in">
        <div>
          <div className="logo">
            <span className="logo-main">BLACKOUT</span>
            <span className="logo-sub">TACTICAL OPERATIONS</span>
          </div>
          <h2>{seenBefore ? 'SIGN IN' : 'CREATE YOUR PLAYER'}</h2>
          <ul>
            <li>Your level, weapons and outfits on every device</li>
            <li>Matches count for the leaderboard</li>
            <li>Clans, friends and the weekly cup</li>
          </ul>
          <button className="btn small guest" onClick={() => (audio.ui('click'), done(true))}>
            PLAY WITHOUT AN ACCOUNT
          </button>
        </div>
        <AccountForm start={seenBefore ? 'login' : 'register'} onDone={done} />
      </div>
    </div>
  );
}
