import { Store } from '../core/Store';

/**
 * Somebody opened the link from a "forgotten password" email: Supabase puts the proof into the address after '#'.
 * It is taken out of the address at once, so that it does not stay in the history or in a shared link.
 */
function read(): { token: string; error: boolean } {
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  const token = h.get('access_token') ?? '', error = !token && (h.has('error_code') || h.has('error'));
  if (token || error) history.replaceState(null, '', location.pathname + location.search);
  return { token, error };
}

export const resetLink = new Store<{ token: string; error: boolean }>(read());
export const closeReset = () => resetLink.set({ token: '', error: false });
