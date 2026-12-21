import { packager } from '@electron/packager';
import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const { name, productName, version, main } = pkg;
const staging = await mkdtemp(join(tmpdir(), 'easy-player-'));
const output = resolve('release');
try {
  // Vite bundles renderer dependencies. The main process uses only Electron and Node.
  for (const dir of ['electron', 'dist']) {
    await cp(dir, join(staging, dir), { recursive: true });
  }
  await writeFile(join(staging, 'package.json'), JSON.stringify({ name, productName, version, main }));
  const [folder] = await packager({
    dir: staging, out: output, name: productName, platform: 'darwin', arch: 'arm64',
    appBundleId: 'com.easyplayer.app', appCategoryType: 'public.app-category.video',
    electronVersion: pkg.devDependencies.electron,
    download: { checksums: JSON.parse(await readFile('node_modules/electron/checksums.json', 'utf8')) },
    prune: false, asar: true, overwrite: true,
  });
  const app = join(folder, productName + '.app');
  const base = join(output, productName + '-' + version + '-arm64');
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
  execFileSync('ditto', ['-c', '-k', '--keepParent', app, base + '.zip']);
  await symlink('/Applications', join(folder, 'Applications'));
  execFileSync('hdiutil', ['create', '-ov', '-volname', productName, '-srcfolder', folder,
    '-format', 'UDZO', base + '.dmg'], { stdio: 'inherit' });
} finally {
  await rm(staging, { recursive: true, force: true });
}
