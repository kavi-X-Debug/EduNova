import type { ReactNode } from 'react';
import { NovaLive, cn, type NovaLiveProps, type NovaState } from '@/components/ui';
import { TINT, type Tint } from './tints';

/**
 * Nova standing on a small round hill. Whatever Nova has to say or offer is on the hill, so the words and the speaker
 * belong together without a speech bubble or a box. The colour is the subject, or whose turn it is.
 * Without a `state` Nova has stepped off (to stand by a newer message) and only the ground is left.
 */
export function NovaHill({
  state,
  tint,
  size = 'lg',
  children,
  className,
  bodyClassName,
}: {
  state?: NovaState;
  tint: Tint;
  size?: NovaLiveProps['size'];
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <div className={cn('flex flex-col', className)}>
      {state && (
        <div className="pointer-events-none relative z-10 -mb-7 flex justify-center">
          <NovaLive state={state} size={size} />
        </div>
      )}
      <div
        className={cn(
          'flex-1 px-5 pb-6 transition-colors duration-slow ease-standard md:px-8 md:pb-8',
          state ? 'pt-12 [border-radius:50%_50%_1.5rem_1.5rem/3.5rem_3.5rem_1.5rem_1.5rem]' : 'rounded-xl pt-6',
          TINT[tint],
          bodyClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}
