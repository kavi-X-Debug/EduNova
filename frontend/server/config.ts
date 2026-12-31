import type { TutorEngine, TutorLocale } from '../shared/tutor.ts';

export interface OwnConfig { baseUrl: string; model: string; locales: TutorLocale[] }
export interface NvidiaConfig { baseUrl: string; model: string; key: string }
export interface Config {
  port: number;
  /** Always ends with 'lesson'. */
  engines: TutorEngine[];
  own: OwnConfig | null;
  nvidia: NvidiaConfig | null;
  /** Host names (without port) that may appear in the Host header. Stops DNS rebinding. */
  allowedHosts: string[];
  /** Problems to show at start. Never contains a value from the environment. */
  warnings: string[];
}

export const NVIDIA_URL = 'https://integrate.api.nvidia.com/v1';
/** See server/.env.example for why this one. */
export const NVIDIA_DEFAULT_MODEL = 'nvidia/nemotron-3-ultra-550b-a55b';

const LOCAL = ['localhost', '127.0.0.1', '[::1]'];
const MODEL_NAME = /^[\w./:-]{1,120}$/;

/** Our own model must run on this computer, so a child's words cannot be sent elsewhere by a wrong setting. */
export function localUrl(value: string): string | null {
  if (!URL.canParse(value)) return null;
  const u = new URL(value);
  if (!['http:', 'https:'].includes(u.protocol) || !LOCAL.includes(u.hostname)) return null;
  if (u.username || u.password || u.search || u.hash) return null;
  return u.href.replace(/\/+$/, '');
}

export function loadConfig(env: Record<string, string | undefined>): Config {
  const get = (k: string) => (env[k] ?? '').trim();
  const warnings: string[] = [];

  const engines: TutorEngine[] = [];
  for (const name of (get('TUTOR_ENGINES') || 'own,nvidia,lesson').split(',').map((s) => s.trim().toLowerCase())) {
    if (name === 'own' || name === 'nvidia') {
      if (!engines.includes(name)) engines.push(name);
    } else if (name && name !== 'lesson') warnings.push('TUTOR_ENGINES has an unknown name; it is ignored');
  }
  engines.push('lesson');

  let own: OwnConfig | null = null;
  if (get('OWN_MODEL_URL')) {
    const baseUrl = localUrl(get('OWN_MODEL_URL'));
    const model = get('OWN_MODEL_NAME') || 'nova-tutor';
    if (!baseUrl) warnings.push('OWN_MODEL_URL must be an address on this computer; own model is off');
    else if (!MODEL_NAME.test(model)) warnings.push('OWN_MODEL_NAME is not valid; own model is off');
    else {
      // Left out means English. Written but empty means none: that is how a language is switched off again.
      const wanted = (env.OWN_MODEL_LOCALES === undefined ? 'en' : get('OWN_MODEL_LOCALES')).split(',').map((s) => s.trim().toLowerCase());
      const locales = (['en', 'si', 'ta'] as const).filter((l) => wanted.includes(l));
      if (!locales.length) warnings.push('OWN_MODEL_LOCALES lists none of en, si and ta; own model is off');
      else own = { baseUrl, model, locales };
    }
  }

  let nvidia: NvidiaConfig | null = null;
  const key = get('NVIDIA_API_KEY');
  if (key) {
    const model = get('NVIDIA_MODEL') || NVIDIA_DEFAULT_MODEL;
    if (!/^[\x21-\x7e]+$/.test(key)) warnings.push('NVIDIA_API_KEY has characters a key cannot have; nvidia is off');
    else if (!MODEL_NAME.test(model)) warnings.push('NVIDIA_MODEL is not valid; nvidia is off');
    else nvidia = { baseUrl: NVIDIA_URL, model, key };
  }

  const port = Number(get('TUTOR_PORT') || 8787);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('TUTOR_PORT is not a port number');
  const extra = get('TUTOR_ALLOWED_HOSTS').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return { port, engines, own, nvidia, allowedHosts: [...LOCAL, ...extra], warnings };
}
