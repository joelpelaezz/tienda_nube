import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runProductionBaseline } from './baseline-runner';

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runProductionBaseline(process.argv.slice(2)).catch((error: unknown) => {
    const rawMessage = error instanceof Error ? error.message : 'Unexpected Production baseline failure.';
    const message = rawMessage.replace(/postgres(?:ql)?:\/\/[^\s'"`]+/gi, '[REDACTED_DATABASE_URL]');
    console.error(`Manual Production baseline stopped: ${message}`);
    process.exitCode = 1;
  });
}
