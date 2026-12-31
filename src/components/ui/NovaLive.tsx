import { useId, type CSSProperties, type ReactNode } from 'react';
import { usePrefersReducedMotion } from '@/lib/a11y';
import { useMouth, type Mouth } from '@/lib/speech';
import { cn } from './cn';
import type { MascotSize } from './Mascot';

/** What Nova is doing right now. */
export type NovaState = 'idle' | 'wave' | 'listening' | 'thinking' | 'speaking' | 'cheer' | 'almost' | 'puzzled' | 'care' | 'sleepy';

export interface NovaLiveProps {
  state?: NovaState;
  /** Adds 'xl' for the talk screen. */
  size?: MascotSize | 'xl';
  /** A translated description for screen readers. Omit to keep Nova decorative. */
  label?: string;
  className?: string;
}

const SIZES: Record<MascotSize | 'xl', string> = { sm: 'h-12 w-12', md: 'h-20 w-20', lg: 'h-32 w-32', xl: 'h-56 w-56' };

type Eyes = 'open' | 'wide' | 'up' | 'happy' | 'wink' | 'uneven' | 'soft' | 'sleepy';
type Lips = 'smile' | 'laugh' | 'talk' | 'small' | 'hum' | 'wavy' | 'soft' | 'yawn';
interface Pose {
  /** Lean of the whole body, in degrees. */
  tilt: number;
  /** Arms, in degrees from hanging straight down; bigger is further out and up. */
  left: number;
  right: number;
  eyes: Eyes;
  lips: Lips;
  /** Movement of the whole body. Always behind `motion-ok:`. */
  body?: string;
}

/** Every state differs in the pose itself (lean, arms, eyes, mouth, sign), so it also reads without any movement. */
const POSES: Record<NovaState, Pose> = {
  idle: { tilt: 0, left: 20, right: 20, eyes: 'open', lips: 'smile', body: 'motion-ok:animate-nova-breathe' },
  wave: { tilt: 4, left: 132, right: 24, eyes: 'open', lips: 'laugh', body: 'motion-ok:animate-nova-breathe' },
  listening: { tilt: -8, left: 150, right: 24, eyes: 'wide', lips: 'small', body: 'motion-ok:animate-nova-breathe' },
  thinking: { tilt: -7, left: 14, right: 26, eyes: 'up', lips: 'hum', body: 'motion-ok:animate-nova-breathe' },
  speaking: { tilt: 0, left: 48, right: 48, eyes: 'open', lips: 'talk', body: 'motion-ok:animate-nova-nod' },
  cheer: { tilt: 0, left: 140, right: 140, eyes: 'happy', lips: 'laugh', body: 'motion-ok:animate-nova-hop' },
  almost: { tilt: -4, left: 24, right: 122, eyes: 'wink', lips: 'smile', body: 'motion-ok:animate-nova-breathe' },
  puzzled: { tilt: 15, left: 30, right: 12, eyes: 'uneven', lips: 'wavy', body: 'motion-ok:animate-nova-breathe' },
  care: { tilt: -3, left: 10, right: 10, eyes: 'soft', lips: 'soft' },
  sleepy: { tilt: -5, left: 12, right: 12, eyes: 'sleepy', lips: 'yawn', body: 'motion-ok:animate-nova-doze' },
};

