// Teste das regras do agendamento online (08/12): sinal Pix, cancelar/remarcar, folgas, bloqueio, perguntas extras, equipe nova.
// Uso: node teste-v5.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const raiz = fs.existsSync(path.join(__dirname, '..', 'demo')) ? path.join(__dirname, '..', 'demo') : path.join(__dirname, '..'); // pasta do projeto ou repositório
const dir = path.join(raiz, 'assets') + path.sep;
const store = {};
const ctx = { console, Date, Math, JSON, Object, Array, Set, String, Number, Promise, URLSearchParams,
  localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => store[k] = String(v), removeItem: k => delete store[k] },
  location: { href: 'http://x/demo/gestao.html', protocol: 'http:' }, addEventListener() {} };
ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(['dados.js', 'vendor/qrcode.js', 'gestao-dados.js'].map(f => fs.readFileSync(dir + f, 'utf8')).join('\n;\n') +
  '\n;globalThis.__ = { Gestao, Api, CONFIG, hojeISO, somaDias, pixCopiaECola, crc16Pix, qrSvg, minutosAgora, normalizarChavePix, fotoSegura, txtPrazo };', ctx);
const { Gestao, Api, CONFIG, hojeISO, somaDias, pixCopiaECola, crc16Pix, qrSvg, normalizarChavePix, fotoSegura } = ctx.__;
let falhas = 0; const ok = (cond, txt, extra = '') => { console.log((cond ? 'ok   ' : 'FALHA') + ' ' + txt + (extra ? ' -> ' + extra : '')); if (!cond) falhas++; };
const g = Gestao.dados(), h = hojeISO(), amanha = somaDias(h, 1), depois = somaDias(h, 2);
const livre = (data, b, dur = 30) => Api.livres(data, b, dur)[0];

// equipe nova
ok(CONFIG.barbeiros.map(b => b.nome).join(',') === 'Jinor Colmenares,Eliezer Simanca,Vinicius Castro', 'equipe Jinor, Eliezer, Vinicius');
ok(CONFIG.barbeiros[0].foto.includes('jinor.jpg') && CONFIG.barbeiros[1].foto.endsWith('eliezer.jpg'), 'fotos do Jinor e do Eliezer');
ok(fs.existsSync(dir + 'equipe/jinor.jpg') && fs.existsSync(dir + 'equipe/eliezer.jpg'), 'arquivos das fotos existem');
ok(g.profissionais.find(p => p.id === 'b0').comissao === 50 && CONFIG.barbeiros.every(b => b.papel === 'Barbeiro'), 'Jinor 50%, todos aparecem como barbeiro');
// Vinicius só de manhã (10:00–12:00)
ok(Api.ocupado(somaDias(h, 5), 'b2', 780, 810) && Api.livres(somaDias(h, 5), 'b2', 30).every(l => l.inicio >= 600 && l.inicio + 30 <= 720), 'Vinicius só pega horário de manhã');
ok(Api.livres(somaDias(h, 5), null, 30).some(l => l.inicio >= 780), 'à tarde os outros continuam atendendo');
ok(Api.todos().filter(a => a.origem === 'exemplo' && a.barbeiro === 'b2').every(a => a.inicio >= 600 && a.fim <= 720), 'exemplos do Vinicius só de manhã');

