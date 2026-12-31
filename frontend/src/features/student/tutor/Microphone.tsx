import { Mic, Square } from 'lucide-react';
import { BigActionButton, Button, Modal, SpeakButton, cn } from '@/components/ui';
import { tk, useT } from '@/i18n';
import type { Listen } from '@/lib/listen';
import { listenText } from './listenText';

/** Shown once per device, before the microphone opens for the first time. */
export function MicNotice({ listen, onDecline }: { listen: Listen; onDecline?: () => void }) {
  const t = useT();
  const decline = () => {
    listen.declineNotice();
    onDecline?.();
  };
  const parts = [t('nova.mic.notice.where'), t('nova.mic.notice.private'), t('nova.mic.notice.grownup')];
  return (
    <Modal open={listen.noticeOpen} onClose={decline} title={t('nova.mic.notice.title')}>
      <div className="flex flex-col gap-5">
        <div className="flex items-start gap-3">
          <ul className="flex min-w-0 flex-1 flex-col gap-3 text-lg text-ink">
            {parts.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <SpeakButton text={parts.join(' ')} size="sm" />
        </div>
        <p className="text-lg font-bold text-ink">{t('nova.mic.notice.ask')}</p>
        <div className="flex flex-col gap-3">
          <BigActionButton icon={<Mic />} onClick={listen.acceptNotice}>
            {t('nova.mic.notice.yes')}
          </BigActionButton>
          <Button variant="secondary" size="xl" onClick={decline}>
            {t('nova.mic.notice.no')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/** Speak instead of typing: the words go into the text box, so the child can check them. Renders nothing without support. */
export function DictateButton({ listen, disabled, className }: { listen: Listen; disabled?: boolean; className?: string }) {
  const t = useT();
  if (!listen.supported) return null;
  const on = listen.state === 'listening';
  return (
    <Button
      variant="secondary"
      size="xl"
      disabled={disabled}
      onClick={on ? listen.stop : listen.start}
      leftIcon={on ? <Square aria-hidden className="h-5 w-5 fill-current" /> : <Mic aria-hidden className="h-6 w-6" />}
      className={cn(on && 'border-danger-700 bg-danger-50', className)}
    >
      {t(on ? 'nova.listen.done' : 'nova.listen.speak')}
    </Button>
  );
}

/** The state line under a text box: what is being heard, or why nothing was. */
export function DictateStatus({ listen, checkWords }: { listen: Listen; checkWords: boolean }) {
  const t = useT();
  const key = listenText(listen.state) ?? (checkWords ? tk('nova.listen.check') : null);
  return (
    <div role="status" className="text-lg text-ink">
      {key && <p className="font-semibold">{t(key)}</p>}
      {listen.state === 'listening' && listen.interim && <p className="text-ink-soft">{listen.interim}</p>}
    </div>
  );
}
