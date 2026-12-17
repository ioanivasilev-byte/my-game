import { useEffect, useState } from 'react';
import { useStore } from './hooks';
import { profile, dailyStatus, dailyResetIn, DAILY_SWEEP_XP } from '../systems/Progression';

function resetText(ms: number) {
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return `${h}H ${String(m).padStart(2, '0')}M`;
}

/** Today's three challenges, their progress and the time left. */
export function DailyPanel({ compact = false }: { compact?: boolean }) {
  useStore(profile);
  const [, tick] = useState(0);
  useEffect(() => {
    const iv = window.setInterval(() => tick((n) => n + 1), 30000);
    return () => window.clearInterval(iv);
  }, []);
  const st = dailyStatus();
  const doneCount = st.list.filter((d) => d.done).length;
  const dailies = profile.get().counters.dailies ?? 0;
  return (
    <div className={'daily' + (compact ? ' compact' : '')}>
      <div className="daily-head">
        <span className="daily-title">DAILY CHALLENGES</span>
        <span className="daily-reset">NEW IN {resetText(dailyResetIn())}</span>
      </div>
      {st.list.map((d) => (
        <div key={d.id} className={'daily-item' + (d.done ? ' done' : '')}>
          <div className="daily-top">
            <span className="daily-name">{d.name}</span>
            <span className="daily-xp">{d.claimed ? '✓ CLAIMED' : d.done ? '✓ DONE' : `+${d.xp} XP`}</span>
          </div>
          <div className="daily-desc">{d.desc}</div>
          <div className="xp-bar small">
            <span style={{ width: `${(d.value / d.goal) * 100}%` }} />
          </div>
          <div className="daily-prog">
            {d.value} / {d.goal}
          </div>
        </div>
      ))}
      <div className="daily-foot">
        {st.sweep ? 'ALL DONE TODAY ✓' : `${doneCount}/3 · ALL THREE: +${DAILY_SWEEP_XP} XP BONUS`}
        {!compact && <span> · {dailies} COMPLETED IN TOTAL · ARCTIC CAMO AT 5, CRIMSON AT 15</span>}
      </div>
      {compact && <div className="daily-foot dim">XP IS PAID AT THE END OF A MATCH</div>}
    </div>
  );
}
