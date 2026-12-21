import { useCallback, useEffect, useState, type ReactNode } from 'react';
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
  fetchProfile,
  saveProfile,
  fetchCup,
  fetchCupWins,
  type PlayerProfile,
  type Cup,
} from '../net/Account';
import { Avatar, AVATARS, AVATAR_COLORS } from './Avatar';
import { MODES } from '../systems/modes/GameMode';
import { MAPS } from '../world/Maps';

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
  const [view, setView] = useState<'players' | 'clans' | 'cup'>('players');
  const [open, setOpen] = useState<string | null>(null);
  const [cupWins, setCupWins] = useState<Record<string, number>>({});
  useEffect(() => {
    fetchCupWins()
      .then(setCupWins)
      .catch(() => {});
  }, []);
  const trophies = (tag: string | null | undefined) => (tag && cupWins[tag] ? <span className="lb-cupwins" title={`Won the weekly clan cup ${cupWins[tag]}×`}>🏆{cupWins[tag] > 1 ? cupWins[tag] : ''}</span> : null);
  const [rows, setRows] = useState<BoardRow[] | null>(null);
  const [clanRows, setClanRows] = useState<ClanRow[] | null>(null);
  const [err, setErr] = useState('');
  const [career, setCareer] = useState<Career | null>(null);

  const reload = useCallback(() => {
    setRows(null);
    setClanRows(null);
    setErr('');
    if (view === 'cup') return;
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
        {acc.token ? <Profile career={career} name={acc.name} onChange={reload} onOpen={setOpen} /> : <LoginForm />}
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
          <button className={view === 'cup' ? 'on' : ''} onClick={() => (audio.ui('click'), setView('cup'))}>
            🏆 CLAN CUP
          </button>
        </div>
        {view === 'cup' && <CupView trophies={trophies} onOpen={setOpen} />}
        {view !== 'cup' && (
        <>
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
                    <span className="lb-tag">[{r.tag}]</span> {r.name} {trophies(r.tag)}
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
              <span className="lb-link" onClick={() => (audio.ui('click'), setOpen(r.name))}>
                {r.tag && <span className="lb-tag">[{r.tag}]</span>} {r.name}
              </span>
              <span>{metric === 'kd' ? r.value.toFixed(2) : Math.round(r.value)}</span>
              <span>{r.matches}</span>
            </div>
          ))}
        </div>
        </>
        )}
      </div>
      {open && <ProfileCard name={open} onClose={() => setOpen(null)} trophies={trophies} />}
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

function Profile({ career, name, onChange, onOpen }: { career: Career | null; name: string; onChange: () => void; onOpen: (n: string) => void }) {
  const acc = useStore(account);
  const [me, setMe] = useState<PlayerProfile | null>(null);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    fetchProfile(name)
      .then(setMe)
      .catch(() => setMe(null));
  }, [name, editing]);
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
        <Avatar id={me?.avatar ?? 'a0'} color={me?.color ?? '#e8a33a'} size={46} onClick={() => (audio.ui('click'), setEditing(!editing))} title="Edit profile" />
        <span className="lb-name" style={{ flex: 1 }}>
          {acc.tag && <span className="lb-tag">[{acc.tag}]</span>} {name}
          {me?.motto && <span className="lb-motto">“{me.motto}”</span>}
        </span>
        <button className="btn small" onClick={() => (audio.ui('back'), logout())}>
          LOG OUT
        </button>
      </div>
      {editing ? (
        <ProfileEditor start={me} onDone={() => setEditing(false)} />
      ) : (
        <button className="btn small" onClick={() => (audio.ui('click'), setEditing(true))}>
          EDIT PROFILE · EMBLEM, COLOUR, MOTTO
        </button>
      )}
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
            <span className="lb-link" onClick={() => (audio.ui('click'), onOpen(f))}>
              {f}
            </span>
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

