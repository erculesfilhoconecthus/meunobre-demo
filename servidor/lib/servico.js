"use strict";
/* Operações do sistema. Cada uma confere QUEM está pedindo e roda numa transação.
   Quem pede: null (visitante), usuário da equipe/barbeiro ({ tipo: "usuario", perfil... }) ou cliente com conta ({ tipo: "cliente" }). */
const R = require("./regras");
const Seg = require("./seguranca");
const { sementeReal } = require("./semente");
const { mesclar } = require("./mesclar");
const { assinaturaValida } = require("./push");

const SESSAO_DIAS = 30;
const TAM_MAX_GESTAO = 8 * 1024 * 1024;
const VERSOES_GUARDADAS = 200;
const MAX_FUTUROS_POR_FONE = 3;
const MAX_AVALIACOES_SEM_ATENDIMENTO_DIA = 30;
const LISTAS_OBRIGATORIAS = ["profissionais", "clientes", "comandas", "lancamentos", "pagar", "receber", "avaliacoes", "folgas", "usuarios", "produtos", "pacotes", "promocoes"];
// listas de dinheiro: só quem tem a permissão "financeiro" apaga itens delas
const LISTAS_FINANCEIRAS = ["comandas", "lancamentos", "pagar", "receber", "pacotesVendidos", "caixa.sessoes"];

/* quem não tem a permissão "financeiro" não apaga nem altera dinheiro já lançado:
   itens que sumiram ou mudaram voltam como estavam (comandas: só as fechadas; o resto pode ser acrescentado) */
function protegerFinanceiro(atual, final) {
  let voltou = false;
  const J = x => JSON.stringify(x);
  for (const c of LISTAS_FINANCEIRAS) {
    const k = c.split(".");
    const pai = k.slice(0, -1).reduce((o, x) => (o && typeof o === "object" ? o[x] : undefined), final);
    const a = k.reduce((o, x) => (o && typeof o === "object" ? o[x] : undefined), atual);
    if (!Array.isArray(a) || !pai || typeof pai !== "object") continue;
    if (!Array.isArray(pai[k[k.length - 1]])) pai[k[k.length - 1]] = [];
    const f = pai[k[k.length - 1]];
    const protegido = x => c !== "comandas" || x.status === "fechada";
    const porId = new Map(f.map((x, i) => [x && x.id, i]));
    const textos = new Set(f.map(J));
    for (const x of a) {
      if (!x || typeof x !== "object" || !protegido(x)) continue;
      if (x.id === undefined) { if (!textos.has(J(x))) { f.push(x); voltou = true; } continue; } // ex.: sessões do caixa (sem id)
      if (!porId.has(x.id)) { f.push(x); voltou = true; }
      else if (J(f[porId.get(x.id)]) !== J(x)) { f[porId.get(x.id)] = x; voltou = true; }
    }
  }
  return voltou;
}

class Erro extends Error {
  constructor(msg, status = 400) { super(msg); this.status = status; this.publico = true; }
}

const ehUsuario = q => !!q && q.tipo === "usuario";
const ehEquipe = q => ehUsuario(q) && R.PERFIS_EQUIPE.includes(q.perfil);
const ehBarbeiro = q => ehUsuario(q) && q.perfil === "Barbeiro";
const ehCliente = q => !!q && q.tipo === "cliente";
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const linhaParaUsuario = r => ({ tipo: "usuario", id: r.id, nome: r.nome, login: r.login, perfil: r.perfil, prof: r.prof || undefined, ativo: r.ativo });
const minAgora = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const dBR = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

class Servico {
  constructor(db, { aoMudar, push } = {}) {
    this.db = db;
    this.S = db.S;
    this.aoMudar = aoMudar || (() => {});
    this.push = push || null;
  }

  /* ---------- início ---------- */
  async iniciar() {
    const { S } = this;
    await this.db.tx(async q => {
      const r = await q(`SELECT 1 FROM ${S}.gestao WHERE id = 1`);
      if (r.rows.length) return;
      const doc = sementeReal();
      await q(`INSERT INTO ${S}.gestao (id, doc, versao) VALUES (1, $1::jsonb, 1)`, [JSON.stringify(doc)]);
      await q(`INSERT INTO ${S}.gestao_versoes (versao, doc) VALUES (1, $1::jsonb)`, [JSON.stringify(doc)]);
      for (const u of doc.usuarios) {
        await q(`INSERT INTO ${S}.usuarios (id, login, nome, perfil, prof, ativo) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING`,
          [u.id, u.login, u.nome, u.perfil, u.prof || null, u.ativo !== false]);
      }
      await this.auditar(q, null, "semente", null, { usuarios: doc.usuarios.length });
    });
    // instalação anterior sem a cópia de versões: guarda a atual como base
    await this.db.query(`INSERT INTO ${S}.gestao_versoes (versao, doc) SELECT versao, doc FROM ${S}.gestao WHERE id = 1 ON CONFLICT (versao) DO NOTHING`);
  }

  async auditar(q, quem, acao, ref, detalhe) {
    await q(`INSERT INTO ${this.S}.auditoria (usuario_id, acao, ref, detalhe) VALUES ($1, $2, $3, $4::jsonb)`,
      [quem ? (ehCliente(quem) ? "cliente:" + quem.id : quem.id) : null, acao, ref || null, JSON.stringify(detalhe || {})]);
  }

  async lerGestao(q, travar = false) {
    const r = await q(`SELECT doc, versao FROM ${this.S}.gestao WHERE id = 1${travar ? " FOR UPDATE" : ""}`);
    if (!r.rows.length) throw new Error("gestão não iniciada");
    return { doc: r.rows[0].doc, versao: r.rows[0].versao };
  }

  /* grava uma nova versão da gestão (sempre dentro de uma transação que travou a linha) */
  async gravarGestao(q, doc, versao, quem) {
    const nova = versao + 1;
    await q(`UPDATE ${this.S}.gestao SET doc = $1::jsonb, versao = $2, atualizado = now() WHERE id = 1`, [JSON.stringify(doc), nova]);
    await q(`INSERT INTO ${this.S}.gestao_versoes (versao, doc, usuario_id) VALUES ($1, $2::jsonb, $3) ON CONFLICT (versao) DO NOTHING`,
      [nova, JSON.stringify(doc), quem ? (ehCliente(quem) ? "cliente:" + quem.id : quem.id) : null]);
    await q(`DELETE FROM ${this.S}.gestao_versoes WHERE versao < $1`, [nova - VERSOES_GUARDADAS]);
    return nova;
  }

  /* ---------- sessões ---------- */
  async quemPorToken(token) {
    if (typeof token !== "string" || token.length < 20 || token.length > 100) return null;
    const h = Seg.hashToken(token);
    const r = await this.db.query(
      `SELECT u.id, u.nome, u.login, u.perfil, u.prof, u.ativo FROM ${this.S}.sessoes s JOIN ${this.S}.usuarios u ON u.id = s.usuario_id
        WHERE s.token_hash = $1 AND s.expira > now() AND u.ativo`, [h]);
    if (r.rows[0]) return linhaParaUsuario(r.rows[0]);
    const c = await this.db.query(`SELECT c.cliente_id FROM ${this.S}.sessoes_cliente s JOIN ${this.S}.contas_cliente c ON c.cliente_id = s.cliente_id
        WHERE s.token_hash = $1 AND s.expira > now()`, [h]);
    if (!c.rows[0]) return null;
    const { doc } = await this.lerGestao(this.db.query);
    const cli = (doc.clientes || []).find(x => x.id === c.rows[0].cliente_id);
    if (!cli) return null;
    const pend = R.naoConfirmada(cli);
    return { tipo: "cliente", id: cli.id, nome: pend ? (cli.conta.dados || {}).nome || "Cliente" : cli.nome, fone: cli.fone, conta: { id: cli.conta && cli.conta.id, criado: cli.conta && cli.conta.criado, confirmada: !pend, desde: cli.conta && cli.conta.desde } };
  }

