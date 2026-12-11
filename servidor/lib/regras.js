"use strict";
/* Regras de negócio do servidor (funções puras, sem banco). Espelham as do site (assets/dados.js e gestao-dados.js),
   mas aqui valem de verdade: o navegador pode ser adulterado, o servidor não. */
const { carregarCatalogo } = require("./navegador");

const PERFIS_EQUIPE = ["Administrador", "Dono", "Gerente", "Recepção", "Personalizado"]; // entram na gestão
const PERFIS_VALIDOS = [...PERFIS_EQUIPE, "Barbeiro"];
const GERENCIAM_USUARIOS = ["Administrador", "Dono"];
const STATUS_VALIDOS = ["confirmado", "aguardando", "atendimento", "pagamento", "concluido", "faltou", "cancelado"];
const STATUS_LIVRAM = ["cancelado", "faltou"]; // não ocupam o horário
const SINAL_STATUS = ["pendente", "pago", "usado", "expirado", "retido", "devolver", "devolvido", "transferido", "cancelado"];
// listas da gestão que nunca saem do servidor para quem não é da equipe
const LISTAS_PRIVADAS = ["clientes", "comandas", "lancamentos", "pagar", "receber", "campanhas", "envios", "espera", "solicitacoes", "pacotesVendidos", "fornecedores", "contas"];

