const http = require('http');
const fs = require('fs');
const path = require('path');

const AUDIO_BASE_PATH = path.join(__dirname, '..', 'frontend', 'public', 'assets', 'audio');

const server = http.createServer((req, res) => {
  // CORS Dinámico para Railway
  const allowedOrigin = process.env.FRONTEND_URL || '*';
  res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // 1. UPLOAD (POST /api/upload)
  if (req.method === 'POST' && req.url === '/api/upload') {
    let body = [];
    req.on('data', (chunk) => {
      body.push(chunk);
    }).on('end', () => {
      body = Buffer.concat(body);
      
      const contentType = req.headers['content-type'];
      const boundary = contentType.split('boundary=')[1];
      
      if (!boundary) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'No boundary found' }));
        return;
      }

      const parts = body.toString('binary').split('--' + boundary);
      let category, songName, artist, lyricsText;
      let audioData, audioName;

      parts.forEach(part => {
        if (part.includes('name="category"')) {
          category = part.split('\r\n\r\n')[1].split('\r\n')[0].trim();
        } else if (part.includes('name="songName"')) {
          songName = part.split('\r\n\r\n')[1].split('\r\n')[0].trim();
        } else if (part.includes('name="artist"')) {
          artist = part.split('\r\n\r\n')[1].split('\r\n')[0].trim();
        } else if (part.includes('name="lyricsText"')) {
          lyricsText = part.split('\r\n\r\n')[1].split('\r\n')[0].trim();
        } else if (part.includes('name="audio"')) {
          const filenameMatch = part.match(/filename="([^"]+)"/);
          if (filenameMatch) {
            audioName = filenameMatch[1];
            const start = part.indexOf('\r\n\r\n') + 4;
            const end = part.lastIndexOf('\r\n');
            audioData = part.slice(start, end);
          }
        }
      });

      if (category && songName && artist && audioData) {
        const folderName = `${songName} - ${artist}`;
        const targetDir = path.join(AUDIO_BASE_PATH, category, folderName);

        if (!fs.existsSync(targetDir)) {
          fs.mkdirSync(targetDir, { recursive: true });
        }

        // Save audio
        fs.writeFileSync(path.join(targetDir, audioName), audioData, 'binary');
        
        // Save lyrics as .lrc even if it's just plain text
        if (lyricsText) {
          fs.writeFileSync(path.join(targetDir, 'lyrics.lrc'), lyricsText, 'utf8');
        }

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: 'Subido con éxito' }));
      } else {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Faltan datos' }));
      }
    });
    return;
  }

  // 2. LIST SONGS (GET /api/songs)
  if (req.method === 'GET' && req.url === '/api/songs') {
    const categories = ['Adoración', 'Alabanzas'];
    const result = [];

    categories.forEach(cat => {
      const catPath = path.join(AUDIO_BASE_PATH, cat);
      if (fs.existsSync(catPath)) {
        const folders = fs.readdirSync(catPath);
        const songs = folders.map(folder => {
          const folderPath = path.join(catPath, folder);
          if (fs.lstatSync(folderPath).isDirectory()) {
            const files = fs.readdirSync(folderPath);
            const audioFile = files.find(f => f.toLowerCase().endsWith('.mp3'));
            const lrcFile = files.find(f => f.toLowerCase().endsWith('.lrc'));
            const [title, artist] = folder.split(' - ');
            
            return {
              id: folder,
              title: title || folder,
              artist: artist || '',
              audioUrl: audioFile ? `/assets/audio/${cat}/${folder}/${audioFile}` : null,
              lrcUrl: lrcFile ? `/assets/audio/${cat}/${folder}/${lrcFile}` : null,
              key: '?', 
              bpm: 0
            };
          }
          return null;
        }).filter(Boolean);
        
        result.push({ 
          id: cat.toLowerCase(),
          groupName: cat, 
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
  console.log(`Servidor nativo de ICR Worship en puerto ${PORT}`);
});
