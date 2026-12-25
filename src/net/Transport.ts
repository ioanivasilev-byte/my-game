/** A message to or from the relay, in the relay's protocol (see server/relay.mjs). */
export interface RelayMsg {
  t: string;
  [key: string]: unknown;
}

/**
 * How the game reaches the other players. Both transports speak the relay protocol:
 * the client sends create / join / leave / list / room / recode / to / ping and receives
 * hello / roster / list / error / closed / joined / left / pong / msg.
 */
export interface Transport {
  /** Human-readable name, shown in the online panel. */
  readonly label: string;
  /** State packets per second each player sends (the host sends bot state at the same rate). */
  readonly rate: number;
  open(): Promise<void>;
  send(m: RelayMsg): void;
  close(): void;
  onMessage: (m: RelayMsg) => void;
  /** The connection dropped (not called after close()). */
  onClose: () => void;
}

/** The Node relay on the same origin, path /ws (npm run dev, npm start, Render). */
export class WsTransport implements Transport {
  readonly label = 'SERVER';
  readonly rate = 20;
  private ws: WebSocket | null = null;
  onMessage: (m: RelayMsg) => void = () => {};
  onClose: () => void = () => {};

  open(): Promise<void> {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    return new Promise((resolve, reject) => {
      let ws: WebSocket;
      try {
        ws = new WebSocket(`${proto}://${location.host}/ws`);
      } catch (e) {
        reject(e);
        return;
      }
      this.ws = ws;
      let opened = false;
      const timeout = window.setTimeout(() => {
        if (!opened) {
          ws.close();
          reject(new Error('timeout'));
        }
      }, 6000);
      ws.onopen = () => {
        opened = true;
        window.clearTimeout(timeout);
        resolve();
      };
      ws.onerror = () => {
        window.clearTimeout(timeout);
        if (!opened) reject(new Error('ws error'));
      };
      ws.onclose = () => {
        if (this.ws === ws) {
          this.ws = null;
          if (opened) this.onClose();
        }
      };
      ws.onmessage = (ev) => {
        try {
          this.onMessage(JSON.parse(ev.data as string));
        } catch {
          /* ignore malformed */
        }
      };
    });
  }

  send(m: RelayMsg) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  close() {
    const ws = this.ws;
    this.ws = null;
    ws?.close();
  }
}
