// Teste dos ajustes de 09/12 (noite 4): ranking da equipe, cartão da comissão, capa com moldura horizontal, fachada no Como chegar e movimento no site.
// Uso: node teste-v10.js
const fs = require('fs'), path = require('path');
const raiz = fs.existsSync(path.join(__dirname, '..', 'demo')) ? path.join(__dirname, '..', 'demo') : path.join(__dirname, '..');
let falhas = 0; const ok = (cond, txt, extra = '') => { console.log((cond ? 'ok   ' : 'FALHA') + ' ' + txt + (extra ? ' -> ' + extra : '')); if (!cond) falhas++; };
const ler = f => fs.readFileSync(path.join(raiz, f), 'utf8');
const gj = ler('assets/gestao.js'), idx = ler('index.html'), g2 = ler('assets/gestao-2.js'), gh = ler('gestao.html');

// 1. ranking da equipe no Desempenho
ok(gj.includes('${rankingEquipe(profs, rTodos, de, ate)}'), 'Desempenho mostra o ranking');
ok(/const RK_CRIT = \[\["valor", "Faturamento"\], \["qtd", "Atendimentos"\], \["ticket", "Ticket médio"\], \["nota", "Avaliação"\]\]/.test(gj), 'ranking por faturamento, atendimentos, ticket ou avaliação');
ok(gj.includes('pod.length === 3 ? [pod[1], pod[0], pod[2]] : pod') && gj.includes('["🥇", "🥈", "🥉"]'), 'pódio 2º-1º-3º com medalhas');
ok(gj.includes('A.rkCrit = d => { S.filtro.rkC = d.v; desenhar(); }') && gj.includes('RK_CRIT.some(([k]) => k === S.filtro.rkC) ? S.filtro.rkC : "valor"'), 'critério só aceita valores conhecidos');
ok(/\.rk-podio\{/.test(gh) && /\.rk-deg\.p1 \.rk-base\{height:96px\}/.test(gh), 'estilo do pódio');
// a ordenação de verdade: roda rankingEquipe com dados de mentira e confere a ordem da tabela
const corpo = gj.slice(gj.indexOf('const RK_CRIT'), gj.indexOf('A.rkCrit'));
const fake = { S: { filtro: {} }, G: () => ({ avaliacoes: [{ data: '2026-12-02', profissional: 'b', nota: 5 }, { data: '2026-12-02', profissional: 'a', nota: 3 }] }),
  r2: v => Math.round(v * 100) / 100, reais: v => 'R$' + v, esc: v => String(v).replace(/</g, '&lt;'), dC: v => v, ic: () => '', fotoProf: p => `<i>${p.id}</i>` };
const rk = new Function(...Object.keys(fake), corpo + '; return rankingEquipe;')(...Object.values(fake));
const profs = [{ id: 'a', nome: 'Ana' }, { id: 'b', nome: 'Bia <b>' }, { id: 'c', nome: 'Caio' }];
const rr = { porProf: [{ id: 'a', qtd: 10, valor: 300, com: 150 }, { id: 'b', qtd: 4, valor: 500, com: 250 }, { id: 'c', qtd: 12, valor: 100, com: 50 }] };
const ordem = h => [...h.split('<tbody>')[1].matchAll(/<i>(\w)<\/i>/g)].map(m => m[1]).join('');
ok(ordem(rk(profs, rr, '2026-12-01', '2026-12-09')) === 'bac', 'faturamento: Bia, Ana, Caio');
fake.S.filtro.rkC = 'qtd'; ok(ordem(rk(profs, rr, '2026-12-01', '2026-12-09')) === 'cab', 'atendimentos: Caio, Ana, Bia');
fake.S.filtro.rkC = 'nota'; ok(ordem(rk(profs, rr, '2026-12-01', '2026-12-09')) === 'bac', 'avaliação: Bia (5), Ana (3), Caio (sem nota)');
fake.S.filtro.rkC = 'x"><script>'; ok(ordem(rk(profs, rr, '2026-12-01', '2026-12-09')) === 'bac', 'critério desconhecido volta para faturamento');
ok(!rk(profs, rr, '2026-12-01', '2026-12-09').includes('Bia <b>'), 'nome do barbeiro escapado');

// 2. cartão da comissão
ok(g2.includes('liq >= 0 ? "fica para a barbearia" : "prejuízo para a barbearia"') && g2.includes('liq >= 0 ? "bom" : "ruim"'), 'depois da comissão: prejuízo em vermelho');

// 3. capa: vídeo numa moldura horizontal no computador, com fundo desfocado do próprio vídeo
ok(idx.includes('<div class="capa-midia" id="capaMidia"><canvas class="capa-fundo" id="capaFundo"'), 'moldura com fundo desfocado');
ok(/\.capa-midia\{inset:auto;[^}]*aspect-ratio:16\/10/.test(idx), 'moldura horizontal 16:10 no computador');
ok(/\.capa-midia\{[^}]*top:50%;transform:translateY\(-40%\)/.test(idx), 'moldura centralizada, abaixo do menu');
ok(/\.capa \.foto\{object-fit:contain;filter:none\}/.test(idx), 'vídeo inteiro, sem corte, dentro da moldura');

// 4. vídeo de como chegar (no lugar da foto da fachada)
ok(/<video id="rotaVideo" src="assets\/videos\/como-chegar\.mp4" poster="assets\/videos\/como-chegar\.jpg" playsinline preload="none"/.test(idx) && idx.includes('id="rotaPlay"'), 'vídeo de como chegar sem baixar antes do clique, com botão de play no centro');
ok(!idx.includes('id="mapa"') && !idx.includes('carregaMapa'), 'mapa saiu do Como chegar');
ok(/referencia: "Perto da academia Bluefit da Cidade Nova"/.test(ler('assets/dados.js')) && ler('assets/gestao-dados.js').includes('/suma[uú]ma/i.test(g.negocio.referencia'), 'referência: Bluefit da Cidade Nova (também nos dados salvos)');
ok(idx.includes('function somDaCapa(v)') && idx.includes('capaVis * capaVis') && idx.includes('document.addEventListener("outroVideo"'), 'capa com som, volume some ao rolar e se cala quando o vídeo de rota toca');
ok(/main > section:not\(#inicio\)::after\{/.test(idx) && idx.includes('section h2.revela.on{') && idx.includes('id="luz"') && idx.includes('.serv,.barb,.plano,.promo,.av.cartao,.rota-video'), 'efeitos no resto do site (brilhos, títulos, luz, cartões)');
ok(fs.existsSync(path.join(raiz, 'assets/videos/como-chegar.mp4')) && fs.existsSync(path.join(raiz, 'assets/videos/como-chegar.jpg')), 'arquivos do vídeo de como chegar');
ok(!idx.includes('fachada.jpg') && !fs.existsSync(path.join(raiz, 'assets/fotos/fachada.jpg')), 'foto da fachada saiu');
const posChegar = idx.indexOf('<section id="chegar">'), posRota = idx.indexOf('class="rota-video'), posFaq = idx.indexOf('<!-- FAQ -->');
ok(posChegar < posRota && posRota < posFaq, 'vídeo dentro da seção Como chegar');

// 5. movimento, respeitando quem pede menos movimento
ok(idx.includes('const MOVE = !matchMedia("(prefers-reduced-motion: reduce)").matches;') && /@media\(prefers-reduced-motion:no-preference\)\{/.test(idx), 'animações só sem "menos movimento"');
ok(['id="brilhos"', 'id="progresso"', 'class="flutua f1"', '@keyframes brilho', '@keyframes flutua', '.btn-ouro::after', '(hover:hover) and (pointer:fine)'].every(t => idx.includes(t)), 'brilhos, barra de progresso, objetos flutuando, título brilhando, botão com reflexo e cartões 3D');
ok(idx.includes('if (!vis || document.hidden) { rodando = false; return; }') && idx.includes('if (!vis || document.hidden || v.paused) { rodando = false; return; }'), 'brilhos e fundo do vídeo param fora da tela (laço termina)');
ok(gj.includes('${esc(iniciais(p ? p.nome : "?"))}'), 'iniciais do barbeiro escapadas');

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
