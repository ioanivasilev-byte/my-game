import type { ReactElement } from "react";
/**
 * Player emblems: 16 drawn insignia (a0–a15) on a coloured shield, all plain SVG so they stay sharp at
 * any size and cost nothing to load.
 */

export const AVATARS = Array.from({ length: 16 }, (_, i) => 'a' + i);
export const AVATAR_COLORS = ['#e8a33a', '#d94a3a', '#3a8fd9', '#3fb36b', '#9b5de5', '#e05ab0', '#d9d9d9', '#5a6b7a', '#2ec4b6', '#f1c40f'];

const P = 'currentColor';

/** The insignia drawn inside a 100×100 box. */
const SHAPES: Record<string, ReactElement> = {
  // helmet
  a0: <path d="M22 60 Q22 26 50 24 Q78 26 78 60 L84 62 L84 70 L16 70 L16 62 Z M30 58 L70 58" fill={P} />,
  // skull
  a1: (
    <g fill={P}>
      <path d="M50 18 C28 18 22 34 24 50 C25 58 30 60 32 62 L32 74 L68 74 L68 62 C70 60 75 58 76 50 C78 34 72 18 50 18 Z" />
      <circle cx="40" cy="46" r="7" fill="#0b0d10" />
      <circle cx="60" cy="46" r="7" fill="#0b0d10" />
      <path d="M50 54 L46 62 L54 62 Z" fill="#0b0d10" />
      <rect x="40" y="66" width="3" height="8" fill="#0b0d10" />
      <rect x="48.5" y="66" width="3" height="8" fill="#0b0d10" />
      <rect x="57" y="66" width="3" height="8" fill="#0b0d10" />
    </g>
  ),
  // wolf
  a2: <path d="M20 22 L36 40 L64 40 L80 22 L76 56 L62 70 L56 82 L44 82 L38 70 L24 56 Z M38 52 L46 56 L38 58 Z M62 52 L54 56 L62 58 Z" fill={P} fillRule="evenodd" />,
  // crosshair
  a3: (
    <g fill="none" stroke={P} strokeWidth="6">
      <circle cx="50" cy="50" r="26" />
      <path d="M50 14 V34 M50 66 V86 M14 50 H34 M66 50 H86" />
      <circle cx="50" cy="50" r="3" fill={P} />
    </g>
  ),
  // star
  a4: <path d="M50 14 L60 40 L88 40 L65 57 L74 84 L50 67 L26 84 L35 57 L12 40 L40 40 Z" fill={P} />,
  // eagle wings
  a5: <path d="M50 30 L56 40 L90 30 L80 44 L88 46 L74 56 L80 60 L62 64 L50 80 L38 64 L20 60 L26 56 L12 46 L20 44 L10 30 L44 40 Z" fill={P} />,
  // lightning
  a6: <path d="M58 12 L28 54 L48 54 L40 88 L74 42 L54 42 L64 12 Z" fill={P} />,
  // chevrons
  a7: <path d="M18 34 L50 18 L82 34 L82 46 L50 30 L18 46 Z M18 56 L50 40 L82 56 L82 68 L50 52 L18 68 Z M18 78 L50 62 L82 78 L82 88 L50 74 L18 88 Z" fill={P} />,
  // grenade
  a8: (
    <g fill={P}>
      <rect x="42" y="14" width="16" height="10" />
      <path d="M58 18 Q74 16 72 32" fill="none" stroke={P} strokeWidth="5" />
      <ellipse cx="50" cy="56" rx="24" ry="30" />
      <path d="M28 48 H72 M28 64 H72 M50 26 V86" stroke="#0b0d10" strokeWidth="3" />
    </g>
  ),
  // crossed knives
  a9: (
    <g fill={P}>
      <path d="M20 16 L28 14 L66 70 L60 76 Z" />
      <rect x="60" y="72" width="10" height="16" transform="rotate(-35 65 80)" />
      <path d="M80 16 L72 14 L34 70 L40 76 Z" />
      <rect x="30" y="72" width="10" height="16" transform="rotate(35 35 80)" />
    </g>
  ),
  // flame
  a10: <path d="M50 10 C58 30 76 38 74 62 C72 80 60 88 50 88 C38 88 26 80 26 62 C26 48 36 42 38 30 C44 40 44 48 50 52 C56 42 54 28 50 10 Z" fill={P} />,
  // spade
  a11: <path d="M50 12 C60 30 84 42 84 60 C84 72 70 78 58 70 L64 88 L36 88 L42 70 C30 78 16 72 16 60 C16 42 40 30 50 12 Z" fill={P} />,
  // radiation
  a12: (
    <g fill={P}>
      <circle cx="50" cy="50" r="7" />
      <path d="M50 50 L36 26 A28 28 0 0 1 64 26 Z" />
      <path d="M50 50 L78 50 A28 28 0 0 1 64 74 Z" />
      <path d="M50 50 L36 74 A28 28 0 0 1 22 50 Z" />
    </g>
  ),
  // shield with cross
  a13: <path d="M50 12 L82 24 L82 50 C82 70 66 82 50 90 C34 82 18 70 18 50 L18 24 Z M44 30 V46 H30 V56 H44 V74 H56 V56 H70 V46 H56 V30 Z" fill={P} fillRule="evenodd" />,
  // bullets
  a14: (
    <g fill={P}>
      {[26, 44, 62].map((x) => (
        <path key={x} d={`M${x} 84 V44 Q${x + 6} 20 ${x + 12} 44 V84 Z`} />
      ))}
    </g>
  ),
  // crown
  a15: <path d="M16 72 L20 30 L36 50 L50 22 L64 50 L80 30 L84 72 Z M16 78 H84 V86 H16 Z" fill={P} />,
};

export function Avatar({ id, color, size = 40, onClick, title }: { id: string; color: string; size?: number; onClick?: () => void; title?: string }) {
  const c = /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#e8a33a';
  return (
    <svg className={'avatar' + (onClick ? ' click' : '')} width={size} height={size} viewBox="0 0 100 100" onClick={onClick} role={onClick ? 'button' : undefined}>
      {title && <title>{title}</title>}
      <path d="M50 2 L96 18 L96 52 C96 78 74 92 50 98 C26 92 4 78 4 52 L4 18 Z" fill="#0b0d10" stroke={c} strokeWidth="4" />
      <g transform="translate(14 14) scale(0.72)" style={{ color: c }}>
        {SHAPES[id] ?? SHAPES.a0}
      </g>
    </svg>
  );
}
