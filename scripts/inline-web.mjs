// Turns the Vite build (dist/) into ONE html file so the Android WebView can load it
// without file:// module restrictions. Usage: node scripts/inline-web.mjs dist assets/index.html
import fs from 'node:fs';
import path from 'node:path';

const [distDir, outFile] = process.argv.slice(2);
let html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
const read = (p) => fs.readFileSync(path.join(distDir, p.replace(/^\.?\//, '')), 'utf8');

html = html.replace(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/g, (_m, src) => {
  const code = read(src).replace(/<\/script/gi, '<\\/script');
  return `<script type="module">${code}</script>`;
});
html = html.replace(/<link\b[^>]*rel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/g, (_m, href) => {
  return `<style>${read(href)}</style>`;
});
if (/src="\.?\/?assets\//.test(html) || /href="\.?\/?assets\//.test(html)) {
  throw new Error('index.html still references external assets');
}
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, html);
console.log(`Wrote ${outFile} (${(html.length / 1024).toFixed(0)} KB)`);
