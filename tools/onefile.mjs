// node tools/onefile.mjs : after `vite build`, the whole game as one page, dist/dragon-booster.html
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const D = new URL('../dist/', import.meta.url), A = readdirSync(new URL('assets/', D)), get = (x) => readFileSync(new URL('assets/' + A.find((f) => f.endsWith(x)), D), 'utf8'); let h = readFileSync(new URL('index.html', D), 'utf8');
h = h.replace(/\s*<script type="module"[^>]*><\/script>/, '').replace(/\s*<link rel="stylesheet"[^>]*>/, () => `\n<style>${get('.css')}</style>`).replace('</body>', () => `<script type="module">${get('.js').replace(/<\/script/gi, '<\\/script')}</script></body>`);
writeFileSync(new URL('dragon-booster.html', D), h); console.log('dist/dragon-booster.html', (h.length / 1024).toFixed(0) + ' kB');
