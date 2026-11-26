import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const libDir = path.join(rootDir, 'lib');
const previewDir = path.join(rootDir, 'preview-dist');

async function main() {
  await mkdir(libDir, { recursive: true });
  await mkdir(previewDir, { recursive: true });

  // 1. DSH Host half (Node ESM)
  await build({
    entryPoints: [path.join(rootDir, 'src/host/index.ts')],
    outfile: path.join(libDir, 'index.js'),
    format: 'esm',
    platform: 'node',
    target: 'node22',
    bundle: true,
    sourcemap: false,
  });

  // 2. DSH Client half (Browser CJS wrapped in DSH ModuleLoader, externalizing React)
  await build({
    entryPoints: [path.join(rootDir, 'src/client/index.tsx')],
    outfile: path.join(libDir, 'client.js'),
    format: 'cjs',
    platform: 'browser',
    target: 'es2022',
    bundle: true,
    external: ['react', 'react/jsx-runtime'],
    jsx: 'automatic',
    minify: false,
    banner: {
      js: 'window.__ModuleLoader__.load({id:"dsh-plugin-agent-foundry",factory:(require)=>{var module={exports:{}};var exports=module.exports;',
    },
    footer: {
      js: 'return module.exports;}});',
    },
  });

  // 3. Standalone Preview Studio bundle (React included for direct browser preview)
  await build({
    entryPoints: [path.join(rootDir, 'src/preview/main.tsx')],
    outfile: path.join(previewDir, 'bundle.js'),
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    bundle: true,
    jsx: 'automatic',
    sourcemap: true,
  });

  const html = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>DSH Agent Office · 硅谷 AI 工作室</title>
    <style>
      html, body, #root {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        overflow: hidden;
        background: #070a10;
      }
    </style>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/bundle.js"></script>
  </body>
</html>
`;
  await writeFile(path.join(previewDir, 'index.html'), html, 'utf8');
  console.log('Built lib/index.js, lib/client.js, and preview-dist/');
}

await main();
