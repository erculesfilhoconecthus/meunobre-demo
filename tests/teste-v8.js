// Teste dos ajustes de 09/12 (noite): foto do Vinicius, foto da equipe, painel de lucro da tela inicial,
// dúvidas rápidas com o sinal de 50%, vídeos centralizados e botão de instalar no painel e na gestão.
// Uso: node teste-v8.js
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
    '\n;globalThis.__ = { Gestao, CONFIG, hojeISO, somaDias, parseISO, dataISO, DIAS, MESES };', ctx);
  return ctx.__;
};

// 1. Vinicius com foto e sobrenome (dados novos)
const st = {}, { Gestao, CONFIG } = carrega(st), g = Gestao.dados();
const b2 = g.profissionais.find(p => p.id === 'b2');
ok(b2.nome === 'Vinicius Castro' && b2.foto === 'assets/equipe/vinicius.jpg', 'Vinicius Castro com foto na gestão');
ok(fs.existsSync(dir + 'equipe/vinicius.jpg'), 'arquivo da foto do Vinicius existe');
ok(CONFIG.barbeiros.find(b => b.id === 'b2').foto === 'assets/equipe/vinicius.jpg', 'site mostra a foto do Vinicius no agendamento');
ok(g.ajustes && g.ajustes.vinicius === 1, 'ajuste marcado para não repetir');

// 1b. quem já tinha os dados salvos (versão 8 sem foto) recebe a foto sem perder nada
const velho = JSON.parse(st['meunobre.gestao.v1']);
const p = velho.profissionais.find(x => x.id === 'b2'); p.foto = ''; p.nome = 'Vinicius'; delete velho.ajustes;
velho.usuarios.find(u => u.prof === 'b2').nome = 'Vinicius';
velho.clientes[0].nome = 'Cliente que já existia';
const st2 = { 'meunobre.gestao.v1': JSON.stringify(velho) }, x2 = carrega(st2), g2 = x2.Gestao.dados();
ok(g2.profissionais.find(x => x.id === 'b2').foto === 'assets/equipe/vinicius.jpg' && g2.profissionais.find(x => x.id === 'b2').nome === 'Vinicius Castro', 'dados antigos ganham a foto e o sobrenome');
ok(g2.usuarios.find(u => u.prof === 'b2').nome === 'Vinicius Castro', 'login do Vinicius com o nome novo');
ok(g2.clientes[0].nome === 'Cliente que já existia', 'o resto dos dados não foi recriado');
// foto escolhida pelo dono na gestão não é trocada
const v3 = JSON.parse(JSON.stringify(velho)); v3.profissionais.find(x => x.id === 'b2').foto = 'data:image/jpeg;base64,AAA';
const g3 = carrega({ 'meunobre.gestao.v1': JSON.stringify(v3) }).Gestao.dados();
ok(g3.profissionais.find(x => x.id === 'b2').foto === 'data:image/jpeg;base64,AAA', 'foto que o dono já trocou é mantida');

// 2. foto da equipe na seção "A barbearia" com legenda
const idx = ler('index.html');
ok(idx.includes('src="assets/fotos/equipe-casa.jpg"') && /<figcaption>Eliezer, Jinor e Vinicius/.test(idx), 'foto dos 3 juntos com legenda');
ok(!idx.includes('jinor-casa'), 'foto do Jinor sozinho saiu do site');

