const fs = require('node:fs/promises');
const path = require('node:path');

const extensions = ['mp4', 'mkv', 'avi', 'mov', 'wmv', 'flv', 'webm', 'm4v'];

async function describeFiles(paths) {
  const results = new Array(paths.length);
  let next = 0;
  // Bound outstanding I/O while preserving selection and playlist order.
  async function worker() {
    while (next < paths.length) {
      const index = next++;
      const file = paths[index];
      try {
        const stat = await fs.stat(file);
        if (stat.isFile()) {
          results[index] = { name: path.basename(file), path: file, size: stat.size };
        }
      } catch (error) {
        if (error.code !== 'ENOENT') console.warn('无法读取文件', file, error.code);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(8, paths.length) }, worker));
  return results.filter(Boolean);
}

async function readFolder(folder) {
  const names = await fs.readdir(folder);
  return describeFiles(names
    .filter(name => extensions.includes(path.extname(name).slice(1).toLowerCase()))
    .map(name => path.join(folder, name)));
}

module.exports = { extensions, describeFiles, readFolder };
