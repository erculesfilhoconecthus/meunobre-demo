// Teste da camada de dados dos ajustes de 09/12 (comissões, Clube Nobre, logins, relatório, grade de 30 min).
// Uso: node teste-v4.js   (carrega dados.js + gestao-dados.js num navegador falso)
const fs = require('fs'), vm = require('vm'), path = require('path');
const raiz = fs.existsSync(path.join(__dirname, '..', 'demo')) ? path.join(__dirname, '..', 'demo') : path.join(__dirname, '..'); // pasta do projeto ou repositório
const dir = path.join(raiz, 'assets') + path.sep;
const store = {};
const ctx = { console, Date, Math, JSON, Object, Array, Set, String, Number, Promise,
  localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => store[k] = String(v), removeItem: k => delete store[k] },
  location: { href: 'http://x/demo/gestao.html', protocol: 'http:' }, addEventListener() {} };
ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(dir + 'dados.js', 'utf8') + '\n' + fs.readFileSync(dir + 'gestao-dados.js', 'utf8') +
  '\n;globalThis.__ = { Gestao, Api, CONFIG, SERV_POR_ID, hojeISO, somaDias, comissaoComanda, comissoesPorProf, ESTILOS, VIDEOS };', ctx);
const { Gestao, Api, CONFIG, SERV_POR_ID, hojeISO, somaDias } = ctx.__;
let falhas = 0; const ok = (cond, txt, extra = '') => { console.log((cond ? 'ok   ' : 'FALHA') + ' ' + txt + (extra ? ' → ' + extra : '')); if (!cond) falhas++; };
const g = Gestao.dados(), h = hojeISO();

// equipe, grade e durações
ok(g.profissionais.find(p => p.id === 'b0').comissao === 50 && g.profissionais.find(p => p.id === 'b0').papel === 'Barbeiro', 'Jinor como barbeiro, 50% (09/12)');
ok(CONFIG.barbeiros.map(b => b.nome).join(',') === 'Jinor Colmenares,Eliezer Simanca,Vinicius Castro', 'barbeiros no site', CONFIG.barbeiros.map(b => b.nome).join(','));
ok(g.profissionais.find(p => p.id === 'b1').comissao === 60 && g.profissionais.find(p => p.id === 'b2').comissao === 50, 'comissão Eliezer 60% / Vinicius 50%');
ok(CONFIG.passo === 30 && CONFIG.tolerancia === 0, 'grade 30 min e sem tolerância (09/12)', `${CONFIG.passo}/${CONFIG.tolerancia}`);
ok(['corte-degrade', 'pezinho', 'sobrancelha', 'hidratacao', 'barboterapia'].every(id => SERV_POR_ID[id].dur === 30), 'serviços com 30 min (09/12)');
ok(['c-militar-sobr', 'c-social-sobr', 'c-degrade-sobr', 'c-social-hidra', 'c-tesoura-hidra'].every(id => SERV_POR_ID[id].dur === 40), 'combos corte + sobrancelha/hidratação com 40 min');
ok(['platinado', 'luzes', 'selagem', 'alinhamento', 'botox', 'pigmentacao'].every(id => SERV_POR_ID[id].whats) && !SERV_POR_ID['corte-degrade'].whats, 'química é combinada no WhatsApp');
const amanha = somaDias(h, 1), livres = Api.livres(amanha, 'b1', 30);
ok(livres.length > 0 && livres.every(l => l.inicio % 30 === 0), 'horários livres de 30 em 30', livres.slice(0, 5).map(l => l.inicio / 60).join(' '));
ok(Api.todos().filter(a => a.origem === 'exemplo').every(a => a.inicio % 30 === 0), 'exemplos da agenda alinhados à grade');
ok(ctx.__.ESTILOS.length === 15 && ctx.__.ESTILOS.every(e => fs.existsSync(dir + 'estilos/' + e.arq) && SERV_POR_ID[e.serv]), '15 estilos com foto e serviço');
ok(ctx.__.VIDEOS.every(v => fs.existsSync(dir + 'estilos/' + v.arq) && fs.existsSync(dir + 'estilos/' + v.capa)), 'vídeos e capas existem');

