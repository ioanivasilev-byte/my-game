import { create } from 'zustand';
import { BUILDINGS } from '../config/buildings';
import { STAGES } from '../config/progression';
import type { BuildingType, GameState, Rotation, TickReport } from '../types';
import { demolishBuilding, placeBuilding, upgradeBuilding } from '../systems/construction';
import { simulate } from '../systems/economy';
import { checkStage, claimMission, expandTerritory, research } from '../systems/progression';
import { loadLatest, loadManual, newGame, saveGame } from '../systems/save';
import { trade, type TradeGood } from '../systems/trade';

export type Panel = 'missions' | 'tech' | 'trade' | 'settings' | 'empire' | null;
export type Quality = 'high' | 'medium' | 'low';

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'good' | 'bad';
}

interface Settings {
  quality: Quality;
  autosave: boolean;
  showGrid: boolean;
  edgeScroll: boolean;
}

interface Store {
  screen: 'menu' | 'game';
  game: GameState;
  report: TickReport;
  speed: number; // 0 = paused
  placing: BuildingType | null;
  placingRot: Rotation;
  selectedId: string | null;
  panel: Panel;
  toasts: Toast[];
  settings: Settings;
  /** Incremented when the world should snap the camera home. */
  cameraReset: number;
  /** Incremented when external GLB models finish loading. */
  modelsVersion: number;

  startNew: () => void;
  continueGame: () => boolean;
  loadSaved: () => boolean;
  save: () => void;
  toMenu: () => void;

  tick: (dt: number) => void;
  setSpeed: (s: number) => void;
  startPlacing: (t: BuildingType | null) => void;
  rotatePlacing: () => void;
  place: (gx: number, gz: number) => boolean;
  select: (id: string | null) => void;
  upgradeSelected: () => void;
  demolishSelected: () => void;
  setPanel: (p: Panel) => void;
  claim: (id: string) => void;
  research: (id: string) => void;
  expand: () => void;
  trade: (good: TradeGood, amount: number, side: 'buy' | 'sell') => void;
  toast: (text: string, kind?: Toast['kind']) => void;
  dismissToast: (id: number) => void;
  updateSettings: (p: Partial<Settings>) => void;
}

const SETTINGS_KEY = 'tiny-empire.settings';
function loadSettings(): Settings {
  // Phones and tablets start on medium quality (lighter AO, smaller shadow maps).
  const touch = typeof window !== 'undefined' && (navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)').matches);
  const def: Settings = { quality: touch ? 'medium' : 'high', autosave: true, showGrid: false, edgeScroll: false };
  try {
    return { ...def, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') };
  } catch {
    return def;
  }
}

let toastId = 1;
const emptyReport = (g: GameState): TickReport => simulate(g, 0.0001).report;

export const useStore = create<Store>((set, get) => {
  const initial = newGame();
  const apply = (next: GameState | null, okMsg?: string, failMsg?: string) => {
    if (next) {
      const { state, advanced } = checkStage(next);
      set({ game: state, report: simulate(state, 0.0001).report });
      if (okMsg) get().toast(okMsg, 'good');
      if (advanced) get().toast(`Нов етап: ${STAGES[state.stage].name}! Отключени са нови сгради.`, 'good');
      return true;
    }
    if (failMsg) get().toast(failMsg, 'bad');
    return false;
  };

  return {
    screen: 'menu',
    game: initial,
    report: emptyReport(initial),
    speed: 1,
    placing: null,
    placingRot: 0,
    selectedId: null,
    panel: null,
    toasts: [],
    settings: loadSettings(),
    cameraReset: 0,
    modelsVersion: 0,

    startNew: () => {
      const g = newGame();
      set({ screen: 'game', game: g, report: emptyReport(g), placing: null, selectedId: null, panel: null, speed: 1, cameraReset: get().cameraReset + 1 });
      get().toast('Добре дошли на острова! Постройте къщи и ферма, за да привлечете заселници.', 'info');
    },
    continueGame: () => {
      const d = loadLatest();
      if (!d) return false;
      set({ screen: 'game', game: d.state, report: emptyReport(d.state), placing: null, selectedId: null, panel: null, cameraReset: get().cameraReset + 1 });
      get().toast('Играта е продължена.', 'info');
      return true;
    },
    loadSaved: () => {
      const d = loadManual() ?? loadLatest();
      if (!d) {
        get().toast('Няма запазена игра.', 'bad');
        return false;
      }
      set({ screen: 'game', game: d.state, report: emptyReport(d.state), placing: null, selectedId: null, panel: null });
      get().toast('Играта е заредена.', 'good');
      return true;
    },
    save: () => {
      get().toast(saveGame(get().game) ? 'Играта е запазена.' : 'Грешка при запазване.', 'good');
    },
    toMenu: () => {
      saveGame(get().game, true);
      set({ screen: 'menu', placing: null, selectedId: null, panel: null });
    },

    tick: (dt) => {
      if (get().screen !== 'game') return;
      const { state, report, events } = simulate(get().game, dt);
      const { state: staged, advanced } = checkStage(state);
      set({ game: staged, report });
      for (const e of events) get().toast(e, 'bad');
      if (advanced) get().toast(`Нов етап: ${STAGES[staged.stage].name}! Отключени са нови сгради.`, 'good');
    },
    setSpeed: (speed) => set({ speed }),
    startPlacing: (t) => set({ placing: t, selectedId: null, panel: null }),
    rotatePlacing: () => set({ placingRot: (((get().placingRot + 1) % 4) as Rotation) }),
    place: (gx, gz) => {
      const t = get().placing;
      if (!t) return false;
      return apply(placeBuilding(get().game, t, gx, gz, get().placingRot));
    },
    select: (id) => set({ selectedId: id, placing: null }),
    upgradeSelected: () => {
      const id = get().selectedId;
      if (id) apply(upgradeBuilding(get().game, id), 'Сградата е подобрена!', 'Подобрението не е възможно.');
    },
    demolishSelected: () => {
      const id = get().selectedId;
      if (!id) return;
      const b = get().game.buildings.find((x) => x.id === id);
      if (apply(demolishBuilding(get().game, id), `${b ? BUILDINGS[b.type].name : 'Сградата'} е разрушена (50% възстановени).`, 'Тази сграда не може да бъде разрушена.'))
        set({ selectedId: null });
    },
    setPanel: (p) => set({ panel: get().panel === p ? null : p, placing: null }),
    claim: (id) => apply(claimMission(get().game, id), 'Наградата е получена!'),
    research: (id) => apply(research(get().game, id), 'Технологията е изследвана!', 'Не може да се изследва.'),
    expand: () => apply(expandTerritory(get().game), 'Територията е разширена!', 'Не може да се разшири.'),
    trade: (good, amount, side) => apply(trade(get().game, good, amount, side), undefined, 'Сделката не е възможна.'),
    toast: (text, kind = 'info') => {
      const id = toastId++;
      set({ toasts: [...get().toasts.slice(-4), { id, text, kind }] });
      setTimeout(() => get().dismissToast(id), 4500);
    },
    dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
    updateSettings: (p) => {
      const settings = { ...get().settings, ...p };
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
      } catch {
        /* storage unavailable: keep settings for this session only */
      }
      set({ settings });
    },
  };
});

export const selectedBuilding = (s: Store) => s.game.buildings.find((b) => b.id === s.selectedId) ?? null;
