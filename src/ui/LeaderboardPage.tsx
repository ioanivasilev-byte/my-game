import { useCallback, useEffect, useState } from 'react';
import { audio } from '../audio/AudioEngine';
import { useStore } from './hooks';
import {
  account,
  accountsAvailable,
  AccountError,
  errorText,
  fetchBoard,
  fetchCareer,
  fetchClan,
  fetchClanBoard,
  createClan,
  joinClan,
  leaveClan,
  kickMember,
  seasonInfo,
  seasonLabel,
  type Clan,
  type ClanRow,
  fetchFriends,
  login,
  logout,
  register,
  setFriend,
  type BoardRow,
  type Career,
  type Metric,
  type Period,
} from '../net/Account';

const METRICS: { id: Metric; label: string }[] = [
  { id: 'kills', label: 'KILLS' },
  { id: 'wins', label: 'WINS' },
  { id: 'kd', label: 'K/D' },
  { id: 'headshots', label: 'HEADSHOTS' },
  { id: 'xp', label: 'XP' },
  { id: 'wave', label: 'SURVIVAL WAVE' },
];
const PERIODS: { id: Period; label: string }[] = [
  { id: 'season', label: 'SEASON' },
  { id: 'week', label: 'THIS WEEK' },
  { id: 'all', label: 'ALL TIME' },
  { id: 'friends', label: 'FRIENDS' },
];

const errMsg = (e: unknown) => errorText(e instanceof AccountError ? e.message : 'NETWORK');

