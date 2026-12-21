const fs = require('node:fs/promises');

function createProgressStore(file) {
  let cache;
  let pending = Promise.resolve();

  // Serialize reads, writes and clears so an older save cannot undo a clear.
  function enqueue(operation) {
    const result = pending.then(operation);
    pending = result.catch(() => {});
    return result;
  }

  async function load() {
    if (cache) return cache;
    try {
      const data = JSON.parse(await fs.readFile(file, 'utf8'));
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Invalid progress data');
      }
      cache = Object.assign(Object.create(null), data);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      cache = Object.create(null);
    }
    return cache;
  }

  return {
    get: key => enqueue(async () => (await load())[key] ?? null),
    save: ({ videoPath, currentTime, duration }) => enqueue(async () => {
      const data = await load();
      const previous = data[videoPath];
      if (previous?.currentTime === currentTime && previous.duration === duration) return;
      data[videoPath] = { currentTime, duration, lastPlayed: Date.now() };
      try {
        await fs.writeFile(file + '.tmp', JSON.stringify(data));
        await fs.rename(file + '.tmp', file);
      } catch (error) {
        cache = undefined;
        throw error;
      }
    }),
    clear: () => enqueue(async () => {
      await fs.rm(file, { force: true });
      cache = Object.create(null);
    }),
    drain: () => pending,
  };
}

module.exports = { createProgressStore };
