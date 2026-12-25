import { keyName } from '../core/Keys';
import { IS_TOUCH } from '../core/Device';
import { audio } from '../audio/AudioEngine';
import { net } from '../net/Net';
import { voice, voiceState } from '../net/Voice';
import { useStore } from './hooks';

const nameOf = (id: number) => net.state.get().players.find((p) => p.id === id)?.name ?? 'PLAYER';

/** Join or leave team voice and choose push-to-talk or open mic (lobby and pause menu). */
export function VoicePanel() {
  const v = useStore(voiceState);
  useStore(net.state);
  if (!net.inRoom) return null;
  if (!voice.supported) return <div className="vc-panel pp-hint">Voice chat is not supported in this browser.</div>;
  return (
    <div className="vc-panel">
      <div className="vc-head">
        <span className={'vc-dot' + (v.joined ? ' on' : '')} />
        <b>TEAM VOICE</b>
        {v.joined ? (
          <button className="btn small" onClick={() => (audio.ui('back'), voice.leave())}>
            LEAVE VOICE
          </button>
        ) : (
          <button className="btn small primary" disabled={v.busy} onClick={() => (audio.ui('click'), void voice.join())}>
            {v.busy ? 'ALLOW THE MICROPHONE…' : '🎙 JOIN VOICE'}
          </button>
        )}
      </div>
      {v.joined && v.mic && (
        <div className="seg">
          <button className={'seg-btn' + (v.mode === 'ptt' ? ' on' : '')} onClick={() => (audio.ui('click'), voice.setMode('ptt'))}>
            PUSH TO TALK{IS_TOUCH ? '' : ' [' + keyName('KeyB') + ']'}
          </button>
          <button className={'seg-btn' + (v.mode === 'open' ? ' on' : '')} onClick={() => (audio.ui('click'), voice.setMode('open'))}>
            OPEN MIC
          </button>
        </div>
      )}
      {v.joined && (
        <div className="vc-peers">
          {v.peers.length === 0 ? (
            <span className="pp-hint">Waiting for teammates to join voice…</span>
          ) : (
            v.peers.map((id) => (
              <span key={id} className={'vc-peer' + (v.speaking.includes(id) ? ' talk' : '')}>
                🔊 {nameOf(id)}
              </span>
            ))
          )}
        </div>
      )}
      {v.error && <div className="pp-hint vc-err">{v.error}</div>}
      {!v.joined && <div className="pp-hint">Talk to your team only. Your browser asks for the microphone first; nothing is recorded.</div>}
    </div>
  );
}

/** In-match: your own mic state and who is talking. */
export function VoiceHud() {
  const v = useStore(voiceState);
  if (!v.joined) return null;
  const others = v.speaking.filter((id) => id !== net.myId);
  return (
    <div className="vc-hud">
      <div className={'vc-me' + (v.talking ? ' live' : '')}>
        {v.mic ? (v.talking ? '🎙 LIVE' : v.mode === 'ptt' ? '🎙 HOLD B' : '🎙 MUTED') : '🔇 LISTEN ONLY'}
      </div>
      {others.map((id) => (
        <div key={id} className="vc-talker">
          🔊 {nameOf(id)}
        </div>
      ))}
    </div>
  );
}

/** Touch button: tap to join voice, then hold to talk. */
export function TouchMic() {
  const v = useStore(voiceState);
  if (!net.inRoom || !voice.supported) return null;
  if (!v.joined)
    return (
      <button className="tc-btn small" onPointerDown={(e) => (e.stopPropagation(), void voice.join())}>
        VOICE
      </button>
    );
  if (!v.mic) return <button className="tc-btn small" disabled>🔇</button>;
  if (v.mode === 'open')
    return (
      <button className="tc-btn small on" onPointerDown={(e) => (e.stopPropagation(), voice.setMode('ptt'))}>
        MIC ON
      </button>
    );
  const up = () => voice.touchTalk(false);
  return (
    <button
      className={'tc-btn small' + (v.talking ? ' on' : '')}
      onPointerDown={(e) => {
        e.stopPropagation();
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        voice.touchTalk(true);
      }}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
    >
      TALK
    </button>
  );
}
