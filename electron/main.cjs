const { app, BrowserWindow, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const net = require('net');
const http = require('http');
const { fork } = require('child_process');

let mainWindow = null;
let serverProcess = null;

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const address = srv.address();
      const port = address && typeof address === 'object' ? address.port : 3000;
      srv.close(() => resolve(port));
    });
  });
}

function waitForServer(port, timeoutMs = 20000) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(`http://127.0.0.1:${port}/api/health`, (res) => {
        res.resume();
        if (res.statusCode === 200) {
          resolve();
        } else if (Date.now() - startedAt > timeoutMs) {
          reject(new Error(`Server responded with HTTP ${res.statusCode}`));
        } else {
          setTimeout(check, 200);
        }
      });
      req.on('error', () => {
        if (Date.now() - startedAt > timeoutMs) {
          reject(new Error('Local backend server failed to start in time.'));
        } else {
          setTimeout(check, 200);
        }
      });
      req.end();
    };
    check();
  });
}

function resolveAppPaths() {
  const appPath = app.getAppPath();
  const basePath = app.isPackaged ? appPath.replace(/app\.asar$/, 'app.asar.unpacked') : appPath;
  const serverEntry = path.join(basePath, 'dist-server', 'index.cjs');
  const staticDir = path.join(basePath, 'dist');
  return { serverEntry, staticDir };
}

async function startBackend(port) {
  const { serverEntry, staticDir } = resolveAppPaths();
  if (!fs.existsSync(serverEntry)) {
    throw new Error(`Missing server bundle: ${serverEntry}`);
  }

  const userDataDir = app.getPath('userData');
  const dataDir = path.join(userDataDir, 'data');
  const backupDir = path.join(userDataDir, 'backups');

  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(backupDir, { recursive: true });

  let stderrBuffer = '';
  serverProcess = fork(serverEntry, [], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      ELECTRON_RUN_AS_NODE: '1',
      HOST: '127.0.0.1',
      PORT: String(port),
      STATIC_DIR: staticDir,
      APP_DATA_DIR: dataDir,
      APP_BACKUP_DIR: backupDir,
    },
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });

  serverProcess.stderr.on('data', (chunk) => {
    stderrBuffer += chunk.toString();
  });

  serverProcess.on('exit', (code) => {
    if (code && code !== 0 && !mainWindow) {
      dialog.showErrorBox(
        'Startup Error',
        `The local database service exited unexpectedly (code ${code}).\n\n${stderrBuffer}`
      );
    }
    serverProcess = null;
  });

  await waitForServer(port);
}

function stopBackend() {
  if (serverProcess && !serverProcess.killed) {
    try {
      serverProcess.kill('SIGTERM');
    } catch {
      // ignore
    }
    serverProcess = null;
  }
}

function createWindow(port) {
  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 1024,
    minHeight: 680,
    title: 'OPSIUM IIAP — Personnel Management System',
    backgroundColor: '#f8fafc',
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Open external links (such as OpenOS Select) in the default system browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url) && !url.startsWith(`http://127.0.0.1:${port}`)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (/^https?:\/\//i.test(url) && !url.startsWith(`http://127.0.0.1:${port}`)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  // Allow Ctrl+P / Cmd+P printing and F5 reload
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && (input.control || input.meta) && input.key.toLowerCase() === 'p') {
      event.preventDefault();
      mainWindow.webContents.print({ printBackground: true });
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadURL(`http://127.0.0.1:${port}`);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      const port = await getFreePort();
      await startBackend(port);
      createWindow(port);
    } catch (err) {
      dialog.showErrorBox(
        'OPSIUM IIAP Startup Failed',
        err instanceof Error ? err.message : String(err)
      );
      stopBackend();
      app.quit();
    }
  });

  app.on('before-quit', () => {
    stopBackend();
  });

  app.on('window-all-closed', () => {
    stopBackend();
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