const r2 = v => Math.round(v * 100) / 100;
const pad = n => String(n).padStart(2, "0");
const dataISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hojeISO = () => dataISO(new Date());
const somaDias = (iso, n) => { const [y, m, d] = iso.split("-").map(Number); const x = new Date(y, m - 1, d); x.setDate(x.getDate() + n); return dataISO(x); };
const diaDaSemana = iso => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d).getDay(); };
const minutosAgora = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const hhmmParaMin = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ""); return m ? +m[1] * 60 + +m[2] : null; };
const eData = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));
const eId = s => typeof s === "string" && /^[A-Za-z0-9_-]{1,60}$/.test(s);
// texto digitado por qualquer pessoa: sem caracteres de controle nem < > " ` (nada de código no meio de um nome)
const texto = (s, max) => (typeof s === "string" ? s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F<>"`]/g, "").trim().slice(0, max) : "");
const soDigitos = s => String(s || "").replace(/\D/g, "");
const clone = o => JSON.parse(JSON.stringify(o));

/* Catálogo de serviços: o do site (dados.js) com os ajustes que o dono fez na gestão (preço, tempo, ativo, WhatsApp). */
let BASE = null; // catálogo do dados.js, lido uma vez
function catalogo(doc) {
  if (!BASE) BASE = JSON.stringify(carregarCatalogo().SERV_POR_ID);
  const porId = JSON.parse(BASE);
  Object.entries((doc && doc.servicos) || {}).forEach(([id, o]) => { if (porId[id] && o && typeof o === "object") Object.assign(porId[id], o); });
  ((doc && doc.servicosExtra) || []).forEach(s => {
    if (!s || !eId(s.id)) return;
    const x = { ...s };
    if (x.whats === undefined && x.cat === "Química") x.whats = true;
    porId[s.id] = x;
  });
  return porId;
}

function horariosDoDia(doc, data) {
  const h = (doc.negocio && doc.negocio.horarios) || {};
  const dia = h[diaDaSemana(data)];
  return Array.isArray(dia) && dia.length === 2 ? dia : null;
}

function folgaEm(doc, data, prof) {
  return (doc.folgas || []).find(f => f && data >= f.de && data <= f.ate && (!f.prof || f.prof === prof)) || null;
}

function profissional(doc, id) {
  return (doc.profissionais || []).find(p => p && p.id === id) || null;
}

/* Fora da faixa em que o barbeiro atende (ex.: Vinicius só de manhã) conta como ocupado. */
function foraDaFaixa(prof, inicio, fim) {
  const de = hhmmParaMin(prof && prof.atendeDe), ate = hhmmParaMin(prof && prof.atendeAte);
  return (de != null && inicio < de) || (ate != null && fim > ate);
}

function sinalAtivo(doc) {
  const s = doc.config && doc.config.regras && doc.config.regras.sinal;
  if (!s) return false;
  return !!(s.ativo && s.chave && s.nome);
}
function valorDoSinal(doc, total) {
  if (!sinalAtivo(doc) || !total) return 0;
  const s = doc.config.regras.sinal;
  return r2(s.tipo === "%" ? total * (+s.valor || 0) / 100 : Math.min(total, +s.valor || 0));
}

/* Valida e monta um agendamento novo. Retorna { ag } ou { erro, status }.
   A conferência de choque de horário (que depende do banco) é feita depois, dentro da transação. */
function montarAgendamento(doc, corpo, quem, agora = Date.now()) {
  const equipe = quem && PERFIS_EQUIPE.includes(quem.perfil);
  const b = corpo || {};
  if (!eData(b.data)) return { erro: "Data inválida.", status: 400 };
  if (!Number.isInteger(b.inicio) || b.inicio < 0 || b.inicio >= 1440) return { erro: "Horário inválido.", status: 400 };
  const prof = profissional(doc, b.barbeiro);
  if (!prof || prof.ativo === false) return { erro: "Barbeiro inválido.", status: 400 };
  if (!Array.isArray(b.servicos) || !b.servicos.length || b.servicos.length > 6) return { erro: "Escolha de 1 a 6 serviços.", status: 400 };
  const cat = catalogo(doc);
  const servs = [];
  for (const id of b.servicos) {
    const s = typeof id === "string" && cat[id];
    if (!s || s.ativo === false) return { erro: "Serviço inválido.", status: 400 };
    if (!equipe && s.whats) return { erro: "Este serviço é combinado pelo WhatsApp.", status: 400 };
    servs.push(s);
  }
  const dur = servs.reduce((t, s) => t + (+s.dur || 0), 0);
  const total = r2(servs.reduce((t, s) => t + (+s.preco || 0), 0));
  if (dur <= 0 || dur > 600) return { erro: "Duração inválida.", status: 400 };
  const inicio = b.inicio, fim = inicio + dur;
  if (fim > 1440) return { erro: "Horário inválido.", status: 400 };
  const cliente = texto(b.cliente, 80), fone = texto(b.fone, 20);
  if (cliente.length < 2) return { erro: "Informe o nome.", status: 400 };
  const dig = soDigitos(fone);
  if (dig.length < 10 || dig.length > 13) return { erro: "Informe um WhatsApp válido com DDD.", status: 400 };

  let origem = "site", status = "confirmado";
  if (equipe) {
    origem = ["site", "balcao", "telefone"].includes(b.origem) ? b.origem : "balcao";
    status = ["confirmado", "aguardando", "atendimento"].includes(b.status) ? b.status : "confirmado";
  } else {
    // regras que o site já mostra ao cliente: horário de funcionamento, grade, antecedência e dias à frente
    const cfg = doc.config || {};
    const hoje = hojeISO();
    const h = horariosDoDia(doc, b.data);
    if (!h) return { erro: "A barbearia está fechada neste dia.", status: 409 };
    if (b.data < hoje || b.data > somaDias(hoje, +cfg.diasAFrente || 7)) return { erro: "Escolha uma data dentro dos próximos dias.", status: 409 };
    const passo = +cfg.passo || 30;
    if (inicio < h[0] || fim > h[1] || (inicio - h[0]) % passo !== 0) return { erro: "Horário fora do funcionamento.", status: 409 };
    if (b.data === hoje && inicio < minutosAgora() + (cfg.antecedencia ?? 30)) return { erro: "Esse horário já passou. Escolha outro.", status: 409 };
  }

  // perguntas extras (ex.: alergia): só texto curto
  const extras = Array.isArray(b.extras) ? b.extras.slice(0, 10).map(x => {
    const o = {};
    if (x && typeof x === "object") Object.entries(x).slice(0, 6).forEach(([k, v]) => { if (/^[A-Za-z0-9_]{1,20}$/.test(k)) o[k] = typeof v === "boolean" || typeof v === "number" ? v : texto(String(v ?? ""), 300); });
    return o;
  }) : [];
  // Sim/Não + detalhe (11/12): o servidor padroniza como o site ("Não" ou "Sim: <até 60 letras>")
  const camposCfg = (((doc.config || {}).regras || {}).campos || []);
  for (const x of extras) {
    const c = camposCfg.find(k => k && k.id === x.id); if (!c || c.tipo !== "simdetalhe") continue;
    // página antiga guardada no celular ainda manda texto livre: não recusa o horário, guarda sem inventar "Sim"
    const v = (typeof x.valor === "string" ? x.valor : "").replace(/\s+/g, " ").trim();
    const sim = /^sim(?:\s*[:,.;-]\s*|\s+|$)(.*)$/i.exec(v), det = sim ? sim[1].replace(/^[\s:,.;-]+/, "").trim() : "";
    if (!v) x.valor = "";
    else if (/^(n[ãa]o|n[ãa]o tenho|n[ãa]o possuo|nenhuma?|nada|-+)[.!]?$/i.test(v)) x.valor = "Não";
    else if (sim) x.valor = det ? "Sim: " + det.slice(0, 60) : "Sim: (não informou qual)";
    else x.valor = "Informou: " + v.slice(0, 60);
  }
  for (let i = extras.length - 1; i >= 0; i--) if (extras[i].valor === "") extras.splice(i, 1);

  const id = "ag" + agora.toString(36) + Math.random().toString(36).slice(2, 8);
  const ag = {
    id, data: b.data, inicio, fim, barbeiro: prof.id, servicos: servs.map(s => s.id), cliente, fone,
    obs: texto(b.obs, 300), clienteId: quem && quem.tipo === "cliente" ? quem.id : equipe && eId(b.clienteId) ? b.clienteId : null, extras, total,
    status, origem, criado: agora, hist: [[agora, status]],
  };
  if (status === "atendimento") ag.iniciou = minutosAgora();
  if (origem === "site") {
    const v = valorDoSinal(doc, total);
    const pz = +((((doc.config || {}).regras || {}).sinal || {}).prazoMin) || 30;
    if (v > 0) ag.sinal = { valor: v, status: "pendente", expira: agora + pz * 60000, txid: ("MN" + id.slice(-10)).replace(/[^A-Za-z0-9]/g, "") };
  }
  return { ag };
}

/* Campos que podem mudar depois de criado (os mesmos que as telas mudam hoje). */
function validarMudanca(atual, corpo) {
  const b = corpo || {};
  const patch = {};
  if (b.status !== undefined) {
    if (!STATUS_VALIDOS.includes(b.status)) return { erro: "Status inválido.", status: 400 };
    patch.status = b.status;
  }
  if (b.clienteId !== undefined) { if (b.clienteId !== null && !eId(b.clienteId)) return { erro: "Cliente inválido.", status: 400 }; patch.clienteId = b.clienteId; }
  if (b.iniciou !== undefined) { if (!Number.isInteger(b.iniciou) || b.iniciou < 0 || b.iniciou >= 1440) return { erro: "Hora inválida.", status: 400 }; patch.iniciou = b.iniciou; }
  if (b.canceladoPor !== undefined) { if (!["cliente", "barbearia", "sinal", "falta"].includes(b.canceladoPor)) return { erro: "Motivo inválido.", status: 400 }; patch.canceladoPor = b.canceladoPor; }
  if (b.remarcadoPara !== undefined) { if (!eId(b.remarcadoPara)) return { erro: "Remarcação inválida.", status: 400 }; patch.remarcadoPara = b.remarcadoPara; }
  if (b.sinal !== undefined) {
    const s = b.sinal;
    if (!atual.sinal || !s || typeof s !== "object" || !SINAL_STATUS.includes(s.status)) return { erro: "Sinal inválido.", status: 400 };
    // valor, txid e prazo do sinal são do servidor: só o andamento muda
    // "cancelar sem comprovante" só vale para sinal ainda pendente (outro caixa pode ter acabado de confirmar o Pix)
    if (s.status === "cancelado" && !["pendente", "cancelado"].includes(atual.sinal.status)) return { erro: "Esse sinal já foi confirmado ou mudou. Atualize a tela.", status: 409 };
    // "Sem comprovante" (motivo "sinal") só antes de o cliente chegar
    if (s.status === "cancelado" && atual.sinal.status === "pendente" && b.canceladoPor === "sinal" && !["confirmado", "atrasado"].includes(atual.status)) return { erro: "O cliente já chegou: não dá para cancelar por falta de comprovante.", status: 409 };
    const novo = { ...atual.sinal, status: s.status };
    if (Number.isFinite(s.pagoEm)) novo.pagoEm = s.pagoEm;
    if (Number.isFinite(s.sobra) && s.sobra >= 0 && s.sobra <= atual.sinal.valor) novo.sobra = r2(s.sobra);
    patch.sinal = novo;
  }
  if (!Object.keys(patch).length) return { erro: "Nada para mudar.", status: 400 };
  return { patch };
}

/* ---------- o que cada um pode ver ---------- */
function anonimo(ag) {
  return { id: ag.id, data: ag.data, inicio: ag.inicio, fim: ag.fim, barbeiro: ag.barbeiro, status: ag.status, servicos: [], cliente: "Reservado", fone: "", origem: "site", total: 0 };
}

function semSegredos(usuarios) {
  return (usuarios || []).map(u => {
    const { senha, senhaH, ...resto } = u || {};
    return resto;
  });
}

/* Versão pública da gestão: só o que o site mostra (preços, equipe, horários, regras, avaliações publicadas). */
function docPublico(doc) {
  const d = clone(doc);
  LISTAS_PRIVADAS.forEach(k => { d[k] = []; });
  d.usuarios = [];
  d.caixa = { aberto: null, sessoes: [] };
  d.produtos = (d.produtos || []).filter(p => p.ativo !== false).map(p => ({ id: p.id, nome: p.nome, cat: p.cat, preco: p.preco, ativo: true, estoque: p.estoque > 0 ? 1 : 0, minimo: 0, custo: 0 }));
  d.avaliacoes = (d.avaliacoes || []).filter(a => a.publicar && a.publicado).map(a => ({ id: a.id, data: a.data, nota: a.nota, comentario: a.comentario, publicar: true, publicado: !!a.publicado,
    clienteNome: String(a.clienteNome || "Cliente").split(" ")[0], profissional: a.profissional, resposta: a.resposta || "", clienteId: null, comanda: null }));
  d.profissionais = (d.profissionais || []).map(p => ({ id: p.id, nome: p.nome, papel: p.papel, especialidade: p.especialidade, foto: p.foto, ativo: p.ativo, atendeDe: p.atendeDe, atendeAte: p.atendeAte, comissao: 0, comissaoVenda: 0, fone: "" }));
  d.automacoes = Object.fromEntries(Object.entries(d.automacoes || {}).map(([k, v]) => [k, { ativo: !!(v && v.ativo), canal: v && v.canal, cupom: v && v.cupom, msg: "" }]));
  d.instagram = { conectado: false, conta: (d.instagram && d.instagram.conta) || "", auto: {}, posts: [] };
  if (d.config) { d.config.suporte = { nome: "", whatsapp: "" }; d.config.formas = []; }
  // promoções: as do site aparecem inteiras; as automáticas (aniversário, volta) só mostram o desconto, sem o cupom
  d.promocoes = (d.promocoes || []).filter(p => p && p.ativo && (p.site || p.auto)).map(p => (p.site ? p : { ...p, cupom: "" }));
  d.publico = true;
  return d;
}

/* Prazo para o cliente cancelar ou remarcar sozinho (regras.cliente.ateMin, padrão 40 min) e para o sinal ser devolvido. */
const prazoMin = (o, k) => (o && o[k + "Min"] != null ? +o[k + "Min"] || 0 : (+(o && o[k + "H"]) || 0) * 60);
function instante(ag) { const [y, m, d] = ag.data.split("-").map(Number); return new Date(y, m - 1, d).getTime() + ag.inicio * 60000; }
function prazoCliente(doc, ag, agora = Date.now()) {
  const r = ((doc.config || {}).regras || {}).cliente || {};
  const lim = instante(ag) - prazoMin(r, "ate") * 60000;
  return { cancelar: !!r.cancelar && agora <= lim, remarcar: !!r.remarcar && agora <= lim };
}
function sinalDevolvivel(doc, ag, agora = Date.now()) {
  const m = prazoMin(((doc.config || {}).regras || {}).sinal || {}, "devolverAte");
  return !!m && agora <= instante(ag) - m * 60000;
}

const fone9 = s => soDigitos(s).slice(-9);
// conta ainda não confirmada pela equipe (o WhatsApp já tinha cadastro): só os horários marcados por ela, depois de criar a conta
const naoConfirmada = c => !!(c && c.conta && c.conta.confirmada === false);
// conta não confirmada: só os horários que ela mesma marcou (marca "conta", gravada só pelo servidor),
// nunca os que o dono verdadeiro do número marcou pelo site, WhatsApp ou balcão
// a marca é o código da CONTA (não o do cadastro): conta apagada e recriada no mesmo número não herda horários
const daConta = (ag, c) => !!(ag && ag.conta && c && c.conta && c.conta.id && ag.conta === c.conta.id);
// o horário foi marcado por uma conta que ainda espera confirmação da equipe?
const deContaPendente = (ag, clientes) => !!(ag && ag.conta && (clientes || []).some(x => naoConfirmada(x) && daConta(ag, x)));
const doCliente = (ag, c) => !!c && (naoConfirmada(c)
  ? daConta(ag, c)
  : ag.clienteId === c.id || (fone9(ag.fone).length === 9 && fone9(ag.fone) === fone9(c.fone)));

/* Versão do cliente logado: o público + os próprios dados, atendimentos, pacotes e avaliações. */
function docCliente(doc, c) {
  const d = docPublico(doc);
  const meu = (doc.clientes || []).find(x => x.id === c.id);
  // anotações internas da barbearia (observação, motivo de bloqueio) não vão para o cliente
  if (naoConfirmada(meu)) {
    // o cadastro antigo (histórico, nascimento, e-mail) só aparece depois que a equipe confirma que é a mesma pessoa
    const dd = meu.conta.dados || {};
    d.clientes = [{ id: meu.id, nome: dd.nome || "Cliente", fone: meu.fone, nasc: dd.nasc || "", email: dd.email || "", optin: dd.optin !== false, origem: "Site", obs: "", criado: meu.conta.criado, conta: { criado: meu.conta.criado, confirmada: false } }];
    d.comandas = []; d.pacotesVendidos = [];
    return d;
  }
  d.clientes = meu ? [(({ obs, bloqueado, ...x }) => ({ ...clone(x), obs: "", conta: { criado: (meu.conta && meu.conta.criado) || "" } }))(meu)] : [];
  d.comandas = (doc.comandas || []).filter(x => x.clienteId === c.id && x.status === "fechada").map(x => ({ ...clone(x), pagamentos: [] }));
  d.pacotesVendidos = clone((doc.pacotesVendidos || []).filter(p => p.clienteId === c.id));
  const minhas = (doc.avaliacoes || []).filter(a => a.clienteId === c.id);
  const ids = new Set(d.avaliacoes.map(a => a.id));
  minhas.forEach(a => { if (!ids.has(a.id)) d.avaliacoes.push({ id: a.id, data: a.data, nota: a.nota, comentario: a.comentario, comanda: a.comanda, clienteId: c.id, clienteNome: a.clienteNome, profissional: a.profissional, publicar: a.publicar, publicado: !!a.publicado, resposta: a.resposta || "" }); });
  // presente de aniversário: o cupom só aparece para o próprio aniversariante, no mês dele
  const mes = String(new Date().getMonth() + 1).padStart(2, "0");
  const aniv = (doc.automacoes || {}).aniversario;
  if (meu && aniv && meu.nasc && meu.nasc.slice(5, 7) === mes) d.promocoes = d.promocoes.map(p => (p.auto === "aniversario" ? clone((doc.promocoes || []).find(x => x.id === p.id) || p) : p));
  d.publico = false;
  return d;
}

/* Versão do barbeiro: os próprios atendimentos e ganhos; nada de financeiro da casa nem dados dos outros. */
function docBarbeiro(doc, usuario) {
  const d = docPublico(doc);
  const prof = usuario.prof;
  d.comandas = (doc.comandas || []).filter(c => c.profissional === prof);
  d.pacotesVendidos = (doc.pacotesVendidos || []).filter(p => p.vendedor === prof || (p.usos || []).some(u => u.prof === prof));
  d.avaliacoes = (doc.avaliacoes || []).filter(a => a.profissional === prof).map(a => ({ ...a, clienteId: null }));
  d.profissionais = clone(doc.profissionais || []).map(p => (p.id === prof ? p : { ...p, comissao: 0, comissaoVenda: 0, fone: "" }));
  d.usuarios = semSegredos((doc.usuarios || []).filter(u => u.id === usuario.id));
  d.produtos = clone(doc.produtos || []);
  d.pacotes = clone(doc.pacotes || []);
  d.publico = false;
  return d;
}

module.exports = {
  PERFIS_EQUIPE, PERFIS_VALIDOS, GERENCIAM_USUARIOS, STATUS_VALIDOS, STATUS_LIVRAM, LISTAS_PRIVADAS,
  r2, hojeISO, somaDias, eData, eId, texto, soDigitos, clone,
  catalogo, horariosDoDia, prazoCliente, sinalDevolvivel, instante, fone9, doCliente, naoConfirmada, daConta, deContaPendente, docCliente, folgaEm, profissional, foraDaFaixa, sinalAtivo, valorDoSinal,
  montarAgendamento, validarMudanca, anonimo, semSegredos, docPublico, docBarbeiro,
};
