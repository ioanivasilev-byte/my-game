import { useEffect } from 'react';
import { useStore } from './game/state/store';
import { saveGame } from './game/systems/save';
import { BottomBar, BuildMenu, InfoPanel, Toasts, TopBar } from './ui/HUD';
import { MainMenu } from './ui/MainMenu';
import { World } from './world/World';

const STEP = 0.25; // simulation step in game seconds

/** Fixed-step simulation loop scaled by the game speed, plus autosave. */
function useGameLoop() {
  useEffect(() => {
    let last = performance.now();
    let acc = 0;
    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      const { speed, screen, tick } = useStore.getState();
      if (screen === 'game' && speed > 0) {
        acc += dt * speed;
        let n = 0;
        while (acc >= STEP && n++ < 20) {
          tick(STEP);
          acc -= STEP;
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const auto = setInterval(() => {
      const s = useStore.getState();
      if (s.screen === 'game' && s.settings.autosave) saveGame(s.game, true);
    }, 30000);
    const unload = () => {
      const s = useStore.getState();
      if (s.screen === 'game') saveGame(s.game, true);
    };
    window.addEventListener('beforeunload', unload);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(auto);
      window.removeEventListener('beforeunload', unload);
    };
  }, []);
}

function useShortcuts() {
  useEffect(() => {
    let prevSpeed = 1;
    const k = (e: KeyboardEvent) => {
      const s = useStore.getState();
      if (s.screen !== 'game' || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (s.speed > 0) {
          prevSpeed = s.speed;
          s.setSpeed(0);
        } else s.setSpeed(prevSpeed);
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && s.selectedId) s.demolishSelected();
      if (e.key === 'Escape' && !s.placing) {
        if (s.panel) s.setPanel(s.panel);
        else s.select(null);
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
}

export function App() {
  const screen = useStore((s) => s.screen);
  const speed = useStore((s) => s.speed);
  useGameLoop();
  useShortcuts();
  return (
    <div className="app">
      <World />
      {screen === 'menu' ? (
        <MainMenu />
      ) : (
        <div className="hud">
          <TopBar />
          <BuildMenu />
          <InfoPanel />
          <BottomBar />
          <Toasts />
          {speed === 0 && <div className="paused">Пауза</div>}
        </div>
      )}
    </div>
  );
}