export function LeaderboardPage() {
  const acc = useStore(account);
  const [metric, setMetric] = useState<Metric>('kills');
  const [period, setPeriod] = useState<Period>('season');
  const [view, setView] = useState<'players' | 'clans'>('players');
  const [rows, setRows] = useState<BoardRow[] | null>(null);
  const [clanRows, setClanRows] = useState<ClanRow[] | null>(null);
  const [err, setErr] = useState('');
  const [career, setCareer] = useState<Career | null>(null);

  const reload = useCallback(() => {
    setRows(null);
    setClanRows(null);
    setErr('');
    if (view === 'clans') {
      fetchClanBoard(metric === 'wave' ? 'kills' : metric, period === 'friends' ? 'season' : period)
        .then(setClanRows)
        .catch((e) => {
          setClanRows([]);
          setErr(errMsg(e));
        });
      return;
    }
    if (period === 'friends' && !account.get().token) {
      setRows([]);
      return;
    }
    fetchBoard(metric, period)
      .then(setRows)
      .catch((e) => {
        setRows([]);
        setErr(errMsg(e));
      });
  }, [metric, period, view]);
  const season = seasonInfo();
  const metrics = view === 'clans' ? METRICS.filter((m) => m.id !== 'wave') : METRICS;
  const periods = view === 'clans' ? PERIODS.filter((p) => p.id !== 'friends') : PERIODS;
  useEffect(reload, [reload, acc.token]);
  useEffect(() => {
    if (!acc.token) return setCareer(null);
    fetchCareer()
      .then(setCareer)
      .catch(() => setCareer(null));
  }, [acc.token]);

  if (!accountsAvailable) {
    return <div className="lb-note">The leaderboard needs the online version of the game (it is not available in this build).</div>;
  }

  return (
    <div className="lb">
      <div className="lb-side">
        {acc.token ? <Profile career={career} name={acc.name} onChange={reload} /> : <LoginForm />}
        {acc.token && <ClanCard onChange={reload} />}
        <div className="lb-fair">
          FAIR PLAY · Results are checked by the server against the time actually played. Only logged-in players are ranked.
        </div>
      </div>
      <div className="lb-main">
        <div className="lb-season">
          <b>SEASON · {season.name}</b>
          <span>ENDS IN {season.days} {season.days === 1 ? 'DAY' : 'DAYS'} · TOP 10 BY XP EARN THE CHAMPION CAMO AND A SEASON BADGE</span>
        </div>
        <div className="seg">
          <button className={view === 'players' ? 'on' : ''} onClick={() => (audio.ui('click'), setView('players'))}>
            PLAYERS
          </button>
          <button className={view === 'clans' ? 'on' : ''} onClick={() => (audio.ui('click'), setView('clans'), period === 'friends' && setPeriod('season'), metric === 'wave' && setMetric('kills'))}>
            CLANS
          </button>
        </div>
        <div className="seg wrap">
          {periods.map((p) => (
            <button key={p.id} className={period === p.id ? 'on' : ''} onClick={() => (audio.ui('click'), setPeriod(p.id))}>
              {p.label}
            </button>
          ))}
        </div>
        <div className="seg wrap">
          {metrics.map((m) => (
            <button key={m.id} className={metric === m.id ? 'on' : ''} onClick={() => (audio.ui('click'), setMetric(m.id))}>
              {m.label}
            </button>
          ))}
        </div>
        <div className="lb-table">
          <div className="lb-row lb-head">
            <span>#</span>
            <span>{view === 'clans' ? 'CLAN' : 'PLAYER'}</span>
            <span>{METRICS.find((m) => m.id === metric)!.label}</span>
            <span>{view === 'clans' ? 'MEMBERS' : 'MATCHES'}</span>
          </div>
          {view === 'clans' && (
            <>
              {clanRows === null && <div className="lb-empty">LOADING…</div>}
              {clanRows && clanRows.length === 0 && <div className="lb-empty">{err || 'No clan has ranked matches yet'}</div>}
              {clanRows?.map((r) => (
                <div className={'lb-row' + (r.mine ? ' me' : '') + (r.rank <= 3 ? ' top' + r.rank : '')} key={r.tag}>
                  <span>{r.rank}</span>
                  <span>
                    <span className="lb-tag">[{r.tag}]</span> {r.name}
                  </span>
                  <span>{metric === 'kd' ? r.value.toFixed(2) : Math.round(r.value)}</span>
                  <span>{r.members}</span>
                </div>
              ))}
            </>
          )}
          {view === 'players' && rows === null && <div className="lb-empty">LOADING…</div>}
          {view === 'players' && rows && rows.length === 0 && (
            <div className="lb-empty">
              {err ||
                (period === 'friends' && !acc.token
                  ? 'Log in to see your friends'
                  : metric === 'kd'
                    ? 'No players with 3+ ranked matches yet'
                    : 'No ranked matches yet. Play one!')}
            </div>
          )}
          {view === 'players' && rows?.map((r) => (
            <div className={'lb-row' + (r.me ? ' me' : '') + (r.rank <= 3 ? ' top' + r.rank : '')} key={r.name}>
              <span>{r.rank}</span>
              <span>
                {r.tag && <span className="lb-tag">[{r.tag}]</span>} {r.name}
              </span>
              <span>{metric === 'kd' ? r.value.toFixed(2) : Math.round(r.value)}</span>
              <span>{r.matches}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function LoginForm() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async () => {
    setErr('');
    if (mode === 'register' && pass !== pass2) return setErr('Passwords do not match');
    setBusy(true);
    audio.ui('click');
    try {
      await (mode === 'login' ? login(name, pass) : register(name, pass));
    } catch (e) {
      setErr(errMsg(e));
    }
    setBusy(false);
  };
  const onKey = (e: React.KeyboardEvent) => e.key === 'Enter' && submit();
  return (
    <div className="lb-card">
      <div className="seg">
        <button className={mode === 'login' ? 'on' : ''} onClick={() => (setMode('login'), setErr(''))}>
          LOG IN
        </button>
        <button className={mode === 'register' ? 'on' : ''} onClick={() => (setMode('register'), setErr(''))}>
          CREATE ACCOUNT
        </button>
      </div>
      <label className="field">
        <span>PLAYER NAME</span>
        <input value={name} maxLength={16} autoComplete="username" placeholder="3–16 LETTERS" onChange={(e) => setName(e.target.value.toUpperCase())} onKeyDown={onKey} />
      </label>
      <label className="field">
        <span>PASSWORD</span>
        <input type="password" value={pass} maxLength={72} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} onChange={(e) => setPass(e.target.value)} onKeyDown={onKey} />
      </label>
      {mode === 'register' && (
        <label className="field">
          <span>REPEAT PASSWORD</span>
          <input type="password" value={pass2} maxLength={72} autoComplete="new-password" onChange={(e) => setPass2(e.target.value)} onKeyDown={onKey} />
        </label>
      )}
      {err && <div className="lb-err">{err}</div>}
      <button className="btn primary" disabled={busy || name.trim().length < 3 || pass.length < 1} onClick={submit}>
        {busy ? '…' : mode === 'login' ? 'LOG IN' : 'CREATE ACCOUNT'}
      </button>
      {mode === 'register' && <div className="lb-hint">No email needed. Remember your password: there is no reset.</div>}
    </div>
  );
}

function Profile({ career, name, onChange }: { career: Career | null; name: string; onChange: () => void }) {
  const acc = useStore(account);
  const [friends, setFriends] = useState<string[]>([]);
  const [add, setAdd] = useState('');
  const [msg, setMsg] = useState('');
  const loadFriends = () => fetchFriends().then(setFriends).catch(() => {});
  useEffect(() => {
    loadFriends();
  }, []);
  const change = async (n: string, on: boolean) => {
    setMsg('');
    try {
      await setFriend(n, on);
      if (on) setAdd('');
      await loadFriends();
      onChange();
    } catch (e) {
      setMsg(errMsg(e));
    }
  };
  const kd = career ? (career.kills / Math.max(1, career.deaths)).toFixed(2) : '-';
  return (
    <div className="lb-card">
      <div className="lb-me">
        <span className="lb-name">
          {acc.tag && <span className="lb-tag">[{acc.tag}]</span>} {name}
        </span>
        <button className="btn small" onClick={() => (audio.ui('back'), logout())}>
          LOG OUT
        </button>
      </div>
      <div className="lb-stats">
        <div><b>{career?.matches ?? '-'}</b>MATCHES</div>
        <div><b>{career?.wins ?? '-'}</b>WINS</div>
        <div><b>{career?.kills ?? '-'}</b>KILLS</div>
        <div><b>{kd}</b>K/D</div>
      </div>
      {acc.awards.length > 0 && (
        <div className="lb-badges">
          {acc.awards.map((a) => (
            <span key={a.season} className={'lb-badge r' + Math.min(a.rank, 4)} title={`Season ${seasonLabel(a.season)}: #${a.rank}`}>
              ★ {seasonLabel(a.season)} · #{a.rank}
            </span>
          ))}
        </div>
      )}
      <div className="pp-section">FRIENDS</div>
      <div className="lb-add">
        <input value={add} maxLength={16} placeholder="PLAYER NAME" onChange={(e) => setAdd(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === 'Enter' && add.trim() && change(add, true)} />
        <button className="btn small" disabled={add.trim().length < 3} onClick={() => change(add, true)}>
          ADD
        </button>
      </div>
      {msg && <div className="lb-err">{msg}</div>}
      <div className="lb-friends">
        {friends.length === 0 && <span className="lb-hint">Add friends by their player name to compare scores.</span>}
        {friends.map((f) => (
          <span className="lb-friend" key={f}>
            {f}
            <button title="Remove" onClick={() => change(f, false)}>
              ×
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}

/** One line on the end screen: did this match count for the leaderboard? */
export function RankedLine() {
  const a = useStore(account);
  if (!accountsAvailable) return null;
  const text = !a.token
    ? 'NOT RANKED · Log in on the LEADERBOARD page to rank your matches'
    : a.submit === 'pending'
      ? 'SENDING TO LEADERBOARD…'
      : a.submit === 'ok'
        ? 'RANKED · RESULT SAVED TO THE LEADERBOARD'
        : a.submit === 'rejected'
          ? 'NOT RANKED · The server rejected this result'
          : a.submit === 'offline'
            ? 'NOT RANKED · No connection to the leaderboard'
            : a.submit === 'error'
              ? a.submitNote === 'TOO_SHORT'
                ? 'NOT RANKED · Match shorter than 30 seconds'
                : 'NOT RANKED · ' + errorText(a.submitNote)
              : '';
  if (!text) return null;
  return <div className={'end-ranked ' + (a.submit || 'none')}>{text}</div>;
}

/** Your clan: members and leaving, or making / joining one. */
function ClanCard({ onChange }: { onChange: () => void }) {
  const acc = useStore(account);
  const [clan, setClan] = useState<Clan | null | undefined>(undefined);
  const [tag, setTag] = useState('');
  const [cname, setCname] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () =>
    fetchClan()
      .then(setClan)
      .catch(() => setClan(null));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acc.tag]);
  const run = async (f: () => Promise<unknown>) => {
    setMsg('');
    setBusy(true);
    audio.ui('click');
    try {
      await f();
      await load();
      onChange();
    } catch (e) {
      setMsg(errMsg(e));
    }
    setBusy(false);
  };
  if (clan === undefined) return <div className="lb-card lb-hint">CLAN · LOADING…</div>;
  if (clan) {
    const owner = clan.owner === acc.name;
    return (
      <div className="lb-card">
        <div className="pp-section">CLAN</div>
        <div className="lb-me">
          <span className="lb-name">
            <span className="lb-tag">[{clan.tag}]</span> {clan.name}
          </span>
          <button className="btn small" disabled={busy} onClick={() => run(leaveClan)}>
            LEAVE
          </button>
        </div>
        <div className="lb-hint">LEADER · {clan.owner} · {clan.members.length}/30 MEMBERS · KILLS THIS SEASON</div>
        <div className="lb-members">
          {clan.members.map((m) => (
            <div key={m.name} className={'lb-member' + (m.name === acc.name ? ' me' : '')}>
              <span>{m.name}</span>
              <span>{m.kills}</span>
              {owner && m.name !== acc.name && (
                <button title="Remove from clan" disabled={busy} onClick={() => run(() => kickMember(m.name))}>
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
        <div className="lb-hint">Friends join with the tag {clan.tag}. Online your name shows as [{clan.tag}] {acc.name}.</div>
        {msg && <div className="lb-err">{msg}</div>}
      </div>
    );
  }
  return (
    <div className="lb-card">
      <div className="pp-section">CLAN</div>
      <div className="lb-hint">Make a clan with a short tag, or join one with its tag. Clans have their own leaderboard.</div>
      <div className="lb-add">
        <input value={tag} maxLength={5} placeholder="TAG" style={{ width: 90, flex: 'none' }} onChange={(e) => setTag(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
        <input value={cname} maxLength={24} placeholder="CLAN NAME (TO CREATE)" onChange={(e) => setCname(e.target.value.toUpperCase())} />
      </div>
      <div className="lb-add">
        <button className="btn small" disabled={busy || tag.length < 2} onClick={() => run(() => joinClan(tag))}>
          JOIN
        </button>
        <button className="btn small primary" disabled={busy || tag.length < 2 || cname.trim().length < 3} onClick={() => run(() => createClan(tag, cname))}>
          CREATE
        </button>
      </div>
      {msg && <div className="lb-err">{msg}</div>}
    </div>
  );
}
