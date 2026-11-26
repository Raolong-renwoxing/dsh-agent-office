import { execFile } from 'node:child_process';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const releaseDir = path.join(rootDir, 'release');

async function main() {
  const pkg = JSON.parse(await readFile(path.join(rootDir, 'package.json'), 'utf8'));
  const version = pkg.version || '0.1.0';
  const tag = process.env.RELEASE_TAG || `v${version}`;

  // Clean & prepare release/
  await rm(releaseDir, { recursive: true, force: true });
  await mkdir(releaseDir, { recursive: true });

  // 1. Pack prebuilt npm/DSH tarball (`dsh-plugin-agent-foundry-<version>.tgz`)
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const packOut = await execFileAsync(npmCmd, ['pack', '--pack-destination', releaseDir], {
    cwd: rootDir,
    shell: process.platform === 'win32',
  });
  const tgzName = packOut.stdout.trim().split(/\r?\n/).pop()?.trim();
  if (!tgzName) throw new Error('npm pack did not output a tarball name');
  const tgzSrc = path.join(releaseDir, tgzName);
  const tgzDestName = `dsh-plugin-agent-foundry-${tag}.tgz`;
  const tgzDest = path.join(releaseDir, tgzDestName);
  if (tgzSrc !== tgzDest) {
    await copyFile(tgzSrc, tgzDest);
    await rm(tgzSrc, { force: true });
  }

  // 2. Stage zero-build user-friendly installer bundle (`dsh-agent-office-<tag>/`)
  const bundleFolderName = `dsh-agent-office-${tag}`;
  const stageDir = path.join(releaseDir, bundleFolderName);
  await mkdir(path.join(stageDir, 'lib'), { recursive: true });

  await copyFile(path.join(rootDir, 'lib', 'index.js'), path.join(stageDir, 'lib', 'index.js'));
  await copyFile(path.join(rootDir, 'lib', 'client.js'), path.join(stageDir, 'lib', 'client.js'));
  await copyFile(path.join(rootDir, 'package.json'), path.join(stageDir, 'package.json'));
  await copyFile(path.join(rootDir, 'cordis.patch.yml'), path.join(stageDir, 'cordis.patch.yml'));
  await copyFile(path.join(rootDir, 'README.md'), path.join(stageDir, 'README.md'));
  await copyFile(path.join(rootDir, 'README.zh-CN.md'), path.join(stageDir, 'README.zh-CN.md'));
  await copyFile(tgzDest, path.join(stageDir, tgzDestName));
  await copyFile(path.join(rootDir, 'scripts', 'install-dsh.mjs'), path.join(stageDir, 'install.mjs'));

  await writeFile(
    path.join(stageDir, 'install.bat'),
    '@echo off\r\nchcp 65001 >nul\r\necho Installing DSH Agent Office plugin...\r\nnode "%~dp0install.mjs" %*\r\necho.\r\npause\r\n',
    'utf8',
  );
  await writeFile(
    path.join(stageDir, 'install.sh'),
    '#!/usr/bin/env sh\nset -e\nnode "$(dirname "$0")/install.mjs" "$@"\n',
    { encoding: 'utf8', mode: 0o755 },
  );

  // 3. Zip user installer bundle
  const zipPath = path.join(releaseDir, `${bundleFolderName}.zip`);
  if (process.platform === 'win32') {
    await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        `Compress-Archive -Path '${stageDir}' -DestinationPath '${zipPath}' -Force`,
      ],
      { cwd: releaseDir },
    );
  } else {
    await execFileAsync('zip', ['-r', `${bundleFolderName}.zip`, bundleFolderName], { cwd: releaseDir });
  }

  console.log(`[release] Ready:\n  - ${tgzDest}\n  - ${zipPath}`);
}

await main();
