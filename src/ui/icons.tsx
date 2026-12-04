import type { BuildingType, ResourceKey } from '../game/types';

type P = { size?: number };

export function ResIcon({ r, size = 18 }: { r: ResourceKey | 'pop' | 'work' } & P) {
  const s = { width: size, height: size, flexShrink: 0 } as const;
  switch (r) {
    case 'coins':
      return (
        <svg viewBox="0 0 24 24" style={s}>
          <ellipse cx="12" cy="15" rx="8" ry="3.4" fill="#8a6a1c" />
          <ellipse cx="12" cy="12" rx="8" ry="3.4" fill="#c99a2e" />
          <ellipse cx="12" cy="9" rx="8" ry="3.4" fill="#e8c15a" stroke="#8a6a1c" strokeWidth="0.8" />
          <ellipse cx="12" cy="9" rx="4" ry="1.4" fill="none" stroke="#a9802a" strokeWidth="0.8" />
        </svg>
      );
    case 'wood':
      return (
        <svg viewBox="0 0 24 24" style={s}>
          <rect x="3" y="8" width="16" height="5" rx="2.5" fill="#8a5a32" />
          <rect x="5" y="13.5" width="16" height="5" rx="2.5" fill="#a36b3c" />
          <ellipse cx="19" cy="10.5" rx="2" ry="2.5" fill="#d9b080" />
          <ellipse cx="21" cy="16" rx="2" ry="2.5" fill="#e0bb8a" />
        </svg>
      );
    case 'food':
      return (
        <svg viewBox="0 0 24 24" style={s}>
          <path d="M4 15c0-5 4-8 8-8s8 3 8 8c0 2-2 3-8 3s-8-1-8-3z" fill="#c8893a" />
          <path d="M7 11c1.5-1 3-1 4 0M12 10c1.5-1 3-1 4 0" stroke="#8a5a20" strokeWidth="1.1" fill="none" />
        </svg>
      );
    case 'stone':
      return (
        <svg viewBox="0 0 24 24" style={s}>
          <path d="M3 17l3-7 6-3 6 2 3 7-5 3H8z" fill="#9a968c" />
          <path d="M6 10l6-3 6 2-5 3z" fill="#c4c0b6" />
          <path d="M13 12l5-3 3 7" fill="none" stroke="#6e6a62" strokeWidth="0.8" />
        </svg>
      );
    case 'pop':
      return (
        <svg viewBox="0 0 24 24" style={s}>
          <circle cx="9" cy="8" r="3" fill="#d9c2a0" />
          <path d="M3 20c0-4 3-7 6-7s6 3 6 7z" fill="#7d8f9a" />
          <circle cx="16.5" cy="9" r="2.5" fill="#c9b090" />
          <path d="M12 20c0-3.5 2-6 4.5-6S21 16.5 21 20z" fill="#5f6f78" />
        </svg>
      );
    case 'work':
      return (
        <svg viewBox="0 0 24 24" style={s}>
          <path d="M5 19L15 9" stroke="#8a5a32" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M13 5l6 6-3 1-4-4z" fill="#9aa0a6" />
        </svg>
      );
  }
}

const B: Partial<Record<BuildingType, string>> = {
  townhall: 'M4 20V10l8-6 8 6v10h-5v-5h-6v5z',
  house: 'M3 20V11l9-7 9 7v9h-6v-6H9v6z',
  farm: 'M3 20h18M5 20V12l5-4 5 4v8M15 20v-5h5v5M17 9c2-2 3-2 4-1',
  sawmill: 'M4 20l4-12h8l4 12M8 14a4 4 0 108 0 4 4 0 10-8 0',
  quarry: 'M3 19l5-9 4 4 3-6 6 11z',
  warehouse: 'M3 20V9l9-5 9 5v11zM8 20v-6h8v6',
  market: 'M3 10h18l-2-5H5zM4 10v10h16V10M9 20v-5h6v5',
  bakery: 'M4 18c0-6 4-10 8-10s8 4 8 10zM10 13h4',
  workshop: 'M4 20V10h10v10M14 14h6v6M7 6l3 4M17 4v6',
  school: 'M2 9l10-5 10 5-10 5zM6 11v6c3 2 9 2 12 0v-6',
  windmill: 'M10 20l1-10h2l1 10zM12 9L5 4M12 9l7-5M12 9l-6 6M12 9l6 6',
  port: 'M3 15h18l-3 5H6zM12 15V4l6 8h-6',
  castle: 'M3 20V8h3v3h2V8h3v3h2V8h3v3h2V8h3v12zM10 20v-5h4v5',
  road: 'M8 4L5 20M16 4l3 16M12 5v3M12 11v3M12 17v3',
  plaza: 'M4 4h16v16H4zM4 12h16M12 4v16',
  well: 'M5 20V13h14v7M4 13h16M7 13V6h10v7M5 6h14',
  lantern: 'M12 3v2M9 7h6l-1 8h-4zM12 15v6M9 21h6',
  fence: 'M5 6v14M12 6v14M19 6v14M3 10h18M3 16h18',
  stall: 'M3 9l2-4h14l2 4zM5 9v11M19 9v11M5 14h14',
  fountain: 'M3 16h18v4H3zM6 16c0-3 2-4 6-4s6 1 6 4M12 12V5M9 7c1-2 5-2 6 0',
  bridge: 'M2 10h20M2 10v8M22 10v8M6 18c0-4 3-6 6-6s6 2 6 6M2 7h20',
};

export function BuildingIcon({ type, size = 26 }: { type: BuildingType } & P) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round">
      <path d={B[type] ?? 'M4 4h16v16H4z'} />
    </svg>
  );
}
