const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile } = require('child_process');

const SUPPORTED_OPEN_EXTS = new Set([
  '.ndr',
  '.nuradraw',
  '.json',
  '.cdr',
  '.cmx',
  '.svg',
  '.pdf',
  '.eps',
  '.ai',
  '.dxf',
  '.dwg',
]);

let mainWindow = null;
let isDocumentDirty = false;
let rendererReady = false;
let pendingOpenPaths = [];

function extractSupportedPathFromArgv(argv) {
  for (const arg of argv.slice(1)) {
    if (!arg || arg.startsWith('-')) continue;
    const ext = path.extname(arg).toLowerCase();
    if (SUPPORTED_OPEN_EXTS.has(ext) && fs.existsSync(arg)) {
      return arg;
    }
  }
  return null;
}

function sendFileToRenderer(filePath) {
  if (!mainWindow || !rendererReady || !filePath) return;
  try {
    const stat = fs.statSync(filePath);
    // Safety cap: 150 MB single file limit
    if (!stat.isFile() || stat.size > 150 * 1024 * 1024) return;
    const buf = fs.readFileSync(filePath);
    const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    mainWindow.webContents.send('nuradraw:open-file', {
      name: path.basename(filePath),
      data: arrayBuffer,
    });
  } catch (err) {
    console.warn('Failed to open file in renderer:', err?.message || err);
  }
}

function queueOrOpenFile(filePath) {
  if (!filePath) return;
  if (mainWindow && rendererReady) {
    sendFileToRenderer(filePath);
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  } else {
    pendingOpenPaths.push(filePath);
  }
}

function runExecFile(bin, args, timeoutMs = 45000) {
  return new Promise((resolve) => {
    execFile(bin, args, { timeout: timeoutMs, windowsHide: true }, (err) => {
      resolve(!err);
    });
  });
}

function getInkscapeCandidates() {
  if (process.platform === 'win32') {
    return [
      'inkscape',
      'C:\\Program Files\\Inkscape\\bin\\inkscape.exe',
      'C:\\Program Files (x86)\\Inkscape\\bin\\inkscape.exe',
    ];
  }
  if (process.platform === 'darwin') {
    return [
      'inkscape',
      '/Applications/Inkscape.app/Contents/MacOS/inkscape',
      '/opt/homebrew/bin/inkscape',
      '/usr/local/bin/inkscape',
    ];
  }
  return ['inkscape', '/usr/bin/inkscape', '/usr/local/bin/inkscape'];
}

function getLibreOfficeCandidates() {
  if (process.platform === 'win32') {
    return [
      'soffice',
      'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
      'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
    ];
  }
  if (process.platform === 'darwin') {
    return [
      'soffice',
      '/Applications/LibreOffice.app/Contents/MacOS/soffice',
      '/opt/homebrew/bin/soffice',
    ];
  }
  return ['soffice', '/usr/bin/soffice', 'libreoffice'];
}

async function convertCdrBufferToVectorSvg(arrayBuffer, fileName) {
  const safeBase = path.basename(fileName || 'input.cdr').replace(/[^\w.-]/g, '_');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nuradraw-cdr-'));
  const inPath = path.join(tmpDir, safeBase.toLowerCase().endsWith('.cdr') || safeBase.toLowerCase().endsWith('.cmx') ? safeBase : `${safeBase}.cdr`);
  const outSvgPath = path.join(tmpDir, 'output.svg');

  try {
    fs.writeFileSync(inPath, Buffer.from(arrayBuffer));

    // 1. Prefer Inkscape for highest-fidelity pure vector CDR/CMX -> SVG conversion
    for (const bin of getInkscapeCandidates()) {
      if (bin.includes(path.sep) && !fs.existsSync(bin)) continue;
      const ok = await runExecFile(bin, [
        inPath,
        '--export-type=svg',
        '--export-plain-svg',
        `--export-filename=${outSvgPath}`,
      ]);
      if (ok && fs.existsSync(outSvgPath)) {
        const svg = fs.readFileSync(outSvgPath, 'utf8');
        if (svg.includes('<svg')) return svg;
      }
    }

    // 2. Fallback to LibreOffice headless CDR -> SVG conversion
    for (const bin of getLibreOfficeCandidates()) {
      if (bin.includes(path.sep) && !fs.existsSync(bin)) continue;
      const ok = await runExecFile(bin, [
        '--headless',
        '--convert-to',
        'svg',
        '--outdir',
        tmpDir,
        inPath,
      ]);
      if (ok) {
        const generated = fs
          .readdirSync(tmpDir)
          .find((name) => name.toLowerCase().endsWith('.svg'));
        if (generated) {
          const svg = fs.readFileSync(path.join(tmpDir, generated), 'utf8');
          if (svg.includes('<svg')) return svg;
        }
      }
    }

    return null;
  } catch (err) {
    console.warn('Native CDR->SVG bridge unavailable:', err?.message || err);
    return null;
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  }
}

