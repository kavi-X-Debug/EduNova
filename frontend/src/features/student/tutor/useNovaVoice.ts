import { useCallback } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useSpeech, type Speech } from '@/lib/speech';
import type { Locale } from '@/types';

/** Whether Nova speaks by itself in a lesson and in talk mode. Someone using a screen reader may turn it off. */
const useNovaVoiceStore = create<{ on: boolean; setOn: (on: boolean) => void }>()(
  persist((set) => ({ on: true, setOn: (on) => set({ on }) }), { name: 'edunova.nova.voice', partialize: (s) => ({ on: s.on }) }),
);

export interface NovaVoice extends Speech {
  on: boolean;
  setOn: (on: boolean) => void;
  /** Nova will speak: the device has a voice for this language and the child has not turned it off. */
  active: boolean;
}

export function useNovaVoice(locale: Locale): NovaVoice {
  const speech = useSpeech(locale);
  const on = useNovaVoiceStore((s) => s.on);
  const store = useNovaVoiceStore((s) => s.setOn);
  const { stop } = speech;
  const setOn = useCallback(
    (next: boolean) => {
      if (!next) stop();
      store(next);
    },
    [stop, store],
  );
  return { ...speech, on, setOn, active: on && speech.available };
}
