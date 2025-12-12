import copy from 'rollup-plugin-copy';
import typescript from '@rollup/plugin-typescript';
import { nodeResolve } from '@rollup/plugin-node-resolve';

const isProd = process.env.BUILD === 'production';

export default {
  input: 'src/main.ts',
  output: {
    dir: 'dist',
    sourcemap: !isProd,
    format: 'cjs',
    exports: 'default'
  },
  external: ['obsidian', 'fs', 'path'],
  plugins: [
    nodeResolve({ browser: true }),
    typescript({ tsconfig: './tsconfig.json' }),
    copy({
      targets: [
        { src: 'manifest.json', dest: 'dist' },
        { src: 'styles.css', dest: 'dist' }
      ]
    })
  ]
};
