import { useRef, type RefObject } from 'react';
import { ArrowUp, Mic, Square } from 'lucide-react';
import { Textarea, cn } from '@/components/ui';
import { focusRing } from '@/components/ui/cn';
import { useT } from '@/i18n';
import { MAX_QUESTION_LENGTH } from './useTutorChat';

export interface AskBoxProps {
  value: string;
  onChange: (text: string) => void;
  /** Names for a screen reader; the pictures say it for everyone else. */
  label: string;
  sendLabel: string;
  pending: boolean;
  /** Leave out when this browser cannot listen: then there is no microphone. */
  mic?: { label: string; on: boolean; press: () => void };
  boxRef?: RefObject<HTMLTextAreaElement | null>;
}

/** A big microphone and a text box, side by side. Must be inside a <form>, which gets the submit. */
export function AskBox({ value, onChange, label, sendLabel, pending, mic, boxRef }: AskBoxProps) {
  const t = useT();
  const sendRef = useRef<HTMLButtonElement>(null);
  const ready = value.trim() !== '';
  const round = 'inline-flex shrink-0 items-center justify-center rounded-full transition duration-base ease-standard motion-ok:active:scale-95 disabled:cursor-not-allowed';
  return (
    <div className="flex items-end gap-2 md:gap-3">
      {mic && (
        <button
          type="button"
          onClick={mic.press}
          disabled={pending}
          aria-label={mic.label}
          title={mic.label}
          className={cn(
            round,
            'h-16 w-16 disabled:opacity-50',
            // One main action at a time: once there are words in the box, sending them is it.
            mic.on ? 'bg-danger-700 text-surface shadow-raised' : ready ? 'bg-brand-500/15 text-brand-700' : 'bg-brand-600 text-surface shadow-raised hover:bg-brand-700',
            focusRing,
          )}
        >
          {mic.on ? <Square aria-hidden className="h-6 w-6 fill-current" /> : <Mic aria-hidden className="h-8 w-8" />}
        </button>
      )}
      <div className="relative min-w-0 flex-1">
        <Textarea
          ref={boxRef}
          label={label}
          placeholder={t('novaui.box.placeholder')}
          value={value}
          maxLength={MAX_QUESTION_LENGTH}
          rows={1}
          enterKeyHint="send"
          // `field-sizing` lets the box grow with the words where the browser can; elsewhere it scrolls.
          className="max-h-40 min-h-[64px] resize-none !rounded-xl border-2 !py-4 !pe-16 !ps-4 text-lg [field-sizing:content]"
          wrapperClassName="[&>label]:sr-only [&>p]:text-base"
          onChange={(e) => onChange(e.target.value.slice(0, MAX_QUESTION_LENGTH))}
          onKeyDown={(e) => {
            // Sinhala and Tamil keyboards use Enter to finish a word: that must not send.
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            if (ready && !pending) e.currentTarget.form?.requestSubmit(sendRef.current);
          }}
          error={value.length >= MAX_QUESTION_LENGTH ? t('kidsplay.ask.tooLong') : undefined}
        />
        <button
          ref={sendRef}
          type="submit"
          disabled={pending || !ready}
          aria-label={sendLabel}
          title={sendLabel}
          className={cn(round, 'absolute end-2 top-2 h-12 w-12', ready && !pending ? 'bg-brand-600 text-surface shadow-raised hover:bg-brand-700' : 'bg-surface-sunken text-ink-soft', focusRing)}
        >
          <ArrowUp aria-hidden className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
}