function getSaveFilters(ext) {
  const lower = (ext || '').replace(/^\./, '').toLowerCase();
  const map = {
    ndr: { name: 'NuraDraw Document', extensions: ['ndr'] },
    svg: { name: 'Scalable Vector Graphics', extensions: ['svg'] },
    pdf: { name: 'PDF Document', extensions: ['pdf'] },
    eps: { name: 'Encapsulated PostScript', extensions: ['eps'] },
    ai: { name: 'Adobe Illustrator', extensions: ['ai'] },
    dxf: { name: 'AutoCAD DXF', extensions: ['dxf'] },
    dwg: { name: 'AutoCAD DWG', extensions: ['dwg'] },
    png: { name: 'PNG Image', extensions: ['png'] },
    jpg: { name: 'JPEG Image', extensions: ['jpg', 'jpeg'] },
    webp: { name: 'WebP Image', extensions: ['webp'] },
    bmp: { name: 'Bitmap Image', extensions: ['bmp'] },
    nuradraw: { name: 'NuraDraw Project JSON', extensions: ['nuradraw', 'json'] },
  };
  const primary = map[lower];
  return primary ? [primary, { name: 'All Files', extensions: ['*'] }] : [{ name: 'All Files', extensions: ['*'] }];
}

function createWindow() {
  const iconPath = path.join(__dirname, 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'NuraDraw - Vector Studio',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#f3f4f6',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  mainWindow.removeMenu();

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        shell.openExternal(url);
      }
    } catch {}
    return { action: 'deny' };
  });

  mainWindow.on('close', (e) => {
    if (!isDocumentDirty) return;
    const choice = dialog.showMessageBoxSync(mainWindow, {
      type: 'warning',
      buttons: ['Save Later & Quit', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      title: 'Unsaved Changes',
      message: 'You have unsaved changes in NuraDraw.',
      detail: 'Are you sure you want to close without saving?',
    });
    if (choice === 1) {
      e.preventDefault();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    rendererReady = false;
  });

  const devUrl = process.env.ELECTRON_START_URL;
  if (devUrl && /^https?:\/\//i.test(devUrl)) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

// IPC Handlers
ipcMain.on('nuradraw:set-title', (_event, title) => {
  if (mainWindow && typeof title === 'string') {
    mainWindow.setTitle(title);
  }
});

ipcMain.on('nuradraw:set-dirty', (_event, dirty) => {
  isDocumentDirty = Boolean(dirty);
  if (mainWindow && process.platform === 'darwin') {
    mainWindow.setDocumentEdited(isDocumentDirty);
  }
});

ipcMain.on('nuradraw:renderer-ready', () => {
  rendererReady = true;
  while (pendingOpenPaths.length > 0) {
    sendFileToRenderer(pendingOpenPaths.shift());
  }
});

ipcMain.handle('nuradraw:save-file', async (_event, payload) => {
  if (!mainWindow || !payload || typeof payload.filename !== 'string' || !payload.data) {
    return { saved: false };
  }
  const safeName = path.basename(payload.filename);
  const ext = path.extname(safeName);
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath: safeName,
    filters: getSaveFilters(ext),
  });
  if (result.canceled || !result.filePath) {
    return { saved: false, canceled: true };
  }
  try {
    fs.writeFileSync(result.filePath, Buffer.from(payload.data));
    return { saved: true, filePath: result.filePath };
  } catch (err) {
    console.warn('Desktop save write failed:', err?.message || err);
    return { saved: false };
  }
});

ipcMain.handle('nuradraw:convert-cdr-to-svg', async (_event, payload) => {
  if (!payload || !payload.data || typeof payload.fileName !== 'string') {
    return null;
  }
  return convertCdrBufferToVectorSvg(payload.data, payload.fileName);
});

// Single-instance lock & OS file association handling
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    const filePath = extractSupportedPathFromArgv(argv);
    if (filePath) queueOrOpenFile(filePath);
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.on('open-file', (event, filePath) => {
    event.preventDefault();
    queueOrOpenFile(filePath);
  });

  const initialFile = extractSupportedPathFromArgv(process.argv);
  if (initialFile) pendingOpenPaths.push(initialFile);

  app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
