import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'apps/web/src'),
      '@aio/contracts': path.resolve(__dirname, 'packages/contracts/src/index.ts'),
      '@aio/domain': path.resolve(__dirname, 'packages/domain/src/index.ts'),
    },
  },
  test: {
    include: ['packages/**/src/**/*.test.ts', 'apps/**/src/**/*.test.ts'],
    environment: 'node',
  },
});
