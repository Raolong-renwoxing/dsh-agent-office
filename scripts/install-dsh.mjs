import { execFile } from 'node:child_process';
import { access, copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const { profile, dryRun, dshHome } = parseArgs(process.argv.slice(2));
  const profileDir = path.join(dshHome, 'profiles', profile);
  const pkgJsonPath = path.join(profileDir, 'package.json');
  const libIndexPath = path.join(rootDir, 'lib', 'index.js');
  const libClientPath = path.join(rootDir, 'lib', 'client.js');

  console.log(`[install-dsh] Plugin root: ${rootDir}`);
  console.log(`[install-dsh] Target DSH profile: ${profileDir}`);
  console.log(`[install-dsh] Mode: ${dryRun ? 'DRY RUN (no files will be modified)' : 'APPLY'}`);

  const builtOk = (await exists(libIndexPath)) && (await exists(libClientPath));
  console.log(`[install-dsh] Built artifacts ready (lib/index.js + lib/client.js): ${builtOk}`);
  if (!builtOk) {
    throw new Error('Built artifacts missing. Run "node scripts/build.mjs" first.');
  }

  const hasProfile = await exists(pkgJsonPath);
  console.log(`[install-dsh] Profile package.json found: ${hasProfile}`);
  if (!hasProfile) {
    throw new Error(`Profile package.json not found at ${pkgJsonPath}`);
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
    console.log(`  1. Pack tarball via npm.cmd pack -> install into ${targetPluginDir}`);
    console.log(`  2. Ensure dependencies["dsh-plugin-agent-foundry"] in ${pkgJsonPath}`);
    console.log(`  3. Ensure "dsh-plugin-agent-foundry" is listed in dsh.profile.bundles`);
    console.log('\n[dry-run] Note: Never kills or restarts running DSH Desktop processes.');
    return;
  }

  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const packOut = await execFileAsync(npmCmd, ['pack', '--pack-destination', profileDir], {
    cwd: rootDir,
    shell: process.platform === 'win32',
  });
  const tgzName = packOut.stdout.trim().split(/\r?\n/).pop()?.trim();
  if (!tgzName) throw new Error('npm pack did not output a tarball name');
  const tgzPath = path.join(profileDir, tgzName);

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
  console.log(`\n[install-dsh] Installed dsh-plugin-agent-foundry into ${profileDir}. Restart DSH Desktop to activate.`);
}

await main();
