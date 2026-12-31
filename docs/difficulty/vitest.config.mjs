import react from '@vitejs/plugin-react';
import { feedbackSdkPlugin } from '../../scripts/feedback-sdk.mjs';
export default { plugins: [feedbackSdkPlugin(), react()], define: { __DEBUG_START__: 'true' }, cacheDir: './.difficulty-cache', test: { fsModuleCache: false, environment: 'node', include: ['src/**/__tests__/*.test.{ts,tsx}'], maxWorkers: 1 } };
