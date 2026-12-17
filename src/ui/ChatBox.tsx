import { useEffect, useRef, useState } from 'react';
import { app, director } from '../core/Director';
import { IS_TOUCH } from '../core/Device';
import { audio } from '../audio/AudioEngine';
import { useStore } from './hooks';
import { net } from '../net/Net';
import { lobby } from '../net/Lobby';
import { chat, sendChat, QUICK_CHAT, CHAT_MAX, type ChatLine } from '../net/Chat';

function Line({ l, fade }: { l: ChatLine; fade?: number }) {
  return (
    <div className={'chat-line' + (l.sys ? ' sys' : '') + (l.mine ? ' mine' : '')} style={fade !== undefined ? { opacity: fade } : undefined}>
      {l.sys ? (
        <span className="chat-text">
          {l.name} {l.text}
        </span>
      ) : (
        <>
          {l.team && <span className="chat-team">[TEAM]</span>}
          <span className="chat-name">{l.name}:</span>
          <span className="chat-text">{l.text}</span>
        </>
      )}
    </div>
  );
}

/** Text field + ALL/TEAM toggle + quick messages. */
function Compose({ onDone, autoFocus }: { onDone?: () => void; autoFocus?: boolean }) {
  const c = useStore(chat);
  const coop = useStore(lobby).coop;
  const [text, setText] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);
  const send = (t: string) => {
    if (sendChat(t, c.teamOnly && !coop)) {
      audio.ui('click');
      setText('');
      onDone?.();
    }
  };
  return (
    <div className="chat-compose">
      <div className="chat-input-row">
        {!coop && (
          <button className={'chat-scope' + (c.teamOnly ? ' team' : '')} onClick={() => chat.set({ teamOnly: !c.teamOnly })} title="Tab: switch">
            {c.teamOnly ? 'TEAM' : 'ALL'}
          </button>
        )}
        <input
          ref={ref}
          className="chat-input"
          value={text}
          maxLength={CHAT_MAX}
          placeholder={IS_TOUCH ? 'Message…' : 'Message…  (Enter to send, Esc to close)'}
          enterKeyHint="send"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') {
              e.preventDefault();
              if (text.trim()) send(text);
              else onDone?.();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              onDone?.();
            } else if (e.key === 'Tab' && !coop) {
              e.preventDefault();
              chat.set({ teamOnly: !c.teamOnly });
            }
          }}
        />
        <button className="chat-send" disabled={!text.trim()} onClick={() => send(text)}>
          SEND
        </button>
      </div>
      <div className="chat-quick">
        {QUICK_CHAT.map((q) => (
          <button key={q} onClick={() => send(q)}>
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Room chat on the lobby page. */
export function LobbyChat() {
  const c = useStore(chat);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [c.lines.length]);
  return (
    <div className="lobby-chat">
      <div className="pp-section">ROOM CHAT</div>
      <div className="chat-log" ref={log}>
        {c.lines.length === 0 && <div className="chat-line sys">No messages yet. Say hi!</div>}
        {c.lines.map((l) => (
          <Line key={l.id} l={l} />
        ))}
      </div>
      <Compose />
    </div>
  );
}

/** In-match chat: recent lines fade out; Enter (or the CHAT button) opens the input. */
export function HudChat() {
  const c = useStore(chat);
  const phase = useStore(app).phase;
  const [, tick] = useState(0);
  useEffect(() => {
    const iv = window.setInterval(() => tick((n) => n + 1), 500);
    return () => window.clearInterval(iv);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
      if (chat.get().open || !net.inRoom || app.get().phase !== 'playing') return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      e.preventDefault();
      open();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    if (phase !== 'playing' && chat.get().open) chat.set({ open: false });
  }, [phase]);
  if (!net.inRoom) return null;
  const now = performance.now();
  const shown = c.open ? c.lines.slice(-8) : c.lines.filter((l) => now - l.at < 10000).slice(-5);
  return (
    <div className={'hud-chat' + (c.open ? ' open' : '')}>
      <div className="chat-log">
        {shown.map((l) => (
          <Line key={l.id} l={l} fade={c.open ? 1 : Math.min(1, (10000 - (now - l.at)) / 1500)} />
        ))}
      </div>
      {c.open && <Compose autoFocus onDone={close} />}
    </div>
  );
}

export function open() {
  director.input.releaseAll();
  chat.set({ open: true });
}

function close() {
  chat.set({ open: false });
  (document.activeElement as HTMLElement | null)?.blur?.();
}
