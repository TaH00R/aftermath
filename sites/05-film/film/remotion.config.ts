import path from 'node:path';
import { Config } from '@remotion/cli/config';

// A high-quality intermediate: scripts/master.mjs makes the delivery encode from it.
Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(95);
Config.setPixelFormat('yuv420p');
Config.setColorSpace('bt709');
Config.setCodec('h264');
Config.setCrf(12);

// The film imports the real engine, the same way the page does (sites/README.md, "Project setup").
const repo = path.resolve(process.cwd(), '../../..');
Config.overrideWebpackConfig((config) => ({
  ...config,
  resolve: {
    ...config.resolve,
    alias: {
      ...(config.resolve?.alias ?? {}),
      '@aftermath/contracts': path.resolve(repo, 'packages/contracts/src/index.ts'),
      '@aftermath/simulation': path.resolve(repo, 'packages/simulation/src/index.ts'),
      '@aftermath/showcase': path.resolve(repo, 'sites/shared/index.ts'),
    },
    // the engine's sources import each other as "./file.js"
    extensionAlias: { '.js': ['.ts', '.tsx', '.js'] },
  },
}));