// 1. Pix
ok(crc16Pix('00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304') === '1D3D', 'CRC do Pix bate com o exemplo do Banco Central');
const px = pixCopiaECola({ chave: 'teste@exemplo.com', nome: 'Barbearia Meu Nobre Ltda', cidade: 'Manaus', valor: 12.5, txid: 'MN123' });
ok(px.includes('0014br.gov.bcb.pix0117teste@exemplo.com') && px.includes('540512.50') && px.includes('5924BARBEARIA MEU NOBRE LTDA') && px.includes('6006MANAUS'), 'código Pix com chave, valor, nome e cidade', px);
ok(crc16Pix(px.slice(0, -4)) === px.slice(-4), 'código Pix termina com o CRC correto');
ok(qrSvg(px).startsWith('<svg'), 'QR Code gerado em SVG');
const r = Gestao.regras();
ok(Gestao.sinalAtivo() && r.sinal.tipo === '%' && Gestao.sinalDe(40) === 20, 'sinal ligado: 50% do serviço (09/12)');
ok(Gestao.pix(20, 'T1').includes('011454836881000104') && Gestao.pix(20, 'T1').includes('540520.00'), 'Pix com a chave CNPJ do dono', Gestao.pix(20, 'T1'));
ok(Gestao.prazoMin(r.cliente, 'ate') === 40 && Gestao.prazoMin(r.sinal, 'devolverAte') === 40, 'cancelar/remarcar e devolver sinal até 40 min antes');
ok(Gestao.prazoMin({ ateH: 2 }, 'ate') === 120 && ctx.__.txtPrazo(40) === '40 min' && ctx.__.txtPrazo(90) === '1h30', 'regra antiga em horas ainda funciona; textos do prazo');
store['meunobre.demo.hora'] = '600';
ok(Gestao.prazoCliente({ data: h, inicio: 640 }).cancelar && !Gestao.prazoCliente({ data: h, inicio: 639 }).cancelar, 'limite exato de 40 min');
ok(Gestao.sinalDevolvivel({ data: h, inicio: 640 }) && !Gestao.sinalDevolvivel({ data: h, inicio: 620 }), 'cancelou com menos de 40 min: perde o sinal');
delete store['meunobre.demo.hora'];
const chaveDono = r.sinal.chave; r.sinal.chave = '';
ok(!Gestao.sinalAtivo(), 'ligado sem chave Pix não cobra');
r.sinal.chave = chaveDono;
Object.assign(r.sinal, { chave: 'teste@exemplo.com', tipoChave: 'email', nome: 'Meu Nobre', tipo: '%', valor: 30 }); Gestao.salvar(); // as páginas releem o armazenamento antes de gravar
ok(Gestao.sinalAtivo() && Gestao.sinalDe(50) === 15, 'sinal de 30% sobre R$ 50 = R$ 15');
let l = livre(amanha, 'b1');
const a1 = Api.criar({ data: amanha, inicio: l.inicio, barbeiro: 'b1', servicos: ['corte-social'], cliente: 'Teste Sinal', fone: '(92) 9 9111-0001', origem: 'site',
  extras: [{ id: 'cx1', rotulo: 'É a sua primeira vez na Meu Nobre?', valor: 'Sim' }] });
ok(a1.sinal && a1.sinal.status === 'pendente' && a1.sinal.valor === 10.5 && a1.sinal.pix.includes('540510.50'), 'agendamento do site nasce com sinal pendente e Pix', JSON.stringify(a1.sinal.valor));
ok(a1.extras.length === 1 && a1.extras[0].valor === 'Sim', 'respostas das perguntas gravadas');
const tel = Api.criar({ data: amanha, inicio: livre(amanha, 'b2').inicio, barbeiro: 'b2', servicos: ['corte-social'], cliente: 'Tel', fone: '(92) 9 9111-0002', origem: 'telefone' });
ok(!tel.sinal, 'agendamento por telefone não cobra sinal');
Gestao.confirmarSinal(a1.id);
ok(Api.ag(a1.id).sinal.status === 'pago', 'recepção confirma o sinal');
// expiração do sinal
l = livre(amanha, 'b0');
const a2 = Api.criar({ data: amanha, inicio: l.inicio, barbeiro: 'b0', servicos: ['corte-social'], cliente: 'Nao Pagou', fone: '(92) 9 9111-0003', origem: 'site' });
const db = JSON.parse(store['meunobre.demo.v3']); db.agendamentos.find(a => a.id === a2.id).sinal.expira = Date.now() - 1000; store['meunobre.demo.v3'] = JSON.stringify(db);
ok(Api.ag(a2.id).status === 'cancelado' && Api.ag(a2.id).sinal.status === 'expirado', 'sinal não pago no prazo libera o horário');
Gestao.regras().sinal.ativo = false; Gestao.salvar();

