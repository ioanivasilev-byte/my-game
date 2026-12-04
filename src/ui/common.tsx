import { RESOURCE_KEYS, type Resources } from '../game/types';
import { ResIcon } from './icons';

export const fmt = (n: number) => {
  const a = Math.abs(n);
  if (a >= 10000) return `${(n / 1000).toFixed(1)}k`;
  if (a >= 100) return Math.floor(n).toString();
  return (Math.floor(n * 10) / 10).toString();
};

export function Cost({ cost, have }: { cost: Partial<Resources>; have?: Resources }) {
  const items = RESOURCE_KEYS.filter((k) => cost[k]);
  if (!items.length) return <span className="muted">Безплатно</span>;
  return (
    <span className="cost">
      {items.map((k) => (
        <span key={k} className={have && have[k] < (cost[k] ?? 0) ? 'cost-item lacking' : 'cost-item'}>
          <ResIcon r={k} size={14} />
          {fmt(cost[k]!)}
        </span>
      ))}
    </span>
  );
}

export function Rates({ rates, sign = true }: { rates: Partial<Resources>; sign?: boolean }) {
  const items = RESOURCE_KEYS.filter((k) => rates[k]);
  if (!items.length) return <span className="muted">—</span>;
  return (
    <span className="cost">
      {items.map((k) => (
        <span key={k} className="cost-item">
          <ResIcon r={k} size={14} />
          {sign && rates[k]! > 0 ? '+' : ''}
          {rates[k]!.toFixed(1)}/с
        </span>
      ))}
    </span>
  );
}

export function Progress({ cur, target }: { cur: number; target: number }) {
  const p = Math.min(1, target ? cur / target : 1);
  return (
    <div className="progress">
      <div className="progress-fill" style={{ width: `${p * 100}%` }} />
      <span>
        {Math.floor(Math.min(cur, target))} / {target}
      </span>
    </div>
  );
}
