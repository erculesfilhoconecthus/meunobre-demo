/* =====================================================================
   Meu Nobre · ligação com o servidor (Node.js + PostgreSQL)
   Só age quando a página é entregue pelo servidor de verdade (assets/modo.js diz MN_SERVIDOR = true).
   No GitHub Pages (demonstração) não faz nada e tudo continua no localStorage.
   As telas já leem os dados na hora (sem esperar); por isso as gravações usam pedidos síncronos ao servidor,
   o servidor avisa as mudanças em tempo real (EventSource) e a cópia local vira só cache.
   Carregar DEPOIS de modo.js e ANTES de dados.js.
   ===================================================================== */
(function () {
  "use strict";
  if (!window.MN_SERVIDOR) return;

  // a equipe (gestão, app do barbeiro) e o cliente (site, área do cliente) têm sessões separadas no mesmo aparelho
  const PAG_EQUIPE = /\/(gestao|painel)\.html$/.test(location.pathname);
  const TK = PAG_EQUIPE ? "meunobre.token" : "meunobre.tokenCliente";
  const CH_AG = "meunobre.demo.v3", CH_G = "meunobre.gestao.v1", CONTA = "meunobre.conta";
  const EQUIPE = ["Administrador", "Dono", "Gerente", "Recepção", "Personalizado"];
  const SEM_REDE = "Sem conexão com a barbearia. Confira a internet e tente de novo.";
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { console.warn("Meu Nobre: não deu para guardar a cópia local", e); } },
    del(k) { try { localStorage.removeItem(k); } catch { /* sem armazenamento */ } },
  };

  const S = { ativo: true, eu: null, versao: 0, carregou: false, meus: new Set(), remarcados: new Set(), ouvintes: [], ultimoErro: "", chavePush: null, assinatura: null };
  window.Servidor = S;

  /* ---------- pedidos ---------- */
  function pedir(metodo, url, corpo) {
    const x = new XMLHttpRequest();
    x.open(metodo, url, false); // síncrono: as telas atuais usam a resposta na mesma hora
    const t = ls.get(TK);
    if (t) x.setRequestHeader("Authorization", "Bearer " + t);
    if (corpo !== undefined) x.setRequestHeader("Content-Type", "application/json");
    try { x.send(corpo === undefined ? null : JSON.stringify(corpo)); } catch { return { status: 0, dados: { erro: SEM_REDE } }; }
    let dados = {};
    try { dados = JSON.parse(x.responseText || "{}"); } catch { dados = {}; }
    if (x.status === 0) dados = { erro: SEM_REDE };
    return { status: x.status, dados };
  }
  async function pedirAsync(metodo, url, corpo) {
    const t = ls.get(TK), h = {};
    if (t) h.Authorization = "Bearer " + t;
    if (corpo !== undefined) h["Content-Type"] = "application/json";
    const r = await fetch(url, { method: metodo, headers: h, body: corpo === undefined ? undefined : JSON.stringify(corpo), cache: "no-store" });
    if (r.status === 401 && url === "/api/estado") { ls.del(TK); return null; }
    return r.ok ? r.json() : null;
  }

  /* ---------- aviso na tela (as páginas têm toasts diferentes; este serve para todas) ---------- */
  function avisar(msg) {
    if (!document.body) { document.addEventListener("DOMContentLoaded", () => avisar(msg), { once: true }); return; }
    let el = document.getElementById("mnAvisoSrv");
    if (!el) {
      el = document.createElement("div"); el.id = "mnAvisoSrv"; el.setAttribute("role", "alert");
      el.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99999;max-width:92vw;background:#3a1610;color:#ffd9d0;border:1px solid #c0392b;border-radius:10px;padding:12px 16px;font:500 15px/1.4 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.5)";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.display = "block";
    clearTimeout(avisar.t); avisar.t = setTimeout(() => { el.style.display = "none"; }, 6000);
  }
  S.avisar = avisar;

  /* ---------- estado vindo do servidor ---------- */
  // soAgenda: só a agenda mudou; a gestão local fica como está (telas abertas guardam referências a ela)
  function aplicar(e, soAgenda) {
    S.eu = e.eu || null;
    S.chavePush = e.push || null;
    ls.set(CH_AG, JSON.stringify(e.agenda));
    S.carregou = true;
    if (!PAG_EQUIPE) { if (S.eu && S.eu.cliente) ls.set(CONTA, JSON.stringify(S.eu.id)); else ls.del(CONTA); } // área do cliente
    if (soAgenda) return;
    S.versao = e.versao || 0;
    ls.set(CH_G, JSON.stringify(e.gestao));
    if (typeof Gestao !== "undefined") Gestao._g = null;
  }
  function carregar() {
    let r = pedir("GET", "/api/estado");
    if (r.status === 401) { ls.del(TK); r = pedir("GET", "/api/estado"); }
    if (r.status !== 200) { S.carregou = false; avisar(r.dados.erro || SEM_REDE); return false; }
    aplicar(r.dados);
    return true;
  }
  S.carregar = carregar;
  carregar();

  // as faixas "Demonstração" (com senhas de exemplo) não aparecem no sistema real
  const estilo = document.createElement("style");
  estilo.textContent = ".faixa-demo{display:none!important}";
  document.head.appendChild(estilo);

  /* ---------- login da equipe ---------- */
  S.login = (login, senha) => {
    const r = pedir("POST", "/api/login", { login, senha });
    if (r.status !== 200) { S.ultimoErro = r.dados.erro || "Usuário ou senha incorretos."; return null; }
    ls.set(TK, r.dados.token);
    if (!carregar()) return null;
    S.ultimoErro = "";
    assinarPush(false);
    return typeof Gestao !== "undefined" ? Gestao.usuario(r.dados.eu.id) : r.dados.eu;
  };
  S.sair = () => {
    pedir("POST", "/api/sair");
    ls.del(TK); ls.del(CH_G); ls.del(CH_AG);
    S.eu = null;
    if (!PAG_EQUIPE) ls.del(CONTA);
  };
  S.senhaFraca = s => (!s || s.length < 8 ? "A senha precisa ter pelo menos 8 caracteres." : null);
  S.definirSenha = (id, nova) => {
    S.flush();
    const r = pedir("POST", "/api/usuarios/" + encodeURIComponent(id) + "/senha", { nova });
    return r.status === 200 ? null : (r.dados.erro || "Não foi possível definir a senha.");
  };

  /* ---------- conta do cliente ---------- */
  function entrouCliente(r) {
    ls.set(TK, r.dados.token);
    if (!carregar()) return null;
    return typeof Gestao !== "undefined" ? Gestao.cliente(r.dados.id) : null;
  }
  S.confirmarConta = id => {
    const r = pedir("POST", "/api/clientes/" + encodeURIComponent(id) + "/conta/confirmar");
    if (r.status !== 200) return r.dados.erro || "Não foi possível confirmar.";
    carregar();
    return null;
  };
  S.salvarConta = dados => {
    const f = dados.senha ? S.senhaFraca(dados.senha) : null; if (f) return f;
    const r = pedir("POST", "/api/conta/dados", dados);
    if (r.status !== 200) return r.dados.erro || "Não foi possível salvar.";
    carregar();
    return null;
  };

  /* ---------- gestão: grava no servidor (só a equipe; o barbeiro e o cliente leem) ---------- */
  const podeSalvar = () => S.carregou && S.eu && EQUIPE.includes(S.eu.perfil);
  let agendado = false;
  function enviarGestao() {
    agendado = false;
    if (!podeSalvar() || typeof Gestao === "undefined" || !Gestao._g) return;
    const r = pedir("PUT", "/api/gestao", { doc: Gestao._g, base: S.versao });
    if (r.status === 200) {
      S.versao = r.dados.versao;
      if (r.dados.acrescentou) chegou({ tipo: "juntou" }); // o servidor juntou o que outro aparelho salvou: busca o resultado
      return;
    }
    if (r.status === 401) { avisar("Sua sessão terminou. Entre de novo para salvar."); return; }
    if (r.status === 409) { avisar(r.dados.erro); carregar(); S.ouvintes.forEach(cb => { try { cb({ tipo: "gestao" }); } catch (x) { console.error(x); } }); return; }
    avisar(r.dados.erro || "Não foi possível salvar. Confira a internet.");
  }
  S.salvarGestao = () => { if (!podeSalvar() || agendado) return; agendado = true; queueMicrotask(enviarGestao); };
  S.flush = () => { if (agendado) enviarGestao(); };
  addEventListener("pagehide", () => S.flush());

  S.ligarGestao = G => {
    const salvarLocal = G.salvar.bind(G);
    G.salvar = function (evento) { salvarLocal(evento); S.salvarGestao(); };
    G.login = (login, senha) => S.login(login, senha);
    G.trocarSenha = (id, atual, nova) => {
      const f = S.senhaFraca(nova); if (f) return f;
      const r = pedir("POST", "/api/senha", { atual, nova });
      return r.status === 200 ? null : (r.dados.erro || "Não foi possível trocar a senha.");
    };
    const definirLocal = G.definirAcesso.bind(G);
    G.definirAcesso = (u, o) => {
      const senha = o && o.senha;
      if (senha) { const f = S.senhaFraca(senha); if (f) return f; u.senhaH = u.senhaH || "no-servidor"; }
      const erro = definirLocal(u, { ...o, senha: "" });
      if (erro) return erro;
      return senha ? S.definirSenha(u.id, senha) : null;
    };
    G.publicarAvaliacao = ({ comanda, nota, comentario, publicar, nome }) => {
      const r = pedir("POST", "/api/avaliacoes", { comanda, nota, comentario, publicar, nome });
      if (r.status !== 201) { avisar(r.dados.erro || "Não foi possível enviar a avaliação."); return null; }
      return r.dados;
    };
    G.contaCriar = dados => {
      const f = S.senhaFraca(dados.senha); if (f) return { erro: f };
      const r = pedir("POST", "/api/conta/criar", dados);
      if (r.status !== 201) return { erro: r.dados.erro || "Não foi possível criar a conta." };
      const c = entrouCliente(r);
      if (c && r.dados.confirmada === false) setTimeout(() => avisar("Conta criada. Como este WhatsApp já tinha cadastro na barbearia, seu histórico aparece depois que a equipe confirmar no seu próximo atendimento."), 600);
      return c ? { c } : { erro: SEM_REDE };
    };
    G.contaEntrar = (fone, senha) => {
      const r = pedir("POST", "/api/conta/entrar", { fone, senha });
      if (r.status !== 200) { if (r.status !== 401) avisar(r.dados.erro || SEM_REDE); return null; }
      return entrouCliente(r);
    };
    G.cancelarPeloCliente = id => {
      const r = pedir("POST", "/api/conta/cancelar/" + encodeURIComponent(id));
      if (r.status !== 200) { if (r.status !== 409) avisar(r.dados.erro || SEM_REDE); return null; }
      carregar();
      return r.dados.ag;
    };
    // push: personalizado (um cliente ou uma lista) ou para todos que aceitaram ofertas
    G.push = (titulo, corpo, img, alvo) => {
      const clientes = alvo === undefined ? undefined : [].concat(alvo);
      pedirAsync("POST", "/api/push/campanha", { titulo, corpo, img, clientes }).catch(() => avisar("Não foi possível enviar o aviso."));
    };
    G.reiniciar = () => avisar("No sistema real não existe 'voltar ao início'. Peça ao suporte.");
  };

  /* ---------- agenda: cada mudança vai para o servidor, que confere o horário ---------- */
  S.ligarApi = Api => {
    const hoje = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
    const cache = () => { try { return JSON.parse(ls.get(CH_AG)) || null; } catch { return null; } };
    const guardar = db => ls.set(CH_AG, JSON.stringify(db));
    const db0 = () => cache() || { agendamentos: [], bloqueios: [], criadoEm: hoje() };
    const trocar = ag => { const db = db0(); const i = db.agendamentos.findIndex(a => a.id === ag.id); if (i >= 0) db.agendamentos[i] = ag; else db.agendamentos.push(ag); guardar(db); };
    const temG = () => typeof Gestao !== "undefined";

    Api.criar = o => {
      const corpo = { ...o };
      if (S.assinatura) corpo.push = S.assinatura; // lembrete do horário no celular de quem agendou
      const r = pedir("POST", "/api/agendamentos", corpo);
      if (r.status !== 201) throw new Error(r.dados.erro || "Não foi possível agendar. Tente de novo.");
      const ag = r.dados.ag;
      if (ag.sinal && temG() && Gestao.sinalAtivo()) ag.sinal.pix = Gestao.pix(ag.sinal.valor, ag.sinal.txid);
      S.meus.add(ag.id);
      trocar(ag);
      if (r.dados.antigo) { trocar(r.dados.antigo); S.remarcados.add(r.dados.antigo.id); } // remarcação: o servidor já liberou o horário antigo
      if (temG() && PAG_EQUIPE) Gestao.aoAgendar(ag);
      return ag;
    };
    const mudar = (id, corpo) => {
      if (S.remarcados.has(id)) return Api.ag(id);
      const r = pedir("PATCH", "/api/agendamentos/" + encodeURIComponent(id), corpo);
      if (r.status !== 200) { avisar(r.dados.erro || "Não foi possível salvar. Tente de novo."); return null; }
      trocar(r.dados.ag);
      return r.dados.ag;
    };
    Api.mudarStatus = (id, status) => {
      if (S.remarcados.has(id)) return Api.ag(id);
      const a = mudar(id, { status });
      if (!a) return Api.ag(id);
      if (temG() && Gestao.aoStatus && PAG_EQUIPE) Gestao.aoStatus(a);
      return a;
    };
    Api.atualizar = (id, patch) => mudar(id, patch) || Api.ag(id);
    Api.bloquear = (data, barbeiro, inicio, fim, motivo) => {
      const r = pedir("POST", "/api/bloqueios", { data, barbeiro, inicio, fim, motivo });
      if (r.status !== 201) return avisar(r.dados.erro || "Não foi possível bloquear.");
      const db = db0(); db.bloqueios.push(r.dados.bl); guardar(db);
    };
    Api.desbloquear = id => {
      const r = pedir("DELETE", "/api/bloqueios/" + encodeURIComponent(id));
      if (r.status !== 200) return avisar(r.dados.erro || "Não foi possível liberar.");
      const db = db0(); db.bloqueios = db.bloqueios.filter(b => b.id !== id); guardar(db);
    };
    Api.reiniciar = () => avisar("No sistema real a agenda não é apagada.");
    const ouvirLocal = Api.ouvir.bind(Api);
    Api.ouvir = cb => { S.ouvintes.push(cb); ouvirLocal(cb); };
  };

  /* ---------- avisos push (chegam mesmo com o app fechado) ---------- */
  const b64 = s => { const p = "=".repeat((4 - (s.length % 4)) % 4), r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(r, c => c.charCodeAt(0)); };
  async function assinarPush(ofertas) {
    try {
      if (!S.chavePush || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window) || Notification.permission !== "granted") return;
      const reg = (await navigator.serviceWorker.getRegistration()) || (await navigator.serviceWorker.register("sw.js"));
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(S.chavePush) }));
      S.assinatura = sub.toJSON();
      // site: só entra na lista de ofertas quem tocou em "Receber ofertas"
      await pedirAsync("POST", "/api/push/assinar", { sub: S.assinatura, ofertas: !PAG_EQUIPE && (ofertas || ls.get("meunobre.push") === "true") });
    } catch (e) { console.warn("Meu Nobre: avisos push indisponíveis", e); }
  }
  S.assinarPush = assinarPush;
  if ("Notification" in window && typeof Notification.requestPermission === "function") {
    const pedirPermissao = Notification.requestPermission.bind(Notification);
    Notification.requestPermission = async (...a) => { const p = await pedirPermissao(...a); if (p === "granted") assinarPush(!PAG_EQUIPE); return p; };
  }
  if (S.eu || !PAG_EQUIPE) setTimeout(() => assinarPush(false), 1500);

  /* ---------- tempo real: o servidor avisa, a página busca o que pode ver ---------- */
  let fila = [], timer = null, buscando = false;
  // janela de edição aberta: a gestão não é trocada por baixo dela (a edição seria perdida); espera fechar
  const editando = () => !!document.querySelector("#mg.on, .modal.on");
  async function atualizar(eventos = []) {
    if (buscando) { fila.push(...eventos, { tipo: "de-novo" }); return; }
    buscando = true;
    try {
      S.flush();
      const v0 = S.versao;
      const e = await pedirAsync("GET", "/api/estado");
      if (!e) return;
      if (S.versao !== v0 || agendado) { fila.push(...eventos, { tipo: "de-novo" }); return; } // este aparelho salvou durante a busca
      let mudouGestao = e.versao !== S.versao;
      if (mudouGestao && editando()) { mudouGestao = false; esperarEdicao(); }
      aplicar(e, !mudouGestao);
      const avisos = mudouGestao ? [{ tipo: "gestao", ev: "servidor" }] : [];
      const ags = e.agenda.agendamentos;
      eventos.filter(ev => ev.tipo === "novo" && !S.meus.has(ev.id)).forEach(ev => { const ag = ags.find(a => a.id === ev.id); if (ag) avisos.push({ tipo: "novo", ag }); });
      avisos.push({ tipo: "sync" });
      avisos.forEach(ev => S.ouvintes.forEach(cb => { try { cb(ev); } catch (x) { console.error(x); } }));
    } catch (x) {
      console.warn("Meu Nobre: atualização falhou", x);
    } finally {
      buscando = false;
      if (fila.length) { const f = fila; fila = []; setTimeout(() => atualizar(f), 200); }
    }
  }
  // confere só a tela (sem chamar o servidor) até a janela fechar; aí busca uma vez
  let esperando = null;
  function esperarEdicao() {
    if (esperando) return;
    esperando = setInterval(() => { if (!editando()) { clearInterval(esperando); esperando = null; chegou({ tipo: "depois-da-edicao" }); } }, 1000);
  }
  function chegou(ev) {
    if (ev.tipo === "gestao" && ev.versao && ev.versao <= S.versao) return; // eco do que este aparelho mesmo salvou
    fila.push(ev);
    clearTimeout(timer);
    timer = setTimeout(() => { const f = fila; fila = []; atualizar(f); }, 300);
  }
  function conectar() {
    if (!("EventSource" in window)) { setInterval(() => chegou({ tipo: "tempo" }), 30000); return; }
    let abriu = false;
    const es = new EventSource("/api/eventos");
    es.onmessage = m => { try { chegou(JSON.parse(m.data)); } catch { /* aviso inválido */ } };
    es.onopen = () => { if (abriu) chegou({ tipo: "reconectou" }); abriu = true; }; // voltou a internet: busca o que perdeu
    // o navegador desiste depois de certos erros: tenta de novo sozinho
    es.onerror = () => { if (es.readyState === EventSource.CLOSED) { es.close(); setTimeout(() => { chegou({ tipo: "reconectou" }); conectar(); }, 10000); } };
  }
  conectar();
  // voltou para a aba depois de um tempo (celular em segundo plano): confere se mudou algo
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") chegou({ tipo: "voltou" }); });
})();
