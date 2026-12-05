/**
 * Server-sent events. Two channels:
 *  - public: tells open website tabs that new content was published (no private data);
 *  - admin:  tells signed-in admins about new inquiries and content changes.
 */
type Listener = (event: string, data: unknown) => void;

const channels = { public: new Set<Listener>(), admin: new Set<Listener>() };
export type Channel = keyof typeof channels;

export function subscribe(channel: Channel, listener: Listener): () => void {
  channels[channel].add(listener);
  return () => channels[channel].delete(listener);
}

/**
 * Recent events, kept so clients that cannot hold a stream open (some proxies, e.g. Cloudflare
 * quick tunnels, do not pass server-sent events through) can poll for what they missed.
 */
export interface LoggedEvent {
  id: number;
  event: string;
  data: unknown;
}
const KEEP = 200;
const history: Record<Channel, LoggedEvent[]> = { public: [], admin: [] };
/** Highest event id already dropped from each channel's log. */
const dropped: Record<Channel, number> = { public: 0, admin: 0 };
let sequence = 0;

/**
 * Events on `channel` after cursor `after`. `reset` means the client may have missed events
 * (its cursor fell out of the log, or the server restarted) and should reload what it shows.
 */
export function eventsSince(channel: Channel, after: number): { last: number; events: LoggedEvent[]; reset: boolean } {
  const reset = after > sequence || after < dropped[channel];
  return { last: sequence, events: history[channel].filter((e) => e.id > after), reset };
}

export function broadcast(channel: Channel, event: string, data: unknown): void {
  sequence += 1;
  const log = history[channel];
  log.push({ id: sequence, event, data });
  if (log.length > KEEP) dropped[channel] = log.splice(0, log.length - KEEP).at(-1)!.id;
  for (const listener of channels[channel]) {
    try {
      listener(event, data);
    } catch {
      channels[channel].delete(listener);
    }
  }
}

export function listenerCount(channel: Channel): number {
  return channels[channel].size;
}
