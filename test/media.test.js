const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { describeFiles, readFolder } = require('../electron/media');
const { createProgressStore } = require('../electron/progress');

async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'easy-player-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return name => path.join(dir, name);
}

test('scan skips directories and missing files, preserving selection order', async t => {
  const file = await fixture(t);
  await fs.mkdir(file('folder.mp4'));
  await fs.writeFile(file('notes.txt'), 'text');
  const paths = Array.from({ length: 40 }, (_, i) => file(i + '.MP4'));
  await Promise.all(paths.map(p => fs.writeFile(p, 'abc')));
  const selected = await describeFiles([file('missing.mp4'), ...paths]);
  assert.deepEqual(selected.map(item => item.path), paths);
  const videos = await readFolder(file('.'));
  assert.equal(videos.length, 40);
  assert.ok(videos.every(item => item.size === 3 && item.name.endsWith('.MP4')));
});

test('preserves existing history and serializes saves, reads and clear', async t => {
  const file = (await fixture(t))('progress.json');
  await fs.writeFile(file, JSON.stringify({ old: { currentTime: 7 } }));
  const store = createProgressStore(file);
  const save = time => store.save({ videoPath: 'movie', currentTime: time, duration: 100 });
  await Promise.all([save(50), save(10)]);
  const reopened = createProgressStore(file);
  assert.equal((await reopened.get('old')).currentTime, 7);
  assert.equal((await reopened.get('movie')).currentTime, 10);
  await Promise.all([save(15), store.clear(), save(20), store.drain()]);
  assert.equal(await store.get('old'), null);
  assert.equal((await createProgressStore(file).get('movie')).currentTime, 20);
  await store.clear();
  await assert.rejects(fs.stat(file), { code: 'ENOENT' });
});

test('invalid history is not silently overwritten, clear allows recovery', async t => {
  const file = (await fixture(t))('progress.json');
  await fs.writeFile(file, '{');
  const store = createProgressStore(file);
  await assert.rejects(store.save({ videoPath: 'new' }), SyntaxError);
  assert.equal(await fs.readFile(file, 'utf8'), '{');
  await store.clear();
  assert.equal(await store.get('new'), null);
});
