// Teste dos ajustes de 09/12 (noite 3): estoque real do dono com ganho em %, vídeos na ordem pedida e vídeo de apresentação na capa.
// Uso: node teste-v9.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const raiz = fs.existsSync(path.join(__dirname, '..', 'demo')) ? path.join(__dirname, '..', 'demo') : path.join(__dirname, '..');
const dir = path.join(raiz, 'assets') + path.sep;
let falhas = 0; const ok = (cond, txt, extra = '') => { console.log((cond ? 'ok   ' : 'FALHA') + ' ' + txt + (extra ? ' -> ' + extra : '')); if (!cond) falhas++; };
const ler = f => fs.readFileSync(path.join(raiz, f), 'utf8');
const carrega = store => {
  const ctx = { console, Date, Math, JSON, Object, Array, Set, String, Number, Promise, URLSearchParams,
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => store[k] = String(v), removeItem: k => delete store[k] },
    location: { href: 'http://x/demo/gestao.html', protocol: 'http:' }, addEventListener() {} };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(['dados.js', 'vendor/qrcode.js', 'gestao-dados.js'].map(f => fs.readFileSync(dir + f, 'utf8')).join('\n;\n') +
    '\n;globalThis.__ = { Gestao, VIDEOS };', ctx);
  return ctx.__;
};

// 1. estoque: só os 10 produtos que o dono enviou, com os valores da anotação de 07/12
const DONO = [[7, 'Clase A', 11.99, 40], [10, 'Kong', 14.99, 40] /* nome confirmado pelo usuário em 09/12 */, [5, 'Fox Verde', 13, 40], [5, 'Fox Azul', 13.5, 40], [3, 'Óleo', 15, 35],
  [14, 'Leave-in', 19.5, 40], [11, 'Perfume', 17.5, 35], [4, 'Shampoo Clase A', 22, 40], [3, 'Pomada P', 16.75, 30], [5, 'Kit Barba', 60, 100]];
const st = {}, { Gestao, VIDEOS } = carrega(st), g = Gestao.dados();
ok(g.produtos.length === 10, 'só os 10 produtos do dono', g.produtos.length);
ok(DONO.every(([q, n, c, v], i) => { const p = g.produtos[i]; return p.nome === n && p.estoque === q && p.custo === c && p.preco === v; }), 'nome, quantidade, custo e venda iguais à anotação');
ok(!g.produtos.some(p => /Refrigerante|Cerveja|Água|Pomada efeito|Pente/.test(p.nome)), 'produtos de exemplo saíram');
// estoque não muda com as vendas de exemplo da demo
ok(g.produtos.every((p, i) => p.estoque === DONO[i][0]), 'quantidades do dono não são consumidas pelos exemplos');
// contas de ganho: Clase A 11,99 -> 40 = +234% sobre o custo, margem 70%
const pc = (p) => Math.round((p.preco - p.custo) / p.custo * 100), mg = p => Math.round((p.preco - p.custo) / p.preco * 100);
ok(pc(g.produtos[0]) === 234 && mg(g.produtos[0]) === 70, 'Clase A: +234% sobre o custo, margem de 70%');
ok(pc(g.produtos[9]) === 67 && mg(g.produtos[9]) === 40, 'Kit Barba: +67% sobre o custo, margem de 40%');
const inv = g.produtos.reduce((t, p) => t + p.custo * p.estoque, 0), venda = g.produtos.reduce((t, p) => t + p.preco * p.estoque, 0);
ok(Math.abs(inv - 1315.08) < 0.01 && venda === 2880, 'investido R$ 1.315,08 · venda prevista R$ 2.880,00', `${inv.toFixed(2)} / ${venda}`);
const g2s = ler('assets/gestao-2.js');
ok(g2s.includes('["Ganho sobre o custo"') && g2s.includes('["Margem na venda"') && g2s.includes('"Ganho previsto"') && g2s.includes('Depois da comissão'), 'tela de produtos mostra ganho em R$ e em %, e o resumo do estoque');

// 1b. quem já tinha os dados salvos recebe o estoque novo, uma vez só
const velho = JSON.parse(st['meunobre.gestao.v1']); velho.produtos = [{ id: 'p1', nome: 'Pomada efeito matte', cat: 'Cuidados', custo: 18, preco: 45, estoque: 14, minimo: 5, ativo: true }];
delete velho.ajustes.estoque0712; velho.clientes[0].nome = 'Quem já existia';
const s2 = { 'meunobre.gestao.v1': JSON.stringify(velho) }, g2 = carrega(s2).Gestao.dados();
ok(g2.produtos.length === 10 && g2.produtos[0].nome === 'Clase A' && g2.clientes[0].nome === 'Quem já existia', 'dados antigos: estoque trocado sem recriar o resto');
g2.produtos[0].estoque = 6;
const s3 = { 'meunobre.gestao.v1': JSON.stringify(g2) }, g3 = carrega(s3).Gestao.dados();
ok(g3.produtos[0].estoque === 6, 'depois do ajuste, o que o dono mudar no estoque fica');

// 2. vídeos: corte primeiro, as 2 de barba, as colorações por último
ok(VIDEOS.map(v => v.arq).join() === 'video-corte-01.mp4,video-degrade.mp4,video-barba.mp4,video-coloracao-01.mp4,video-coloracao-02.mp4', 'ordem dos vídeos');
ok(VIDEOS.every(v => fs.existsSync(dir + 'estilos/' + v.arq) && fs.existsSync(dir + 'estilos/' + v.capa)), 'vídeos e capas existem');
ok(VIDEOS.every(v => fs.statSync(dir + 'estilos/' + v.arq).size < 1.5 * 1024 * 1024), 'cada vídeo com menos de 1,5 MB');

// 3. vídeo de apresentação na capa
const idx = ler('index.html');
ok(/<video class="foto" id="capaVideo" poster="assets\/videos\/apresentacao\.jpg" muted loop playsinline preload="none"/.test(idx) && idx.includes('id="capaFundo"') && !/id="capaVideo"[^>]*autoplay/.test(idx), 'capa: vídeo sem baixar na abertura (preload none, sem autoplay no HTML)');
ok(/addEventListener\("load", \(\) => setTimeout\(tocar, 300\)/.test(idx) && idx.includes('v.src = "assets/videos/apresentacao.mp4"'), 'capa: vídeo começa depois que a página carrega');
ok(fs.existsSync(dir + 'videos/apresentacao.mp4') && fs.existsSync(dir + 'videos/apresentacao.jpg'), 'arquivos do vídeo de apresentação');
ok(/prefers-reduced-motion: reduce\)"\)\.matches \|\| c\.saveData \|\| /.test(idx), 'vídeo da capa para quem pede menos movimento ou economia de dados');

// alertas da auditoria: sinal do ganho, cartão da comissão e backup restaurado
ok(ler('assets/gestao-2.js').includes('liq >= 0 ? "bom" : "ruim"'), 'depois da comissão: negativo aparece em vermelho');
const g2c = ler('assets/gestao-2.js');
ok(g2c.includes('${v >= 0 ? "+" : ""}${v}%') && g2c.includes('ganho >= 0 ? "Ganho previsto" : "Prejuízo previsto"'), 'vendido abaixo do custo: mostra -20%, não +-20%');
ok(/o\.gestao\.ajustes = \{ \.\.\.\(o\.gestao\.ajustes \|\| \{\}\), vinicius: 1, estoque0712: 1, bluefit: 1 \}/.test(g2c), 'backup restaurado mantém os produtos que vieram nele');

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