/** Choose an emblem, its colour and a short motto. */
function ProfileEditor({ start, onDone }: { start: PlayerProfile | null; onDone: () => void }) {
  const [avatar, setAvatar] = useState(start?.avatar ?? 'a0');
  const [color, setColor] = useState(start?.color ?? '#e8a33a');
  const [motto, setMotto] = useState(start?.motto ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      await saveProfile(avatar, color, motto.trim());
      audio.ui('click');
      onDone();
    } catch (e) {
      setErr(errMsg(e));
    }
    setBusy(false);
  };
  return (
    <div className="lb-editor">
      <div className="pp-section">EMBLEM</div>
      <div className="lb-avatars">
        {AVATARS.map((a) => (
          <span key={a} className={'lb-av' + (a === avatar ? ' on' : '')}>
            <Avatar id={a} color={color} size={38} onClick={() => (audio.ui('click'), setAvatar(a))} />
          </span>
        ))}
      </div>
      <div className="pp-section">COLOUR</div>
      <div className="lb-colors">
        {AVATAR_COLORS.map((c) => (
          <button key={c} className={'lb-color' + (c === color ? ' on' : '')} style={{ background: c }} onClick={() => (audio.ui('click'), setColor(c))} />
        ))}
      </div>
      <div className="pp-section">MOTTO</div>
      <div className="lb-add">
        <input value={motto} maxLength={60} placeholder="A FEW WORDS (OPTIONAL)" style={{ textTransform: 'none' }} onChange={(e) => setMotto(e.target.value)} />
      </div>
      {err && <div className="lb-err">{err}</div>}
      <div className="lb-add">
        <button className="btn small" onClick={() => (audio.ui('back'), onDone())}>
          CANCEL
        </button>
        <button className="btn small primary" disabled={busy} onClick={save}>
          {busy ? '…' : 'SAVE'}
        </button>
      </div>
    </div>
  );
}

const modeName = (id: string | null) => MODES.find((m) => m.id === id)?.short ?? (id ?? '-').toUpperCase();
const mapName = (id: string | null) => MAPS.find((m) => m.id === id)?.name ?? (id ?? '-').toUpperCase();
const ago = (iso: string) => {
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (d < 3600) return Math.max(1, Math.round(d / 60)) + 'm ago';
  if (d < 86400) return Math.round(d / 3600) + 'h ago';
  return Math.round(d / 86400) + 'd ago';
};

