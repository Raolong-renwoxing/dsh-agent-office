import { execFile } from 'node:child_process';
import { access, copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const scriptDir = path.dirname(fileURLToPath(import.meta.url));

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function resolveRootDir() {
  // Works both from `<repo>/scripts/install-dsh.mjs` and `<release-unzipped>/install.mjs`
  if (await exists(path.join(scriptDir, 'package.json'))) return scriptDir;
  return path.resolve(scriptDir, '..');
}

function parseArgs(argv) {
  let profile = 'desktop';
  let dryRun = false;
  let dshHome = process.env.DSH_HOME || path.join(homedir(), '.dsh');

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') dryRun = true;
    else if (arg === '--profile' && argv[i + 1]) {
      profile = argv[i + 1];
      i += 1;
    } else if (arg === '--dsh-home' && argv[i + 1]) {
      dshHome = argv[i + 1];
      i += 1;
    }
  }
  return { profile, dryRun, dshHome };
}

async function findPrepackedTgz(rootDir) {
  const entries = await readdir(rootDir);
  const tgz = entries.find((f) => /^dsh-plugin-agent-foundry-.*\.tgz$/i.test(f));
  return tgz ? path.join(rootDir, tgz) : null;
}

async function main() {
  const rootDir = await resolveRootDir();
  const { profile, dryRun, dshHome } = parseArgs(process.argv.slice(2));
  const profileDir = path.join(dshHome, 'profiles', profile);
  const pkgJsonPath = path.join(profileDir, 'package.json');
  const libIndexPath = path.join(rootDir, 'lib', 'index.js');
  const libClientPath = path.join(rootDir, 'lib', 'client.js');
  const prepackedTgz = await findPrepackedTgz(rootDir);

  console.log(`[install-dsh] Plugin root: ${rootDir}`);
  console.log(`[install-dsh] Target DSH profile: ${profileDir}`);
  console.log(`[install-dsh] Mode: ${dryRun ? 'DRY RUN (no files will be modified)' : 'APPLY'}`);

  const builtOk = (await exists(libIndexPath)) && (await exists(libClientPath));
  console.log(`[install-dsh] Built artifacts ready (lib/index.js + lib/client.js): ${builtOk}`);
  if (!builtOk) {
    throw new Error('Built artifacts missing. Run "node scripts/build.mjs" first or download a prebuilt GitHub Release.');
  }

  const hasProfile = await exists(pkgJsonPath);
  console.log(`[install-dsh] Profile package.json found: ${hasProfile}`);
  if (!hasProfile) {
    throw new Error(`DSH profile not found at ${pkgJsonPath}. Open DSH Desktop at least once first.`);
  }

  const pkgText = await readFile(pkgJsonPath, 'utf8');
  const pkg = JSON.parse(pkgText);
  pkg.dependencies = pkg.dependencies || {};
  pkg.dsh = pkg.dsh || {};
  pkg.dsh.profile = pkg.dsh.profile || {};
  pkg.dsh.profile.bundles = Array.isArray(pkg.dsh.profile.bundles) ? pkg.dsh.profile.bundles : [];

  const targetPluginDir = path.join(profileDir, 'node_modules', 'dsh-plugin-agent-foundry');

  if (dryRun) {
    console.log('\n[dry-run] Planned changes (not written):');
    console.log(
      prepackedTgz
        ? `  1. Copy prebuilt release tarball (${path.basename(prepackedTgz)}) into ${profileDir}`
        : `  1. Pack tarball via npm pack -> place into ${profileDir}`,
    );
    console.log(`  2. Copy prebuilt plugin files into ${targetPluginDir}`);
    console.log(`  3. Register "dsh-plugin-agent-foundry" in ${pkgJsonPath}`);
    console.log('\n[dry-run] Note: Never kills or restarts running DSH Desktop processes.');
    return;
  }

  let tgzPath;
  if (prepackedTgz) {
    tgzPath = path.join(profileDir, path.basename(prepackedTgz));
    await copyFile(prepackedTgz, tgzPath);
  } else {
    const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const packOut = await execFileAsync(npmCmd, ['pack', '--pack-destination', profileDir], {
      cwd: rootDir,
      shell: process.platform === 'win32',
    });
    const tgzName = packOut.stdout.trim().split(/\r?\n/).pop()?.trim();
    if (!tgzName) throw new Error('npm pack did not output a tarball name');
    tgzPath = path.join(profileDir, tgzName);
  }

  await mkdir(path.join(targetPluginDir, 'lib'), { recursive: true });
  await copyFile(path.join(rootDir, 'package.json'), path.join(targetPluginDir, 'package.json'));
  await copyFile(path.join(rootDir, 'cordis.patch.yml'), path.join(targetPluginDir, 'cordis.patch.yml'));
  await copyFile(path.join(rootDir, 'README.md'), path.join(targetPluginDir, 'README.md'));
  await copyFile(libIndexPath, path.join(targetPluginDir, 'lib', 'index.js'));
  await copyFile(libClientPath, path.join(targetPluginDir, 'lib', 'client.js'));

  pkg.dependencies['dsh-plugin-agent-foundry'] = `file:${tgzPath.replace(/\\/g, '/')}`;
  if (!pkg.dsh.profile.bundles.includes('dsh-plugin-agent-foundry')) {
    pkg.dsh.profile.bundles.push('dsh-plugin-agent-foundry');
  }
  await writeFile(pkgJsonPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
  console.log(`\n[install-dsh] Installed dsh-plugin-agent-foundry into ${profileDir}. Restart DSH Desktop to activate!`);
}

await main();