  async login(login, senha) {
    const l = R.texto(login, 60).toLowerCase();
    const r = await this.db.query(`SELECT * FROM ${this.S}.usuarios WHERE login = $1`, [l]);
    const u = r.rows[0];
    const ok = await Seg.conferirSenha(senha, u && u.senha_hash); // compara sempre, exista ou não, para não revelar logins
    if (!u || !ok || !u.ativo) {
      await this.auditar(this.db.query, u ? linhaParaUsuario(u) : null, "login-falhou", l, {});
      return null;
    }
    const token = Seg.novoToken();
    await this.db.query(`INSERT INTO ${this.S}.sessoes (token_hash, usuario_id, expira) VALUES ($1, $2, now() + interval '${SESSAO_DIAS} days')`, [Seg.hashToken(token), u.id]);
    await this.auditar(this.db.query, linhaParaUsuario(u), "login", u.login, {});
    const { tipo, ...eu } = linhaParaUsuario(u);
    return { token, eu };
  }

  async sair(token) {
    const h = Seg.hashToken(token);
    await this.db.query(`DELETE FROM ${this.S}.sessoes WHERE token_hash = $1`, [h]);
    await this.db.query(`DELETE FROM ${this.S}.sessoes_cliente WHERE token_hash = $1`, [h]);
  }

  async trocarSenha(quem, atual, nova, tokenAtual) {
    if (!ehUsuario(quem)) throw new Erro("Entre com seu usuário.", 401);
    const r = await this.db.query(`SELECT senha_hash FROM ${this.S}.usuarios WHERE id = $1`, [quem.id]);
    if (!r.rows[0] || !(await Seg.conferirSenha(atual, r.rows[0].senha_hash))) throw new Erro("A senha atual não confere.", 400);
    const fraca = Seg.senhaFraca(nova); if (fraca) throw new Erro(fraca, 400);
    const h = await Seg.hashSenha(nova);
    await this.db.tx(async q => {
      await q(`UPDATE ${this.S}.usuarios SET senha_hash = $1, trocada_em = now() WHERE id = $2`, [h, quem.id]);
      // derruba as outras sessões (ex.: celular perdido); a atual continua
      await q(`DELETE FROM ${this.S}.sessoes WHERE usuario_id = $1 AND token_hash <> $2`, [quem.id, Seg.hashToken(tokenAtual || "")]);
      await this.auditar(q, quem, "trocou-senha", quem.login, {});
    });
  }

  /* O dono (ou o administrador) define a senha de alguém da equipe. */
  async definirSenha(quem, alvoId, nova) {
    if (!ehUsuario(quem) || !R.GERENCIAM_USUARIOS.includes(quem.perfil)) throw new Erro("Sem permissão.", 403);
    if (!R.eId(alvoId)) throw new Erro("Usuário inválido.", 400);
    const fraca = Seg.senhaFraca(nova); if (fraca) throw new Erro(fraca, 400);
    const r = await this.db.query(`SELECT id, perfil, login FROM ${this.S}.usuarios WHERE id = $1`, [alvoId]);
    const alvo = r.rows[0];
    if (!alvo) throw new Erro("Usuário não encontrado. Salve o usuário antes de definir a senha.", 404);
    if (alvo.perfil === "Administrador" && quem.perfil !== "Administrador") throw new Erro("Só o administrador do sistema muda essa senha.", 403);
    const h = await Seg.hashSenha(nova);
    await this.db.tx(async q => {
      await q(`UPDATE ${this.S}.usuarios SET senha_hash = $1, trocada_em = now() WHERE id = $2`, [h, alvoId]);
      await q(`DELETE FROM ${this.S}.sessoes WHERE usuario_id = $1`, [alvoId]);
      await this.auditar(q, quem, "definiu-senha", alvo.login, {});
    });
  }

  /* ---------- conta do cliente no site ---------- */
  async contaCriar(dados) {
    const b = dados || {};
    const nome = R.texto(b.nome, 80).replace(/\s+/g, " ");
    const fone = R.texto(b.fone, 20), f9 = R.fone9(fone);
    if (nome.length < 3) throw new Erro("Informe seu nome.", 400);
    if (R.soDigitos(fone).length < 10 || R.soDigitos(fone).length > 13) throw new Erro("WhatsApp com DDD.", 400);
    const nasc = b.nasc ? (R.eData(b.nasc) && b.nasc < R.hojeISO() ? b.nasc : null) : "";
    if (nasc === null) throw new Erro("Data de nascimento inválida.", 400);
    const email = R.texto(b.email, 120);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Erro("E-mail inválido.", 400);
    const fraca = Seg.senhaFraca(b.senha); if (fraca) throw new Erro(fraca, 400);
    const h = await Seg.hashSenha(b.senha);
    const res = await this.db.tx(async q => {
      const { doc, versao } = await this.lerGestao(q, true);
      const ja = await q(`SELECT 1 FROM ${this.S}.contas_cliente WHERE fone9 = $1`, [f9]);
      if (ja.rows.length) throw new Erro("Este WhatsApp já tem conta. Toque em Entrar.", 409);
      doc.clientes = doc.clientes || [];
      let c = doc.clientes.find(x => R.fone9(x.fone) === f9);
      const hoje = R.hojeISO();
      let confirmada = true;
      if (!c) {
        c = { id: uid("c"), nome, fone, nasc: nasc || "", email: email || "", optin: b.optin !== false, push: false, origem: "Site", obs: "", criado: hoje, conta: { id: uid("ct"), criado: hoje, confirmada: true, desde: Date.now() } };
        doc.clientes.push(c);
      } else {
        // o WhatsApp já tinha cadastro na barbearia: qualquer um pode digitar o número de outra pessoa,
        // então o cadastro antigo (histórico, nascimento, e-mail, horários) só é liberado quando a equipe confirmar no balcão
        confirmada = false;
        c.conta = { id: uid("ct"), criado: hoje, confirmada: false, desde: Date.now(), dados: { nome, nasc: nasc || "", email: email || "", optin: b.optin !== false } };
      }
      await q(`INSERT INTO ${this.S}.contas_cliente (cliente_id, fone9, senha_hash) VALUES ($1, $2, $3)`, [c.id, f9, h]);
      const nova = await this.gravarGestao(q, doc, versao, { tipo: "cliente", id: c.id });
      const token = Seg.novoToken();
      await q(`INSERT INTO ${this.S}.sessoes_cliente (token_hash, cliente_id, expira) VALUES ($1, $2, now() + interval '${SESSAO_DIAS} days')`, [Seg.hashToken(token), c.id]);
      await this.auditar(q, { tipo: "cliente", id: c.id }, "conta-criada", c.id, {});
      return { token, id: c.id, versao: nova, confirmada };
    });
    this.aoMudar({ tipo: "gestao", versao: res.versao });
    return { token: res.token, id: res.id, confirmada: res.confirmada };
  }