// 3. vídeos centralizados
ok(/\.videos\{display:grid;grid-template-columns:repeat\(auto-fit,minmax\(150px,166px\)\);justify-content:center/.test(idx), "vídeos centralizados");

// 4. dúvidas rápidas acompanham o sinal
ok(idx.includes('id="faqPagar"') && idx.includes('id="faqAtraso"'), 'dúvidas com ids para atualizar');
const fg = idx.slice(idx.indexOf('function renderGarantia'), idx.indexOf('// remarcação pelo cliente'));
ok(/faqPagar"\)\.textContent = sinal/.test(fg) && /sinal de \$\{s\.tipo === "%"/.test(fg), 'pagar para agendar: explica o sinal quando ligado');
ok(/o sinal não se perde/.test(fg) && /o sinal fica com a barbearia/.test(fg), 'cancelar/faltar: regra do sinal');
ok(Gestao.sinalAtivo() && Gestao.regras().sinal.valor === 50 && Gestao.regras().sinal.tipo === '%', 'sinal de 50% ligado nos dados');

// 5. painel de lucro da tela inicial
const gj = ler('assets/gestao.js');
const trecho = gj.slice(gj.indexOf('const LUC_PER'), gj.indexOf('// ao girar o celular'));
const X = carrega({});
const S = { filtro: {} }, sandbox = new Function('S', 'hojeISO', 'somaDias', 'parseISO', 'dataISO', 'DIAS', 'MESES', 'mesNome', 'dBR', 'localStorage', 'esc', 'reais', 'r2', 'document', 'innerWidth',
  trecho + '; return { LUC_PER, lucroGrupos, lucroPeriodoIni, lucroGrafico, rCurto };');
const mesNome = m => m, dBR = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const L = sandbox(S, X.hojeISO, X.somaDias, X.parseISO, X.dataISO, X.DIAS, X.MESES, mesNome, dBR, { getItem: () => null, setItem() {} }, v => String(v), v => 'R$ ' + v.toFixed(2), v => Math.round(v * 100) / 100, { querySelector: () => ({ clientWidth: 900 }), body: {} }, 900);
ok(L.LUC_PER.length === 13 && L.LUC_PER[0][0] === 's' && L.LUC_PER[12][1] === 'Últimos 12 meses', 'filtro: semana e de 1 a 12 meses');
ok(L.lucroPeriodoIni() === '1', 'padrão: este mês');
const hoje = X.hojeISO();
const sem = L.lucroGrupos('s');
ok(sem.length === 7 && sem[6].ate === hoje && sem[0].de === X.somaDias(hoje, -6), 'semana: 7 barras, uma por dia');
const m1 = L.lucroGrupos('1');
ok(m1[0].de === hoje.slice(0, 8) + '01' && m1[m1.length - 1].ate === hoje && m1.every((g, i) => i === 0 || g.de === X.somaDias(m1[i - 1].ate, 1)), 'este mês: semanas seguidas, sem buraco, até hoje');
for (const n of [2, 3, 6, 12]) {
  const gs = L.lucroGrupos(String(n));
  ok(gs.length === n && gs[n - 1].ate === hoje && gs[0].de.endsWith('-01') && gs.every((g, i) => i === 0 || g.de === X.somaDias(gs[i - 1].ate, 1)), `${n} meses: ${n} barras mensais contínuas até hoje`);
}
// a soma das barras bate com o total do período (o cálculo é por data)
const gs6 = L.lucroGrupos('6'), tot = X.Gestao.resultadoPeriodo(gs6[0].de, hoje), soma = gs6.reduce((t, g) => t + X.Gestao.resultadoPeriodo(g.de, g.ate).lucro, 0);
ok(Math.abs(tot.lucro - soma) < 0.05, 'soma das barras = lucro do período', `${tot.lucro} x ${soma.toFixed(2)}`);
const svg = L.lucroGrafico([{ n: 'a', t: 'A', fat: 1000, luc: 300 }, { n: 'b', t: 'B', fat: 500, luc: -120 }].map(g => g));
ok(svg.includes('<svg') && (svg.match(/class="lg-g"/g) || []).length === 2, 'gráfico com um grupo por período');
ok(/R\$ 1 mil|R\$ 1,0 mil/.test(svg) && svg.includes('−R$'), 'eixo em reais, com valor negativo quando há prejuízo');
ok(L.rCurto(12500) === 'R$ 13 mil' && L.rCurto(1500) === 'R$ 1,5 mil' && L.rCurto(-80) === '−R$ 80', 'rótulos curtos do eixo');
ok(gj.includes('return `${lm ? lucroPainel() : ""}') && gj.includes('data-a="lucDet"') && /A\.lucDet = d => \{ Object\.assign\(S\.filtro, \{ lucP: "datas"/.test(gj), 'painel na tela inicial com Detalhes que abre a tela Lucro no mesmo período');
ok(!gj.includes('luc-mini'), 'resumo antigo saiu');

// 6. instalar como app no painel do barbeiro e na gestão
const ia = ler('assets/instalar-app.js'), pn = ler('painel.html'), ge = ler('gestao.html');
ok(pn.includes('src="assets/instalar-app.js"') && ge.includes('src="assets/instalar-app.js"'), 'painel e gestão carregam o botão de instalar');
ok(!pn.includes('Adicionar à tela inicial</i>. Depois'), 'instrução antiga do painel saiu');
ok(ge.includes('data-instalar-app') && !ge.includes('Instalar este site como aplicativo</i>'), 'login da gestão com botão em vez do texto');
ok(['beforeinstallprompt', 'display-mode: standalone', 'ia-x', '30 * 864e5', 'Escape', 'Agora não', 'Adicionar à Tela de Início'].every(t => ia.includes(t)), 'pop-up: instala, some se já instalado, fecha (✕, Esc, Agora não) e volta só em 30 dias');
ok(JSON.parse(ler('manifest.json')).start_url === 'painel.html' && JSON.parse(ler('manifest-gestao.json')).start_url === 'gestao.html', 'cada app abre na sua tela');

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