// 2. cancelar e remarcar pelo cliente
ok(Gestao.prazoCliente(Api.ag(a1.id)).cancelar && Gestao.prazoCliente(Api.ag(a1.id)).remarcar, 'amanhã: pode cancelar e remarcar');
const passado = { data: h, inicio: 0 };
ok(!Gestao.prazoCliente(passado).cancelar, 'horário já passado: não pode cancelar pelo site');
Gestao.dados().espera.push({ id: 'esT', criado: h, nome: 'Espera Teste', fone: '(92) 9 9111-0009', servico: 'Corte', prof: '', data: amanha, periodo: 'Tarde' }); Gestao.salvar();
const c1 = Gestao.cancelarPeloCliente(a1.id);
ok(c1 && c1.status === 'cancelado' && c1.sinal.status === 'devolver', 'cliente cancela; sinal pago fica "a devolver"');
ok(Gestao.dados().envios.some(e => e.auto === 'espera' && e.ref === a1.id), 'lista de espera ganha aviso');
ok(Gestao.filaAutomatica().some(f => f.auto === 'espera'), 'aviso aparece em Mensagens automáticas');
ok(!Api.ocupado(amanha, 'b1', a1.inicio, a1.fim), 'horário cancelado voltou a ficar livre');

// regra de devolução do sinal, chave Pix e fotos (correções da auditoria Dr. DevOps)
Gestao.regras().sinal.devolverAteMin = 0; Gestao.salvar();
ok(!Gestao.sinalDevolvivel({ data: amanha, inicio: 600 }), 'devolverAteMin 0: sinal não volta');
Gestao.regras().sinal.devolverAteMin = 120; Gestao.salvar();
ok(Gestao.sinalDevolvivel({ data: amanha, inicio: 1200 }), 'cancelou com antecedência: sinal volta');
ok(normalizarChavePix('123.456.789-09', 'doc') === '12345678909' && normalizarChavePix('(92) 9 8419-8224', 'celular') === '+5592984198224' && normalizarChavePix('Dono@Exemplo.com', 'email') === 'dono@exemplo.com', 'chave Pix normalizada (CPF, celular, e-mail)');
ok(fotoSegura('assets/equipe/jinor.jpg') && !fotoSegura('javascript:alert(1)') && !fotoSegura('x onerror=1'), 'só aceita foto da demo ou enviada');

// alertas menores: cancelamento a pedido do cliente no balcão, folga com mensagem própria, celular com 0
{
  Gestao.regras().sinal.devolverAteMin = 120; Gestao.salvar();
  const longe = somaDias(hojeISO(), 5);
  const ap = Api.criar({ data: longe, inicio: livre(longe, 'b1').inicio, barbeiro: 'b1', servicos: ['corte-social'], cliente: 'Teste Balcão', fone: '92991112222', origem: 'telefone' });
  Api.atualizar(ap.id, { sinal: { valor: 10, status: 'pago' } });
  const cb = Gestao.cancelarNoBalcao(ap.id);
  ok(cb.status === 'cancelado' && cb.canceladoPor === 'cliente' && cb.sinal.status === 'devolver', 'balcão, cliente pediu no prazo: sinal a devolver');
  Gestao.regras().sinal.devolverAteMin = 0; Gestao.salvar();
  const ap2 = Api.criar({ data: longe, inicio: livre(longe, 'b1').inicio, barbeiro: 'b1', servicos: ['corte-social'], cliente: 'Teste Balcão 2', fone: '92991113333', origem: 'telefone' });
  Api.atualizar(ap2.id, { sinal: { valor: 12, status: 'pago' } });
  const nLanc = Gestao.dados().lancamentos.length, cb2 = Gestao.cancelarNoBalcao(ap2.id);
  ok(cb2.sinal.status === 'retido' && Gestao.dados().lancamentos.length === nLanc + 1, 'balcão, cliente pediu fora do prazo: sinal retido e lançado');
  const ap3 = Api.criar({ data: longe, inicio: livre(longe, 'b1').inicio, barbeiro: 'b1', servicos: ['corte-social'], cliente: 'Teste Balcão 3', fone: '92991114444', origem: 'telefone' });
  Api.atualizar(ap3.id, { sinal: { valor: 9, status: 'pago' } }); Api.mudarStatus(ap3.id, 'cancelado');
  ok(Api.ag(ap3.id).sinal.status === 'devolver', 'barbearia cancelou: sinal a devolver');
  Gestao.regras().sinal.devolverAteMin = 40; Gestao.salvar();
  const dFolga = somaDias(hojeISO(), 3); let msg = '';
  try { Api.criar({ data: dFolga, inicio: 600, barbeiro: 'b2', servicos: ['corte-social'], cliente: 'Teste Folga', fone: '92991115555', origem: 'telefone' }); } catch (e) { msg = e.message; }
  ok(/folga/.test(msg), 'dia de folga: mensagem própria');
  ok(normalizarChavePix('092984198224', 'celular') === '+5592984198224', 'celular com 0 no DDD vira +55');
}

