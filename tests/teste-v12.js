// Teste dos ajustes de 11/12: pergunta Sim/Não + detalhe (alergia), troca única da pergunta antiga e layout do celular.
// Uso: node teste-v12.js   (carrega dados.js + gestao-dados.js num navegador falso; confere o site e a gestão pelo texto)
const fs = require('fs'), vm = require('vm'), path = require('path');
const raiz = fs.existsSync(path.join(__dirname, '..', 'demo')) ? path.join(__dirname, '..', 'demo') : path.join(__dirname, '..');
const dir = path.join(raiz, 'assets') + path.sep;
const store = {};
const ctx = { console, Date, Math, JSON, Object, Array, Set, String, Number, Promise,
  localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => store[k] = String(v), removeItem: k => delete store[k] },
  location: { href: 'http://x/demo/gestao.html', protocol: 'http:' }, addEventListener() {} };
ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(dir + 'dados.js', 'utf8') + '\n' + fs.readFileSync(dir + 'gestao-dados.js', 'utf8') + '\n;globalThis.__ = { Gestao };', ctx);
const { Gestao } = ctx.__;
let falhas = 0; const ok = (c, t, x = '') => { console.log((c ? 'ok   ' : 'FALHA') + ' ' + t + (x ? ' -> ' + x : '')); if (!c) falhas++; };
const ler = f => fs.readFileSync(path.join(raiz, f), 'utf8');
const idx = ler('index.html'), g3 = ler('assets/gestao-3.js');

// 1. semente: alergia já nasce como Sim/Não + detalhe
const cx2 = () => Gestao.regras().campos.find(c => c.id === 'cx2');
ok(cx2().tipo === 'simdetalhe' && /alergi/i.test(cx2().rotulo) && !cx2().obrigatorio, 'alergia: Sim/Não + detalhe, opcional');

// 2. regra da resposta
const R = (c, v, d) => Gestao.respostaExtra(c, v, d), opc = { tipo: 'simdetalhe', obrigatorio: false }, obr = { tipo: 'simdetalhe', obrigatorio: true };
ok(R(opc, 'Não', 'qualquer').ok && R(opc, 'Não', 'qualquer').valor === 'Não', 'Não: segue e ignora o detalhe');
ok(!R(opc, 'Sim', '   ').ok && R(opc, 'Sim', '').falta === 'detalhe', 'Sim sem detalhe: não segue (falta o detalhe)');
ok(R(opc, 'Sim', '  camarão   e\n pomada ').valor === 'Sim: camarão e pomada', 'Sim: detalhe limpo e padronizado', R(opc, 'Sim', '  camarão   e\n pomada ').valor);
ok(R(opc, 'Sim', 'x'.repeat(200)).valor.length === 'Sim: '.length + 60, 'detalhe cortado em 60 letras');
ok(R(opc, '', '').ok && R(opc, '', '').valor === '', 'opcional sem resposta: segue em branco');
ok(!R(obr, '', '').ok && R(obr, '', '').falta === 'resposta', 'obrigatória sem resposta: não segue');
ok(R(opc, 'Talvez', 'x').valor === '' , 'valor fora de Sim/Não é descartado');
ok(R({ tipo: 'texto' }, ' livre ', '').valor === 'livre' && R({ tipo: 'simnao', obrigatorio: true }, 'Sim', '').valor === 'Sim', 'outros tipos continuam como antes');

// 3. quem já tinha a pergunta como texto recebe a troca uma vez só
const GK = Object.keys(store).find(k => store[k].includes('"campos"'));
const g = JSON.parse(store[GK]); g.config.regras.campos.find(c => c.id === 'cx2').tipo = 'texto'; delete g.ajustes.alergia1112;
g.config.regras.campos.push({ id: 'cx9', rotulo: 'Como conheceu?', tipo: 'texto', opcoes: '', obrigatorio: false, ativo: true });
store[GK] = JSON.stringify(g); Gestao.recarregar();
ok(cx2().tipo === 'simdetalhe' && cx2().detalhe && Gestao.dados().ajustes.alergia1112 === 1, 'pergunta antiga (texto) vira Sim/Não + detalhe e marca o ajuste');
ok(Gestao.regras().campos.find(c => c.id === 'cx9').tipo === 'texto', 'outras perguntas de texto não mudam');
const g2 = JSON.parse(store[GK]); g2.config.regras.campos.find(c => c.id === 'cx2').tipo = 'texto'; store[GK] = JSON.stringify(g2); Gestao.recarregar();
ok(cx2().tipo === 'texto', 'o ajuste não roda de novo (o dono pode voltar para texto)');

// 4. site usa a mesma regra, mostra dica e avisa o motivo
ok(idx.includes('Gestao.respostaExtra(c, el ? el.value : "", det ? det.value : "")'), 'site usa Gestao.respostaExtra');
ok(idx.includes('Se marcar Sim, conte qual em poucas palavras.') && idx.includes('Preencha para confirmar o horário.'), 'dica do Sim e aviso do detalhe vazio');
ok(idx.includes('return aviso(ex.falta ||'), 'ao confirmar, diz o que falta');
ok(idx.includes('<p class="falta-msg" id="faltaMsg" hidden></p>') && idx.includes('fm.textContent = base && !ex.ok ? ex.falta : ""'), 'botão travado por uma pergunta: o motivo aparece perto do botão');
ok(idx.includes(': c.tipo === "simdetalhe" ? "" : " (opcional)"'), 'Sim/Não + detalhe sem "(opcional)" (o detalhe é obrigatório com Sim)');
ok(idx.includes('/alergi/i.test(c.rotulo || "") ? "Ex.: camarão, pomada com álcool" : "Em poucas palavras"'), 'exemplo do campo genérico fora da alergia');
const rx = idx.split('function renderExtras')[1].split('function lerExtras')[0];
ok(!/\$\{c\.(detalhe|exemplo|rotulo)/.test(rx) && rx.includes('esc2(c.detalhe') && rx.includes('esc2(ph)'), 'textos do dono escapados no site');

// 5. gestão edita o texto do detalhe e o exemplo
ok(g3.includes('["simdetalhe", "Sim ou não + detalhe se Sim"]'), 'tipo novo na lista da gestão');
ok(g3.includes('{ k: "detalhe", l: "Pergunta do detalhe (quando Sim)"') && g3.includes('{ k: "exemplo", l: "Exemplo dentro do campo (opcional)"'), 'formulário edita a pergunta do detalhe e o exemplo');

// 6. layout do celular
ok(idx.includes('.passos{display:grid;grid-template-columns:minmax(0,1fr);') && /\.passo\{[^}]*min-width:0/.test(idx), 'agendamento não alarga a tela no celular');
ok(/@media\(max-width:560px\)\{[^\n]*\.casa h2,\.casa p\{text-align:center\}[^\n]*\.barbs\{grid-template-columns:1fr\}/.test(idx), '"A barbearia" centralizada e barbeiros um abaixo do outro');

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTudo certo.'); process.exit(falhas ? 1 : 0);
