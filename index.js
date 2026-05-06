const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const AUDIO_BASE_PATH = path.join(__dirname, 'data');
const server = http.createServer((req, res) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);

  const origin = req.headers.origin;
  const productionOrigin = process.env.FRONTEND_URL;
  
  if (origin && (origin === productionOrigin || origin.includes('localhost') || origin.includes('127.0.0.1'))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin'); // Importante para CORS dinámico
  } else {
    res.setHeader('Access-Control-Allow-Origin', productionOrigin || '*');
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // 1. SERVE FILES (GET /api/files?path=...)
  if (req.method === 'GET' && req.url.startsWith('/api/files')) {
    const parsedUrl = new URL(req.url, `http://${req.headers.host}`);
    const filePath = parsedUrl.searchParams.get('path');
    if (!filePath) {
      res.writeHead(400);
      res.end('Missing path');
      return;
    }

    const fullPath = path.join(AUDIO_BASE_PATH, filePath);
    if (fs.existsSync(fullPath) && fs.lstatSync(fullPath).isFile()) {
      const ext = path.extname(fullPath).toLowerCase();
      const stats = fs.statSync(fullPath);
      const contentType = ext === '.mp3' ? 'audio/mpeg' : 'text/plain; charset=utf-8';

      // Soporte para Rangos (Seeking)
      const range = req.headers.range;
      if (range && ext === '.mp3') {
        const parts = range.replace(/bytes=/, "").split("-");
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : stats.size - 1;
        const chunksize = (end - start) + 1;
        const file = fs.createReadStream(fullPath, { start, end });
        const head = {
          'Content-Range': `bytes ${start}-${end}/${stats.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': chunksize,
          'Content-Type': contentType,
        };
        res.writeHead(206, head);
        file.pipe(res);
      } else {
        const head = {
          'Content-Length': stats.size,
          'Content-Type': contentType,
        };
        res.writeHead(200, head);
        fs.createReadStream(fullPath).pipe(res);
      }
    } else {
      res.writeHead(404);
      res.end('File not found');
    }
    return;
  }

  // 2. LIST SONGS (GET /api/songs)
  if (req.method === 'GET' && req.url === '/api/songs') {
    const categories = ['adoraciones', 'alabanzas'];
    const result = [];

    categories.forEach(cat => {
      const catPath = path.join(AUDIO_BASE_PATH, cat);
      if (fs.existsSync(catPath)) {
        const files = fs.readdirSync(catPath);
        const songs = files.filter(f => f.toLowerCase().endsWith('.mp3')).map(mp3File => {
          const baseName = mp3File.replace('.mp3', '');
          const txtFile = files.find(f => f.startsWith(baseName) && (f.endsWith('.txt') || f.endsWith('.lrc')));
          
          return {
            id: mp3File.replace(/\s/g, '_'),
            title: baseName,
            artist: cat === 'adoraciones' ? 'Adoración' : 'Alabanza',
            audio: `/api/files?path=${encodeURIComponent(cat + '/' + mp3File)}`,
            lyrics: txtFile ? `/api/files?path=${encodeURIComponent(cat + '/' + txtFile)}` : null,
            key: '?',
            bpm: 0
          };
        });
        
        result.push({ 
          id: cat,
          groupName: cat.charAt(0).toUpperCase() + cat.slice(1), 
          songs 
        });
      }
    });

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(result));
    return;
  }

  res.writeHead(404);
  res.end();
});

const PORT = process.env.PORT || 3001;

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor de ICR Worship activo en puerto ${PORT}`);
});