// sinal "usado" ao fechar a comanda: depois disso não pode ser retido nem devolvido
{
  const dU = somaDias(hojeISO(), 5);
  const au = Api.criar({ data: dU, inicio: livre(dU, 'b1').inicio, barbeiro: 'b1', servicos: ['corte-social'], cliente: 'Teste Usado', fone: '92991117777', origem: 'telefone' });
  Api.atualizar(au.id, { sinal: { valor: 10, status: 'pago' } });
  const cu = Gestao.novaComanda({ ag: Api.ag(au.id) }); cu.pagamentos = [{ forma: 'pix', valor: cu.itens.reduce((s, x) => s + x.preco * x.qtd, 0) }];
  Gestao.fecharComanda(cu);
  ok(Api.ag(au.id).sinal.status === 'usado' && Api.ag(au.id).status === 'concluido', 'comanda fechada: sinal vira "usado"');
  const nL = Gestao.dados().lancamentos.length; Gestao.cancelarNoBalcao(au.id);
  ok(Api.ag(au.id).status === 'concluido' && Gestao.dados().lancamentos.length === nL, 'atendimento concluído não é cancelado nem lança sinal de novo');
}

// 3. folgas
ok(!!Gestao.folgaEm(somaDias(h, 3), 'b2') && !Gestao.folgaEm(somaDias(h, 3), 'b1'), 'folga de exemplo do Vinicius');
Gestao.dados().folgas.push({ id: 'fgT', de: depois, ate: depois, prof: '', motivo: 'Feriado teste' }); Gestao.salvar();
ok(Api.livres(depois, null, 30).length === 0 && Gestao.folgaLoja(depois), 'barbearia fechada: nenhum horário no dia');
Gestao.dados().folgas.pop(); Gestao.salvar();
ok(Api.livres(depois, null, 30).length > 0, 'tirando a folga, os horários voltam');

// 4. faltas e bloqueio
const cli = Gestao.dados().clientes[44];
ok(Gestao.faltas(cli) === 3 && !Gestao.sugerirBloqueio(cli), 'bloqueio desligado (09/12): ninguém é sugerido');
Gestao.regras().bloqueio.faltas = 2; ok(Gestao.sugerirBloqueio(cli), 'se o dono religar, a sugestão volta'); Gestao.regras().bloqueio.faltas = 0;
const a3 = Api.criar({ data: h, inicio: 600, barbeiro: 'b1', servicos: ['pezinho'], cliente: 'Faltoso', fone: '(92) 9 9111-0004', origem: 'telefone', clienteId: Gestao.upsertCliente({ nome: 'Faltoso', fone: '(92) 9 9111-0004' }).id });
Api.mudarStatus(a3.id, 'faltou'); Api.mudarStatus(a3.id, 'faltou');
ok(Gestao.faltas(Gestao.cliente(a3.clienteId)) === 1, 'falta registrada uma vez só');
Gestao.bloquear(cli.id, 'teste');
let erro = ''; try { Api.criar({ data: amanha, inicio: livre(amanha, null).inicio, barbeiro: livre(amanha, null).barbeiros[0], servicos: ['corte-social'], cliente: cli.nome, fone: cli.fone, origem: 'site' }); } catch (e) { erro = e.message; }
ok(erro.includes('WhatsApp'), 'cliente bloqueado não agenda pelo site', erro);
let okTel = true; try { Api.criar({ data: amanha, inicio: livre(amanha, 'b2').inicio, barbeiro: 'b2', servicos: ['corte-social'], cliente: cli.nome, fone: cli.fone, origem: 'telefone' }); } catch { okTel = false; }
ok(okTel, 'recepção ainda agenda o bloqueado por telefone');
Gestao.desbloquear(cli.id);
ok(!Gestao.bloqueado(cli.fone), 'desbloquear libera');

// 5. perguntas extras
ok(Gestao.regras().campos.length === 1 && Gestao.regras().campos[0].rotulo === 'Tem alguma alergia?' && Gestao.regras().campos[0].ativo, 'uma pergunta: Tem alguma alergia?');

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTudo certo.'); process.exit(falhas ? 1 : 0);
