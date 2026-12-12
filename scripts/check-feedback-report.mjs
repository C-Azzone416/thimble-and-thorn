import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanPublicOutput } from './feedback-sdk.mjs';

export function checkFeedbackReport(cwd = process.cwd()) {
  if (existsSync(join(cwd, 'dist-private'))) throw new Error('Private output exists; report upload is forbidden');
  const report = join(cwd, 'playwright-report');
  if (existsSync(report)) scanPublicOutput(report);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) checkFeedbackReport();
