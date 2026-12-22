// node scripts/build.mjs          -> ghi vào LeoTvWebApp/ (bản cho tivi)
// node scripts/build.mjs --serve  -> dist/ và mở máy chủ thử ở http://localhost:5178
// node scripts/build.mjs --android -> giao diện cho app Android TV (android/app/src/main/assets/www)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { startRelay } from './relay.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const browser = process.argv.includes('--serve');
const android = process.argv.includes('--android');
if (browser && android) throw new Error('Chỉ chọn một trong --serve và --android');
const out = path.join(root, browser ? 'dist' : android ? 'android/app/src/main/assets/www' : 'LeoTvWebApp');
fs.mkdirSync(path.join(out, 'css/fonts'), { recursive: true });

await build({
  entryPoints: [path.join(root, 'src/main.ts')],
  outfile: path.join(out, 'main.js'),
  bundle: true, format: 'iife', target: 'chrome63', charset: 'utf8',
  minify: !browser, define: { __BROWSER__: String(browser), __ANDROID__: String(android) },
  // Bản cho tivi dùng AVPlay, Android dùng ExoPlayer: không kèm hls.js.
  plugins: browser ? [] : [{ name: 'no-hls', setup(b) {
    b.onLoad({ filter: /player[\\/]browser\.ts$/ }, () => ({ contents: 'export class BrowserPlayer {}; export const viaRelay = (u) => u;', loader: 'ts' }));
  } }],
});

const ranges = { vietnamese: 'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB', 'latin-ext': 'U+0100-02BA,U+1E00-1E9F,U+1EF2-1EFF,U+2C60-2C7F', latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122' };
let fonts = '';
for (const w of [400, 600, 700]) for (const s of ['latin-ext', 'vietnamese', 'latin']) {
  const f = `be-vietnam-pro-${s}-${w}-normal.woff2`;
  fs.copyFileSync(path.join(root, 'node_modules/@fontsource/be-vietnam-pro/files', f), path.join(out, 'css/fonts', f));
  fonts += `@font-face{font-family:'Be Vietnam Pro';font-weight:${w};src:url(fonts/${f}) format('woff2');unicode-range:${ranges[s]}}\n`;
}
fs.writeFileSync(path.join(out, 'css/style.css'), fs.readFileSync(path.join(root, 'web/style.css'), 'utf8').replace('/*FONTS*/', () => fonts));
fs.writeFileSync(path.join(out, 'index.html'), fs.readFileSync(path.join(root, 'web/index.html'), 'utf8')
  // Bản Android: hình do ExoPlayer vẽ bên dưới, trang không có thẻ phát.
  .replace('<!--TV_SCRIPT-->', browser || android ? '' : '<script src="$WEBAPIS/webapis/webapis.js"></script>'.replace(/\$/g, '$$$$'))
  .replace('<!--PLAYER-->', android ? '' : browser ? '<video id="video" playsinline></video>' : '<object id="av" type="application/avplayer"></object>'));
fs.copyFileSync(path.join(root, 'web/icon.png'), path.join(out, 'icon.png'));
console.log('Đã build vào', out, (fs.statSync(path.join(out, 'main.js')).size / 1024).toFixed(0) + ' KB');

if (browser) {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2' };
  http.createServer((q, r) => {
    const p = path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^[\\/]+/, '') || 'index.html';
    const f = path.join(out, p);
    if (!f.startsWith(out + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(f).pipe(r);
  }).on('error', (e) => console.log('Cổng 5178:', e.code, '(máy chủ thử có thể đang chạy sẵn)'))
    .listen(5178, '127.0.0.1', () => console.log('http://localhost:5178'));
  startRelay(5179, 'http://localhost:5178');
}
