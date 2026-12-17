import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@devvault/shared': path.resolve(import.meta.dirname, 'packages/shared/src/index.ts'),
      '@devvault/database': path.resolve(import.meta.dirname, 'packages/database/src/index.ts'),
      '@devvault/github': path.resolve(import.meta.dirname, 'packages/github/src/index.ts'),
      '@devvault/portfolio-adapters': path.resolve(
        import.meta.dirname,
        'packages/portfolio-adapters/src/index.ts',
      ),
    },
  },
  test: {
    environment: 'node',
    globals: false,
    include: ['tests/**/*.test.ts'],
  },
});