  async contaEntrar(fone, senha) {
    const f9 = R.fone9(R.texto(fone, 20));
    const r = await this.db.query(`SELECT cliente_id, senha_hash FROM ${this.S}.contas_cliente WHERE fone9 = $1`, [f9]);
    const ok = await Seg.conferirSenha(senha, r.rows[0] && r.rows[0].senha_hash);
    if (!r.rows[0] || !ok) { await this.auditar(this.db.query, null, "conta-login-falhou", f9.slice(-4), {}); return null; }
    const token = Seg.novoToken();
    await this.db.query(`INSERT INTO ${this.S}.sessoes_cliente (token_hash, cliente_id, expira) VALUES ($1, $2, now() + interval '${SESSAO_DIAS} days')`, [Seg.hashToken(token), r.rows[0].cliente_id]);
    return { token, id: r.rows[0].cliente_id };
  }

  async contaDados(quem, dados, tokenAtual) {
    if (!ehCliente(quem)) throw new Erro("Entre na sua conta.", 401);
    const b = dados || {};
    const nome = R.texto(b.nome, 80).replace(/\s+/g, " ");
    if (nome.length < 3) throw new Erro("Informe seu nome.", 400);
    const nasc = b.nasc ? (R.eData(b.nasc) && b.nasc < R.hojeISO() ? b.nasc : null) : "";
    if (nasc === null) throw new Erro("Data de nascimento inválida.", 400);
    const email = R.texto(b.email, 120);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Erro("E-mail inválido.", 400);
    let h = null;
    if (b.senha) { const fraca = Seg.senhaFraca(b.senha); if (fraca) throw new Erro(fraca, 400); h = await Seg.hashSenha(b.senha); }
    const v = await this.db.tx(async q => {
      const { doc, versao } = await this.lerGestao(q, true);
      const c = (doc.clientes || []).find(x => x.id === quem.id);
      if (!c) throw new Erro("Conta não encontrada.", 404);
      if (R.naoConfirmada(c)) c.conta.dados = { nome, nasc, email, optin: !!b.optin };
      else Object.assign(c, { nome, nasc, email, optin: !!b.optin });
      if (h) {
        await q(`UPDATE ${this.S}.contas_cliente SET senha_hash = $1, trocada_em = now() WHERE cliente_id = $2`, [h, quem.id]);
        await q(`DELETE FROM ${this.S}.sessoes_cliente WHERE cliente_id = $1 AND token_hash <> $2`, [quem.id, Seg.hashToken(tokenAtual || "")]);
      }
      await this.auditar(q, quem, "conta-dados", quem.id, { senha: !!h });
      return this.gravarGestao(q, doc, versao, quem);
    });
    this.aoMudar({ tipo: "gestao", versao: v });
  }

  /* a equipe confere no balcão que a conta é mesmo do cliente: libera o histórico e junta os dados */
  async contaConfirmar(quem, clienteId) {
    if (!ehEquipe(quem)) throw new Erro("Sem permissão.", 403);
    if (!R.eId(clienteId)) throw new Erro("Cliente inválido.", 400);
    const v = await this.db.tx(async q => {
      const { doc, versao } = await this.lerGestao(q, true);
      const c = (doc.clientes || []).find(x => x.id === clienteId);
      if (!c || !c.conta) throw new Erro("Esse cliente não tem conta no site.", 404);
      const dd = c.conta.dados || {};
      c.nasc = c.nasc || dd.nasc || ""; c.email = c.email || dd.email || "";
      if (dd.optin !== undefined) c.optin = dd.optin;
      c.conta = { id: c.conta.id, criado: c.conta.criado, confirmada: true, desde: c.conta.desde };
      // os horários que essa conta marcou enquanto esperava passam a ser do cadastro
      if (c.conta.id) {
        await q(`UPDATE ${this.S}.agendamentos SET doc = jsonb_set(doc, '{clienteId}', to_jsonb($1::text)) WHERE doc->>'conta' = $2`, [c.id, c.conta.id]);
        // faltas de quando a conta esperava confirmação passam a contar no cadastro
        const fal = await q(`SELECT id, data FROM ${this.S}.agendamentos WHERE doc->>'conta' = $1 AND status = 'faltou'`, [c.conta.id]);
        c.faltas = c.faltas || [];
        fal.rows.forEach(f => { if (!c.faltas.some(x => x.ag === f.id)) c.faltas.push({ data: f.data, ag: f.id }); });
      }
      await this.auditar(q, quem, "conta-confirmada", clienteId, {});
      return this.gravarGestao(q, doc, versao, quem);
    });
    this.aoMudar({ tipo: "gestao", versao: v });
  }

  /* o suporte apaga a conta (ex.: cliente esqueceu a senha ou alguém criou conta com o número de outra pessoa) */
  async contaRemover(quem, clienteId) {
    if (!ehEquipe(quem)) throw new Erro("Sem permissão.", 403);
    if (!R.eId(clienteId)) throw new Erro("Cliente inválido.", 400);
    const v = await this.db.tx(async q => {
      const { doc, versao } = await this.lerGestao(q, true);
      const c = (doc.clientes || []).find(x => x.id === clienteId);
      // conta que nem foi confirmada: os horários futuros dela são cancelados (senão ficariam sem dono e cairiam no cadastro do número)
      if (c && R.naoConfirmada(c) && c.conta.id) {
        const fut = await q(`SELECT id, doc FROM ${this.S}.agendamentos WHERE doc->>'conta' = $1 AND data >= $2 AND status IN ('confirmado', 'aguardando') FOR UPDATE`, [c.conta.id, R.hojeISO()]);
        for (const { id, doc: a } of fut.rows) {
          const novo = { ...a, status: "cancelado", canceladoPor: "barbearia", hist: [...(a.hist || []), [Date.now(), "cancelado"]].slice(-50) };
          if (a.sinal && a.sinal.status === "pendente") novo.sinal = { ...a.sinal, status: "cancelado" };
          if (a.sinal && a.sinal.status === "pago") novo.sinal = { ...a.sinal, status: "devolver" };
          await q(`UPDATE ${this.S}.agendamentos SET status = 'cancelado', doc = $1::jsonb, atualizado = now() WHERE id = $2`, [JSON.stringify(novo), id]);
        }
        if (fut.rows.length) this.aoMudar({ tipo: "status" });
      }
      await q(`DELETE FROM ${this.S}.contas_cliente WHERE cliente_id = $1`, [clienteId]);
      if (c) delete c.conta;
      await this.auditar(q, quem, "conta-removida", clienteId, {});
      return this.gravarGestao(q, doc, versao, quem);
    });
    this.aoMudar({ tipo: "gestao", versao: v });
  }

