// Teste dos ajustes de 09/12 (tarde): "Quem vai receber" do Pix, Jinor como funcionário, tela Lucro, pacotes e tempos.
// Uso: node teste-v6.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const raiz = fs.existsSync(path.join(__dirname, '..', 'demo')) ? path.join(__dirname, '..', 'demo') : path.join(__dirname, '..'); // pasta do projeto ou repositório
const dir = path.join(raiz, 'assets') + path.sep;
const store = {};
const ctx = { console, Date, Math, JSON, Object, Array, Set, String, Number, Promise, URLSearchParams,
  localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => store[k] = String(v), removeItem: k => delete store[k] },
  location: { href: 'http://x/demo/gestao.html', protocol: 'http:' }, addEventListener() {} };
ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(['dados.js', 'vendor/qrcode.js', 'gestao-dados.js'].map(f => fs.readFileSync(dir + f, 'utf8')).join('\n;\n') +
  '\n;globalThis.__ = { Gestao, CONFIG, hojeISO, somaDias, quemRecebe, comissoesPorProf, hashSenha, SERV_POR_ID };', ctx);
const { Gestao, CONFIG, hojeISO, somaDias, quemRecebe, hashSenha } = ctx.__;
let falhas = 0; const ok = (cond, txt, extra = '') => { console.log((cond ? 'ok   ' : 'FALHA') + ' ' + txt + (extra ? ' -> ' + extra : '')); if (!cond) falhas++; };
const g = Gestao.dados(), h = hojeISO();
const perto = (a, b) => Math.abs(a - b) < 0.05;

// versão nova dos dados (recria a demo nos navegadores)
ok(g.versao === 8, 'dados da gestão na versão 8');

// 1. Pix: "Quem vai receber" igual ao comprovante do banco
const s = Gestao.regras().sinal, q = Object.fromEntries(quemRecebe(s));
ok(q['Nome'] === '54.836.881 Jinor Joll Colmenares Suarez', 'nome do titular', q['Nome']);
ok(q['CPF/CNPJ'] === '54.836.881/0001-04', 'CPF/CNPJ do titular');
ok(q['Instituição'] === 'Bco C6 S.A.', 'instituição C6');
ok(q['Chave de CNPJ'] === '54.836.881/0001-04', 'rótulo "Chave de CNPJ"');
ok(Object.keys(Object.fromEntries(quemRecebe({ tipoChave: 'doc', chave: '123.456.789-09', nome: 'X' })))[2] === 'Chave de CPF', 'CPF vira "Chave de CPF"');
ok(quemRecebe({ tipoChave: 'email', chave: 'a@b.com', nome: 'Loja' }).map(x => x[0]).join(',') === 'Nome,Chave de e-mail', 'sem titular usa o nome do QR e pula campos vazios');
ok(quemRecebe(null).length === 0, 'sem sinal não quebra');
ok(Gestao.sinalAtivo() && Gestao.pix(25, 'T1').includes('54836881000104'), 'QR continua com a chave CNPJ');

// 2. Jinor funcionário: 50% e login próprio no app do barbeiro
const j = g.profissionais.find(p => p.id === 'b0');
ok(j.papel === 'Barbeiro' && j.comissao === 50, 'Jinor barbeiro com 50%');
const uj = g.usuarios.find(u => u.login === 'jinor');
ok(uj && uj.prof === 'b0' && uj.perfil === 'Barbeiro' && uj.senhaH === hashSenha('3333') && !uj.senha, 'login jinor (senha guardada só como resumo)');
ok(!g.pagar.some(p => p.categoria === 'Retirada do dono'), 'sem retirada do dono na semente');

// 3. Lucro: faturamento − comissões − despesas − produtos = lucro
const de = somaDias(h, -40), r = Gestao.resultadoPeriodo(de, h);
const fat = r.bruta - r.desc, desp = r.totDesp + r.taxas;
ok(r.atend > 0 && fat > 0, 'tem atendimentos no período', r.atend + ' atend.');
ok(perto(r.lucro, fat - r.com - desp - r.cmv), 'lucro = faturamento − comissões − despesas − produtos', `${r.lucro.toFixed(2)}`);
ok(perto(r.com, r.comServ + r.comVenda), 'comissão = serviços + vendas');
ok(r.porProf.find(x => x.id === 'b0').comissao > 0, 'Jinor recebe comissão no relatório');
ok(!('Produtos para revenda' in r.desp), 'compra de mercadoria não entra como despesa (só o custo do vendido)');
ok(perto(r.produtos.sobra, r.produtos.vendido - r.produtos.comissao - r.produtos.capital) && r.produtos.capital === r.cmv, 'produtos: vendido − comissão − capital = sobra');
const mes = h.slice(0, 7), rm = Gestao.resultado(mes), rp = Gestao.resultadoPeriodo(mes + '-01', mes + '-31');
ok(rm.lucro === rp.lucro && rm.bruta === rp.bruta, 'Resultado do mês usa o mesmo cálculo');
ok(Gestao.resultadoPeriodo('2001-01-01', '2001-01-31').lucro === 0, 'período sem nada dá zero');

// 4. Pacotes desligados até janeiro, 4 pelo preço de 3
const pk = g.pacotes.filter(p => p.tipo === 'pacote');
ok(pk.length === 4 && pk.every(p => !p.ativo && !p.site), '4 pacotes desligados');
const deg = pk.find(p => p.servicos === 'corte-degrade');
ok(deg && deg.qtd === 4 && deg.preco === ctx.__.SERV_POR_ID['corte-degrade'].preco * 3, 'degradê: 4 cortes pelo preço de 3', deg && deg.preco);

// 5. Tempos: combos de 40 min, o resto 30
const S = ctx.__.SERV_POR_ID;
ok(S['c-degrade-sobr'].dur === 40, 'combo corte + sobrancelha 40 min');
ok(S['corte-degrade'].dur === 30 && S['corte-social'].dur === 30, 'cortes 30 min');

// 6. arquivos da tela
const idx = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8'), ges = fs.readFileSync(dir + 'gestao.js', 'utf8'), g2 = fs.readFileSync(dir + 'gestao-2.js', 'utf8');
ok(idx.includes('assets/fotos/equipe-casa.jpg') && fs.existsSync(dir + 'fotos/equipe-casa.jpg') && !fs.existsSync(dir + 'fotos/jinor-casa.jpg'), 'foto da equipe (3 juntos) na seção A barbearia');
ok(/id === "qualquer" \? `<img src="assets\/logo.jpg"/.test(idx) && fs.existsSync(dir + 'logo.jpg'), 'logo no lugar da estrela em Sem preferência');
ok(idx.includes('Quem vai receber') && idx.includes('quemRecebe(s)'), 'site mostra Quem vai receber');
ok(ges.includes('TELAS.lucro') && ges.includes('["lucro", "Lucro"'), 'tela Lucro no menu');
ok(g2.includes('A.temposServ') && g2.includes('A.pacChave'), 'tempo de cada serviço e chave dos pacotes');

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTudo certo.'); process.exit(falhas ? 1 : 0);