// taxas fixas
const f = id => g.config.formas.find(x => x.id === id);
ok(f('debito').taxa === 1.22 && f('credito').taxa === 3.02 && f('credito12').taxa === 11.73, 'taxas 1,22 / 3,02 / 11,73');

// pacotes (09/12): militar, social, degradê e tesoura, 4 pelo preço de 3, desligados até janeiro
const pks = g.pacotes.filter(p => p.tipo === 'pacote');
ok(pks.map(p => p.servicos).sort().join() === 'corte-degrade,corte-militar,corte-social,corte-tesoura', 'quatro pacotes: militar, social, degradê e tesoura');
ok(pks.every(p => p.qtd === 4 && p.preco === SERV_POR_ID[p.servicos].preco * 3), '4 cortes pelo preço de 3', pks.map(p => p.nome + ' ' + p.preco).join(' | '));
ok(pks.find(p => p.servicos === 'corte-degrade').preco === 120, 'degradê: R$ 160 vira R$ 120 (exemplo do dono)');
ok(pks.every(p => !p.ativo && !p.site), 'pacotes desligados e fora do site até janeiro');
const pk = pks.find(p => p.servicos === 'corte-social');
ok(g.pacotes.filter(p => p.tipo === 'assinatura').every(p => !p.ativo && !p.site), 'assinaturas desativadas e fora do site');
const vend = Gestao.pacotesVendidos('todos');
ok(vend.length === 0, 'demonstração sem vendas de pacote (começam em janeiro)', vend.length);

// comissão: serviço, desconto, uso do pacote e venda
const cc = ctx.__.comissaoComanda;
const t1 = cc(g, { profissional: 'b1', desconto: 0, itens: [{ tipo: 's', nome: 'x', qtd: 1, preco: 40 }] });
ok(t1.total === 24, 'Eliezer: corte de R$ 40 rende R$ 24 (60%)', t1.total);
const t2 = cc(g, { profissional: 'b2', desconto: 10, itens: [{ tipo: 's', nome: 'x', qtd: 1, preco: 40 }, { tipo: 'p', nome: 'pomada', qtd: 1, preco: 45 }] });
ok(Math.abs(t2.serv - 17.65) < 0.02 && Math.abs(t2.venda - 3.97) < 0.02, 'Vinicius: desconto rateado + 10% na venda', `${t2.serv} + ${t2.venda}`);
const t3 = cc(g, { profissional: 'b1', desconto: 0, itens: [{ tipo: 'pac', nome: 'Corte Social (pacote)', qtd: 1, preco: 0, valorRef: 30 }] });
ok(t3.total === 18, 'uso do Clube Nobre: 60% de R$ 30', t3.total);
const t4 = cc(g, { profissional: 'b2', desconto: 0, itens: [{ tipo: 'venda-pac', nome: 'Clube Nobre', qtd: 1, preco: 120 }] });
ok(t4.venda === 12, 'venda do pacote: 10% de R$ 120', t4.venda);

