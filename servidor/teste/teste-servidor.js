"use strict";
/* Teste do servidor com PostgreSQL de verdade (PGlite, em memória). Uso: npm test (dentro de servidor/). */
process.env.TZ = "America/Manaus";
const http = require("http");
const { PGlite } = require("@electric-sql/pglite");
const banco = require("../lib/banco");
const { Servico } = require("../lib/servico");
const Seg = require("../lib/seguranca");
const R = require("../lib/regras");
const { criarApp } = require("../servidor");

let falhas = 0;
const ok = (c, t, x = "") => { console.log((c ? "ok   " : "FALHA") + " " + t + (x ? " -> " + x : "")); if (!c) falhas++; };

async function main() {
  const pg = new PGlite();
  const db = await banco.abrir({ pglite: pg, schema: "meunobre_teste" });
  const servico = new Servico(db);
  await servico.iniciar();
  await servico.iniciar(); // 2ª vez não duplica nada
  const app = criarApp({ servico, limites: { agendar: 1000, avaliar: 1000 } });
  const srv = http.createServer(app);
  await new Promise(r => srv.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const chamar = async (metodo, url, corpo, token, extra = {}) => {
    const h = { ...extra };
    if (corpo !== undefined) h["Content-Type"] = "application/json";
    if (token) h.Authorization = "Bearer " + token;
    const r = await fetch(base + url, { method: metodo, headers: h, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch { /* não é JSON */ }
    return { s: r.status, j, txt, h: r.headers };
  };

  // senhas da equipe (no real: npm run acessos)
  const senhas = { admin: "Adm!n-teste-91", dono: "Dono-teste-42", recepcao: "Recep-teste-17", eliezer: "Eli-teste-55", vinicius: "Vini-teste-66" };
  for (const [login, s] of Object.entries(senhas)) await db.query(`UPDATE ${db.S}.usuarios SET senha_hash = $1 WHERE login = $2`, [await Seg.hashSenha(s), login]);

  /* ---------- 1. semente: dados reais, nada de exemplo ---------- */
  const g0 = (await db.query(`SELECT doc FROM ${db.S}.gestao`)).rows[0].doc;
  ok(g0.clientes.length === 0 && g0.comandas.length === 0 && g0.avaliacoes.length === 0, "semente sem clientes, vendas nem avaliações de exemplo");
  ok(g0.profissionais.map(p => p.nome).join(",") === "Jinor Colmenares,Eliezer Simanca,Vinicius Castro", "equipe real", g0.profissionais.map(p => p.nome).join(","));
  ok(g0.produtos.length === 10 && g0.config.regras.sinal.valor === 50, "10 produtos do dono e sinal de 50%");
  ok(g0.usuarios.every(u => !u.senha && !u.senhaH), "nenhuma senha dentro da gestão");
  ok(!g0.promocoes.some(p => p.site && p.ativo), "nenhuma promoção inventada no site");
  const nUs = (await db.query(`SELECT count(*)::int n FROM ${db.S}.usuarios`)).rows[0].n;
  ok(nUs === 6, "6 acessos criados sem duplicar", String(nUs));

  /* ---------- 2. estado público ---------- */
  let r = await chamar("GET", "/api/estado");
  ok(r.s === 200 && r.j.eu === null && r.j.gestao.usuarios.length === 0 && r.j.gestao.clientes.length === 0, "visitante não recebe usuários nem clientes");
  ok(r.j.gestao.produtos.every(p => p.custo === 0) && r.j.gestao.profissionais.every(p => !p.comissao), "visitante não vê custo nem comissão");
  ok(r.h.get("content-security-policy") && r.h.get("x-content-type-options") === "nosniff", "cabeçalhos de segurança");

  /* ---------- 3. login ---------- */
  r = await chamar("POST", "/api/login", { login: "dono", senha: "errada" });
  ok(r.s === 401, "senha errada recusada");
  r = await chamar("POST", "/api/login", { login: "' OR 1=1 --", senha: "x" });
  ok(r.s === 401, "texto malicioso no login não passa");
  const entrar = async l => (await chamar("POST", "/api/login", { login: l, senha: senhas[l] })).j;
  const dono = await entrar("dono"), recep = await entrar("recepcao"), eli = await entrar("eliezer"), admin = await entrar("admin");
  ok(dono && dono.token && dono.eu.perfil === "Dono", "dono entra");
  ok(eli && eli.eu.perfil === "Barbeiro" && eli.eu.prof === "b1", "barbeiro entra ligado ao profissional");
  r = await chamar("GET", "/api/estado", undefined, "token-falso-aaaaaaaaaaaaaaaaaaaa");
  ok(r.s === 401, "token inválido é recusado");

  /* ---------- 4. agendamento pelo site ---------- */
  const hoje = R.hojeISO();
  let dia = null;
  for (let i = 1; i <= 7 && !dia; i++) { const d = R.somaDias(hoje, i); const h = R.horariosDoDia(g0, d); if (h && h[1] - h[0] >= 480) dia = d; }
  if (!dia) throw new Error("sem dia com expediente de 8 h ou mais nos próximos 7 dias");
  const abre = R.horariosDoDia(g0, dia)[0];
  const pedido = { data: dia, inicio: abre, barbeiro: "b1", servicos: ["corte-degrade"], cliente: "Cliente Teste", fone: "(92) 99999-1234", obs: "", extras: [{ id: "cx2", rotulo: "Tem alguma alergia?", valor: "não" }] };
  r = await chamar("POST", "/api/agendamentos", { ...pedido, total: 1, origem: "balcao", status: "concluido" });
  ok(r.s === 201, "cliente agenda pelo site", r.txt.slice(0, 120));
  const ag1 = r.j.ag;
  ok(ag1.extras.length === 1 && ag1.extras[0].valor === "Não", "alergia: \"não\" vira \"Não\" (padronizado no servidor)", JSON.stringify(ag1.extras));
  { // a regra da alergia direto na montagem (sem gravar): Sim + detalhe, texto livre de página antiga, Sim sem detalhe e vazio
    const R1 = v => R.montarAgendamento(g0, { ...pedido, extras: [{ id: "cx2", rotulo: "Tem alguma alergia?", valor: v }] }, null);
    const val = v => { const m = R1(v); return m.ag ? (m.ag.extras[0] || {}).valor : "ERRO " + m.erro; };
    ok(val("Sim:   camarão   e  pomada ") === "Sim: camarão e pomada", "alergia: Sim com detalhe limpo", val("Sim:   camarão   e  pomada "));
    ok(val("tenho rinite") === "Informou: tenho rinite", "alergia: texto livre (página antiga) fica como informado, sem inventar Sim", val("tenho rinite"));
    ok(["Simples", "nenhuma", "Não tenho", "-", "nao"].map(val).join("|") === "Informou: Simples|Não|Não|Não|Não", "alergia: Simples/nenhuma/Não tenho/-/nao lidos certo", ["Simples", "nenhuma", "Não tenho", "-", "nao"].map(val).join("|"));
    ok(val("Sim, camarão") === "Sim: camarão" && val("sim - dipirona") === "Sim: dipirona", "alergia: Sim com vírgula ou traço", val("Sim, camarão"));
    ok(val(true) === undefined && val(1) === undefined, "alergia: valor que não é texto é descartado");
    ok(val("Sim: " + "x".repeat(200)).length === 5 + 60, "alergia: detalhe cortado em 60 letras");
    ok(val("Sim") === "Sim: (não informou qual)", "alergia: Sim sem detalhe não some", val("Sim"));
    ok(val("") === undefined, "alergia: em branco não é gravada", String(val("")));
  }
  ok(ag1.total === 40 && ag1.fim === abre + 30, "preço e duração vêm do servidor (ignora o que o navegador mandou)", `${ag1.total} ${ag1.fim - ag1.inicio}`);
  ok(ag1.origem === "site" && ag1.status === "confirmado", "visitante não escolhe origem nem status");
  ok(ag1.sinal && ag1.sinal.valor === 20 && ag1.sinal.status === "pendente" && ag1.sinal.expira > Date.now(), "sinal de 50% pendente com prazo");
  ok(ag1.clienteId, "cliente entra no cadastro");
  r = await chamar("POST", "/api/agendamentos", pedido);
  ok(r.s === 409, "mesmo horário de novo: recusado", r.j && r.j.erro);
  // 6 pessoas ao mesmo tempo no mesmo horário: só 1 consegue
  const outro = { ...pedido, inicio: abre + 60 };
  const corrida = await Promise.all([1, 2, 3, 4, 5, 6].map(i => chamar("POST", "/api/agendamentos", { ...outro, cliente: "Corrida " + i, fone: "(92) 98888-00" + (10 + i) })));
  ok(corrida.filter(x => x.s === 201).length === 1 && corrida.filter(x => x.s === 409).length === 5, "6 ao mesmo tempo: só 1 reserva", corrida.map(x => x.s).join(","));
  r = await chamar("POST", "/api/agendamentos", { ...pedido, inicio: abre + 15 });
  ok(r.s === 409, "fora da grade de 30 min: recusado");
  r = await chamar("POST", "/api/agendamentos", { ...pedido, servicos: ["platinado"], inicio: abre + 120 });
  ok(r.s === 400, "química (combinar no WhatsApp): recusado pelo site");
  r = await chamar("POST", "/api/agendamentos", { ...pedido, data: R.somaDias(hoje, 30) });
  ok(r.s === 409, "data além dos dias permitidos: recusado");
  r = await chamar("POST", "/api/agendamentos", { ...pedido, barbeiro: "b2", inicio: R.horariosDoDia(g0, dia)[1] - 60 });
  ok(r.s === 409, "Vinicius à tarde (só atende de manhã): recusado");
  r = await chamar("POST", "/api/agendamentos", { ...pedido, fone: "123" });
  ok(r.s === 400, "telefone inválido: recusado");
  r = await chamar("POST", "/api/agendamentos", "não é objeto");
  ok(r.s === 400, "corpo inválido: recusado sem derrubar o servidor");
  r = await fetch(base + "/api/agendamentos", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{quebrado" });
  ok(r.status === 400, "JSON quebrado: 400");
  r = await fetch(base + "/api/agendamentos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...pedido, obs: "x".repeat(20000) }) });
  ok(r.status === 413, "corpo grande demais: 413");

  /* ---------- 5. o que cada um vê da agenda ---------- */
  r = await chamar("GET", "/api/estado");
  const visto = r.j.agenda.agendamentos.find(a => a.id === ag1.id);
  ok(visto && visto.cliente === "Reservado" && visto.fone === "" && visto.inicio === ag1.inicio, "visitante vê o horário ocupado, sem nome nem telefone");
  r = await chamar("GET", "/api/estado", undefined, recep.token);
  ok(r.j.agenda.agendamentos.find(a => a.id === ag1.id).cliente === "Cliente Teste" && r.j.gestao.clientes.some(c => c.id === ag1.clienteId), "recepção vê nome e o cliente novo");
  ok(r.j.gestao.usuarios.every(u => !u.senha && (u.senhaH === "" || u.senhaH === "no-servidor")), "lista de usuários sem senha");
  const docRecep = r.j.gestao, versaoRecep = r.j.versao;
  r = await chamar("GET", "/api/estado", undefined, eli.token);
  ok(r.j.gestao.clientes.length === 0 && r.j.gestao.lancamentos.length === 0 && r.j.gestao.usuarios.length === 1, "barbeiro não vê clientes, financeiro nem outros usuários");

  /* ---------- 6. mudanças na agenda e permissões ---------- */
  r = await chamar("PATCH", `/api/agendamentos/${ag1.id}`, { status: "aguardando" });
  ok(r.s === 401, "visitante não muda status");
  r = await chamar("PATCH", `/api/agendamentos/${ag1.id}`, { status: "aguardando" }, eli.token);
  ok(r.s === 200 && r.j.ag.status === "aguardando", "barbeiro muda o status do próprio atendimento");
  r = await chamar("PATCH", `/api/agendamentos/${ag1.id}`, { sinal: { status: "pago", valor: 0.01, pagoEm: Date.now() } }, recep.token);
  ok(r.s === 200 && r.j.ag.sinal.status === "pago" && r.j.ag.sinal.valor === 20, "recepção marca o sinal pago; valor não muda pelo navegador");
  r = await chamar("PATCH", `/api/agendamentos/${ag1.id}`, { status: "inventado" }, recep.token);
  ok(r.s === 400, "status inexistente: recusado");
  r = await chamar("POST", "/api/agendamentos", { ...pedido, data: hoje, inicio: 0, barbeiro: "b0", origem: "balcao", status: "atendimento" }, recep.token);
  ok(r.s === 201 && r.j.ag.origem === "balcao" && r.j.ag.status === "atendimento", "recepção lança atendimento no balcão");
  const agB0 = r.j.ag;
  r = await chamar("PATCH", `/api/agendamentos/${agB0.id}`, { status: "pagamento" }, eli.token);
  ok(r.s === 403, "barbeiro não mexe no atendimento de outro");
  r = await chamar("POST", "/api/agendamentos", pedido, eli.token);
  ok(r.s === 403, "app do barbeiro não cria agendamento");
  // cancelado e depois reativado com o horário já tomado: recusado
  r = await chamar("PATCH", `/api/agendamentos/${ag1.id}`, { status: "cancelado" }, recep.token);
  const tomou = await chamar("POST", "/api/agendamentos", { ...pedido, cliente: "Pegou a vaga", fone: "(92) 97777-1111" });
  r = await chamar("PATCH", `/api/agendamentos/${ag1.id}`, { status: "confirmado" }, recep.token);
  ok(tomou.s === 201 && r.s === 409, "reativar horário que outro pegou: recusado");

  /* ---------- 7. bloqueios e folgas ---------- */
  r = await chamar("POST", "/api/bloqueios", { data: dia, barbeiro: "b2", inicio: abre, fim: abre + 60, motivo: "médico" }, eli.token);
  ok(r.s === 403, "barbeiro não bloqueia a agenda de outro");
  r = await chamar("POST", "/api/bloqueios", { data: dia, barbeiro: "b1", inicio: abre + 120, fim: abre + 180, motivo: "almoço" }, eli.token);
  ok(r.s === 201, "barbeiro bloqueia a própria agenda");
  const bl = r.j.bl;
  r = await chamar("POST", "/api/agendamentos", { ...pedido, inicio: abre + 120, fone: "(92) 96666-2222" });
  ok(r.s === 409, "horário bloqueado não aceita agendamento");
  r = await chamar("DELETE", `/api/bloqueios/${bl.id}`, undefined, eli.token);
  ok(r.s === 200, "barbeiro libera o próprio bloqueio");

  /* ---------- 8. gestão: salvar, juntar o que chegou pelo site, permissões de usuários ---------- */
  await chamar("POST", "/api/agendamentos", { ...pedido, inicio: abre + 150, cliente: "Novo Do Site", fone: "(92) 95555-3333" }); // cria cliente no servidor
  const docAlt = R.clone(docRecep); docAlt.negocio.slogan = "Slogan novo";
  r = await chamar("PUT", "/api/gestao", { doc: docAlt, base: versaoRecep }, recep.token);
  ok(r.s === 200 && r.j.acrescentou === true, "salvar com cópia antiga não apaga o cliente que chegou pelo site");
  r = await chamar("GET", "/api/estado", undefined, dono.token);
  ok(r.j.gestao.negocio.slogan === "Slogan novo" && r.j.gestao.clientes.some(c => c.nome === "Novo Do Site"), "alteração salva e cliente do site mantido");
  const docDono = r.j.gestao, vDono = r.j.versao;
  const golpe = R.clone(docDono); golpe.usuarios.find(u => u.login === "recepcao").perfil = "Administrador";
  r = await chamar("PUT", "/api/gestao", { doc: golpe, base: vDono }, recep.token);
  const perfilRecep = (await db.query(`SELECT perfil FROM ${db.S}.usuarios WHERE login = 'recepcao'`)).rows[0].perfil;
  ok(r.s === 200 && perfilRecep === "Recepção", "recepção não consegue se promover (usuários ignorados)");
  r = await chamar("PUT", "/api/gestao", { doc: golpe, base: vDono }, dono.token);
  ok(r.s === 403, "dono não cria Administrador");
  r = await chamar("PUT", "/api/gestao", { doc: docDono, base: vDono }, eli.token);
  ok(r.s === 403, "barbeiro não grava a gestão");
  r = await chamar("PUT", "/api/gestao", { doc: { versao: 8 }, base: vDono }, dono.token);
  ok(r.s === 400, "gestão incompleta: recusada");
  const comNovo = R.clone(docDono); comNovo.usuarios.push({ id: "u9", nome: "Caixa Novo", login: "caixa", perfil: "Recepção", permissoes: ["inicio"], ativo: true, senha: "texto-puro", senhaH: "abc" });
  r = await chamar("PUT", "/api/gestao", { doc: comNovo, base: vDono }, dono.token);
  const docSalvo = (await db.query(`SELECT doc FROM ${db.S}.gestao`)).rows[0].doc;
  ok(r.s === 200 && docSalvo.usuarios.some(u => u.login === "caixa") && !JSON.stringify(docSalvo.usuarios).includes("texto-puro"), "dono cria usuário; senha nunca fica na gestão");
  r = await chamar("POST", "/api/usuarios/u9/senha", { nova: "123" }, dono.token);
  ok(r.s === 400, "senha fraca recusada");
  r = await chamar("POST", "/api/usuarios/u9/senha", { nova: "Caixa-2026-ok" }, dono.token);
  ok(r.s === 200 && (await chamar("POST", "/api/login", { login: "caixa", senha: "Caixa-2026-ok" })).s === 200, "dono define a senha e o novo usuário entra");
  r = await chamar("POST", "/api/usuarios/u0/senha", { nova: "Outra-senha-123" }, dono.token);
  ok(r.s === 403, "dono não troca a senha do administrador");
  r = await chamar("POST", "/api/usuarios/u9/senha", { nova: "Outra-senha-123" }, recep.token);
  ok(r.s === 403, "recepção não troca senha de ninguém");
  // tirar o usuário da lista = desativar e derrubar a sessão
  const caixa = (await chamar("POST", "/api/login", { login: "caixa", senha: "Caixa-2026-ok" })).j;
  const est = (await chamar("GET", "/api/estado", undefined, dono.token)).j;
  const semCaixa = R.clone(est.gestao); semCaixa.usuarios = semCaixa.usuarios.filter(u => u.login !== "caixa");
  r = await chamar("PUT", "/api/gestao", { doc: semCaixa, base: est.versao }, dono.token);
  ok(r.s === 200 && (await chamar("GET", "/api/estado", undefined, caixa.token)).s === 401, "usuário removido perde o acesso na hora");
  ok((await db.query(`SELECT count(*)::int n FROM ${db.S}.usuarios WHERE login = 'caixa' AND NOT ativo`)).rows[0].n === 1, "usuário removido fica desativado (não apagado)");

  /* ---------- 9. trocar a própria senha ---------- */
  r = await chamar("POST", "/api/senha", { atual: "errada", nova: "Nova-senha-321" }, eli.token);
  ok(r.s === 400, "trocar senha com a atual errada: recusado");
  r = await chamar("POST", "/api/senha", { atual: senhas.eliezer, nova: "Nova-senha-321" }, eli.token);
  ok(r.s === 200 && (await chamar("POST", "/api/login", { login: "eliezer", senha: "Nova-senha-321" })).s === 200, "barbeiro troca a própria senha");

  /* ---------- 10. sinal vencido libera o horário ---------- */
  r = await chamar("POST", "/api/agendamentos", { ...pedido, inicio: abre + 210, cliente: "Nao Pagou", fone: "(92) 94444-5555" });
  const agV = r.j.ag;
  await db.query(`UPDATE ${db.S}.agendamentos SET doc = jsonb_set(doc, '{sinal,expira}', to_jsonb(1::bigint)) WHERE id = $1`, [agV.id]);
  const exp = await servico.expirarSinais();
  const agVdepois = (await db.query(`SELECT status, doc FROM ${db.S}.agendamentos WHERE id = $1`, [agV.id])).rows[0];
  ok(exp.includes(agV.id) && agVdepois.status === "cancelado" && agVdepois.doc.sinal.status === "expirado", "sinal sem pagamento no prazo: horário volta a ficar livre");
  r = await chamar("POST", "/api/agendamentos", { ...pedido, inicio: abre + 210, cliente: "Pegou Depois", fone: "(92) 93333-6666" });
  ok(r.s === 201, "outra pessoa consegue o horário liberado");

  /* ---------- 11. avaliação ---------- */
  r = await chamar("POST", "/api/avaliacoes", { nota: 5, comentario: "Top", publicar: true, nome: "Fulano" });
  ok(r.s === 201, "avaliação pelo link");
  r = await chamar("POST", "/api/avaliacoes", { nota: 9, nome: "Fulano" });
  ok(r.s === 400, "nota fora de 1 a 5: recusada");
  r = await chamar("GET", "/api/estado");
  ok(r.j.gestao.avaliacoes.length === 0, "avaliação só vai para o site depois que o dono aprova");
  let eDono = (await chamar("GET", "/api/estado", undefined, dono.token)).j;
  eDono.gestao.avaliacoes.forEach(a => { a.publicado = true; });
  r = await chamar("PUT", "/api/gestao", { doc: eDono.gestao, base: eDono.versao }, dono.token);
  r = await chamar("GET", "/api/estado");
  ok(r.j.gestao.avaliacoes.length === 1 && r.j.gestao.avaliacoes[0].clienteNome === "Fulano" && r.j.gestao.avaliacoes[0].clienteId === null, "aprovada pelo dono: aparece no site sem dados do cliente");

  /* ---------- 11b. dia 2: conta do cliente, remarcar, cancelar, limites ---------- */
  let dia2 = null;
  // dia de expediente completo (o teste marca até 7h depois da abertura; domingo, 13h30–19h, não comporta)
  for (let i = 1; i <= 7 && !dia2; i++) { const d = R.somaDias(hoje, i), h = R.horariosDoDia(g0, d); if (d !== dia && h && h[1] - h[0] >= 480) dia2 = d; }
  if (!dia2) throw new Error("sem segundo dia com expediente de 8 h ou mais nos próximos 7 dias");
  const abre2 = R.horariosDoDia(g0, dia2)[0];
  const livre = g0.profissionais.find(p => p.id !== "b1" && !p.atendeDe && !p.atendeAte) || g0.profissionais[1];
  const conta = { nome: "Maria Cliente", fone: "(92) 98888-7777", nasc: "1990-05-10", email: "maria@exemplo.com", senha: "curta", optin: true };
  r = await chamar("POST", "/api/conta/criar", conta);
  ok(r.s === 400, "conta: senha curta recusada");
  r = await chamar("POST", "/api/conta/criar", { ...conta, senha: "Maria-senha-1" });
  ok(r.s === 201 && r.j.token, "conta do cliente criada", r.txt.slice(0, 100));
  const cli = r.j;
  r = await chamar("POST", "/api/conta/criar", { ...conta, senha: "Outra-senha-2" });
  ok(r.s === 409, "mesmo WhatsApp não cria duas contas");
  r = await chamar("POST", "/api/conta/entrar", { fone: "92988887777", senha: "errada-123" });
  ok(r.s === 401, "conta: senha errada recusada");
  r = await chamar("POST", "/api/conta/entrar", { fone: "92988887777", senha: "Maria-senha-1" });
  ok(r.s === 200 && r.j.id === cli.id, "cliente entra com WhatsApp e senha");
  // o dono anota algo interno sobre a cliente: ela não pode ver
  eDono = (await chamar("GET", "/api/estado", undefined, dono.token)).j;
  eDono.gestao.clientes.find(c => c.id === cli.id).obs = "anotação interna";
  await chamar("PUT", "/api/gestao", { doc: eDono.gestao, base: eDono.versao }, dono.token);
  r = await chamar("GET", "/api/estado", undefined, cli.token);
  ok(r.j.eu.cliente && r.j.gestao.clientes.length === 1 && r.j.gestao.clientes[0].id === cli.id && r.j.gestao.usuarios.length === 0, "cliente vê só o próprio cadastro");
  ok(r.j.gestao.clientes[0].obs === "" && !JSON.stringify(r.j.gestao).includes("anotação interna"), "cliente não vê anotação interna da barbearia");
  ok(r.j.gestao.clientes[0].conta && r.j.gestao.clientes[0].conta.criado && !JSON.stringify(r.j).includes("scrypt"), "conta marcada, sem senha");
  const pedC = { data: dia2, inicio: abre2, barbeiro: "b1", servicos: ["corte-degrade"], cliente: "Maria Cliente", fone: "(92) 98888-7777", extras: [] };
  r = await chamar("POST", "/api/agendamentos", pedC, cli.token);
  ok(r.s === 201 && r.j.ag.clienteId === cli.id, "cliente com conta agenda (ligado à conta)", r.txt.slice(0, 100));
  const agC = r.j.ag;
  r = await chamar("POST", "/api/agendamentos", { ...pedC, inicio: abre2 + 60, ignorar: agC.id });
  ok(r.s === 401, "remarcar sem entrar na conta: recusado");
  r = await chamar("POST", "/api/agendamentos", { ...pedC, inicio: abre2 + 60, ignorar: agC.id }, cli.token);
  ok(r.s === 201 && r.j.antigo && r.j.antigo.status === "cancelado" && r.j.antigo.remarcadoPara === r.j.ag.id && r.j.antigo.sinal.status === "transferido", "remarcar: horário antigo liberado e sinal transferido", r.txt.slice(0, 120));
  ok(r.j.ag.sinal && r.j.ag.sinal.expira === agC.sinal.expira, "remarcar não estica o prazo do Pix");
  const agR = r.j.ag;
  r = await chamar("POST", "/api/agendamentos", { ...pedC, barbeiro: "b1", inicio: abre2, cliente: "Outro", fone: "(92) 91111-0000" });
  ok(r.s === 201, "horário antigo ficou livre para outra pessoa");
  r = await chamar("POST", "/api/conta/cancelar/" + agR.id);
  ok(r.s === 401, "cancelar sem conta: recusado");
  const outra = (await chamar("POST", "/api/conta/criar", { ...conta, fone: "(92) 97777-1212", senha: "Outra-senha-3" })).j;
  r = await chamar("POST", "/api/conta/cancelar/" + agR.id, undefined, outra.token);
  ok(r.s === 404, "cliente não cancela horário de outra pessoa");
  r = await chamar("POST", "/api/conta/cancelar/" + agR.id, undefined, cli.token);
  ok(r.s === 200 && r.j.ag.status === "cancelado" && r.j.ag.canceladoPor === "cliente" && r.j.ag.sinal.status === "cancelado", "cliente cancela pela área dele (sinal não pago: cancelado)");
  r = await chamar("GET", "/api/estado", undefined, cli.token);
  ok(r.j.agenda.agendamentos.filter(a => a.cliente !== "Reservado").every(a => a.clienteId === cli.id), "cliente vê o nome só nos próprios horários");
  // limite por WhatsApp
  const lim = [];
  for (let i = 0; i < 4; i++) lim.push((await chamar("POST", "/api/agendamentos", { ...pedC, barbeiro: livre.id, inicio: abre2 + i * 60, cliente: "Muitos Horarios", fone: "(92) 92222-0001" })).s);
  ok(lim.slice(0, 3).every(s => s === 201) && lim[3] === 409, "um mesmo WhatsApp não ocupa a agenda toda (máx. 3)", lim.join(","));
  // cliente bloqueado pelo dono
  eDono = (await chamar("GET", "/api/estado", undefined, dono.token)).j;
  const cb = eDono.gestao.clientes.find(c => c.fone === "(92) 92222-0001");
  cb.bloqueado = { data: hoje, motivo: "3 faltas", por: "Dono" };
  await chamar("PUT", "/api/gestao", { doc: eDono.gestao, base: eDono.versao }, dono.token);
  r = await chamar("POST", "/api/agendamentos", { ...pedC, barbeiro: livre.id, inicio: abre2 + 300, cliente: "Muitos Horarios", fone: "92 92222-0001" });
  ok(r.s === 403, "cliente bloqueado não agenda pelo site", String(r.s));
  // nome com código malicioso
  r = await chamar("POST", "/api/agendamentos", { ...pedC, barbeiro: livre.id, inicio: abre2 + 360, cliente: "<img src=x onerror=alert(1)>", fone: "(92) 93030-3030" });
  ok(r.s === 201 && !/[<>]/.test(r.j.ag.cliente), "código malicioso no nome é limpo", r.j && r.j.ag && r.j.ag.cliente);

  /* ---------- 11b2. alguém cria conta com o WhatsApp de um cliente que já existe ---------- */
  eDono = (await chamar("GET", "/api/estado", undefined, dono.token)).j;
  const vitima = eDono.gestao.clientes.find(c => R.fone9(c.fone) === R.fone9("(92) 99999-1234"));
  vitima.nasc = "1980-01-15"; vitima.email = "vitima@exemplo.com";
  await chamar("PUT", "/api/gestao", { doc: eDono.gestao, base: eDono.versao }, dono.token);
  r = await chamar("POST", "/api/conta/criar", { nome: "Golpista", fone: "92 99999-1234", senha: "Golpe-senha-1", optin: true });
  ok(r.s === 201 && r.j.confirmada === false, "WhatsApp que já tinha cadastro: conta nasce aguardando confirmação");
  const gol = r.j;
  r = await chamar("GET", "/api/estado", undefined, gol.token);
  const txtG = JSON.stringify(r.j);
  ok(r.j.gestao.clientes[0].nome === "Golpista" && !txtG.includes("1980-01-15") && !txtG.includes("vitima@exemplo.com") && !txtG.includes("Cliente Teste"), "não vê nome, nascimento, e-mail nem histórico do cadastro antigo");
  ok(!r.j.agenda.agendamentos.some(a => a.id === ag1.id && a.cliente !== "Reservado"), "não vê os horários antigos do dono do número");
  r = await chamar("POST", "/api/conta/cancelar/" + ag1.id, undefined, gol.token);
  ok(r.s === 404, "não cancela horário do dono do número");
  r = await chamar("POST", "/api/conta/dados", { nome: "Nome Trocado", optin: true }, gol.token);
  eDono = (await chamar("GET", "/api/estado", undefined, dono.token)).j;
  ok(eDono.gestao.clientes.find(c => c.id === vitima.id).nome === vitima.nome, "não troca o nome do cadastro antigo");
  // a vítima marca um horário novo como visitante, DEPOIS da conta falsa: a conta pendente não pode ver nem cancelar
  r = await chamar("POST", "/api/agendamentos", { ...pedido, data: dia2, inicio: R.horariosDoDia(g0, dia2)[0] + 240, barbeiro: "b1", cliente: "Cliente Teste", fone: "(92) 99999-1234" });
  ok(r.s === 201, "dono verdadeiro do número marca de novo", r.txt.slice(0, 100));
  const agVit = r.j.ag;
  r = await chamar("GET", "/api/estado", undefined, gol.token);
  ok(!r.j.agenda.agendamentos.some(a => a.id === agVit.id && a.cliente !== "Reservado"), "conta pendente não vê horário novo do dono do número");
  r = await chamar("POST", "/api/conta/cancelar/" + agVit.id, undefined, gol.token);
  ok(r.s === 404, "conta pendente não cancela horário novo do dono do número");
  r = await chamar("POST", "/api/agendamentos", { ...pedido, data: dia2, inicio: R.horariosDoDia(g0, dia2)[0] + 300, barbeiro: "b1", cliente: "Golpista", fone: "(92) 91234-0000" }, gol.token);
  ok(r.s === 201 && /^ct/.test(r.j.ag.conta || "") && r.j.ag.clienteId === null, "conta pendente marca o próprio horário (marca da conta, fora do cadastro do dono)", r.txt.slice(0, 120));
  const agGol = r.j.ag;
  r = await chamar("GET", "/api/estado", undefined, gol.token);
  ok(r.j.agenda.agendamentos.some(a => a.id === agGol.id && a.cliente === "Golpista"), "conta pendente vê o próprio horário");
  r = await chamar("PATCH", "/api/agendamentos/" + agGol.id, { status: "faltou", canceladoPor: "falta" }, eli.token);
  eDono = (await chamar("GET", "/api/estado", undefined, dono.token)).j;
  ok(!(eDono.gestao.clientes.find(c => c.id === vitima.id).faltas || []).some(x => x.ag === agGol.id), "falta da conta pendente não suja o cadastro do dono do número");
  r = await chamar("POST", "/api/clientes/" + vitima.id + "/conta/confirmar", undefined, eli.token);
  ok(r.s === 403, "barbeiro não confirma conta");
  r = await chamar("POST", "/api/clientes/" + vitima.id + "/conta/confirmar", undefined, recep.token);
  ok(r.s === 200, "equipe confirma a conta no balcão");
  r = await chamar("GET", "/api/estado", undefined, gol.token);
  ok(r.j.gestao.clientes[0].nasc === "1980-01-15" && r.j.agenda.agendamentos.some(a => a.id === ag1.id && a.cliente !== "Reservado"), "confirmada: histórico e horários liberados");
  // com conta, outros números não escapam do limite
  const limC = [];
  for (let i = 0; i < 4; i++) limC.push((await chamar("POST", "/api/agendamentos", { ...pedC, barbeiro: livre.id, inicio: abre2 + 420 + i * 60, cliente: "Maria", fone: "(92) 9" + (5000 + i) + "-0000" }, cli.token)).s);
  ok(limC.filter(x => x === 201).length <= 3 && limC.includes(409), "cliente com conta não enche a agenda trocando o número", limC.join(","));
  r = await chamar("GET", "/api/estado", undefined, dono.token);
  ok(r.j.agenda.agendamentos.filter(a => a.clienteId === cli.id).every(a => R.fone9(a.fone) === R.fone9(cli && "(92) 98888-7777")), "horário de quem tem conta fica no WhatsApp da conta");

  // caixa cancela quando o cliente não manda o comprovante do Pix
  r = await chamar("POST", "/api/agendamentos", { ...pedC, barbeiro: livre.id, inicio: abre2 + 300, cliente: "Sem Comprovante", fone: "(92) 96060-6060" });
  const agSC = r.j.ag;
  r = await chamar("PATCH", "/api/agendamentos/" + agSC.id, { status: "cancelado", canceladoPor: "sinal", sinal: { status: "cancelado" } }, recep.token);
  ok(r.s === 200 && r.j.ag.status === "cancelado" && r.j.ag.sinal.status === "cancelado" && r.j.ag.canceladoPor === "sinal", "caixa cancela horário sem comprovante");
  r = await chamar("POST", "/api/agendamentos", { ...pedC, barbeiro: livre.id, inicio: abre2 + 300, cliente: "Outro Cliente", fone: "(92) 96161-6161" });
  ok(r.s === 201, "horário sem comprovante volta a ficar livre na hora");

  // conta apagada pelo suporte e recriada por outra pessoa no mesmo número: não herda os horários da conta antiga
  r = await chamar("POST", "/api/agendamentos", { ...pedC, barbeiro: livre.id, inicio: abre2 + 240, cliente: "Dona Da Conta", fone: "(92) 97777-1212" }, outra.token);
  ok(r.s === 201, "dona da conta marca logada", r.txt.slice(0, 100));
  const agDona = r.j.ag;
  r = await chamar("DELETE", "/api/clientes/" + outra.id + "/conta", undefined, dono.token);
  ok(r.s === 200, "suporte apaga a conta (esqueceu a senha)");
  r = await chamar("POST", "/api/conta/criar", { nome: "Aproveitador", fone: "(92) 97777-1212", senha: "Aprov-senha-1", optin: true });
  ok(r.s === 201 && r.j.confirmada === false, "conta recriada no mesmo número nasce pendente");
  const aprov = r.j;
  r = await chamar("GET", "/api/estado", undefined, aprov.token);
  ok(!r.j.agenda.agendamentos.some(a => a.id === agDona.id && a.cliente !== "Reservado"), "conta nova não vê horário da conta apagada");
  r = await chamar("POST", "/api/conta/cancelar/" + agDona.id, undefined, aprov.token);
  ok(r.s === 404, "conta nova não cancela horário da conta apagada");
  // dois caixas: um confirma o Pix, o outro tenta cancelar sem comprovante
  r = await chamar("PATCH", "/api/agendamentos/" + agDona.id, { sinal: { status: "pago", pagoEm: Date.now() } }, dono.token);
  r = await chamar("PATCH", "/api/agendamentos/" + agDona.id, { status: "cancelado", canceladoPor: "sinal", sinal: { status: "cancelado" } }, recep.token);
  ok(r.s === 409, "sinal já pago não é cancelado como 'sem comprovante'", String(r.s));
  r = await chamar("GET", "/api/estado", undefined, dono.token);
  ok(r.j.agenda.agendamentos.find(a => a.id === agDona.id).status === "confirmado", "horário com sinal pago continua marcado");

  /* ---------- 11c. dois aparelhos salvando a gestão ao mesmo tempo ---------- */
  const eD = (await chamar("GET", "/api/estado", undefined, dono.token)).j, eR = (await chamar("GET", "/api/estado", undefined, recep.token)).j;
  eD.gestao.fornecedores.push({ id: "fDono", nome: "Fornecedor do Dono" });
  r = await chamar("PUT", "/api/gestao", { doc: eD.gestao, base: eD.versao }, dono.token);
  ok(r.s === 200, "dono salva");
  eR.gestao.lancamentos.push({ id: "lcRecep", data: hoje, tipo: "E", desc: "Venda balcão", valor: 10, conta: "caixa", categoria: "Produtos" });
  r = await chamar("PUT", "/api/gestao", { doc: eR.gestao, base: eR.versao }, recep.token);
  ok(r.s === 200 && r.j.acrescentou, "recepção salva com cópia antiga: servidor junta");
  let gF = (await chamar("GET", "/api/estado", undefined, dono.token)).j;
  ok(gF.gestao.fornecedores.some(f => f.id === "fDono") && gF.gestao.lancamentos.some(l => l.id === "lcRecep"), "nada se perde: os dois salvamentos ficaram");
  const semLanc = JSON.parse(JSON.stringify(gF.gestao)); semLanc.lancamentos = semLanc.lancamentos.filter(l => l.id !== "lcRecep");
  const eR2 = (await chamar("GET", "/api/estado", undefined, recep.token)).j;
  semLanc.usuarios = eR2.gestao.usuarios;
  r = await chamar("PUT", "/api/gestao", { doc: semLanc, base: eR2.versao }, recep.token);
  gF = (await chamar("GET", "/api/estado", undefined, dono.token)).j;
  ok(gF.gestao.lancamentos.some(l => l.id === "lcRecep"), "recepção não apaga lançamento do financeiro");
  const eR3 = (await chamar("GET", "/api/estado", undefined, recep.token)).j;
  eR3.gestao.lancamentos.find(l => l.id === "lcRecep").valor = 1;
  eR3.gestao.config.regras.sinal.chave = "golpe@pix.com";
  await chamar("PUT", "/api/gestao", { doc: eR3.gestao, base: eR3.versao }, recep.token);
  gF = (await chamar("GET", "/api/estado", undefined, dono.token)).j;
  ok(gF.gestao.lancamentos.find(l => l.id === "lcRecep").valor === 10, "recepção não altera valor já lançado");
  ok(gF.gestao.config.regras.sinal.chave !== "golpe@pix.com", "recepção não troca a chave Pix do sinal");
  r = await chamar("PUT", "/api/gestao", { doc: gF.gestao, base: 99999 }, dono.token);
  ok(r.s === 409, "cópia de versão desconhecida: pede para recarregar");

  /* ---------- 11d. app do barbeiro mexe no financeiro pelo servidor ---------- */
  r = await chamar("POST", "/api/agendamentos", { ...pedC, barbeiro: "b1", inicio: abre2 + 180, cliente: "Faltoso Pagou", fone: "(92) 94040-4040" });
  const agF = r.j.ag;
  r = await chamar("PATCH", "/api/agendamentos/" + agF.id, { sinal: { status: "pago", pagoEm: Date.now() } }, dono.token);
  ok(r.s === 200 && r.j.ag.sinal.status === "pago", "recepção confirma o Pix do sinal");
  r = await chamar("PATCH", "/api/agendamentos/" + agF.id, { status: "faltou", canceladoPor: "falta", sinal: { status: "retido" } }, eli.token);
  ok(r.s === 200, "barbeiro marca falta");
  gF = (await chamar("GET", "/api/estado", undefined, dono.token)).j;
  ok(gF.gestao.lancamentos.some(l => l.ref === agF.id && /Sinal retido/.test(l.desc)), "sinal retido entra no financeiro");
  ok((gF.gestao.clientes.find(c => c.id === agF.clienteId).faltas || []).some(f => f.ag === agF.id), "falta registrada no cadastro do cliente");
  r = await chamar("PATCH", "/api/agendamentos/" + agF.id, { sinal: { status: "retido" } }, eli.token);
  gF = (await chamar("GET", "/api/estado", undefined, dono.token)).j;
  ok(gF.gestao.lancamentos.filter(l => l.ref === agF.id).length === 1, "sem lançamento em dobro");

  // barbeiro marca "Faltou" pelo app SEM mandar o sinal: o servidor retém e lança sozinho
  r = await chamar("POST", "/api/agendamentos", { ...pedC, barbeiro: "b1", inicio: abre2 + 120, cliente: "Faltoso Dois", fone: "(92) 94141-4141" });
  const agF2 = r.j.ag;
  await chamar("PATCH", "/api/agendamentos/" + agF2.id, { sinal: { status: "pago", pagoEm: Date.now() } }, recep.token);
  r = await chamar("PATCH", "/api/agendamentos/" + agF2.id, { status: "faltou" }, eli.token);
  ok(r.s === 200 && r.j.ag.sinal.status === "retido", "falta pelo app do barbeiro: sinal pago fica retido", r.txt.slice(0, 100));
  gF = (await chamar("GET", "/api/estado", undefined, dono.token)).j;
  ok(gF.gestao.lancamentos.filter(l => l.ref === agF2.id && /Sinal retido/.test(l.desc)).length === 1, "falta pelo app do barbeiro: sinal entra no financeiro (uma vez)");
  ok((gF.gestao.clientes.find(c => c.id === agF2.clienteId).faltas || []).some(x => x.ag === agF2.id), "falta pelo app do barbeiro: anotada no cadastro");
  r = await chamar("PATCH", "/api/agendamentos/" + agF2.id, { sinal: { status: "devolvido" } }, eli.token);
  ok(r.s === 403, "barbeiro não muda o sinal fora do caminho normal (ex.: retido → devolvido)");
  // barbeiro: "a barbearia cancelou" com sinal pago → devolver (o painel faz isso)
  r = await chamar("POST", "/api/agendamentos", { ...pedC, barbeiro: "b1", inicio: abre2 + 90, cliente: "Devolver Sinal", fone: "(92) 94242-4242" });
  const agDv = r.j.ag;
  await chamar("PATCH", "/api/agendamentos/" + agDv.id, { sinal: { status: "pago", pagoEm: Date.now() } }, recep.token);
  await chamar("PATCH", "/api/agendamentos/" + agDv.id, { status: "cancelado" }, eli.token);
  r = await chamar("PATCH", "/api/agendamentos/" + agDv.id, { sinal: { status: "devolver" } }, eli.token);
  ok(r.s === 200 && r.j.ag.sinal.status === "devolver", "barbeiro cancela pela barbearia: sinal marcado para devolver");
  r = await chamar("POST", "/api/agendamentos", { ...pedC, barbeiro: "b1", inicio: abre2 + 210, cliente: "Ainda Marcado", fone: "(92) 94545-4545" });
  const agAM = r.j.ag;
  await chamar("PATCH", "/api/agendamentos/" + agAM.id, { sinal: { status: "pago", pagoEm: Date.now() } }, recep.token);
  r = await chamar("PATCH", "/api/agendamentos/" + agAM.id, { sinal: { status: "devolver" } }, eli.token);
  ok(r.s === 409, "barbeiro não marca 'devolver' com o horário ainda marcado", String(r.s));
  r = await chamar("PATCH", "/api/agendamentos/" + agAM.id, { status: "cancelado", canceladoPor: "cliente", sinal: { status: "devolver" } }, eli.token);
  ok(r.s === 200 && r.j.ag.status === "cancelado" && r.j.ag.sinal.status === "devolver", "barbeiro cancela no balcão num pedido só (sinal a devolver)");
  r = await chamar("POST", "/api/agendamentos", { ...pedC, barbeiro: "b1", inicio: abre2 + 270, cliente: "Pendente Balcao", fone: "(92) 94646-4646" });
  const agPB = r.j.ag;
  r = await chamar("PATCH", "/api/agendamentos/" + agPB.id, { status: "cancelado", canceladoPor: "cliente", sinal: { status: "cancelado" } }, eli.token);
  ok(r.s === 200 && r.j.ag.sinal.status === "cancelado", "barbeiro cancela no balcão com sinal pendente (pedido único)");
  r = await chamar("POST", "/api/agendamentos", { ...pedC, barbeiro: livre.id, inicio: abre2 + 210, cliente: "Chegou E Desistiu", fone: "(92) 94747-4747" });
  const agCD = r.j.ag;
  await chamar("PATCH", "/api/agendamentos/" + agCD.id, { status: "aguardando" }, recep.token);
  r = await chamar("PATCH", "/api/agendamentos/" + agCD.id, { status: "cancelado", canceladoPor: "cliente", sinal: { status: "cancelado" } }, recep.token);
  ok(r.s === 200, "cliente que já chegou e desistiu: recepção cancela normalmente", String(r.s));
  // recepção cancela no balcão fora do prazo: o servidor lança o sinal retido uma vez; cancelar de novo é recusado
  r = await chamar("POST", "/api/agendamentos", { ...pedC, barbeiro: livre.id, inicio: abre2 + 270, cliente: "Retido Balcao", fone: "(92) 94848-4848" });
  const agRB = r.j.ag;
  await chamar("PATCH", "/api/agendamentos/" + agRB.id, { sinal: { status: "pago", pagoEm: Date.now() } }, recep.token);
  r = await chamar("PATCH", "/api/agendamentos/" + agRB.id, { status: "cancelado", canceladoPor: "cliente", sinal: { status: "retido" } }, recep.token);
  ok(r.s === 200 && r.j.ag.sinal.status === "retido", "recepção cancela fora do prazo: sinal retido");
  r = await chamar("PATCH", "/api/agendamentos/" + agRB.id, { status: "cancelado", canceladoPor: "cliente", sinal: { status: "retido" } }, dono.token);
  ok(r.s === 409, "cancelar de novo (outra tela): recusado", String(r.s));
  gF = (await chamar("GET", "/api/estado", undefined, dono.token)).j;
  ok(gF.gestao.lancamentos.filter(l => l.ref === agRB.id && /Sinal retido/.test(l.desc)).length === 1, "sinal retido no balcão entra no financeiro uma vez (pelo servidor)");
  r = await chamar("POST", "/api/agendamentos", { ...pedC, barbeiro: "b1", inicio: abre2 + 330, cliente: "Retido Indevido", fone: "(92) 94949-4949" });
  const agRI = r.j.ag;
  await chamar("PATCH", "/api/agendamentos/" + agRI.id, { sinal: { status: "pago", pagoEm: Date.now() } }, recep.token);
  r = await chamar("PATCH", "/api/agendamentos/" + agRI.id, { sinal: { status: "retido" } }, eli.token);
  ok(r.s === 409, "barbeiro não retém sinal com o horário ainda marcado", String(r.s));
  // desfazer sinal retido: recepção não pode; dono pode e o lançamento é estornado
  r = await chamar("PATCH", "/api/agendamentos/" + agRB.id, { sinal: { status: "pago" } }, recep.token);
  ok(r.s === 403, "recepção não desfaz sinal retido", String(r.s));
  r = await chamar("PATCH", "/api/agendamentos/" + agRB.id, { sinal: { status: "pago" } }, dono.token);
  gF = (await chamar("GET", "/api/estado", undefined, dono.token)).j;
  ok(r.s === 200 && !gF.gestao.lancamentos.some(l => l.ref === agRB.id && /Sinal retido/.test(l.desc)), "dono desfaz sinal retido e o lançamento é estornado");
  // "recebeu o Pix" e "faltou" no mesmo pedido: também lança
  r = await chamar("POST", "/api/agendamentos", { ...pedC, barbeiro: "b1", inicio: abre2 + 150, cliente: "Pago E Faltou", fone: "(92) 94343-4343" });
  const agPF = r.j.ag;
  r = await chamar("PATCH", "/api/agendamentos/" + agPF.id, { status: "faltou", sinal: { status: "pago", pagoEm: Date.now() } }, eli.token);
  gF = (await chamar("GET", "/api/estado", undefined, dono.token)).j;
  ok(r.s === 200 && r.j.ag.sinal.status === "retido" && gF.gestao.lancamentos.filter(l => l.ref === agPF.id).length === 1, "pagou e faltou no mesmo pedido: retido e lançado uma vez", r.txt.slice(0, 100));
  // conta pendente: sinal pago e falta marcada pela recepção → retido e no financeiro, sem falta no cadastro do dono do número
  r = await chamar("POST", "/api/agendamentos", { ...pedido, data: dia2, inicio: R.horariosDoDia(g0, dia2)[0] + 360, barbeiro: "b1", cliente: "Aproveitador", fone: "(92) 97777-1212" }, aprov.token);
  ok(r.s === 201 && r.j.ag.clienteId === null, "conta pendente marca horário", r.txt.slice(0, 100));
  const agP = r.j.ag;
  await chamar("PATCH", "/api/agendamentos/" + agP.id, { sinal: { status: "pago", pagoEm: Date.now() } }, recep.token);
  r = await chamar("PATCH", "/api/agendamentos/" + agP.id, { status: "faltou" }, recep.token);
  ok(r.s === 200 && r.j.ag.sinal.status === "retido", "conta pendente faltou: sinal pago retido");
  gF = (await chamar("GET", "/api/estado", undefined, dono.token)).j;
  ok(gF.gestao.lancamentos.some(l => l.ref === agP.id && /Sinal retido/.test(l.desc)), "conta pendente faltou: sinal entra no financeiro");
  ok(!(gF.gestao.clientes.find(c => c.id === outra.id).faltas || []).some(x => x.ag === agP.id), "conta pendente faltou: falta não vai para o cadastro do dono do número");
  // "Sem comprovante" com o cliente já na loja: recusado no servidor
  r = await chamar("POST", "/api/agendamentos", { ...pedC, barbeiro: livre.id, inicio: abre2 + 180, cliente: "Ja Chegou", fone: "(92) 96262-6262" });
  const agJC = r.j.ag;
  await chamar("PATCH", "/api/agendamentos/" + agJC.id, { status: "aguardando" }, recep.token);
  r = await chamar("PATCH", "/api/agendamentos/" + agJC.id, { status: "cancelado", canceladoPor: "sinal", sinal: { status: "cancelado" } }, recep.token);
  ok(r.s === 409, "'Sem comprovante' com o cliente já na loja: recusado", String(r.s));
  // apagar conta pendente: os horários futuros dela são cancelados (não ficam sem dono)
  r = await chamar("POST", "/api/agendamentos", { ...pedido, data: dia2, inicio: R.horariosDoDia(g0, dia2)[0] + 420, barbeiro: "b1", cliente: "Aproveitador", fone: "(92) 97777-1212" }, aprov.token);
  const agP2 = r.j.ag;
  r = await chamar("DELETE", "/api/clientes/" + outra.id + "/conta", undefined, dono.token);
  r = await chamar("GET", "/api/estado", undefined, dono.token);
  ok(r.j.agenda.agendamentos.find(a => a.id === agP2.id).status === "cancelado", "apagar conta pendente cancela os horários futuros dela");

  /* ---------- 11e. avisos push e junção ---------- */
  const { assinaturaValida } = require("../lib/push");
  const chaves = { p256dh: "B" + "A".repeat(86), auth: "A".repeat(22) };
  ok(assinaturaValida({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: chaves }), "assinatura push do Chrome aceita");
  ok(!assinaturaValida({ endpoint: "https://169.254.169.254/latest", keys: chaves }) && !assinaturaValida({ endpoint: "http://fcm.googleapis.com/x", keys: chaves }) && !assinaturaValida({ endpoint: "https://fcm.googleapis.com.mal.com/x", keys: chaves }), "endereço de push estranho recusado (não vira porta para a rede interna)");
  r = await chamar("POST", "/api/push/campanha", { titulo: "x", corpo: "y" }, eli.token);
  ok(r.s === 403, "barbeiro não dispara campanha");
  const { mesclar } = require("../lib/mesclar");
  const m = mesclar({ a: [{ id: 1, v: 1 }, { id: 2, v: 1 }], n: 1 }, { a: [{ id: 1, v: 2 }, { id: 2, v: 1 }], n: 1 }, { a: [{ id: 1, v: 1 }, { id: 3, v: 1 }], n: 5 });
  ok(JSON.stringify(m) === JSON.stringify({ a: [{ id: 1, v: 2 }, { id: 3, v: 1 }], n: 5 }), "junção item a item", JSON.stringify(m));

  /* ---------- 12. arquivos do site: só o que é do site ---------- */
  r = await chamar("GET", "/"); ok(r.s === 200 && r.txt.includes("assets/servidor.js"), "página inicial");
  r = await chamar("GET", "/assets/modo.js"); ok(r.s === 200 && r.txt.includes("MN_SERVIDOR = true"), "site sabe que está no servidor");
  for (const u of ["/servidor/servidor.js", "/servidor/.env", "/.env", "/assets/../servidor/.env", "/assets/%2e%2e/servidor/servidor.js", "/package.json", "/tests/teste-v4.js", "/assets/.hidden"]) {
    r = await chamar("GET", u); ok(r.s === 404, "bloqueado: " + u, String(r.s));
  }
  r = await chamar("GET", "/assets/videos/apresentacao.mp4", undefined, null, { Range: "bytes=0-99" });
  ok(r.s === 206 && r.h.get("content-range") && r.h.get("content-range").startsWith("bytes 0-99/"), "vídeo em partes (Range)");
  r = await chamar("DELETE", "/index.html"); ok(r.s === 405, "método estranho recusado");

  /* ---------- 13. tentativas de senha ---------- */
  let ultimo = 0;
  for (let i = 0; i < 9; i++) ultimo = (await chamar("POST", "/api/login", { login: "vinicius", senha: "chute" + i })).s;
  ok(ultimo === 429, "muitas tentativas de senha: bloqueio temporário", String(ultimo));

  /* limite de agendamentos pelo site por IP */
  const app2 = criarApp({ servico, limites: { agendar: 2 } }), srv2 = http.createServer(app2);
  await new Promise(x => srv2.listen(0, "127.0.0.1", x));
  const b2 = `http://127.0.0.1:${srv2.address().port}/api/agendamentos`, est3 = [];
  for (let i = 0; i < 3; i++) est3.push((await fetch(b2, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status);
  ok(est3[2] === 429, "muitos agendamentos do mesmo IP: bloqueio temporário", est3.join(","));
  app2.fechar(); srv2.close();

  /* ---------- 13b. conexões de tempo real por IP ---------- */
  const app3 = criarApp({ servico, limites: { eventosIp: 2 } }), srv3 = http.createServer(app3);
  await new Promise(x => srv3.listen(0, "127.0.0.1", x));
  const b3 = `http://127.0.0.1:${srv3.address().port}/api/eventos`, ab = new AbortController(), sts = [];
  for (let i = 0; i < 3; i++) sts.push((await fetch(b3, { signal: ab.signal })).status);
  ok(sts[0] === 200 && sts[1] === 200 && sts[2] === 429, "muitas conexões de tempo real do mesmo IP: recusa", sts.join(","));
  ab.abort(); app3.fechar(); srv3.close();

  /* ---------- 14. auditoria ---------- */
  const aud = (await db.query(`SELECT acao FROM ${db.S}.auditoria`)).rows.map(x => x.acao);
  ok(["login", "login-falhou", "agendou", "salvou-gestao", "definiu-senha", "sinal-expirou", "conta-criada", "remarcou", "cliente-cancelou"].every(a => aud.includes(a)), "auditoria registra as ações");

  app.fechar(); srv.close(); await pg.close();
  console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
  process.exit(falhas ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(1); });
