import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Debug / automated-test hook (development builds only).
if (import.meta.env.DEV) {
  Promise.all([import('./game/state/store'), import('./game/systems/construction'), import('./game/systems/save'), import('./world/CameraRig')]).then(([store, construction, save, cam]) => {
    (window as unknown as Record<string, unknown>).__te = { useStore: store.useStore, ...construction, ...save, cameraGoal: cam.cameraGoal };
  });
}