const outline = 'stroke-nova-line';
const stroke = { strokeWidth: 8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
/** Transforms turn around the middle of the shape itself, not the corner of the drawing. */
const own = '[transform-box:fill-box] origin-center';
const at = (x: number, y: number, transform: string): CSSProperties => ({ transformOrigin: `${x}px ${y}px`, transform });

/** One look of a part (eyes, mouth, sign). All looks stay in place and fade into each other, so nothing jumps. */
function Look({ on, children, className }: { on: boolean; children: ReactNode; className?: string }) {
  return <g className={cn('motion-ok:transition-opacity motion-ok:duration-base', on ? 'opacity-100' : 'opacity-0', className)}>{children}</g>;
}

/**
 * Nova, alive: the robot of public/mascot drawn in parts, so each part can move on its own. The state decides the pose;
 * while it is 'speaking' the mouth follows the voice that is really sounding (src/lib/speech.ts) and is shut whenever
 * nothing is heard. With reduced motion nothing moves, and the pose and a small sign still show the state.
 */
export function NovaLive({ state = 'idle', size = 'md', label, className }: NovaLiveProps) {
  const id = useId();
  const reduced = usePrefersReducedMotion();
  const mouth = useMouth(state === 'speaking' && !reduced);
  const pose = POSES[state];
  const small = size === 'sm';
  const glow = state === 'listening' || state === 'speaking';
  return (
    <span
      className={cn('inline-flex shrink-0 select-none', SIZES[size], className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-nova={state}
    >
      <svg viewBox="0 0 400 400" focusable="false" aria-hidden className="h-full w-full overflow-visible">
        <defs>
          <linearGradient id={`${id}b`} x1="0" y1="0" x2="0.25" y2="1">
            <stop offset="0" className="text-nova-top" stopColor="currentColor" />
            <stop offset="0.6" className="text-nova-mid" stopColor="currentColor" />
            <stop offset="1" className="text-nova-low" stopColor="currentColor" />
          </linearGradient>
          <linearGradient id={`${id}f`} x1="0" y1="0" x2="0.1" y2="1">
            <stop offset="0.45" className="text-nova-face" stopColor="currentColor" />
            <stop offset="1" className="text-nova-face-low" stopColor="currentColor" />
          </linearGradient>
        </defs>

        <Signs state={state} small={small} />

        <g className="motion-ok:transition-transform motion-ok:duration-slow motion-ok:ease-standard" style={at(200, 350, `rotate(${pose.tilt}deg)`)}>
          <g key={state === 'cheer' ? 'cheer' : 'body'} className={cn('[transform-origin:200px_365px]', pose.body)}>
            {/* feet */}
            <g className={outline} {...stroke}>
              <path d="M137 322 C137 350 144 374 163 374 C181 374 188 352 189 330 Z" fill={`url(#${id}b)`} />
              <path d="M263 322 C263 350 256 374 237 374 C219 374 212 352 211 330 Z" fill={`url(#${id}b)`} />
            </g>
            <Arm side={-1} angle={pose.left} hidden={state === 'care'} fill={`url(#${id}b)`} waving={state === 'wave'} />
            <Arm side={1} angle={pose.right} hidden={state === 'care' || state === 'thinking'} fill={`url(#${id}b)`} />
            <Antenna glow={glow} dim={state === 'sleepy'} />
            {/* body and the soft shade along its lower edge */}
            <path d="M201 88 C268 88 311 148 311 226 C311 292 268 341 201 341 C134 341 91 292 91 226 C91 148 134 88 201 88 Z" fill={`url(#${id}b)`} className={outline} {...stroke} />
            <path d="M96 246 C108 292 146 318 200 318 C252 318 292 290 306 246 C300 302 260 337 201 337 C142 337 102 300 96 246 Z" className="fill-nova-low/60" />
            {/* face */}
            <path d="M202 119 C262 119 288 139 288 183 C288 226 262 243 202 243 C142 243 117 226 117 183 C117 139 142 119 202 119 Z" fill={`url(#${id}f)`} className={outline} strokeWidth={7} />
            <ellipse cx="162" cy="147" rx="17" ry="9" transform="rotate(-20 162 147)" className="fill-nova-shine" />
            <EyesOf eyes={pose.eyes} blink={state !== 'care' && state !== 'sleepy'} />
            <LipsOf lips={pose.lips} mouth={reduced ? 2 : mouth} />
            {/* hand to the chin, in front of the body */}
            <Look on={state === 'thinking'}>
              <path d="M308 250 C312 292 280 312 246 302 C222 295 206 278 212 260 C214 250 220 244 226 240 C226 222 242 218 246 232 L250 246 C264 248 276 240 286 226" fill={`url(#${id}b)`} className={outline} {...stroke} />
            </Look>
            {/* both hands around a heart */}
            <Look on={state === 'care'}>
              <path d="M201 324 C158 298 154 262 178 258 C190 256 198 264 201 272 C204 264 212 256 224 258 C248 262 244 298 201 324 Z" className="fill-nova-heart stroke-nova-line" strokeWidth={7} strokeLinejoin="round" />
              <path d="M98 262 C110 250 160 276 166 294 C170 308 154 316 140 310 C122 304 102 290 98 262 Z" fill={`url(#${id}b)`} className={outline} {...stroke} />
              <path d="M304 262 C292 250 242 276 236 294 C232 308 248 316 262 310 C280 304 300 290 304 262 Z" fill={`url(#${id}b)`} className={outline} {...stroke} />
            </Look>
          </g>
        </g>
      </svg>
    </span>
  );
}

function Arm({ side, angle, fill, waving = false, hidden }: { side: -1 | 1; angle: number; fill: string; waving?: boolean; hidden: boolean }) {
  const x = side < 0 ? 104 : 298;
  // Screen angles run clockwise: the left arm goes up with a plus, the right arm with a minus.
  return (
    <g className="motion-ok:transition-transform motion-ok:duration-slow motion-ok:ease-standard" style={at(x, 226, `rotate(${-side * angle}deg)`)}>
      <g className={cn('motion-ok:transition-opacity', hidden && 'opacity-0', waving && 'motion-ok:animate-nova-wave')} style={{ transformOrigin: `${x}px 226px` }}>
        <path transform={`translate(${x} 226)`} d="M-19 -6 C-29 26 -30 62 -22 84 C-15 103 15 103 22 84 C30 62 29 26 19 -6 Z" fill={fill} className={outline} {...stroke} />
      </g>
    </g>
  );
}

function Antenna({ glow, dim }: { glow: boolean; dim: boolean }) {
  return (
    <g className="motion-ok:transition-transform motion-ok:duration-slow" style={at(200, 88, `rotate(${dim ? -16 : 0}deg)`)}>
      <Look on={!dim}>
        <circle cx="201" cy="51" r="27" className="fill-nova-halo/80" />
      </Look>
      <Look on={glow}>
        <g className={cn(own, 'motion-ok:animate-nova-glow')}>
          <circle cx="201" cy="51" r="46" className="fill-nova-gold/40" />
          <circle cx="201" cy="51" r="33" className="fill-nova-gold/70" />
        </g>
      </Look>
      <path d="M201 86 V62" className="fill-none stroke-nova-top" {...stroke} strokeWidth={15} />
      <path d="M201 86 V62" className={cn(outline, 'fill-none')} {...stroke} />
      <path d="M178 92 C180 78 190 74 201 74 C212 74 222 78 224 92 Z" className="fill-nova-top stroke-nova-line" {...stroke} />
      <circle cx="201" cy="51" r="19" className="fill-nova-top" />
      <circle cx="201" cy="51" r="12.5" className={cn('stroke-nova-line motion-ok:transition-colors', dim ? 'fill-nova-low' : 'fill-nova-gold')} strokeWidth={7} />
    </g>
  );
}

/** One round eye of the pictures: dark blue, lighter below, two shines. */
function Ball({ x, y, r = 20, dx = 0, dy = 0 }: { x: number; y: number; r?: number; dx?: number; dy?: number }) {
  return (
    <>
      <circle cx={x} cy={y} r={r} className="fill-nova-eye" />
      <path d={`M${x - r * 0.72} ${y + r * 0.3} A${r * 0.8} ${r * 0.8} 0 0 0 ${x + r * 0.72} ${y + r * 0.3} A${r} ${r * 0.62} 0 0 1 ${x - r * 0.72} ${y + r * 0.3} Z`} className="fill-nova-glint/80" />
      <circle cx={x + r * 0.32 + dx} cy={y - r * 0.38 + dy} r={r * 0.34} className="fill-nova-shine" />
      <circle cx={x - r * 0.36 + dx} cy={y + r * 0.42 + dy} r={r * 0.16} className="fill-nova-shine/90" />
    </>
  );
}
/** A white eye with a dark middle that can look somewhere. */
function Looking({ x, y, r, dx, dy }: { x: number; y: number; r: number; dx: number; dy: number }) {
  return (
    <>
      <circle cx={x} cy={y} r={r} className="fill-nova-shine stroke-nova-line" strokeWidth={6} />
      <circle cx={x + dx} cy={y + dy} r={r * 0.58} className="fill-nova-eye" />
      <circle cx={x + dx + 3} cy={y + dy - 4} r={r * 0.2} className="fill-nova-shine" />
    </>
  );
}
const thin = { strokeWidth: 8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const drawn = cn(outline, 'fill-none');

function EyesOf({ eyes, blink }: { eyes: Eyes; blink: boolean }) {
  return (
    <g className={cn(own, blink && 'motion-ok:animate-nova-blink')}>
      <Look on={eyes === 'open'}>
        <Ball x={160} y={184} />
        <Ball x={242} y={184} />
      </Look>
      <Look on={eyes === 'wide'}>
        <path d="M146 146 Q158 138 170 143 M232 143 Q246 138 258 146" className={drawn} {...thin} strokeWidth={7} />
        <Ball x={160} y={186} r={25} dx={3} dy={-1} />
        <Ball x={244} y={186} r={25} dx={3} dy={-1} />
      </Look>
      <Look on={eyes === 'up'}>
        <path d="M142 150 Q154 142 168 147" className={drawn} {...thin} strokeWidth={7} />
        <Looking x={160} y={180} r={21} dx={6} dy={-8} />
        <Looking x={240} y={178} r={21} dx={6} dy={-8} />
      </Look>
      <Look on={eyes === 'happy'}>
        <path d="M140 190 Q160 162 180 190 M222 190 Q242 162 262 190" className={drawn} {...thin} strokeWidth={10} />
        <ellipse cx="138" cy="210" rx="13" ry="7" className="fill-nova-tongue/70" />
        <ellipse cx="264" cy="210" rx="13" ry="7" className="fill-nova-tongue/70" />
      </Look>
      <Look on={eyes === 'wink'}>
        <Ball x={160} y={184} />
        <path d="M222 186 Q242 170 262 186" className={drawn} {...thin} strokeWidth={10} />
        <ellipse cx="266" cy="208" rx="12" ry="6.5" className="fill-nova-tongue/70" />
      </Look>
      <Look on={eyes === 'uneven'}>
        <path d="M138 148 Q156 130 176 142" className={drawn} {...thin} />
        <path d="M226 160 L260 156" className={drawn} {...thin} />
        <Looking x={160} y={182} r={24} dx={5} dy={-3} />
        <Looking x={242} y={187} r={17} dx={3} dy={-2} />
      </Look>
      <Look on={eyes === 'soft'}>
        <path d="M140 160 Q152 146 172 144 M262 160 Q250 146 230 144" className={drawn} {...thin} strokeWidth={6} />
        <Ball x={160} y={188} r={19} />
        <Ball x={242} y={188} r={19} />
      </Look>
      <Look on={eyes === 'sleepy'}>
        <path d="M140 188 Q160 204 180 188 M222 188 Q242 204 262 188" className={drawn} {...thin} strokeWidth={9} />
      </Look>
    </g>
  );
}

/** Height and width of the open mouth, by how loud the shape is. */
const TALK: Record<Mouth, string> = { 0: 'scale(0.9, 0.12)', 1: 'scale(0.86, 0.45)', 2: 'scale(1, 0.8)', 3: 'scale(0.9, 1.15)' };

function LipsOf({ lips, mouth }: { lips: Lips; mouth: Mouth }) {
  const shut = lips === 'talk' && mouth === 0;
  return (
    <>
      <Look on={lips === 'smile'}>
        <path d="M184 199 H219 C218 219 185 219 184 199 Z" className="fill-nova-eye stroke-nova-line" {...thin} strokeWidth={6} />
        <ellipse cx="202" cy="211" rx="8" ry="4" className="fill-nova-tongue" />
      </Look>
      <Look on={lips === 'laugh'}>
        <path d="M178 196 H225 C224 234 179 234 178 196 Z" className="fill-nova-eye stroke-nova-line" {...thin} strokeWidth={6} />
        <ellipse cx="202" cy="217" rx="12" ry="6.5" className="fill-nova-tongue" />
      </Look>
      {/* speaking: no fade here, the mouth has to keep up with the voice */}
      <g className={lips === 'talk' ? undefined : 'opacity-0'}>
        <path d="M184 206 Q202 219 220 206" className={cn(drawn, !shut && 'opacity-0')} {...thin} strokeWidth={7} />
        <g className={cn(own, 'motion-ok:transition-transform motion-ok:duration-[80ms]', shut && 'opacity-0')} style={{ transform: TALK[mouth] }}>
          <ellipse cx="202" cy="212" rx="20" ry="17" className="fill-nova-eye stroke-nova-line" strokeWidth={6} />
          <ellipse cx="202" cy="221" rx="10" ry="5.5" className="fill-nova-tongue" />
        </g>
      </g>
      <Look on={lips === 'small'}>
        <path d="M190 215 Q202 224 214 215" className={drawn} {...thin} strokeWidth={7} />
      </Look>
      <Look on={lips === 'hum'}>
        <path d="M184 214 Q194 206 208 211" className={drawn} {...thin} strokeWidth={7} />
      </Look>
      <Look on={lips === 'wavy'}>
        <path d="M180 216 Q188 207 197 214 T214 214 T226 211" className={drawn} {...thin} strokeWidth={7} />
      </Look>
      <Look on={lips === 'soft'}>
        <path d="M188 214 Q202 222 216 214" className={drawn} {...thin} strokeWidth={6} />
      </Look>
      <Look on={lips === 'yawn'}>
        <ellipse cx="201" cy="219" rx="9" ry="10" className="fill-nova-eye" />
      </Look>
    </>
  );
}

const star = (x: number, y: number, r: number) =>
  `M${x} ${y - r} Q${x + r * 0.16} ${y - r * 0.16} ${x + r} ${y} Q${x + r * 0.16} ${y + r * 0.16} ${x} ${y + r} Q${x - r * 0.16} ${y + r * 0.16} ${x - r} ${y} Q${x - r * 0.16} ${y - r * 0.16} ${x} ${y - r} Z`;

/** The small sign beside Nova: sound rings, dots, sparkles, a question mark. Theme colours, so it reads on light and dark. */
function Signs({ state, small }: { state: NovaState; small: boolean }) {
  const line = { fill: 'none', strokeWidth: small ? 18 : 12, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <>
      <Look on={state === 'listening'}>
        {[0, 1].map((i) => (
          <path
            key={i}
            d={i ? 'M4 118 Q-18 164 4 210' : 'M-26 96 Q-58 164 -26 232'}
            {...line}
            className="origin-center stroke-brand-500 motion-ok:animate-nova-ring"
            style={{ animationDelay: i ? '0ms' : '500ms' }}
          />
        ))}
      </Look>
      <Look on={state === 'speaking'}>
        <path d="M344 132 Q362 156 344 180" {...line} className="stroke-brand-500" />
        <path d="M370 112 Q398 156 370 200" {...line} className="stroke-brand-500/60" />
      </Look>
      <Look on={state === 'thinking'}>
        {[0, 1, 2].map((i) => (
          <circle key={i} cx={296 + i * 40} cy={64 - i * 12} r={small ? 16 : 11 + i * 2} className="fill-brand-500 motion-ok:animate-nova-dot" style={{ animationDelay: `${i * 200}ms` }} />
        ))}
      </Look>
      <Look on={state === 'cheer'}>
        <path d={star(56, 62, small ? 40 : 30)} className="fill-accent-500" />
        <path d={star(346, 52, small ? 44 : 34)} className="fill-accent-500" />
        {!small && <path d={`${star(112, 28, 16)} ${star(290, 18, 14)}`} className="fill-brand-500" />}
      </Look>
      <Look on={state === 'almost'}>
        {/* a star still being drawn: nearly there */}
        <path d="M66 40 L79 68 L110 72 L87 93 L93 124 L66 109 L39 124 L45 93 L22 72 L53 68 Z" {...line} strokeWidth={small ? 13 : 9} strokeDasharray={small ? '30 22' : '18 16'} className="fill-accent-500/30 stroke-accent-600" />
      </Look>
      <Look on={state === 'puzzled'}>
        <path d="M62 78 C62 46 112 44 112 78 C112 100 88 98 88 124" {...line} strokeWidth={small ? 20 : 15} className="stroke-brand-500" />
        <circle cx="88" cy="152" r={small ? 12 : 9.5} className="fill-brand-500" />
      </Look>
      <Look on={state === 'sleepy'}>
        <path d="M300 88 H334 L300 126 H334" {...line} className="stroke-brand-500 motion-ok:animate-nova-rise" />
        <path d="M348 32 H374 L348 62 H374" {...line} strokeWidth={small ? 15 : 10} className="stroke-brand-500 motion-ok:animate-nova-rise" style={{ animationDelay: '900ms' }} />
      </Look>
    </>
  );
}
