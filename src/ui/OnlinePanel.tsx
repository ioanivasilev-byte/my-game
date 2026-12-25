import { useEffect, useState } from 'react';
import { app } from '../core/Director';
import { settings } from '../core/Settings';
import { audio } from '../audio/AudioEngine';
import { useStore } from './hooks';
import { net } from '../net/Net';
import { lobby, shareOperator } from '../net/Lobby';
import { MODES } from '../systems/modes/GameMode';
import { account, onlineName } from '../net/Account';
import { invitedRoom } from '../net/Chat';

let inviteUsed = false;

/** Create / join an online room. */
export function OnlinePanel() {
  const s = useStore(settings);
  const n = useStore(net.state);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const acc = useStore(account);
  const name = acc.token ? acc.name : s.playerName;

  // opened from an invite link: join that room right away
  useEffect(() => {
    if (!invitedRoom || inviteUsed) return;
    inviteUsed = true;
    setCode(invitedRoom);
    try {
      history.replaceState(null, '', location.pathname);
    } catch {
      /* sandboxed */
    }
    join(invitedRoom);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    net.list().catch(() => {});
    const iv = window.setInterval(() => net.state.get().status !== 'connecting' && net.list().catch(() => {}), 4000);
    return () => window.clearInterval(iv);
  }, []);
  // entered a room: go to the lobby page
  useEffect(() => {
    if (n.code && busy) {
      setBusy(false);
      shareOperator();
      app.set({ page: 'lobby' });
    }
  }, [n.code, busy]);
  useEffect(() => {
    if (n.error) setBusy(false);
  }, [n.error]);

  const ensureName = () => {
    const nm = (name || '').trim() || 'OPERATOR-' + Math.floor(Math.random() * 900 + 100);
    if (nm !== name && !acc.token) settings.set({ playerName: nm });
    return onlineName(nm);
  };
  const create = () => {
    audio.ui('click');
    setBusy(true);
    net.state.set({ error: '' });
    const st = settings.get();
    lobby.set({ mode: st.mode, difficulty: st.difficulty, coop: true, weather: st.weather, teams: {}, operators: {}, inMatch: false, quick: false });
    net.create(ensureName(), { mode: st.mode, coop: true }).catch(() => setBusy(false));
  };
  /** Join the fullest open quick-match room (or any open room); make one when there is none. */
  const quick = async () => {
    audio.ui('click');
    setBusy(true);
    net.state.set({ error: '' });
    try {
      const before = net.state.get().rooms;
      await net.list();
      // the list arrives as a separate message: wait for it (or give up after a moment)
      await new Promise<void>((res) => {
        const t = window.setTimeout(done, 2500);
        const off = net.state.subscribe(() => net.state.get().rooms !== before && done());
        function done() {
          window.clearTimeout(t);
          off();
          res();
        }
      });
      const rooms = net.state.get().rooms.filter((r) => r.players < 8);
      const pick = (list: typeof rooms) => [...list].sort((a, b) => b.players - a.players)[0];
      const room = pick(rooms.filter((r) => (r.info as { quick?: boolean } | null)?.quick)) ?? pick(rooms);
      if (room) {
        await net.join(room.code, ensureName());
        return;
      }
      const st = settings.get();
      lobby.set({ mode: 'tdm', difficulty: st.difficulty, coop: true, weather: 'random', teams: {}, operators: {}, inMatch: false, quick: true });
      await net.create(ensureName(), { mode: 'tdm', coop: true, quick: true });
    } catch {
      setBusy(false);
    }
  };
  const join = (c: string) => {
    if (c.trim().length < 5) return;
    audio.ui('click');
    setBusy(true);
    net.state.set({ error: '' });
    net.join(c.trim().toUpperCase(), ensureName()).catch(() => setBusy(false));
  };

  return (
    <div className="online">
      <div className="pp-section">
        ONLINE · PLAY WITH FRIENDS
        <span className={'net-dot ' + n.status} /> {n.status === 'online' ? `CONNECTED · ${net.service} · ${n.ping} MS` : n.status === 'connecting' ? 'CONNECTING…' : n.status === 'error' ? 'SERVER UNREACHABLE' : 'OFFLINE'}
      </div>
      <button className="btn primary quick-btn" disabled={busy || n.status === 'error'} onMouseEnter={() => audio.ui('hover')} onClick={quick}>
        ⚡ QUICK MATCH
        <span>Join a game with other players in one tap</span>
      </button>
      <div className="online-row">
        <label className="field">
          <span>CALLSIGN</span>
          <input value={acc.token ? onlineName(acc.name) : name} disabled={!!acc.token} title={acc.token ? 'Your account name' : ''} maxLength={16} placeholder="YOUR NAME" onChange={(e) => settings.set({ playerName: e.target.value.toUpperCase() })} />
        </label>
        <button className="btn" disabled={busy} onMouseEnter={() => audio.ui('hover')} onClick={create}>
          CREATE ROOM
        </button>
        <label className="field">
          <span>ROOM CODE</span>
          <input value={code} maxLength={5} placeholder="ABCDE" onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === 'Enter' && join(code)} />
        </label>
        <button className="btn" disabled={busy || code.trim().length < 5} onMouseEnter={() => audio.ui('hover')} onClick={() => join(code)}>
          JOIN
        </button>
      </div>
      {n.error && <div className="net-error">{n.error}</div>}
      {n.rooms.length > 0 && (
        <div className="room-list">
          {n.rooms.map((r) => (
            <button key={r.code} className="room" disabled={busy} onMouseEnter={() => audio.ui('hover')} onClick={() => join(r.code)}>
              <span className="room-code">{r.code}</span>
              <span className="room-host">{r.host}</span>
              <span className="room-mode">{MODES.find((m) => m.id === r.info?.mode)?.name ?? ''}</span>
              <span className="room-n">{r.players}/8</span>
            </button>
          ))}
        </div>
      )}
      <div className="pp-hint">Share the room code with friends. Or press INVITE FRIENDS in the room to send a link that joins it directly.</div>
    </div>
  );
}
