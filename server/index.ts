import path from 'node:path';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { enginesFrom } from './engines.ts';
import { loadLessons } from './lessons.ts';

const log = (line: string) => console.log(`[tutor] ${line}`);

const config = loadConfig(process.env);
const store = loadLessons(path.resolve(import.meta.dirname, '..'));
const engines = enginesFrom(config);

for (const w of [...config.warnings, ...store.problems]) log(w);
if (engines.some((e) => e.name === 'nvidia')) log("NVIDIA's free trial is for testing only, not for real pupils. See server/.env.example");

const app = createApp({ store, engines, allowedHosts: config.allowedHosts, log });
const server = app.listen(config.port, '127.0.0.1', (error?: Error) => {
  if (error) {
    log((error as NodeJS.ErrnoException).code === 'EADDRINUSE' ? `port ${config.port} is already in use` : 'could not start');
    process.exit(1);
  }
  const at = server.address();
  log(`ready on 127.0.0.1:${typeof at === 'object' && at ? at.port : config.port}, ${store.size} lessons, engines: ${[...engines.map((e) => e.name), 'lesson'].join(', ')}`);
});
server.requestTimeout = 15_000; // to receive a request, not to answer it
server.headersTimeout = 10_000;
server.maxConnections = 500;

let stopping = false;
function stop(): void {
  if (stopping) return;
  stopping = true;
  log('stopping');
  server.close(() => process.exit(0));
  server.closeIdleConnections();
  setTimeout(() => { server.closeAllConnections(); process.exit(0); }, 5000).unref();
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
