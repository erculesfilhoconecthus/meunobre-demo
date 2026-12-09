// Teste do botão "Baixar app" (PWA do site) e da paginação do Histórico da gestão.
// Uso: node teste-v7.js
const fs = require('fs'), path = require('path');
const raiz = fs.existsSync(path.join(__dirname, '..', 'demo')) ? path.join(__dirname, '..', 'demo') : path.join(__dirname, '..');
let falhas = 0; const ok = (cond, txt, extra = '') => { console.log((cond ? 'ok   ' : 'FALHA') + ' ' + txt + (extra ? ' -> ' + extra : '')); if (!cond) falhas++; };
const ler = f => fs.readFileSync(path.join(raiz, f), 'utf8');
const pngTam = f => { const b = fs.readFileSync(path.join(raiz, f)); return b.slice(1, 4).toString() === 'PNG' ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null; };

// 1. manifestos com ícones PNG de verdade (192 e 512)
for (const m of ['manifest-site.json', 'manifest.json', 'manifest-gestao.json']) {
  const j = JSON.parse(ler(m));
  ok(j.display === 'standalone' && j.name && j.start_url, `${m}: válido`);
  for (const i of j.icons) { const t = pngTam(i.src); ok(t && `${t[0]}x${t[1]}` === i.sizes, `${m}: ícone ${i.src} tem ${i.sizes}`); }
  ok(j.icons.some(i => i.sizes === '192x192') && j.icons.some(i => i.sizes === '512x512'), `${m}: tem 192 e 512`);
}
const site = JSON.parse(ler('manifest-site.json'));
ok(site.start_url.startsWith('index.html') && site.id === 'site', 'manifesto do site abre o site');
ok(new Set(['site', JSON.parse(ler('manifest-gestao.json')).id]).size === 2, 'app do site e app da gestão não se confundem');

// 2. site liga o manifesto e tem o botão, a janela e a faixa
const idx = ler('index.html');
ok(idx.includes('<link rel="manifest" href="manifest-site.json">'), 'index.html liga o manifesto');
ok(idx.includes('rel="apple-touch-icon"'), 'ícone para iPhone');
ok(['id="appBtn"', 'id="mApp"', 'id="appFaixa"', 'beforeinstallprompt', 'display-mode: standalone'].every(x => idx.includes(x)), 'botão, janela, faixa e detecção de app instalado');
ok(/Adicionar à Tela de Início/.test(idx), 'passo a passo para iPhone');

// 3. Histórico paginado
const gj = ler('assets/gestao.js');
const corpo = gj.slice(gj.indexOf('TELAS.historico'), gj.indexOf('/* ================================================================= LIVRO CAIXA'));
ok(/const POR_PAG = 25/.test(gj), '25 linhas por página');
ok(corpo.includes('linhas.slice((pg - 1) * POR_PAG, pg * POR_PAG)'), 'histórico mostra só a página atual');
ok(!corpo.includes('slice(0, 400)'), 'limite antigo de 400 saiu');
ok(/S\.filtro\.hPag = 1/.test(gj), 'trocar filtro volta para a página 1');
// a função paginas() isolada
const fn = new Function('POR_PAG', 'ic', gj.slice(gj.indexOf('function paginas('), gj.indexOf('A.pag =')) + '; return paginas;')(25, n => `[${n}]`);
const h = fn(827, 1, 'hPag');
ok(h.includes('1–25 de 827') && (h.match(/data-p="/g) || []).length === 9, 'página 1 de 827: 5 números + 4 setas', (h.match(/data-p="/g) || []).length);
ok(fn(827, 34, 'hPag').includes('826–827 de 827'), 'última página mostra o resto');
ok(fn(10, 1, 'hPag') === '<p class="dica pags-info">10 registro(s)</p>' && fn(0, 1, 'hPag') === '', 'uma página só: sem barra');
ok((fn(827, 34, 'hPag').match(/data-p="(\d+)"/g) || []).every(x => +x.match(/\d+/)[0] >= 1 && +x.match(/\d+/)[0] <= 34), 'números nunca passam da última página');

console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
