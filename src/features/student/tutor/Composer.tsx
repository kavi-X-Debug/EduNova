import type { RefObject } from 'react';
import { cn } from '@/components/ui';
import { useT } from '@/i18n';
import { AskBox } from './AskBox';

/**
 * A bar that stays at the bottom of the screen, above the phone menu.
 * The round help button is not shown on Nova's pages, so nothing needs to make room for it.
 */
export const DOCK = 'sticky bottom-16 z-20 -mx-4 mt-auto rounded-t-xl bg-surface px-4 shadow-ui-dock md:bottom-0 md:mx-0 md:px-4';

/** The one place to ask: a big microphone (opens the talk screen) next to a text box. */
export function Composer({
  value,
  onChange,
  onSend,
  onTalk,
  pending,
  boxRef,
}: {
  value: string;
  onChange: (text: string) => void;
  onSend: () => void;
  /** Leave out when this browser cannot listen. */
  onTalk?: () => void;
  pending: boolean;
  boxRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const t = useT();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim() && !pending) onSend();
      }}
      className={cn(DOCK, 'pb-3 pt-3 md:pt-4')}
    >
      <AskBox
        value={value}
        onChange={onChange}
        label={t('kidsplay.ask.input.label')}
        sendLabel={t('kidsplay.ask.send')}
        pending={pending}
        mic={onTalk && { label: t('nova.talk.start'), on: false, press: onTalk }}
        boxRef={boxRef}
      />
      <p className="mt-2 text-base text-ink-soft">{t('novaui.honest.short')}</p>
    </form>
  );
}
