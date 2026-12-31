import { tk, type TKey } from '@/i18n';
import type { ListenState } from '@/lib/listen';

/** What to say about each state, in child words. `idle` says nothing here. */
const STATE_TEXT: Record<Exclude<ListenState, 'idle'>, TKey> = {
  listening: tk('nova.listen.listening'),
  denied: tk('nova.listen.denied'),
  nothing: tk('nova.listen.nothing'),
  failed: tk('nova.listen.failed'),
  unsupported: tk('nova.listen.unsupported'),
};
export const listenText = (state: ListenState): TKey | null => (state === 'idle' ? null : STATE_TEXT[state]);