  /* ---------- estado inicial de cada página ---------- */
  async estado(quem) {
    const { S } = this;
    const { doc, versao } = await this.lerGestao(this.db.query);
    const hoje = R.hojeISO();
    let gestao, ags;
    const futuros = async () => (await this.db.query(`SELECT doc FROM ${S}.agendamentos WHERE data >= $1 ORDER BY data, inicio`, [R.somaDias(hoje, -1)])).rows.map(r => r.doc);
    if (ehEquipe(quem)) {
      const us = await this.db.query(`SELECT id, nome, login, perfil, prof, ativo, senha_hash IS NOT NULL AS tem_senha FROM ${S}.usuarios ORDER BY id`);
      gestao = R.clone(doc);
      const perm = new Map((doc.usuarios || []).map(u => [u.id, u.permissoes]));
      gestao.usuarios = us.rows.map(r => { const { tipo, ...u } = linhaParaUsuario(r); return { ...u, permissoes: perm.get(r.id) || [], senha: "", senhaH: r.tem_senha ? "no-servidor" : "" }; });
      ags = (await this.db.query(`SELECT doc FROM ${S}.agendamentos WHERE data >= $1 ORDER BY data, inicio`, [R.somaDias(hoje, -120)])).rows.map(r => r.doc);
    } else if (ehBarbeiro(quem)) {
      gestao = R.docBarbeiro(doc, quem);
      ags = (await this.db.query(`SELECT doc FROM ${S}.agendamentos WHERE data >= $1 ORDER BY data, inicio`, [R.somaDias(hoje, -120)])).rows
        .map(r => (r.doc.barbeiro === quem.prof ? r.doc : (r.doc.data >= R.somaDias(hoje, -1) ? R.anonimo(r.doc) : null))).filter(Boolean);
    } else if (ehCliente(quem)) {
      gestao = R.docCliente(doc, quem);
      ags = (await futuros()).map(a => (R.doCliente(a, quem) ? a : R.STATUS_LIVRAM.includes(a.status) ? null : R.anonimo(a))).filter(Boolean);
    } else {
      gestao = R.docPublico(doc);
      ags = (await futuros()).filter(a => !R.STATUS_LIVRAM.includes(a.status)).map(R.anonimo);
    }
    let bls = (await this.db.query(`SELECT id, data, barbeiro, inicio, fim, motivo FROM ${S}.bloqueios WHERE data >= $1 ORDER BY data, inicio`, [R.somaDias(hoje, -1)])).rows;
    if (!ehEquipe(quem)) bls = bls.map(b => (ehBarbeiro(quem) && b.barbeiro === quem.prof ? b : { ...b, motivo: "" }));
    let eu = null;
    if (ehUsuario(quem)) { const { tipo, ...u } = quem; eu = u; }
    else if (ehCliente(quem)) eu = { cliente: true, id: quem.id, nome: quem.nome, confirmada: quem.conta.confirmada };
    return { eu, versao, gestao, agenda: { agendamentos: ags, bloqueios: bls, criadoEm: hoje }, push: this.push && this.push.ativo ? this.push.chave : null };
  }

  /* ---------- agenda ---------- */
  async conflito(q, doc, data, barbeiro, inicio, fim, ignorar) {
    if (R.folgaEm(doc, data, barbeiro)) return "Este dia está fechado para esse barbeiro (folga, férias ou feriado). Escolha outro dia ou outro barbeiro.";
    if (R.foraDaFaixa(R.profissional(doc, barbeiro), inicio, fim)) return "Esse barbeiro não atende nesse horário. Escolha outro.";
    const a = await q(`SELECT 1 FROM ${this.S}.agendamentos WHERE data = $1 AND barbeiro = $2 AND status NOT IN ('cancelado', 'faltou')
                        AND inicio < $4 AND fim > $3 AND id <> $5 LIMIT 1`, [data, barbeiro, inicio, fim, ignorar || ""]);
    if (a.rows.length) return "Esse horário acabou de ser reservado por outra pessoa. Escolha outro.";
    const b = await q(`SELECT 1 FROM ${this.S}.bloqueios WHERE data = $1 AND barbeiro = $2 AND inicio < $4 AND fim > $3 LIMIT 1`, [data, barbeiro, inicio, fim]);
    if (b.rows.length) return "Esse horário não está disponível. Escolha outro.";
    return null;
  }

