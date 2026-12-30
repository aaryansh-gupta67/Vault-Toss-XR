const {app, BrowserWindow, shell} = require('electron');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

let staticServer = null;

function resolveDistDir() {
  const packagedDist = path.join(process.resourcesPath, 'dist');
  if (fs.existsSync(packagedDist)) return packagedDist;
  return path.resolve(__dirname, '..', 'dist');
}

function startLocalServer(distRoot) {
  return new Promise((resolve, reject) => {
    const rootWithSep = path.resolve(distRoot) + path.sep;
    const server = http.createServer((req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        let pathname = decodeURIComponent(reqUrl.pathname);
        if (pathname === '/') pathname = '/index.html';

        const candidate = path.resolve(distRoot, '.' + pathname);
        if (!candidate.startsWith(rootWithSep) && candidate !== path.resolve(distRoot, 'index.html')) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }

        const filePath =
          fs.existsSync(candidate) && fs.statSync(candidate).isFile()
            ? candidate
            : path.join(distRoot, 'index.html');

        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
        });
        fs.createReadStream(filePath).pipe(res);
      } catch {
        res.writeHead(500);
        res.end('Internal Error');
      }
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind local server port'));
        return;
      }
      staticServer = server;
      resolve(`http://127.0.0.1:${addr.port}`);
    });
  });
}

async function createWindow() {
  const distDir = resolveDistDir();
  const url = process.env.VAULT_TOSS_APP_URL || (await startLocalServer(distDir));
  const iconPath = path.join(distDir, 'pwa-512x512.png');

  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 560,
    title: 'Vault Toss XR',
    backgroundColor: '#0b1119',
    autoHideMenuBar: true,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Allow safe HTTPS external links to open in the user's system browser
  win.webContents.setWindowOpenHandler(({url: targetUrl}) => {
    try {
      const parsed = new URL(targetUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        shell.openExternal(targetUrl);
      }
    } catch {
      // Ignore malformed URLs
    }
    return {action: 'deny'};
  });

  await win.loadURL(url);
}

app.whenReady().then(() => {
  void createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) void createWindow();
  });
});

app.on('window-all-closed', () => {
  if (staticServer) {
    staticServer.close();
    staticServer = null;
  }
  if (process.platform !== 'darwin') app.quit();
});
