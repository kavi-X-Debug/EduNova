import { Volume2, VolumeX } from 'lucide-react';
import { Button, Mascot, cn, type MascotMood, type MascotSize } from '@/components/ui';
import { useT } from '@/i18n';
import type { NovaVoice } from './useNovaVoice';

/** Nova, with a soft bob and three little sound bars while speaking (still with reduced motion). */
export function TalkingNova({ speaking, mood = 'happy', size = 'md', className }: { speaking: boolean; mood?: MascotMood; size?: MascotSize; className?: string }) {
  const bar = 'w-1.5 rounded-full bg-brand-500 motion-ok:animate-fx-typing';
  return (
    <span aria-hidden className={cn('relative inline-flex shrink-0', speaking && 'motion-ok:animate-[gx-bob_1.8s_ease-in-out_infinite]', className)}>
      <Mascot mood={speaking ? 'happy' : mood} size={size} animate={!speaking} />
      {speaking && (
        <span className="absolute -right-2 -top-1 flex items-end gap-0.5">
          <span className={cn(bar, 'h-2.5')} />
          <span className={cn(bar, 'h-4 [animation-delay:180ms]')} />
          <span className={cn(bar, 'h-3 [animation-delay:360ms]')} />
        </span>
      )}
    </span>
  );
}

/** Says honestly that this device has no voice for the language of the page. Shows nothing when it has one. */
export function NoVoiceNote({ voice }: { voice: NovaVoice }) {
  const t = useT();
  return voice.available ? null : <p className="rounded-lg bg-surface-sunken px-4 py-3 text-lg text-ink">{t('nova.voice.none')}</p>;
}

/** Turn Nova's voice on or off. */
export function VoiceSwitch({ voice }: { voice: NovaVoice }) {
  const t = useT();
  if (!voice.available) return null;
  return (
    <Button
      variant="ghost"
      size="lg"
      onClick={() => voice.setOn(!voice.on)}
      leftIcon={voice.on ? <Volume2 aria-hidden className="h-5 w-5" /> : <VolumeX aria-hidden className="h-5 w-5" />}
    >
      {t(voice.on ? 'nova.voice.on' : 'nova.voice.off')}
    </Button>
  );
}
