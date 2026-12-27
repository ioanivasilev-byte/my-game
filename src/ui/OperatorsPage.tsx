import { useState } from 'react';
import { levelInfo, profile } from '../systems/Progression';
import { EXTRAS, EYES, FACES, GLOVES, HEADS, OUTFITS, SLEEVES, WATCHES, clash, myOperatorCode, ownSkin, resetSkin, setSkin, skinOf } from '../systems/Skins';
import type { OperatorDef } from '../systems/Operators';
import { settings } from '../core/Settings';
import { OPERATORS } from '../systems/Operators';
import { audio } from '../audio/AudioEngine';
import { useStore } from './hooks';
import { Stage } from './Stage';

const TABS = [
  ['outfit', 'OUTFIT'],
  ['head', 'HEAD'],
  ['gear', 'GEAR'],
  ['arms', 'ARMS'],
  ['file', 'FILE'],
] as const;

/** Everything the chosen operator can wear, part by part. */
function Wardrobe({ op, tab, level }: { op: OperatorDef; tab: 'outfit' | 'head' | 'gear' | 'arms'; level: number }) {
  const s = skinOf(op.id);
  const item = (i: { id: string; name: string; level: number }, on: boolean, pick: () => void, no: string | null = null, camo?: string[]) => {
    const locked = level < i.level, off = locked || (!!no && !on);
    return (
      <button key={i.id} className={'att skin' + (on && !no ? ' on' : '') + (off || no ? ' locked' : '')} aria-pressed={on} disabled={off} onMouseEnter={() => audio.ui('hover')} onClick={() => (audio.ui('click'), pick())}>
        {camo && <span className="skin-swatch" style={{ background: `linear-gradient(115deg, ${camo[0]} 0 30%, ${camo[1]} 30% 55%, ${camo[2]} 55% 78%, ${camo[3]} 78%)` }} />}
        <span className="att-name">{i.name}</span>
        {(locked || no) && <span className="att-desc">{locked ? `LEVEL ${i.level}` : no}</span>}
      </button>
    );
  };
  return (
    <>
      {tab === 'outfit' && <div className="att-grid">{OUTFITS.map((o) => item(o, s.outfit === o.id, () => setSkin(op.id, { outfit: o.id }), null, o.id === 'own' ? op.look.camo : o.camo))}</div>}
      {tab === 'head' && (
        <>
          <div className="pp-section">HEADGEAR</div>
          <div className="att-grid">{HEADS.map((o) => item(o, s.head === o.id, () => setSkin(op.id, { head: o.id })))}</div>
          <div className="pp-section">FACE</div>
          <div className="att-grid">{FACES.map((o) => item(o, s.face === o.id, () => setSkin(op.id, { face: o.id })))}</div>
        </>
      )}
      {tab === 'gear' && (
        <>
          <div className="pp-section">EYES</div>
          <div className="att-grid">{EYES.map((o) => item(o, s.eyes === o.id, () => setSkin(op.id, { eyes: o.id }), clash(s, 'eyes', o.id)))}</div>
          <div className="pp-section">EQUIPMENT · TAP TO PUT ON OR TAKE OFF</div>
          <div className="att-grid">{EXTRAS.map((o) => item(o, s.extras.includes(o.id), () => setSkin(op.id, { extras: s.extras.includes(o.id) ? s.extras.filter((x) => x !== o.id) : [...s.extras, o.id] }), clash(s, 'extras', o.id)))}</div>
        </>
      )}
      {tab === 'arms' && (
        <>
          <div className="pp-section">GLOVES</div>
          <div className="att-grid">{GLOVES.map((o) => item(o, s.gloves === o.id, () => setSkin(op.id, { gloves: o.id })))}</div>
          <div className="pp-section">WATCH</div>
          <div className="att-grid">{WATCHES.map((o) => item(o, s.watch === o.id, () => setSkin(op.id, { watch: o.id })))}</div>
          <div className="pp-section">SLEEVES</div>
          <div className="att-grid">{SLEEVES.map((o) => item(o, s.sleeve === o.id, () => setSkin(op.id, { sleeve: o.id })))}</div>
        </>
      )}
      <button className="btn small" disabled={JSON.stringify(s) === JSON.stringify(ownSkin(op))} onClick={() => (audio.ui('click'), resetSkin(op.id))}>
        STANDARD KIT
      </button>
    </>
  );
}

export function OperatorsPage() {
  const s = useStore(settings);
  const { level } = levelInfo(useStore(profile).xp);
  const [tab, setTab] = useState<'outfit' | 'head' | 'gear' | 'arms' | 'file'>('outfit');
  const sel = OPERATORS.find((o) => o.id === s.operator) ?? OPERATORS[0];
  return (
    <div className="split">
      <div className="list">
        {OPERATORS.map((o) => (
          <button
            key={o.id}
            className={'card' + (o.id === sel.id ? ' active' : '')}
            onMouseEnter={() => audio.ui('hover')}
            onClick={() => {
              audio.ui('click');
              settings.set({ operator: o.id });
            }}
          >
            <span className="swatch" style={{ background: `linear-gradient(135deg, ${o.look.camo[0]}, ${o.look.camo[2]} 50%, ${o.look.camo[1]})` }} />
            <span className="card-text">
              <span className="card-title">{o.name}</span>
              <span className="card-sub">{o.role.toUpperCase()}</span>
            </span>
            {o.id === sel.id && <span className="equipped">EQUIPPED</span>}
          </button>
        ))}
      </div>
      <Stage show={tab === 'arms' ? { kind: 'hands', code: myOperatorCode() } : { kind: 'operator' }} />
      <div className="detail">
        <div className="detail-kicker">{sel.role.toUpperCase()} · {sel.origin.toUpperCase()}</div>
        <h2>{sel.name}</h2>
        <div className="seg skin-tabs">
          {TABS.map(([id, name]) => (
            <button key={id} className={'seg-btn' + (tab === id ? ' on' : '')} onClick={() => (audio.ui('click'), setTab(id))}>
              {name}
            </button>
          ))}
        </div>
        {tab === 'file' ? (
          <>
            <p>{sel.bio}</p>
            <p className="muted">Clothes and gear change only the looks. Everybody in an online match sees them, and your sleeves show them in first person. Gloves and watches are seen in first person only. The armband always has the team's colour.</p>
          </>
        ) : (
          <Wardrobe op={sel} tab={tab} level={level} />
        )}
      </div>
    </div>
  );
}