  async criarAgendamento(quem, corpo) {
    if (ehBarbeiro(quem)) throw new Erro("O app do barbeiro não cria agendamentos.", 403);
    const { S } = this;
    const b = corpo || {};
    const res = await this.db.tx(async q => {
      const { doc, versao } = await this.lerGestao(q, true); // uma reserva por vez: ninguém pega o mesmo horário
      const m = R.montarAgendamento(doc, b, ehEquipe(quem) ? quem : (ehCliente(quem) ? quem : null));
      if (m.erro) throw new Erro(m.erro, m.status);
      const ag = m.ag;
      const pendente = ehCliente(quem) && !quem.conta.confirmada;
      if (ehCliente(quem)) {
        // com conta: WhatsApp da conta e a marca da conta (código só dela, gravado só aqui)
        ag.fone = quem.fone;
        ag.conta = quem.conta.id || uid("ct");
        // conta ainda não confirmada: o horário não entra no cadastro do dono do número (fidelidade, histórico, faltas)
        if (pendente) ag.clienteId = null;
      }
      const f9 = R.fone9(ag.fone);
      if (!ehEquipe(quem)) {
        // cliente bloqueado pelo dono (faltas ou agendamento falso) não agenda pelo site
        const cad = (doc.clientes || []).find(x => R.fone9(x.fone) === f9 || (ehCliente(quem) && x.id === quem.id));
        if (cad && cad.bloqueado) throw new Erro("Não foi possível concluir o agendamento pelo site. Fale com a barbearia no WhatsApp.", 403);
        // um mesmo número não ocupa a agenda inteira
        const fut = (await q(`SELECT doc FROM ${S}.agendamentos WHERE data >= $1 AND status IN ('confirmado', 'aguardando')`, [R.hojeISO()])).rows
          .filter(r => r.doc.id !== b.ignorar && (pendente
            ? R.daConta(r.doc, quem)
            // horários de conta ainda não confirmada não contam contra o dono verdadeiro do número
            : (R.fone9(r.doc.fone) === f9 && !R.deContaPendente(r.doc, doc.clientes)) || (ehCliente(quem) && r.doc.clienteId === quem.id))).length;
        if (fut >= MAX_FUTUROS_POR_FONE) throw new Erro("Você já tem horários marcados. Para marcar mais, fale com a barbearia no WhatsApp.", 409);
      }
      // remarcação pelo cliente: o horário antigo é liberado na mesma transação
      let antigo = null;
      if (b.ignorar !== undefined) {
        if (!ehCliente(quem)) throw new Erro("Para remarcar, entre na sua conta.", 401);
        if (!R.eId(b.ignorar)) throw new Erro("Agendamento inválido.", 400);
        const r = await q(`SELECT doc FROM ${S}.agendamentos WHERE id = $1 FOR UPDATE`, [b.ignorar]);
        antigo = r.rows[0] && r.rows[0].doc;
        if (!antigo || !R.doCliente(antigo, quem) || antigo.status !== "confirmado" || !R.prazoCliente(doc, antigo).remarcar)
          throw new Erro("Esse horário mudou ou o prazo para remarcar passou. Fale com a barbearia no WhatsApp.", 409);
        // o sinal vai junto e mantém o prazo original (remarcar não estica a reserva sem pagar)
        if (antigo.sinal && ["pago", "pendente"].includes(antigo.sinal.status)) ag.sinal = { ...antigo.sinal };
      }
      await q(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`${S}|${ag.data}|${ag.barbeiro}`]);
      const choque = await this.conflito(q, doc, ag.data, ag.barbeiro, ag.inicio, ag.fim, antigo ? antigo.id : null);
      if (choque) throw new Erro(choque, 409);
      let novaVersao = null;
      // quem agenda pelo site entra no cadastro de clientes (o mesmo que a gestão fazia no aparelho)
      if (!ag.clienteId && !pendente) {
        let c = (doc.clientes || []).find(x => R.fone9(x.fone) === f9);
        if (!c) {
          c = { id: uid("c"), nome: ag.cliente, fone: ag.fone, nasc: "", email: "", optin: true, push: false, origem: ag.origem === "site" ? "Site" : "Balcão", obs: "", criado: R.hojeISO() };
          doc.clientes = doc.clientes || [];
          doc.clientes.push(c);
          novaVersao = true;
        }
        ag.clienteId = c.id;
      }
      await q(`INSERT INTO ${S}.agendamentos (id, data, inicio, fim, barbeiro, status, doc) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
        [ag.id, ag.data, ag.inicio, ag.fim, ag.barbeiro, ag.status, JSON.stringify(ag)]);
      if (antigo) {
        const velho = { ...antigo, status: "cancelado", canceladoPor: "cliente", remarcadoPara: ag.id, hist: [...(antigo.hist || []), [Date.now(), "cancelado"]].slice(-50) };
        if (antigo.sinal) velho.sinal = { ...antigo.sinal, status: "transferido" };
        await q(`UPDATE ${S}.agendamentos SET status = 'cancelado', doc = $1::jsonb, atualizado = now() WHERE id = $2`, [JSON.stringify(velho), antigo.id]);
        antigo = velho;
      }
      if (novaVersao) novaVersao = await this.gravarGestao(q, doc, versao, quem);
      await this.auditar(q, quem, antigo ? "remarcou" : "agendou", ag.id, { data: ag.data, inicio: ag.inicio, barbeiro: ag.barbeiro, origem: ag.origem, de: antigo ? antigo.id : undefined });
      return { ag, antigo, versao: novaVersao };
    });
    this.aoMudar({ tipo: "novo", id: res.ag.id });
    if (res.antigo) this.aoMudar({ tipo: "status", id: res.antigo.id });
    if (res.versao) this.aoMudar({ tipo: "gestao", versao: res.versao });
    // aviso no celular da equipe e do barbeiro (mesmo com o app fechado) e assinatura do cliente para o lembrete
    if (this.push) {
      const a = res.ag;
      if (!ehEquipe(quem)) this.push.paraEquipe(a.barbeiro, { titulo: res.antigo ? "Horário remarcado · Meu Nobre" : "Novo agendamento · Meu Nobre", corpo: `${a.cliente} · ${dBR(a.data)} às ${hhmm(a.inicio)}`, url: "painel.html" }).catch(e => console.warn("[push]", e.message));
      // só quem entrou na conta liga o celular ao cadastro (um visitante poderia usar o número de outra pessoa)
      if (ehCliente(quem) && quem.conta.confirmada && b.push && assinaturaValida(b.push)) this.push.assinar(b.push, { clienteId: quem.id }).catch(e => console.warn("[push]", e.message));
    }
    return { ag: res.ag, antigo: res.antigo };
  }

  /* efeitos no financeiro e no cadastro decididos pelo servidor:
     - falta (qualquer perfil): sinal pago fica retido e entra no financeiro; a falta vai para o cadastro
     - app do barbeiro: sinal pago que ele marca como retido entra no financeiro
     (a gestão no modo servidor não lança isso no aparelho, para não sair em dobro) */
  efeitos(doc, antes, depois, quem) {
    let mudou = false;
    const virouFalta = depois.status === "faltou" && antes.status !== "faltou";
    // compara com o sinal já mudado neste pedido (ex.: "recebeu o Pix" e "faltou" juntos também lançam)
    const pagoAntes = !!(depois.sinal && (depois.sinal.status === "pago" || (antes.sinal && antes.sinal.status === "pago")));
    if (virouFalta && depois.sinal && depois.sinal.status === "pago") depois.sinal = { ...depois.sinal, status: "retido" };
    if (pagoAntes && depois.sinal.status === "retido" && (!antes.sinal || antes.sinal.status !== "retido") && (virouFalta || ehBarbeiro(quem) || depois.status === "cancelado")) {
      doc.lancamentos = doc.lancamentos || [];
      if (!doc.lancamentos.some(l => l.ref === depois.id && /^Sinal retido/.test(l.desc || ""))) {
        doc.lancamentos.push({ id: uid("lc"), data: depois.status === "faltou" ? depois.data : R.hojeISO(), tipo: "E", desc: `Sinal retido (${depois.status === "faltou" ? "falta" : "cancelamento"}) · ${depois.cliente}`, valor: depois.sinal.valor, conta: "banco", categoria: "Atendimentos", ref: depois.id });
        mudou = true;
      }
    }
    // falta de quem usa conta ainda não confirmada não vai para o cadastro do dono verdadeiro do número
    if (virouFalta && !R.deContaPendente(depois, doc.clientes)) {
      const c = (doc.clientes || []).find(x => x.id === depois.clienteId) || (doc.clientes || []).find(x => R.fone9(x.fone) === R.fone9(depois.fone));
      if (c) { c.faltas = c.faltas || []; if (!c.faltas.some(f => f.ag === depois.id)) { c.faltas.push({ data: depois.data, ag: depois.id }); mudou = true; } }
    }
    return mudou;
  }

  async mudarAgendamento(quem, id, corpo) {
    if (!ehEquipe(quem) && !ehBarbeiro(quem)) throw new Erro("Entre com seu usuário.", 401);
    if (!R.eId(id)) throw new Erro("Agendamento inválido.", 400);
    const { S } = this;
    const res = await this.db.tx(async q => {
      // ordem fixa das travas (gestão, depois agendamento), igual a cancelar e remarcar: evita travamento cruzado
      const g = await this.lerGestao(q, true);
      const r = await q(`SELECT doc FROM ${S}.agendamentos WHERE id = $1 FOR UPDATE`, [id]);
      if (!r.rows.length) throw new Erro("Agendamento não encontrado.", 404);
      const atual = r.rows[0].doc;
      if (ehBarbeiro(quem) && atual.barbeiro !== quem.prof) throw new Erro("Esse atendimento é de outro barbeiro.", 403);
      const v = R.validarMudanca(atual, corpo);
      if (v.erro) throw new Erro(v.erro, v.status);
      // o barbeiro só faz o caminho normal do sinal: recebeu (pendente → pago), cliente faltou ou desistiu (pago → retido), usou na comanda
      if (ehBarbeiro(quem) && v.patch.sinal && v.patch.sinal.status !== atual.sinal.status) {
        // "devolver": a barbearia cancelou, ou o cliente pediu dentro do prazo de devolução
        const ok = { pendente: ["pago", "cancelado"], pago: ["retido", "usado", "devolver"] }[atual.sinal.status] || [];
        if (!ok.includes(v.patch.sinal.status)) throw new Erro("Essa mudança no sinal é feita pela recepção.", 403);
        // devolver ou cancelar o sinal só junto com o cancelamento do horário
        if (["devolver", "cancelado"].includes(v.patch.sinal.status) && (v.patch.status || atual.status) !== "cancelado") throw new Erro("Para isso, cancele o horário.", 409);
        // reter o sinal só com o horário cancelado ou com falta (senão a comanda cobraria o cliente de novo)
        if (v.patch.sinal.status === "retido" && !["cancelado", "faltou"].includes(v.patch.status || atual.status)) throw new Erro("Para reter o sinal, marque falta ou cancele o horário.", 409);
      }
      // sinal retido voltando para pago: só o dono, o gerente ou o administrador, e o lançamento "Sinal retido" é estornado
      // (senão o mesmo dinheiro contaria duas vezes: no financeiro e de novo na comanda)
      let estornou = false;
      if (v.patch.sinal && atual.sinal && atual.sinal.status === "retido" && v.patch.sinal.status === "pago") {
        if (!ehEquipe(quem) || !["Administrador", "Dono", "Gerente"].includes(quem.perfil)) throw new Erro("Só o dono ou o gerente desfaz um sinal retido.", 403);
        const antes = (g.doc.lancamentos || []).length;
        g.doc.lancamentos = (g.doc.lancamentos || []).filter(l => !(l.ref === atual.id && /^Sinal retido/.test(l.desc || "")));
        estornou = g.doc.lancamentos.length !== antes;
      }
      // cancelar de novo um horário já cancelado (duas telas ao mesmo tempo): recusa, para não mexer no sinal duas vezes
      if (v.patch.status === "cancelado" && atual.status === "cancelado") throw new Erro("Esse horário já foi cancelado. Atualize a tela.", 409);
      const novo = { ...atual, ...v.patch };
      if (v.patch.status && v.patch.status !== atual.status) {
        novo.hist = [...(atual.hist || []), [Date.now(), v.patch.status]].slice(-50);
        if (v.patch.status === "atendimento" && v.patch.iniciou === undefined) novo.iniciou = minAgora();
        // voltar um horário cancelado para a agenda: confere de novo se ele ainda está livre
        if (R.STATUS_LIVRAM.includes(atual.status) && !R.STATUS_LIVRAM.includes(v.patch.status)) {
          const { doc } = await this.lerGestao(q);
          await q(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`${S}|${atual.data}|${atual.barbeiro}`]);
          const choque = await this.conflito(q, doc, atual.data, atual.barbeiro, atual.inicio, atual.fim, atual.id);
          if (choque) throw new Erro(choque, 409);
        }
      }
      let versao = null;
      if (this.efeitos(g.doc, atual, novo, quem) || estornou) versao = await this.gravarGestao(q, g.doc, g.versao, quem);
      await q(`UPDATE ${S}.agendamentos SET status = $1, doc = $2::jsonb, atualizado = now() WHERE id = $3`, [novo.status, JSON.stringify(novo), id]);
      await this.auditar(q, quem, "mudou-agendamento", id, v.patch.sinal ? { ...v.patch, sinal: v.patch.sinal.status } : v.patch);
      return { novo, versao };
    });
    this.aoMudar({ tipo: "status", id });
    if (res.versao) this.aoMudar({ tipo: "gestao", versao: res.versao });
    return res.novo;
  }

  /* o cliente cancela pela área dele: prazo e destino do sinal decididos aqui, não no navegador */
  async cancelarPeloCliente(quem, id) {
    if (!ehCliente(quem)) throw new Erro("Entre na sua conta.", 401);
    if (!R.eId(id)) throw new Erro("Agendamento inválido.", 400);
    const { S } = this;
    const res = await this.db.tx(async q => {
      const g = await this.lerGestao(q, true);
      const r = await q(`SELECT doc FROM ${S}.agendamentos WHERE id = $1 FOR UPDATE`, [id]);
      const a = r.rows[0] && r.rows[0].doc;
      if (!a || !R.doCliente(a, quem)) throw new Erro("Agendamento não encontrado.", 404);
      if (a.status !== "confirmado" || !R.prazoCliente(g.doc, a).cancelar) throw new Erro("O prazo para cancelar pelo site já passou. Fale com a barbearia no WhatsApp.", 409);
      const novo = { ...a, status: "cancelado", canceladoPor: "cliente", hist: [...(a.hist || []), [Date.now(), "cancelado"]].slice(-50) };
      let versao = null;
      if (a.sinal && a.sinal.status === "pendente") novo.sinal = { ...a.sinal, status: "cancelado" };
      if (a.sinal && a.sinal.status === "pago") {
        if (R.sinalDevolvivel(g.doc, a)) novo.sinal = { ...a.sinal, status: "devolver" };
        else {
          novo.sinal = { ...a.sinal, status: "retido" };
          g.doc.lancamentos = g.doc.lancamentos || [];
          if (!g.doc.lancamentos.some(l => l.ref === a.id && /^Sinal retido/.test(l.desc || ""))) g.doc.lancamentos.push({ id: uid("lc"), data: R.hojeISO(), tipo: "E", desc: `Sinal retido (cancelamento fora do prazo) · ${a.cliente}`, valor: a.sinal.valor, conta: "banco", categoria: "Atendimentos", ref: a.id });
          versao = await this.gravarGestao(q, g.doc, g.versao, quem);
        }
      }
      await q(`UPDATE ${S}.agendamentos SET status = 'cancelado', doc = $1::jsonb, atualizado = now() WHERE id = $2`, [JSON.stringify(novo), id]);
      await this.auditar(q, quem, "cliente-cancelou", id, { sinal: novo.sinal ? novo.sinal.status : null });
      return { novo, versao };
    });
    this.aoMudar({ tipo: "status", id });
    if (res.versao) this.aoMudar({ tipo: "gestao", versao: res.versao });
    if (this.push) this.push.paraEquipe(res.novo.barbeiro, { titulo: "Horário cancelado pelo cliente", corpo: `${res.novo.cliente} · ${dBR(res.novo.data)} às ${hhmm(res.novo.inicio)}`, url: "painel.html" }).catch(() => {});
    return res.novo;
  }

  async bloquear(quem, corpo) {
    const b = corpo || {};
    if (!ehEquipe(quem) && !ehBarbeiro(quem)) throw new Erro("Entre com seu usuário.", 401);
    if (!R.eData(b.data) || !R.eId(b.barbeiro) || !Number.isInteger(b.inicio) || !Number.isInteger(b.fim) || b.inicio < 0 || b.fim > 1440 || b.fim <= b.inicio) throw new Erro("Bloqueio inválido.", 400);
    if (ehBarbeiro(quem) && b.barbeiro !== quem.prof) throw new Erro("Você só bloqueia a sua agenda.", 403);
    const bl = { id: uid("bl"), data: b.data, barbeiro: b.barbeiro, inicio: b.inicio, fim: b.fim, motivo: R.texto(b.motivo, 80) || "Bloqueado" };
    await this.db.tx(async q => {
      await q(`INSERT INTO ${this.S}.bloqueios (id, data, barbeiro, inicio, fim, motivo) VALUES ($1, $2, $3, $4, $5, $6)`, [bl.id, bl.data, bl.barbeiro, bl.inicio, bl.fim, bl.motivo]);
      await this.auditar(q, quem, "bloqueou", bl.id, bl);
    });
    this.aoMudar({ tipo: "bloqueio" });
    return bl;
  }

  async desbloquear(quem, id) {
    if (!ehEquipe(quem) && !ehBarbeiro(quem)) throw new Erro("Entre com seu usuário.", 401);
    if (!R.eId(id)) throw new Erro("Bloqueio inválido.", 400);
    await this.db.tx(async q => {
      const r = await q(`SELECT barbeiro FROM ${this.S}.bloqueios WHERE id = $1 FOR UPDATE`, [id]);
      if (!r.rows.length) return;
      if (ehBarbeiro(quem) && r.rows[0].barbeiro !== quem.prof) throw new Erro("Você só libera a sua agenda.", 403);
      await q(`DELETE FROM ${this.S}.bloqueios WHERE id = $1`, [id]);
      await this.auditar(q, quem, "desbloqueou", id, {});
    });
    this.aoMudar({ tipo: "bloqueio" });
  }

  /* Sinal Pix sem pagamento dentro do prazo: o horário volta a ficar livre. Roda a cada 30 s. */
  async expirarSinais() {
    const agora = Date.now();
    const lista = await this.db.tx(async q => {
      const r = await q(`SELECT id, doc FROM ${this.S}.agendamentos WHERE status = 'confirmado' AND doc->'sinal'->>'status' = 'pendente'
                          AND (doc->'sinal'->>'expira')::bigint < $1 FOR UPDATE`, [agora]);
      for (const { id, doc } of r.rows) {
        const novo = { ...doc, status: "cancelado", canceladoPor: "sinal", sinal: { ...doc.sinal, status: "expirado" }, hist: [...(doc.hist || []), [agora, "cancelado"]].slice(-50) };
        await q(`UPDATE ${this.S}.agendamentos SET status = 'cancelado', doc = $1::jsonb, atualizado = now() WHERE id = $2`, [JSON.stringify(novo), id]);
        await this.auditar(q, null, "sinal-expirou", id, {});
      }
      return r.rows.map(x => x.doc);
    });
    if (lista.length) {
      this.aoMudar({ tipo: "status" });
      if (this.push) for (const a of lista) this.push.paraEquipe(a.barbeiro, { titulo: "Horário liberado (sinal não pago)", corpo: `${a.cliente} · ${dBR(a.data)} às ${hhmm(a.inicio)}. Se ele pagou, confira o Pix e remarque.`, url: "gestao.html" }).catch(() => {});
    }
    return lista.map(a => a.id);
  }

  /* Lembrete automático por push antes do horário (Gestão → Automações → Lembrete, canal push). Roda a cada minuto. */
  async enviarLembretes() {
    if (!this.push || !this.push.ativo || this.lembrando) return 0;
    this.lembrando = true;
    try { return await this.rodarLembretes(); } finally { this.lembrando = false; }
  }

  async rodarLembretes() {
    const { doc } = await this.lerGestao(this.db.query);
    const L = (doc.automacoes || {}).lembrete;
    if (!L || !L.ativo || L.canal !== "push") return 0;
    const horas = Math.max(1, Math.min(24, +L.horas || 2));
    const hoje = R.hojeISO(), agora = minAgora();
    const r = await this.db.query(`SELECT id, doc FROM ${this.S}.agendamentos WHERE data = $1 AND status = 'confirmado' AND inicio > $2 AND inicio <= $3 AND NOT (doc ? 'lembreteEm')`,
      [hoje, agora, agora + horas * 60]);
    let n = 0;
    for (const { id, doc: a } of r.rows) {
      const prof = R.profissional(doc, a.barbeiro);
      const msg = String(L.msg || "Seu horário na Meu Nobre é hoje às {hora}.").replace(/\{nome\}/g, String(a.cliente).split(" ")[0]).replace(/\{hora\}/g, hhmm(a.inicio)).replace(/\{barbeiro\}/g, prof ? prof.nome.split(" ")[0] : "");
      // marca antes de enviar: nunca sai lembrete em dobro
      const marcou = await this.db.query(`UPDATE ${this.S}.agendamentos SET doc = jsonb_set(doc, '{lembreteEm}', to_jsonb($1::bigint)) WHERE id = $2 AND NOT (doc ? 'lembreteEm') RETURNING id`, [Date.now(), id]);
      if (!marcou.rows.length) continue;
      const enviados = await this.push.paraCliente(a.clienteId, { titulo: "Lembrete · Meu Nobre", corpo: msg, url: "index.html" });
      await this.db.tx(async q => {
        if (enviados) {
          const g = await this.lerGestao(q, true);
          g.doc.envios = g.doc.envios || [];
          g.doc.envios.push({ id: uid("en"), data: hoje, hora: minAgora(), auto: "lembrete:" + id, clienteId: a.clienteId, canal: "push", status: "enviado", msg });
          const v = await this.gravarGestao(q, g.doc, g.versao, null);
          this.aoMudar({ tipo: "gestao", versao: v });
        }
      });
      n += enviados;
    }
    return n;
  }

  async limparSessoes() {
    await this.db.query(`DELETE FROM ${this.S}.sessoes WHERE expira < now()`);
    await this.db.query(`DELETE FROM ${this.S}.sessoes_cliente WHERE expira < now()`);
    await this.db.query(`DELETE FROM ${this.S}.auditoria WHERE quando < now() - interval '400 days'`);
  }

  /* ---------- gestão (cadastros, comandas, caixa, financeiro...) ---------- */
  async salvarGestao(quem, corpo, tamanho) {
    if (!ehEquipe(quem)) throw new Erro(quem ? "Sem permissão." : "Entre com seu usuário.", quem ? 403 : 401);
    const { doc: novo, base } = corpo || {};
    if (!novo || typeof novo !== "object" || Array.isArray(novo) || novo.versao !== 8) throw new Erro("Dados da gestão inválidos.", 400);
    if (tamanho > TAM_MAX_GESTAO) throw new Erro("Dados grandes demais.", 413);
    for (const k of LISTAS_OBRIGATORIAS) if (!Array.isArray(novo[k])) throw new Erro(`Dados da gestão inválidos (${k}).`, 400);
    if (!novo.negocio || !novo.config || typeof novo.negocio !== "object" || typeof novo.config !== "object") throw new Erro("Dados da gestão inválidos.", 400);
    if (!Number.isInteger(base) || base < 1) throw new Erro("Versão inválida. Recarregue a página.", 400);
    const { S } = this;
    const res = await this.db.tx(async q => {
      const { doc: atual, versao } = await this.lerGestao(q, true);
      const permissoes = ((atual.usuarios || []).find(u => u.id === quem.id) || {}).permissoes || [];
      const chefe = ["Administrador", "Dono", "Gerente"].includes(quem.perfil);
      const podeFinanceiro = chefe || permissoes.includes("financeiro");
      const podeRegras = chefe || permissoes.includes("regras");
      // junção de três vias: o que outro aparelho salvou depois da cópia deste não se perde
      let final = novo, juntou = false;
      if (base !== versao) {
        const rb = await q(`SELECT doc FROM ${S}.gestao_versoes WHERE versao = $1`, [base]);
        if (!rb.rows.length) throw new Erro("Esta tela ficou muito tempo sem atualizar. Recarregue a página e refaça a última alteração.", 409);
        final = mesclar(rb.rows[0].doc, atual, novo, { naoApagar: c => !podeFinanceiro && LISTAS_FINANCEIRAS.includes(c) });
        juntou = true;
      }
      if (!podeFinanceiro && protegerFinanceiro(atual, final)) juntou = true;
      // regras do agendamento e chave Pix: só quem tem a permissão (ninguém desvia o sinal para outra chave)
      if (!podeRegras && final.config && atual.config && JSON.stringify(final.config.regras) !== JSON.stringify(atual.config.regras)) { final.config.regras = atual.config.regras; juntou = true; }
      // usuários: só o dono ou o administrador mudam; a senha nunca vem por aqui
      const podeUsuarios = R.GERENCIAM_USUARIOS.includes(quem.perfil);
      const linhas = (await q(`SELECT id, login, nome, perfil, prof, ativo FROM ${S}.usuarios`)).rows;
      const porId = new Map(linhas.map(r => [r.id, r]));
      if (podeUsuarios) {
        const vistos = new Set();
        for (const u of R.semSegredos(novo.usuarios)) {
          if (!u || !R.eId(u.id) || vistos.has(u.id)) throw new Erro("Usuário inválido.", 400);
          vistos.add(u.id);
          const login = R.texto(u.login, 40).toLowerCase();
          if (!/^[a-z0-9._-]{3,40}$/.test(login)) throw new Erro("Usuário: pelo menos 3 letras ou números, sem espaço.", 400);
          if (!R.PERFIS_VALIDOS.includes(u.perfil)) throw new Erro("Perfil inválido.", 400);
          const nome = R.texto(u.nome, 80) || login;
          const prof = u.perfil === "Barbeiro" && R.eId(u.prof) ? u.prof : null;
          const ativo = u.ativo !== false;
          const antes = porId.get(u.id);
          const mexeAdmin = (antes && antes.perfil === "Administrador") || u.perfil === "Administrador";
          const mudou = !antes || antes.login !== login || antes.nome !== nome || antes.perfil !== u.perfil || (antes.prof || null) !== prof || antes.ativo !== ativo;
          if (mexeAdmin && mudou && quem.perfil !== "Administrador") throw new Erro("Só o administrador do sistema muda esse acesso.", 403);
          if (u.id === quem.id && !ativo) throw new Erro("Você não pode desativar o próprio acesso.", 400);
          if (!mudou) continue;
          try {
            await q(`INSERT INTO ${S}.usuarios (id, login, nome, perfil, prof, ativo) VALUES ($1, $2, $3, $4, $5, $6)
                     ON CONFLICT (id) DO UPDATE SET login = EXCLUDED.login, nome = EXCLUDED.nome, perfil = EXCLUDED.perfil, prof = EXCLUDED.prof, ativo = EXCLUDED.ativo`,
              [u.id, login, nome, u.perfil, prof, ativo]);
          } catch (e) {
            if (e && e.code === "23505") throw new Erro("Esse usuário já existe. Escolha outro.", 409);
            throw e;
          }
          if (!ativo || (antes && antes.perfil !== u.perfil)) await q(`DELETE FROM ${S}.sessoes WHERE usuario_id = $1`, [u.id]);
          await this.auditar(q, quem, antes ? "mudou-usuario" : "criou-usuario", login, { perfil: u.perfil, ativo });
        }
        // quem sumiu da lista fica desativado (nunca apagado: o histórico guarda quem fez o quê)
        for (const r of linhas) {
          if (vistos.has(r.id) || !r.ativo) continue;
          if (r.perfil === "Administrador" && quem.perfil !== "Administrador") continue;
          if (r.id === quem.id) continue;
          await q(`UPDATE ${S}.usuarios SET ativo = false WHERE id = $1`, [r.id]);
          await q(`DELETE FROM ${S}.sessoes WHERE usuario_id = $1`, [r.id]);
          await this.auditar(q, quem, "desativou-usuario", r.login, {});
        }
      }
      const finais = (await q(`SELECT id, login, nome, perfil, prof, ativo FROM ${S}.usuarios ORDER BY id`)).rows;
      const perm = new Map(((podeUsuarios ? novo.usuarios : atual.usuarios) || []).map(u => [u && u.id, Array.isArray(u && u.permissoes) ? u.permissoes.filter(p => typeof p === "string").slice(0, 20) : []]));
      final.usuarios = finais.map(r => { const { tipo, ...u } = linhaParaUsuario(r); return { ...u, permissoes: perm.get(r.id) || [] }; });
      // contas de clientes: a marca "tem conta" vem do servidor, não do aparelho
      const contas = new Map((await q(`SELECT cliente_id, criada FROM ${S}.contas_cliente`)).rows.map(r => [r.cliente_id, r.criada]));
      const contaAtual = new Map((atual.clientes || []).filter(c => c.conta).map(c => [c.id, c.conta]));
      (final.clientes || []).forEach(c => { if (!c || typeof c !== "object") return; if (contas.has(c.id)) c.conta = contaAtual.get(c.id) || { criado: R.hojeISO() }; else delete c.conta; });
      const nova = await this.gravarGestao(q, final, versao, quem);
      await this.auditar(q, quem, "salvou-gestao", null, { base, versao: nova, juntou });
      return { versao: nova, juntou };
    });
    this.aoMudar({ tipo: "gestao", versao: res.versao });
    return { versao: res.versao, acrescentou: res.juntou };
  }

  /* ---------- avaliação pelo link enviado ao cliente ---------- */
  async avaliar(quem, corpo) {
    const b = corpo || {};
    const nota = b.nota;
    if (!Number.isInteger(nota) || nota < 1 || nota > 5) throw new Erro("Escolha de 1 a 5 estrelas.", 400);
    const res = await this.db.tx(async q => {
      const { doc, versao } = await this.lerGestao(q, true);
      const c = R.eId(b.comanda) ? (doc.comandas || []).find(x => x.id === b.comanda) : null;
      if (c && (doc.avaliacoes || []).some(a => a.comanda === c.id)) throw new Erro("Este atendimento já foi avaliado. Obrigado!", 409);
      const nome = R.texto(b.nome, 60);
      if (!c && nome.length < 2 && !ehCliente(quem)) throw new Erro("Diga seu nome.", 400);
      if (!c && (doc.avaliacoes || []).filter(a => !a.comanda && a.data === R.hojeISO()).length >= MAX_AVALIACOES_SEM_ATENDIMENTO_DIA) throw new Erro("Muitas avaliações hoje. Tente amanhã.", 429);
      const a = { id: uid("av"), data: R.hojeISO(), comanda: c ? c.id : null, clienteId: c ? c.clienteId : (ehCliente(quem) ? quem.id : null), clienteNome: c ? c.clienteNome : (nome || (quem && quem.nome) || "Cliente"),
        profissional: c ? c.profissional : null, nota, comentario: R.texto(b.comentario, 500), publicar: !!b.publicar, publicado: false, exemplo: false, resposta: "" };
      doc.avaliacoes = doc.avaliacoes || [];
      doc.avaliacoes.push(a);
      const env = c && (doc.envios || []).find(e => e.auto === "avaliacao" && e.ref === c.id);
      if (env) env.status = "respondido";
      const nova = await this.gravarGestao(q, doc, versao, quem);
      await this.auditar(q, quem, "avaliacao", a.id, { nota });
      return { id: a.id, versao: nova };
    });
    this.aoMudar({ tipo: "gestao", versao: res.versao });
    return { id: res.id };
  }

  /* ---------- push ---------- */
  async assinarPush(quem, corpo) {
    if (!this.push || !this.push.ativo) throw new Erro("Avisos indisponíveis.", 503);
    const b = corpo || {};
    const ok = await this.push.assinar(b.sub, { usuarioId: ehUsuario(quem) ? quem.id : null, clienteId: ehCliente(quem) && quem.conta.confirmada ? quem.id : null, ofertas: !ehUsuario(quem) && !!b.ofertas });
    if (!ok) throw new Erro("Assinatura inválida.", 400);
  }

  async campanhaPush(quem, corpo) {
    if (!ehEquipe(quem) || !["Administrador", "Dono", "Gerente"].includes(quem.perfil) && !((await this.permissoes(quem)).includes("marketing"))) throw new Erro("Sem permissão.", 403);
    if (!this.push || !this.push.ativo) return { enviados: 0 };
    const b = corpo || {};
    const titulo = R.texto(b.titulo, 80) || "Meu Nobre", texto = R.texto(b.corpo, 300);
    const img = typeof b.img === "string" && /^assets\/[A-Za-z0-9_\-/.]+\.(jpe?g|png|webp)$/.test(b.img) && !b.img.includes("..") ? b.img : undefined;
    if (!texto) throw new Erro("Escreva a mensagem.", 400);
    const alvo = Array.isArray(b.clientes) ? b.clientes.filter(R.eId).slice(0, 5000) : null;
    const msg = { titulo, corpo: texto, img, url: "index.html" };
    const enviados = alvo ? await this.push.paraClientes(alvo, msg) : await this.push.paraOfertas(msg);
    await this.auditar(this.db.query, quem, "campanha-push", null, { enviados });
    return { enviados };
  }

  async permissoes(quem) {
    const { doc } = await this.lerGestao(this.db.query);
    return ((doc.usuarios || []).find(u => u.id === quem.id) || {}).permissoes || [];
  }
}

module.exports = { Servico, Erro, ehEquipe, ehBarbeiro, ehCliente };