// fluxo: vende pacote, usa uma vez, saldo e histórico
const cli = g.clientes[40], antes = g.pacotesVendidos.length;
const cv = Gestao.novaComanda({ clienteId: cli.id, clienteNome: cli.nome, profissional: 'b2' });
cv.itens.push({ tipo: 'venda-pac', id: pk.id, nome: pk.nome, qtd: 1, preco: 120, custo: 0 }); cv.pagamentos = [{ forma: 'debito', valor: 120 }]; Gestao.fecharComanda(cv);
const pv = g.pacotesVendidos[g.pacotesVendidos.length - 1];
ok(g.pacotesVendidos.length === antes + 1 && pv.saldo === 4 && pv.vendedor === 'b2', 'venda cria pacote com saldo 4 e vendedor');
ok(g.receber.at(-1).taxa === 1.46, 'débito desconta 1,22% (R$ 1,46)', g.receber.at(-1).taxa);
const cu = Gestao.novaComanda({ clienteId: cli.id, clienteNome: cli.nome, profissional: 'b1' });
cu.itens.push({ tipo: 'pac', id: 'corte-social', nome: 'Corte Social (pacote)', qtd: 1, preco: 0, custo: 0, ref: pv.id, valorRef: 30 }); Gestao.fecharComanda(cu);
ok(pv.saldo === 3 && pv.usos.length === 1 && pv.usos[0].prof === 'b1', 'uso baixa o saldo e registra quem atendeu', JSON.stringify(pv.usos[0]));

// relatório e previsto
const r = Gestao.relatorio({ de: h.slice(0, 8) + '01', ate: h, prof: 'b1' });
ok(r.qtd > 0 && r.linhas.every(l => l.prof === 'b1'), 'relatório do mês só do Eliezer', `${r.qtd} atend., comissão ${r.com}`);
const rH = Gestao.relatorio({ de: somaDias(h, -30), ate: h, hIni: 600, hFim: 720 });
ok(rH.linhas.every(l => l.hora >= 600 && l.hora < 720), 'filtro por horário 10h–12h', rH.qtd);
const rC = Gestao.relatorio({ de: somaDias(h, -90), ate: h, cliente: cli.nome.split(' ')[0] });
ok(rC.linhas.length && rC.linhas.every(l => l.cliente.includes(cli.nome.split(' ')[0])), 'filtro por cliente', rC.qtd);
ok(r.porServ.length > 0 && Math.abs(r.porServ.reduce((t, s) => t + s.com, 0) - r.comServ) < 0.05, 'soma por corte = comissão de serviços');
const pd = Gestao.previstoDia('b1');
ok(pd.qtd >= 0 && pd.com <= pd.valor, 'previsto do dia do Eliezer', JSON.stringify(pd));
const lista = ctx.__.comissoesPorProf(g, h.slice(0, 8) + '01', h);
ok(lista.length === 3 && lista.every(x => Math.abs(x.comissao - x.comServ - x.comVenda) < 0.02), 'Comissões = serviços + vendas', lista.map(x => `${x.nome} ${x.comServ}+${x.comVenda}`).join(' | '));

// logins
ok(Gestao.login('eliezer', '1111') && Gestao.login('eliezer', '1111').prof === 'b1', 'login do Eliezer');
ok(!Gestao.login('eliezer', '9999'), 'senha errada recusada');
const novo = { id: 'uT', perfil: 'Barbeiro' };
ok(Gestao.definirAcesso(novo, { nome: 'Teste', login: 'eliezer', senha: '1234', perfil: 'Barbeiro', prof: 'b2' }) === 'Esse usuário já existe. Escolha outro.', 'não deixa repetir usuário');
ok(Gestao.definirAcesso(novo, { nome: 'Teste', login: 'teste.b', senha: '12', perfil: 'Barbeiro', prof: 'b2' }) !== null, 'senha curta recusada');
ok(Gestao.definirAcesso(Gestao.usuarioDoProf('b2'), { ...Gestao.usuarioDoProf('b2'), senha: 'nova123' }) === null && Gestao.login('vinicius', 'nova123'), 'dono troca a senha do Vinicius');
ok(Gestao.trocarSenha(Gestao.usuarioDoProf('b2').id, 'nova123', 'minha99') === null && Gestao.login('vinicius', 'minha99'), 'barbeiro troca a própria senha');
ok(g.usuarios.find(u => u.login === 'dono').permissoes.includes('equipe'), 'dono tem acesso a Equipe e senhas');
console.log('tamanho da gestão no navegador:', Math.round(store['meunobre.gestao.v1'].length / 1024), 'KB');
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTudo certo.'); process.exit(falhas ? 1 : 0);
