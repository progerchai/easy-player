const { app, BrowserWindow, ipcMain, dialog, protocol } = require('electron');
const path = require('path');
const fs = require('node:fs/promises');
const { fileURLToPath } = require('node:url');
const { extensions, describeFiles, readFolder } = require('./media');
const { createProgressStore } = require('./progress');
const progress = createProgressStore(path.join(app.getPath('userData'), 'progress.json'));

app.once('before-quit', (event) => {
  event.preventDefault();
  progress.drain().then(() => app.quit());
});

let mainWindow;

const isDev = !app.isPackaged;

// 获取应用根目录路径
const getAppRoot = () => {
  if (isDev) {
    return process.cwd();
  } else {
    // 生产环境：在 asar 中，__dirname 类似 /path/to/app.asar/electron
    // 需要返回 /path/to/app.asar
    return path.resolve(__dirname, '..');
  }
};

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false,
    },
    frame: false,
    backgroundColor: '#f0f2f5',
    titleBarStyle: 'hidden',
    show: true,
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    // 生产环境：加载 dist/index.html
    const appRoot = getAppRoot();
    const indexPath = path.join(appRoot, 'dist', 'index.html');
    console.log('App root:', appRoot);
    console.log('Loading file:', indexPath);
    mainWindow.loadFile(indexPath);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('open-folder-dialog', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
  });
  return result;
});

ipcMain.handle('open-file-dialog', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: '视频文件',
        extensions,
      },
    ],
  });

  if (result.canceled || result.filePaths.length === 0) {
    return { canceled: true, files: [] };
  }

  const files = await describeFiles(result.filePaths);
  return { canceled: false, files };
});

ipcMain.handle('read-folder-videos', async (_event, folderPath) => {
  try {
    return await readFolder(folderPath);
  } catch (error) {
    console.error('读取文件夹失败:', error);
    return [];
  }
});

async function reportResult(operation) {
  try {
    await operation;
    return { success: true };
  } catch (error) {
    console.error('更新进度失败:', error);
    return { success: false, error: error.message };
  }
}

ipcMain.handle('save-progress', (_, data) => reportResult(progress.save(data)));
ipcMain.handle('clear-all-data', () => reportResult(progress.clear()));
ipcMain.handle('get-progress', async (_, videoPath) => {
  try {
    return await progress.get(videoPath);
  } catch (error) {
    console.error('读取进度失败:', error);
    return null;
  }
});

ipcMain.handle('get-video-metadata', async (_event, videoPath) => {
  try {
    const file = videoPath.startsWith('file://') ? fileURLToPath(videoPath) : videoPath;
    const stats = await fs.stat(file);
    return {
      name: path.basename(file),
      size: stats.size,
      created: stats.birthtime,
      modified: stats.mtime,
    };
  } catch (error) {
    console.error('获取元数据失败:', error);
    return null;
  }
});

// 窗口控制
ipcMain.on('window-minimize', () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.on('window-maximize', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  }
});

ipcMain.on('window-close', () => {
  if (mainWindow) mainWindow.close();
});
