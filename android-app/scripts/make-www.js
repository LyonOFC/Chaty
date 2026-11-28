// Arma la carpeta "www" (lo que va dentro del APK) a partir de los archivos de la raíz del proyecto.
// Así hay UN solo código: lo que cambias en la raíz se refleja en la web y en el APK.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..'), out = path.join(__dirname, '..', 'www');
const API = process.env.CHATY_API || 'https://chaty-weld.vercel.app';   // tu servidor en Vercel
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
let h = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
h = h.replace('<link rel="manifest" href="/manifest.webmanifest">', '').replace('href="/icon-192.png"', 'href="icon-192.png"')
     .replace('<script src="app.js', '<script src="api.js"></script><script src="app.js');
if (!h.includes('api.js')) { console.error('No pude preparar index.html'); process.exit(1); }
fs.writeFileSync(path.join(out, 'index.html'), h);
for (const f of ['style.css', 'app.js', 'icon-192.png', 'icon-512.png']) fs.copyFileSync(path.join(root, f), path.join(out, f));
fs.writeFileSync(path.join(out, 'api.js'), `window.CHATY_API = '${API}';\n`);
console.log('www listo ->', API);
