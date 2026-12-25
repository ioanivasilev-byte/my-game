import { screenH, screenW } from '../core/Screen';
import { useEffect, useRef } from 'react';
import { director } from '../core/Director';
import type { Showcase } from './MenuScene';

/** Free part of a menu page: the 3D scene behind it frames the chosen operator, weapon or item here. Drag to turn it. */
export function Stage({ show }: { show: Showcase }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<number | null>(null);
  const key = JSON.stringify(show);
  useEffect(() => director.menu.show(show), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = ref.current!;
    const place = () => {
      const r = el.getBoundingClientRect(), W = screenW(), H = screenH();
      if (r.width && r.height) director.menu.setStage({ x: (r.left + r.width / 2) / W, y: (r.top + r.height / 2) / H, w: r.width / W, h: r.height / H });
    };
    const ro = new ResizeObserver(place);
    ro.observe(el);
    window.addEventListener('resize', place);
    place();
    // the page slides in: measure once more when it stands still
    const t = window.setTimeout(place, 650);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', place);
      ro.disconnect();
      director.menu.setStage(null);
    };
  }, []);
  return (
    <div
      className="stage"
      ref={ref}
      onPointerDown={(e) => {
        last.current = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (last.current === null) return;
        director.menu.turn((e.clientX - last.current) * 0.011);
        last.current = e.clientX;
      }}
      onPointerUp={() => (last.current = null)}
      onPointerCancel={() => (last.current = null)}
    >
      <span className="stage-hint">DRAG TO TURN</span>
    </div>
  );
}