/** Another player's card: emblem and motto for everyone, full stats for friends. */
function ProfileCard({ name, onClose, trophies }: { name: string; onClose: () => void; trophies: (tag: string | null) => ReactNode }) {
  const acc = useStore(account);
  const [p, setP] = useState<PlayerProfile | null | undefined>(undefined);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const load = useCallback(() => {
    fetchProfile(name)
      .then(setP)
      .catch((e) => {
        setP(null);
        setErr(errMsg(e));
      });
  }, [name]);
  useEffect(load, [load]);
  const addFriend = async () => {
    try {
      await setFriend(name, true);
      audio.ui('click');
      setNote('Added. Their stats show once they add you back, or right away if they already have.');
      load();
    } catch (e) {
      setNote(errMsg(e));
    }
  };
  const s = p?.stats;
  return (
    <div className="lb-modal" onClick={onClose}>
      <div className="lb-card lb-profile" onClick={(e) => e.stopPropagation()}>
        {p === undefined && <div className="lb-hint">LOADING…</div>}
        {p === null && <div className="lb-err">{err || 'Player not found'}</div>}
        {p && (
          <>
            <div className="lb-me">
              <Avatar id={p.avatar} color={p.color} size={72} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="lb-name">
                  {p.tag && <span className="lb-tag">[{p.tag}]</span>} {p.name} {trophies(p.tag)}
                </div>
                {p.motto && <div className="lb-motto">“{p.motto}”</div>}
                <div className="lb-hint">
                  SINCE {new Date(p.since).toLocaleDateString('en', { month: 'short', year: 'numeric' }).toUpperCase()}
                  {p.awards > 0 && ` · ★ ${p.awards} SEASON AWARD${p.awards > 1 ? 'S' : ''}`}
                </div>
              </div>
            </div>
            {s ? (
              <>
                <div className="lb-stats">
                  <div><b>{s.matches}</b>MATCHES</div>
                  <div><b>{s.wins}</b>WINS</div>
                  <div><b>{s.kills}</b>KILLS</div>
                  <div><b>{(s.kills / Math.max(1, s.deaths)).toFixed(2)}</b>K/D</div>
                  <div><b>{s.matches ? Math.round((100 * s.wins) / s.matches) : 0}%</b>WIN RATE</div>
                  <div><b>{s.kills ? Math.round((100 * s.headshots) / s.kills) : 0}%</b>HEADSHOTS</div>
                  <div><b>{s.xp}</b>XP</div>
                  <div><b>{s.wave || '-'}</b>BEST WAVE</div>
                </div>
                {s.favMode && (
                  <div className="lb-hint">
                    FAVOURITE · {modeName(s.favMode)} ON {mapName(s.favMap)}
                  </div>
                )}
                <div className="pp-section">RECENT MATCHES</div>
                <div className="lb-recent">
                  {(p.recent ?? []).length === 0 && <span className="lb-hint">No ranked matches yet.</span>}
                  {(p.recent ?? []).map((m, i) => (
                    <div key={i} className={'lb-recent-row ' + (m.won ? 'won' : 'lost')}>
                      <span>{m.won ? 'WIN' : 'LOSS'}</span>
                      <span>
                        {modeName(m.mode)} · {mapName(m.map)}
                      </span>
                      <span>
                        {m.kills}/{m.deaths}
                      </span>
                      <span>{ago(m.at)}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="lb-locked">
                🔒 Stats are shown only to friends.
                {acc.token && !p.self && (
                  <button className="btn small primary" onClick={addFriend}>
                    ADD FRIEND
                  </button>
                )}
                {!acc.token && <span> Log in and add {p.name} as a friend.</span>}
              </div>
            )}
            {note && <div className="lb-hint">{note}</div>}
          </>
        )}
        <button className="btn small" onClick={() => (audio.ui('back'), onClose())}>
          CLOSE
        </button>
      </div>
    </div>
  );
}

/** Weekly clan cup: kills + 10 per win, Monday to Sunday UTC; the top clan is crowned when the week ends. */
function CupView({ trophies, onOpen }: { trophies: (tag: string | null) => ReactNode; onOpen: (n: string) => void }) {
  const [cup, setCup] = useState<Cup | null | undefined>(undefined);
  const [err, setErr] = useState('');
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    fetchCup()
      .then(setCup)
      .catch((e) => {
        setCup(null);
        setErr(errMsg(e));
      });
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (cup === undefined) return <div className="lb-empty">LOADING…</div>;
  if (cup === null) return <div className="lb-empty">{err}</div>;
  // the server clock decides the week; correct our clock by its offset for the countdown
  const left = Math.max(0, new Date(cup.ends).getTime() - now);
  const d = Math.floor(left / 86400000);
  const h = Math.floor((left % 86400000) / 3600000);
  const m = Math.floor((left % 3600000) / 60000);
  const sec = Math.floor((left % 60000) / 1000);
  const weekLabel = (iso: string) => new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'short' }).toUpperCase();
  return (
    <div className="lb-cup">
      <div className="lb-season cup">
        <b>🏆 WEEKLY CLAN CUP · WEEK OF {weekLabel(cup.week)}</b>
        <span>
          ENDS IN {d}D {String(h).padStart(2, '0')}:{String(m).padStart(2, '0')}:{String(sec).padStart(2, '0')} · EVERY KILL = 1 POINT, EVERY WIN = 10 · RANKED MATCHES BY CLAN MEMBERS COUNT
        </span>
      </div>
      <div className="lb-table">
        <div className="lb-row lb-head">
          <span>#</span>
          <span>CLAN</span>
          <span>POINTS</span>
          <span>PLAYERS</span>
        </div>
        {cup.standings.length === 0 && <div className="lb-empty">No clan has scored this week yet. Join a clan and play a ranked match!</div>}
        {cup.standings.map((r) => (
          <div className={'lb-row' + (r.mine ? ' me' : '') + (r.rank <= 3 ? ' top' + r.rank : '')} key={r.tag}>
            <span>{r.rank}</span>
            <span>
              <span className="lb-tag">[{r.tag}]</span> {r.name} {trophies(r.tag)}
            </span>
            <span>{r.points}</span>
            <span>{r.players}</span>
          </div>
        ))}
      </div>
      {cup.top.length > 0 && (
        <div className="lb-card">
          <div className="pp-section">YOUR CLAN · TOP THIS WEEK</div>
          {cup.top.map((t, i) => (
            <div className="lb-member" key={t.name}>
              <span className="lb-link" onClick={() => onOpen(t.name)}>
                {i + 1}. {t.name}
              </span>
              <span>{t.points} PTS</span>
              <span />
            </div>
          ))}
        </div>
      )}
      <div className="lb-card">
        <div className="pp-section">PAST CHAMPIONS</div>
        {cup.winners.length === 0 && <div className="lb-hint">No cup has finished yet. The first champion is crowned at the end of this week.</div>}
        {cup.winners.map((w) => (
          <div className="lb-member" key={w.week}>
            <span>
              🏆 <span className="lb-tag">[{w.tag}]</span> {w.name}
            </span>
            <span>{w.points} PTS</span>
            <span className="lb-hint">{weekLabel(w.week)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
