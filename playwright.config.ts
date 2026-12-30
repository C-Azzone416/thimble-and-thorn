import { createServer } from 'node:net';
import { defineConfig, devices } from '@playwright/test';

if (Object.hasOwn(process.env, 'THIMBLE_FEEDBACK_SDK')) {
  throw new Error('Private feedback builds cannot run through Playwright or its HTML reporter.');
}

// Pass the chosen port to workers as well as the preview server.
const port = process.env.FIT_PORT ?? String(await new Promise<number>((resolve, reject) => {
  const server = createServer();
  server.on('error', reject);
  server.listen(0, '127.0.0.1', () => {
    const address = server.address();
    if (!address || typeof address === 'string') return reject(new Error('Could not choose a fit-test port'));
    server.close((error) => error ? reject(error) : resolve(address.port));
  });
}));
if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) throw new Error('FIT_PORT must be a valid TCP port');
process.env.FIT_PORT = port;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e',
  // Lets CI shard by test instead of by file, so shards take similar time. With one worker,
  // tests still run one at a time; they must not depend on each other.
  fullyParallel: true,
  // Keep provenance without copying source diffs (including guard-test literals) into reports.
  captureGitInfo: { commit: true, diff: false },
  // One worker: local machines share a one-heavy-job-at-a-time lock, and CI runners are small.
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL, screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // Tests run against the browser-test build (dist-e2e/). The two public builds are
    // made too, for public-build.spec.ts. The clean-checkout proof previews its own dist/.
    command: `${process.env.FEEDBACK_CHECK_BUILT === '1' ? 'npx vite preview'
      : 'npm run build && npm run build:single && npm run build:e2e && npx vite preview --mode e2e'} --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
