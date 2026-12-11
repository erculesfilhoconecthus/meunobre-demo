/* Meu Nobre · Gestão — telas: núcleo, início, atendimentos, comandas e financeiro.
   Marketing, cadastros e "meu negócio" estão em gestao-2.js. */

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const G = () => Gestao.dados();
const ic = n => `<i data-lucide="${n}"></i>`;
const dBR = iso => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "—";
const dC = iso => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—";
const nomeProf = id => (G().profissionais.find(p => p.id === id) || {}).nome || "—";
const iniciais = n => (n || "?").split(" ").filter(Boolean).map(p => p[0]).join("").slice(0, 2).toUpperCase();
const servNomes = ids => ids.map(id => (SERV_POR_ID[id] || {}).nome || id).join(" + ");
const waLink = (fone, msg) => `https://wa.me/55${(fone || "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "")}?text=${encodeURIComponent(msg || "")}`;
const stChip = s => `<span class="st st-${s}">${STATUS[s] || s}</span>`;
const estrelas = n => `<span class="estrelas">${"★".repeat(n)}<span style="opacity:.25">${"★".repeat(5 - n)}</span></span>`;
const mesNome = m => { const [y, mm] = m.split("-"); return `${["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"][+mm - 1]} de ${y}`; };
const mesAnterior = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return dataISO(d).slice(0, 7); };

const S = { user: null, tela: "inicio", data: hojeISO(), novos: new Set(), naoLidos: 0, aba: {}, filtro: {} };

/* ---------------- menu ---------------- */
const MENU = [
  ["inicio", "Início", "layout-dashboard", "inicio"],
  ["Atendimentos"],
  ["fila", "Atendimentos do dia", "armchair", "atendimentos"],
  ["agenda", "Agenda", "calendar-days", "atendimentos"],
  ["venda", "Nova venda (balcão)", "circle-plus", "comandas"],
  ["comandas", "Comandas", "receipt-text", "comandas"],
  ["espera", "Lista de espera", "hourglass", "atendimentos"],
  ["historico", "Histórico", "history", "atendimentos"],
  ["Financeiro"],
  ["lucro", "Lucro", "piggy-bank", "financeiro"],
  ["caixa", "Livro caixa", "wallet", "financeiro"],
  ["pagar", "Contas a pagar", "arrow-up-from-line", "financeiro"],
  ["receber", "Contas a receber", "arrow-down-to-line", "financeiro"],
  ["bancos", "Bancos", "landmark", "financeiro"],
  ["comissoes", "Comissões", "percent", "financeiro"],
  ["desempenho", "Desempenho da equipe", "chart-bar-big", "financeiro"],
  ["resultado", "Resultado do mês", "chart-column", "financeiro"],
  ["Marketing"],
  ["instagram", "Instagram", "instagram", "marketing"],
  ["campanhas", "Campanhas push", "megaphone", "marketing"],
  ["automacoes", "Mensagens automáticas", "bot", "marketing"],
  ["avaliacoes", "Avaliações", "star", "marketing"],
  ["Cadastros"],
  ["clientes", "Clientes", "users", "cadastros"],
  ["fornecedores", "Fornecedores", "truck", "cadastros"],
  ["profissionais", "Profissionais", "contact", "cadastros"],
  ["equipe", "Equipe e senhas", "key-round", "equipe"],
  ["servicos", "Serviços", "scissors", "cadastros"],
  ["produtos", "Produtos e estoque", "package", "cadastros"],
  ["promocoes", "Promoções", "tag", "cadastros"],
  ["pacotes", "Clube Nobre (pacotes)", "gift", "cadastros"],
  ["regras", "Agendamento online", "calendar-cog", "regras"],
  ["Suporte"],
  ["suporte", "Pedir alteração", "life-buoy", "suporte"],
  ["Meu negócio · administrador"],
  ["solicitacoes", "Pedidos do dono", "inbox", "negocio"],
  ["apresentacao", "Apresentação do site", "store", "negocio"],
  ["usuarios", "Usuários e acessos", "shield-check", "negocio"],
  ["configuracoes", "Configurações e backup", "settings", "negocio"],
];
const TITULOS = Object.fromEntries(MENU.filter(m => m[1]).map(m => [m[0], m[1]]));
const PODE = perm => S.user && S.user.permissoes.includes(perm);

function contadores() {
  const hoje = hojeISO(), ags = Api.agendamentos(hoje);
  return {
    fila: ags.filter(a => ["aguardando", "atrasado", "pagamento"].includes(statusReal(a))).length,
    pagar: G().pagar.filter(p => !p.pago && p.venc < hoje).length,
    automacoes: Gestao.filaAutomatica().length,
    produtos: G().produtos.filter(p => p.ativo && p.estoque <= p.minimo).length,
    espera: G().espera.length,
    comandas: G().comandas.filter(c => c.status === "aberta").length,
    solicitacoes: (G().solicitacoes || []).filter(s => s.status !== "Concluída").length,
  };
}
function desenharMenu() {
  const n = contadores();
  let html = `<div class="marca"><img src="assets/logo.jpg" alt=""><div><b>MEU NOBRE</b><small>Gestão da barbearia</small></div></div>`;
  let grupo = null, buf = "";
  MENU.forEach(m => {
    if (!m[1]) { if (grupo !== null && buf) html += `<h6>${grupo}</h6>` + buf; grupo = m[0]; buf = ""; return; }
    if (!PODE(m[3])) return;
    const cnt = n[m[0]] ? `<span class="n ${m[0] === "automacoes" ? "ok" : ""}">${n[m[0]]}</span>` : "";
    const a = `<a href="#/${m[0]}" class="${S.tela === m[0] ? "on" : ""}">${ic(m[2])}${m[1]}${cnt}</a>`;
    if (grupo === null) html += a; else buf += a;
  });
  if (buf) html += `<h6>${grupo}</h6>` + buf;
  $("#lado").innerHTML = html;
}

/* ---------------- utilidades de tela ---------------- */
function icones() { try { lucide.createIcons(); } catch {} }
function aviso(t) { const el = $("#toast"); el.innerHTML = t; el.classList.add("on"); clearTimeout(aviso.t); aviso.t = setTimeout(() => el.classList.remove("on"), 4500); }
function modal({ titulo, html, larga, botoes = [] }) {
  botoes = botoes.filter(Boolean); // botões condicionais (cond && {...}) somem quando a condição é falsa
  $("#mgCx").className = "cx" + (larga ? " larga" : "");
  $("#mgCx").innerHTML = `<header><h2>${titulo}</h2><button class="ib" data-a="fechar" aria-label="Fechar">${ic("x")}</button></header><div id="mgCorpo">${html}</div>
    ${botoes.length ? `<footer>${botoes.map((b, i) => `<button class="b ${b.cls || ""}" data-mb="${i}">${b.t}</button>`).join("")}</footer>` : ""}`;
  $("#mgCx").querySelectorAll("[data-mb]").forEach(el => el.onclick = () => botoes[+el.dataset.mb].a());
  $("#mg").classList.add("on"); icones();
}
function fechar() { $("#mg").classList.remove("on"); }
function campo(f, v) {
  const val = v ?? f.pad ?? "", id = "f_" + f.k, cls = f.w || "";
  if (f.t === "h4") return `<h4>${f.l}</h4>`;
  if (f.t === "servs") { const sel = String(val).split(",").filter(Boolean);
    return `<div class="full"><div class="dica" style="margin-bottom:6px">${f.l}</div><div class="chips-sel" id="${id}">${Object.values(SERV_POR_ID).map(s => `<button type="button" class="${sel.includes(s.id) ? "on" : ""}" data-sv="${s.id}">${esc(s.nome)}</button>`).join("")}</div></div>`; }
  if (f.t === "perms") { const sel = val || [];
    return `<div class="full"><div class="dica" style="margin-bottom:6px">${f.l}</div><div class="chips-sel" id="${id}">${PERMISSOES.map(([k, t]) => `<button type="button" class="${sel.includes(k) ? "on" : ""}" data-sv="${k}">${t}</button>`).join("")}</div></div>`; }
  if (f.t === "check") return `<label class="chk ${cls}"><input type="checkbox" id="${id}" ${val ? "checked" : ""}> ${f.l}</label>`;
  if (f.t === "foto") return `<div class="full fotocampo"><span class="fprev" id="${id}_p">${fotoSegura(val) ? `<img src="${esc(fotoSegura(val))}" alt="">` : ic("camera")}</span><div><div class="dica" style="margin-bottom:6px">${f.l}</div>
    <label class="b" style="cursor:pointer">${ic("upload")}Escolher foto<input type="file" accept="image/*" data-ch="fotoArq" data-k="${id}" hidden></label> <button type="button" class="b p" data-a="fotoTira" data-k="${id}">Remover foto</button>
    ${f.dica ? `<small class="dica" style="display:block;margin-top:6px">${f.dica}</small>` : ""}</div><input type="hidden" id="${id}" value="${esc(val)}"></div>`;
  let inp;
  if (f.t === "select") inp = `<select id="${id}">${(typeof f.op === "function" ? f.op() : f.op).map(([a, b]) => `<option value="${esc(a)}" ${String(a) === String(val) ? "selected" : ""}>${esc(b)}</option>`).join("")}</select>`;
  else if (f.t === "area") inp = `<textarea id="${id}" rows="${f.rows || 3}">${esc(val)}</textarea>`;
  else inp = `<input id="${id}" type="${f.t === "money" || f.t === "num" ? "number" : f.t || "text"}" ${f.t === "money" ? 'step="0.01" min="0"' : ""} value="${esc(val)}" ${f.ph ? `placeholder="${esc(f.ph)}"` : ""} ${f.lista ? `list="${f.lista}"` : ""}>`;
  return `<label class="${cls}">${f.l}${inp}${f.dica ? `<small class="dica">${f.dica}</small>` : ""}</label>`;
}
const campos = (fs, o = {}) => `<div class="form">${fs.map(f => campo(f, o[f.k])).join("")}</div>`;
function lerCampos(fs) {
  const o = {}; fs.forEach(f => { const el = document.getElementById("f_" + f.k); if (!el) return;
    if (f.t === "servs" || f.t === "perms") { const v = [...el.querySelectorAll(".on")].map(b => b.dataset.sv); o[f.k] = f.t === "servs" ? v.join(",") : v; return; }
    o[f.k] = f.t === "check" ? el.checked : (f.t === "money" || f.t === "num") ? (el.value === "" ? 0 : +el.value) : el.value.trim(); }); return o;
}
function barras(dados, rot) {
  const max = Math.max(1, ...dados.map(d => d.v));
  return `<div class="barras">${dados.map((d, i) => `<div class="${d.v ? "" : "zero"}" title="${esc(d.t || "")}: ${reais(d.v)}"><i style="height:${Math.max(1, d.v / max * 100)}%"></i><span>${rot(d, i)}</span></div>`).join("")}</div>`;
}
function hbar(itens) {
  const max = Math.max(1, ...itens.map(x => x.v));
  return `<div class="hbar">${itens.map(x => `<span>${esc(x.n)}</span><span class="n">${x.f || reais(x.v)}</span><div class="tr"><i style="width:${x.v / max * 100}%"></i></div>`).join("")}</div>`;
}
const kpi = (rot, val, sub = "", cls = "") => `<div class="kpi cartao ${cls}"><small>${rot}</small><b>${val}</b><span>${sub}</span></div>`;
const vazio = (txt, cols = 9) => `<tr><td colspan="${cols}" class="vaz">${txt}</td></tr>`;

/* ---------------- roteamento ---------------- */
const TELAS = {};
function ir() {
  const t = (location.hash.replace(/^#\/?/, "") || "inicio").split("?")[0];
  const item = MENU.find(m => m[0] === t);
  S.tela = item && PODE(item[3]) ? t : "inicio";
  desenhar();
  $("#lado").classList.remove("on"); scrollTo(0, 0);
}
function desenhar() {
  if (!S.user) return;
  desenharMenu();
  $("#tTitulo").innerHTML = `${TITULOS[S.tela]}<small>${S.user.nome} · ${DIAS_LONGOS[new Date().getDay()]}, ${dBR(hojeISO())}</small>`;
  try { $("#tela").innerHTML = (TELAS[S.tela] || TELAS.inicio)(); }
  catch (e) { console.error(e); $("#tela").innerHTML = `<div class="aviso">Erro ao montar a tela: ${esc(e.message)}</div>`; }
  icones();
}
addEventListener("hashchange", ir);

/* ações por data-a (um só ouvinte para a página toda) */
const A = {};
document.addEventListener("click", e => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  const f = A[b.dataset.a]; if (!f) return;
  if (b.tagName === "A" && b.getAttribute("href") === "#") e.preventDefault();
  f(b.dataset, b, e);
});
document.addEventListener("change", e => { const b = e.target.closest("[data-ch]"); if (b && A[b.dataset.ch]) A[b.dataset.ch](b.dataset, b, e); });
A.fechar = fechar;
A.menu = () => $("#lado").classList.toggle("on");
// foto: reduz para 360 px (quadrada, recorte central) e guarda como imagem leve. No sistema real vai para o armazenamento do Supabase.
A.fotoArq = (d, el) => { const f = el.files[0]; if (!f) return; const img = new Image();
  img.onload = () => { const c = document.createElement("canvas"), t = 360, s = Math.min(img.width, img.height); c.width = c.height = t;
    c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, t, t);
    const url = c.toDataURL("image/jpeg", .82); document.getElementById(d.k).value = url; document.getElementById(d.k + "_p").innerHTML = `<img src="${url}" alt="">`; URL.revokeObjectURL(img.src); };
  img.src = URL.createObjectURL(f); };
A.fotoTira = d => { document.getElementById(d.k).value = ""; document.getElementById(d.k + "_p").innerHTML = ic("camera"); icones(); };
$("#mg").addEventListener("click", e => { if (e.target.id === "mg") fechar(); });
addEventListener("keydown", e => { if (e.key === "Escape") fechar(); });

/* ---------------- login ---------------- */
function entrar(u) {
  if (u.perfil === "Barbeiro") return aviso(`Olá, ${esc(u.nome)}! Barbeiro entra pelo <a href="painel.html" style="color:var(--ouro2)">app do barbeiro</a>, com o mesmo usuário e senha.`);
  S.user = u; try { localStorage.setItem("meunobre.gestao.user", u.id); } catch {}
  $("#login").style.display = "none"; $("#app").classList.add("on");
  $("#euNome").textContent = u.nome; ir(); relogio();
}
$("#lEntrar").onclick = () => { const u = Gestao.login($("#lUser").value, $("#lSenha").value); if (!u) return aviso((window.Servidor && Servidor.ultimoErro) || "Usuário ou senha incorretos."); entrar(u); };
$("#lSenha").onkeydown = e => { if (e.key === "Enter") $("#lEntrar").click(); };
A.sair = () => modal({ titulo: "Sair do sistema?", html: `<p>Você vai sair como <b>${esc(S.user.nome)}</b>. Para entrar de novo é preciso usuário e senha.</p>
    ${G().comandas.some(c => c.status === "aberta") ? `<p class="dica" style="margin-top:8px">Há comandas em aberto. Elas continuam salvas.</p>` : ""}`,
  botoes: [{ t: "Continuar aqui", a: fechar }, { t: `${ic("log-out")} Sair agora`, cls: "verm", a: () => { try { localStorage.removeItem("meunobre.gestao.user"); } catch {} if (window.Servidor) Servidor.sair(); location.hash = ""; location.reload(); } }] });
function relogio() { $("#relogio").textContent = hhmm(minutosAgora()); }
setInterval(() => { if (!S.user) return; relogio(); if (!$("#mg").classList.contains("on") && ["inicio", "fila", "agenda"].includes(S.tela) && document.activeElement.tagName !== "INPUT") desenhar(); }, 30000);

/* ---------------- busca de cliente ---------------- */
$("#buscaGeral").oninput = e => {
  const q = e.target.value.trim().toLowerCase(), qd = q.replace(/\D/g, "");
  const r = q.length < 2 ? [] : G().clientes.filter(c => c.nome.toLowerCase().includes(q) || (qd.length >= 3 && c.fone.replace(/\D/g, "").includes(qd))).slice(0, 8);
  $("#buscaRes").innerHTML = r.map(c => `<button data-a="ficha" data-id="${c.id}"><b>${esc(c.nome)}</b> <span class="dica">${esc(c.fone)}</span></button>`).join("") || (q.length >= 2 ? `<button disabled>Nenhum cliente encontrado</button>` : "");
  $("#buscaRes").classList.toggle("on", q.length >= 2);
};
document.addEventListener("click", e => { if (!e.target.closest(".busca")) $("#buscaRes").classList.remove("on"); });

/* ================================================================= INÍCIO */
/* ---------------- painel de lucro da tela inicial: o dono escolhe o período (semana ou 1 a 12 meses) ---------------- */
const LUC_PER = [["s", "Última semana"], ...Array.from({ length: 12 }, (_, i) => [String(i + 1), i ? `Últimos ${i + 1} meses` : "Este mês"])];
const LUC_COR = { fat: "#bf9035", luc: "#2a9a7a" };   // paleta validada (fundo escuro, daltonismo e contraste)
function lucroPeriodoIni() {
  let k = S.filtro.lpI; if (!k) { try { k = localStorage.getItem("meunobre.lucroPer") || ""; } catch {} }
  return LUC_PER.some(([v]) => v === k) ? k : "1";
}
// grupos do gráfico: semana = 1 barra por dia; este mês = 1 por semana; 2 a 12 meses = 1 por mês (o atual vai até hoje)
function lucroGrupos(k) {
  const hoje = hojeISO();
  if (k === "s") return Array.from({ length: 7 }, (_, i) => { const d = somaDias(hoje, i - 6); return { de: d, ate: d, n: `${DIAS[parseISO(d).getDay()]} ${d.slice(8)}`, t: dBR(d) }; });
  if (k === "1") { const out = []; let d = hoje.slice(0, 8) + "01";
    while (d <= hoje) { const dom = somaDias(d, (7 - parseISO(d).getDay()) % 7), fim = dom < hoje ? dom : hoje;
      out.push({ de: d, ate: fim, n: `${d.slice(8)}–${fim.slice(8)}`, t: `${dBR(d).slice(0, 5)} a ${dBR(fim).slice(0, 5)}` }); d = somaDias(fim, 1); }
    return out; }
  const n = +k, h = parseISO(hoje);
  return Array.from({ length: n }, (_, i) => { const a = new Date(h.getFullYear(), h.getMonth() - (n - 1 - i), 1), b = new Date(a.getFullYear(), a.getMonth() + 1, 0);
    const de = dataISO(a), ate = dataISO(b) > hoje ? hoje : dataISO(b);
    return { de, ate, n: MESES[a.getMonth()] + (n > 6 || a.getMonth() === 0 ? "/" + String(a.getFullYear()).slice(2) : ""), t: mesNome(de.slice(0, 7)) + (ate === hoje ? " (até hoje)" : "") }; });
}
const rCurto = v => { const a = Math.abs(v), s = v < 0 ? "−" : ""; return a >= 1000 ? `${s}R$ ${(a / 1000).toFixed(a >= 10000 ? 0 : 1).replace(".", ",")} mil` : `${s}R$ ${Math.round(a)}`; };
// barras agrupadas em SVG: faturamento e lucro lado a lado, com linha do zero (lucro negativo desce)
function lucroGrafico(gs) {
  // largura do desenho = largura real do quadro (texto sempre no mesmo tamanho, no computador e no celular)
  const larg = (document.querySelector("#tela") || document.body).clientWidth || innerWidth;
  const W = Math.round(Math.max(300, Math.min(1200, larg - 44))), H = W < 520 ? 200 : 250, L = 58, R = 8, T = 10, Bm = 26, iw = W - L - R, ih = H - T - Bm;
  const max = Math.max(1, ...gs.map(g => Math.max(g.fat, g.luc))), min = Math.min(0, ...gs.map(g => g.luc));
  const passo = (() => { const bruto = (max - min) / 4, p10 = 10 ** Math.floor(Math.log10(bruto)); return [1, 2, 2.5, 5, 10].map(m => m * p10).find(m => m >= bruto) || bruto; })();
  const top = Math.ceil(max / passo) * passo, bot = Math.floor(min / passo) * passo, y = v => T + (top - v) / (top - bot || 1) * ih;
  const ticks = []; for (let v = bot; v <= top + 1e-9; v += passo) ticks.push(v);
  const gw = iw / gs.length, bw = Math.max(3, Math.min(26, gw * 0.3)), gap = 2;
  const barra = (x, v, cor) => { const y0 = y(0), y1 = y(v), h = Math.abs(y1 - y0); if (h < 0.5) return `<rect x="${x}" y="${y0 - 1}" width="${bw}" height="1.5" fill="${cor}" opacity=".5"/>`;
    const r = Math.min(4, h, bw / 2), cima = v >= 0, yt = Math.min(y0, y1);
    return cima ? `<path d="M${x},${y0}V${yt + r}Q${x},${yt} ${x + r},${yt}H${x + bw - r}Q${x + bw},${yt} ${x + bw},${yt + r}V${y0}Z" fill="${cor}"/>`
      : `<path d="M${x},${y0}V${yt + h - r}Q${x},${yt + h} ${x + r},${yt + h}H${x + bw - r}Q${x + bw},${yt + h} ${x + bw},${yt + h - r}V${y0}Z" fill="${cor}"/>`; };
  const cada = Math.ceil(gs.length / Math.max(3, Math.floor(iw / 60)));
  return `<svg class="lg-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Faturamento e lucro por período">
    ${ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? "#6b5d42" : "#2b2519"}" stroke-width="1"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${rCurto(v)}</text>`).join("")}
    ${gs.map((g, i) => { const cx = L + gw * i + gw / 2, x1 = cx - bw - gap / 2, x2 = cx + gap / 2;
      return `<g class="lg-g" data-lt="${esc(g.t)}" data-lf="${reais(g.fat)}" data-ll="${reais(g.luc)}" data-lm="${g.fat > 0 ? Math.round(g.luc / g.fat * 100) + "%" : "—"}">
        <rect class="hit" x="${L + gw * i}" y="${T}" width="${gw}" height="${ih}" fill="transparent"/>${barra(x1, g.fat, LUC_COR.fat)}${barra(x2, g.luc, LUC_COR.luc)}
        ${i % cada === 0 || i === gs.length - 1 ? `<text x="${cx}" y="${H - 8}" text-anchor="middle">${esc(g.n)}</text>` : ""}</g>`; }).join("")}
  </svg>`;
}
function lucroPainel() {
  const k = lucroPeriodoIni(), gs = lucroGrupos(k), de = gs[0].de, ate = gs[gs.length - 1].ate, r = Gestao.resultadoPeriodo(de, ate);
  const fat = r2(r.bruta - r.desc), desp = r2(r.totDesp + r.taxas), marg = fat > 0 ? Math.round(r.lucro / fat * 100) : 0;
  gs.forEach(g => { const x = Gestao.resultadoPeriodo(g.de, g.ate); g.fat = r2(x.bruta - x.desc); g.luc = x.lucro; });
  const box = (rot, v, sub, cls = "") => `<div class="lp-k ${cls}"><small>${rot}</small><b>${reais(v)}</b>${sub ? `<span>${sub}</span>` : ""}</div>`;
  const pct = v => fat > 0 ? `${Math.round(v / fat * 100)}% do faturamento` : "";
  return `<section class="lp cartao">
    <header><h3>${ic("piggy-bank")} Lucro da barbearia <span class="d">${dBR(de)} a ${dBR(ate)}</span></h3>
      <label class="lp-sel">Período <select data-ch="lucIni" aria-label="Período do lucro">${LUC_PER.map(([v, t]) => `<option value="${v}" ${v === k ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <button class="b ouro" data-a="lucDet" data-de="${de}" data-ate="${ate}">${ic("chart-pie")}Detalhes</button></header>
    <div class="lp-ks">${box("Faturamento", fat, `${r.atend} atendimentos`)}${box("Comissões", r.com, pct(r.com))}${box("Despesas", desp, pct(desp))}${box("Reposição de produtos", r.cmv, pct(r.cmv))}
      ${box("Lucro", r.lucro, fat > 0 ? `margem de ${marg}%` : "", "luc " + (r.lucro >= 0 ? "bom" : "ruim"))}</div>
    <div class="leg lp-leg"><span><i style="background:${LUC_COR.fat}"></i>Faturamento</span><span><i style="background:${LUC_COR.luc}"></i>Lucro</span>
      <span class="dica">${k === "s" ? "por dia" : k === "1" ? "por semana" : "por mês"} · passe o mouse nas barras</span></div>
    <div class="lp-graf">${lucroGrafico(gs)}<div class="lp-tip" hidden></div></div>
  </section>`;
}
// ao girar o celular ou mudar a janela, redesenha o gráfico na largura nova
let lucRedim = 0, lucLarg = innerWidth; addEventListener("resize", () => { clearTimeout(lucRedim); lucRedim = setTimeout(() => {
  if (Math.abs(innerWidth - lucLarg) < 40) return; lucLarg = innerWidth;   // só a largura importa (o teclado do celular muda a altura)
  if (document.querySelector(".lp") && !document.querySelector(".mg.on")) desenhar(); }, 300); });
A.lucIni = (d, el) => { S.filtro.lpI = el.value; try { localStorage.setItem("meunobre.lucroPer", el.value); } catch {} desenhar(); };
A.lucDet = d => { Object.assign(S.filtro, { lucP: "datas", lucDe: d.de, lucAte: d.ate }); location.hash = "#/lucro"; };
// dica das barras (um único ouvinte para a página toda)
document.addEventListener("mousemove", e => {
  const g = e.target.closest && e.target.closest(".lg-g"), tip = document.querySelector(".lp-tip"); if (!tip) return;
  if (!g) { tip.hidden = true; return; }
  const box = tip.parentElement.getBoundingClientRect();
  tip.innerHTML = `<b>${esc(g.dataset.lt)}</b><span><i style="background:${LUC_COR.fat}"></i>Faturamento <em>${esc(g.dataset.lf)}</em></span><span><i style="background:${LUC_COR.luc}"></i>Lucro <em>${esc(g.dataset.ll)}</em></span><small>margem ${esc(g.dataset.lm)}</small>`;
  tip.hidden = false; const x = Math.min(e.clientX - box.left + 14, box.width - tip.offsetWidth - 4); tip.style.left = Math.max(4, x) + "px"; tip.style.top = Math.max(0, e.clientY - box.top - tip.offsetHeight - 10) + "px";
});

TELAS.inicio = () => {
  const g = G(), hoje = hojeISO(), ags = Api.agendamentos(hoje).filter(a => a.status !== "cancelado");
  const fechadasHoje = g.comandas.filter(c => c.status === "fechada" && c.data === hoje);
  const fatHoje = fechadasHoje.reduce((t, c) => t + c.total, 0);
  const previsto = ags.filter(a => a.status !== "faltou").reduce((t, a) => t + a.total, 0);
  const dias30 = Gestao.faturamentoDias(30), fat30 = dias30.reduce((t, d) => t + d.v, 0);
  const cs30 = g.comandas.filter(c => c.status === "fechada" && c.data > somaDias(hoje, -30));
  const saldo = Gestao.saldos().reduce((t, c) => t + c.saldo, 0);
  const rec7 = g.receber.filter(r => !r.recebido && r.venc <= somaDias(hoje, 7)).reduce((t, r) => t + r.valor, 0);
  const vencidas = g.pagar.filter(p => !p.pago && p.venc < hoje), vence7 = g.pagar.filter(p => !p.pago && p.venc >= hoje && p.venc <= somaDias(hoje, 7));
  const baixo = g.produtos.filter(p => p.ativo && p.estoque <= p.minimo);
  const aniv = Gestao.aniversariantes("hoje"), fila = Gestao.filaAutomatica(), sumidos = fila.filter(f => f.auto === "falta").length;
  const avs = g.avaliacoes, media = avs.length ? avs.reduce((t, a) => t + a.nota, 0) / avs.length : 0;
  const agora = ags.filter(a => ["atendimento", "aguardando", "atrasado", "pagamento"].includes(statusReal(a)));
  const alertas = [
    vencidas.length && [`r`, "triangle-alert", `${vencidas.length} conta(s) vencida(s) · ${reais(vencidas.reduce((t, p) => t + p.valor, 0))}`, vencidas.map(p => p.desc).join(", "), "pagar"],
    vence7.length && ["", "calendar-clock", `${vence7.length} conta(s) vencem em 7 dias · ${reais(vence7.reduce((t, p) => t + p.valor, 0))}`, "Contas a pagar", "pagar"],
    baixo.length && ["r", "package-x", `Estoque baixo: ${baixo.map(p => p.nome).join(", ")}`, "Repor antes de acabar", "produtos"],
    aniv.length && ["v", "cake", `Aniversário hoje: ${aniv.map(c => c.nome).join(", ")}`, "Mensagem com cupom já está na fila", "automacoes"],
    sumidos && ["", "user-x", `${sumidos} clientes sumidos para chamar de volta`, `Sem vir há mais de ${g.automacoes.falta.dias} dias`, "automacoes"],
    g.comandas.some(c => c.status === "aberta") && ["", "receipt-text", "Há comandas em aberto", "Feche antes de fechar o caixa", "comandas"],
  ].filter(Boolean);
  const top = {}; cs30.forEach(c => c.itens.filter(x => x.tipo === "s").forEach(x => top[x.nome] = (top[x.nome] || 0) + x.qtd));
  const porProf = g.profissionais.map(p => ({ n: p.nome, v: cs30.filter(c => c.profissional === p.id).reduce((t, c) => t + c.total, 0) }));
  const lm = PODE("financeiro");
  return `${lm ? lucroPainel() : ""}
  <div class="kpis">
    ${kpi("Faturado hoje", reais(fatHoje), `${fechadasHoje.length} comandas fechadas`, "bom")}
    ${kpi("Agenda de hoje", ags.filter(a => a.status !== "faltou").length, `previsto ${reais(previsto)}`)}
    ${kpi("Últimos 30 dias", reais(fat30), `${cs30.length} atendimentos · ticket ${reais(cs30.length ? fat30 / cs30.length : 0)}`)}
    ${kpi("Saldo caixa + banco", reais(saldo), `+ ${reais(rec7)} de cartão em 7 dias`)}
    ${kpi("Avaliação média", media ? media.toFixed(1).replace(".", ",") + " ★" : "—", `${avs.length} avaliações`)}
  </div>
  <div class="g2">
    <div class="pn cartao"><h3>${ic("chart-column")} Faturamento dos últimos 30 dias <span class="d">comandas fechadas, por dia</span></h3>
      ${barras(dias30.map(d => ({ ...d, t: dBR(d.iso) })), (d, i) => i % 3 === 0 || i === 29 ? d.iso.slice(8) : "")}</div>
    <div class="pn cartao"><h3>${ic("bell-ring")} O que pede atenção</h3>
      <div class="lista-alertas">${alertas.map(([c, i, t, s, ir]) => `<a class="alerta ${c}" href="#/${ir}" style="text-decoration:none;color:inherit"><span class="ic">${ic(i)}</span><p>${esc(t)}<small>${esc(s)}</small></p>${ic("chevron-right")}</a>`).join("") || `<p class="dica">Tudo em dia.</p>`}</div></div>
  </div>
  <div class="g3">
    <div class="pn cartao"><h3>${ic("armchair")} Agora na barbearia <a class="d" href="#/fila">ver todos</a></h3>
      ${agora.length ? `<table class="t"><tbody>${agora.map(a => `<tr class="clic" data-a="ver-ag" data-id="${a.id}"><td>${hhmm(a.inicio)}</td><td>${esc(a.cliente)}<div class="dica">${nomeProf(a.barbeiro)}</div></td><td>${stChip(statusReal(a))}</td></tr>`).join("")}</tbody></table>` : `<p class="dica">Ninguém na cadeira neste momento.</p>`}</div>
    <div class="pn cartao"><h3>${ic("scissors")} Serviços mais vendidos <span class="d">30 dias</span></h3>
      ${hbar(Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, v]) => ({ n, v, f: v + "×" })))}</div>
    <div class="pn cartao"><h3>${ic("contact")} Faturamento por profissional <span class="d">30 dias</span></h3>${hbar(porProf)}</div>
  </div>`;
};

/* ================================================================= ATENDIMENTOS DO DIA */
const COLS = [["confirmado", "Agendados", "calendar-check"], ["atrasado", "Atrasados", "clock-alert"], ["aguardando", "Aguardando (chegou)", "sofa"],
  ["atendimento", "Em atendimento", "scissors"], ["pagamento", "Aguardando pagamento", "credit-card"], ["concluido", "Finalizados", "circle-check"]];
function cartaoAg(a) {
  const s = statusReal(a), agora = minutosAgora();
  const org = { site: `<span class="tag ouro">site</span>`, balcao: `<span class="tag az">balcão</span>`, telefone: `<span class="tag">telefone</span>`, exemplo: `<span class="tag">agendado</span>` }[a.origem] || "";
  const ac = {
    confirmado: `<button class="b p verde" data-a="st" data-id="${a.id}" data-s="aguardando">${ic("log-in")}Chegou</button><a class="b p wa" target="_blank" href="${waLink(a.fone, `Olá, ${a.cliente.split(" ")[0]}! Confirmando seu horário hoje às ${hhmm(a.inicio)} na Meu Nobre.`)}">WhatsApp</a>`,
    atrasado: `<button class="b p verde" data-a="st" data-id="${a.id}" data-s="aguardando">Chegou</button><a class="b p wa" target="_blank" href="${waLink(a.fone, `Oi, ${a.cliente.split(" ")[0]}! Seu horário era às ${hhmm(a.inicio)}. Ainda vem? Se precisar, remarcamos.`)}">Cobrar no WhatsApp</a><button class="b p verm" data-a="st" data-id="${a.id}" data-s="faltou">Faltou</button>`,
    aguardando: `<button class="b p ouro" data-a="st" data-id="${a.id}" data-s="atendimento">${ic("play")}Iniciar</button>`,
    atendimento: `<button class="b p ouro" data-a="finalizar" data-id="${a.id}">${ic("receipt-text")}Finalizar e cobrar</button>`,
    pagamento: `<button class="b p ouro" data-a="finalizar" data-id="${a.id}">${ic("credit-card")}Fechar comanda</button>`,
    concluido: `<button class="b p" data-a="ver-comanda-ag" data-id="${a.id}">Ver comanda</button>`,
  }[s] || "";
  const cli = a.clienteId ? Gestao.cliente(a.clienteId) : null, sn = a.sinal;
  const extra = (sn ? sn.status === "pago" ? `<span class="tag verde">sinal pago ${reais(sn.valor)}</span>` : sn.status === "pendente" ? `<span class="tag ouro" title="Sem o comprovante até este horário (e com o cliente ainda não chegado), o sistema libera o horário sozinho">sinal pendente ${reais(sn.valor)} · até ${new Date(sn.expira).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>` : "" : "")
    + (cli && cli.bloqueado ? `<span class="tag verm">bloqueado</span>` : cli && Gestao.faltas(cli) ? `<span class="tag verm">${Gestao.faltas(cli)} falta(s)</span>` : "") + ((a.extras || []).length ? `<span class="tag" title="${esc(a.extras.map(x => x.rotulo + " " + x.valor).join(" · "))}">${ic("message-circle-question")}respostas</span>` : "");
  const btSinal = sn && sn.status === "pendente" && ["confirmado", "atrasado", "aguardando"].includes(s) ? `<button class="b p verde" data-a="sinalOk" data-id="${a.id}">${ic("badge-check")}Sinal recebido</button>${s === "aguardando" ? "" : `<button class="b p verm" data-a="semComprovante" data-id="${a.id}" title="O cliente não mandou o comprovante do Pix no WhatsApp">${ic("x")}Sem comprovante</button>`}` : "";
  const tempo = s === "atendimento" && a.iniciou != null ? `há ${Math.max(0, agora - a.iniciou)} min` : s === "atrasado" ? `${agora - a.inicio} min de atraso` : `até ${hhmm(a.fim)}`;
  return `<div class="ca st-${s} ${S.novos.has(a.id) ? "novo" : ""}"><div class="h">${hhmm(a.inicio)}<span>${tempo}</span></div>
    <div class="c">${esc(a.cliente)}</div><div class="s">${esc(servNomes(a.servicos))} · ${reais(a.total)}</div>
    <div class="tg"><span class="tag">${esc(nomeProf(a.barbeiro))}</span>${org}${extra}</div><div class="ac">${btSinal}${ac}<button class="b p" data-a="ver-ag" data-id="${a.id}" title="Detalhes">${ic("ellipsis")}</button></div></div>`;
}
// foto do profissional (ou as iniciais enquanto não houver foto)
const fotoProf = (p, cls = "av") => p && fotoSegura(p.foto) ? `<img class="${cls} foto" src="${esc(fotoSegura(p.foto))}" alt="">` : `<span class="${cls}">${esc(iniciais(p ? p.nome : "?"))}</span>`;
/* cartões dos barbeiros no topo do dia: mostram quem está livre e o previsto; clicar filtra o quadro */
function cartoesBarbeiros(data, sel) {
  const profs = G().profissionais.filter(p => p.ativo), hoje = data === hojeISO();
  const todos = Gestao.previstoDia(null, data);
  return `<div class="barbcards">
    <button class="bcard ${!sel ? "on" : ""}" data-a="filaProf" data-id=""><span class="av">${ic("users")}</span><span class="bi"><b>Todos</b><small>${todos.qtd} atendimentos · previsto ${reais(todos.valor)}</small></span></button>
    ${profs.map(p => { const pv = Gestao.previstoDia(p.id, data), l = hoje ? livreAgora(p.id) : null;
      const st = !l ? `<small>${pv.qtd} na agenda</small>` : l.livre ? `<small class="pos">● Livre agora${l.prox ? ` até ${hhmm(l.prox.inicio)}` : ""}</small>` : `<small class="neg">● Com ${esc(l.quem.split(" ")[0])} até ${hhmm(l.ate)}</small>`;
      return `<button class="bcard ${sel === p.id ? "on" : ""}" data-a="filaProf" data-id="${p.id}">${fotoProf(p)}<span class="bi"><b>${esc(p.nome)}</b>${st}
        <span class="bn"><span><em>${pv.qtd}</em>atend.</span><span><em>${reais(pv.valor)}</em>previsto</span><span><em>${reais(pv.com)}</em>comissão</span></span></span></button>`; }).join("")}
  </div>`;
}
A.filaProf = d => { S.filtro.prof = d.id; desenhar(); };
TELAS.fila = () => {
  const f = S.filtro.prof || "", ags = Api.agendamentos(S.data).filter(a => !f || a.barbeiro === f);
  const por = {}; COLS.forEach(c => por[c[0]] = []);
  ags.forEach(a => { const s = statusReal(a); if (por[s]) por[s].push(a); });
  const perdidos = ags.filter(a => a.status === "faltou");
  const html = `${cartoesBarbeiros(S.data, f)}
  <div class="ferr">
    <input type="date" value="${S.data}" data-ch="mudaData">
    <span class="dica">${f ? `Mostrando só ${esc(nomeProf(f))} · ` : ""}${ags.length} atendimentos · ${perdidos.length} falta(s) · atrasado = ${CONFIG.tolerancia} min sem chegar</span><span class="sp"></span>
    <button class="b" data-a="novo-ag">${ic("phone")}Agendar por telefone</button>
    <a class="b ouro" href="#/venda">${ic("circle-plus")}Atendimento sem agendamento</a>
  </div>
  <div class="kanban">${COLS.map(([k, t, i]) => `<div class="col"><h4 class="st-${k}">${ic(i)}${t}<em>${por[k].length}</em></h4>${por[k].map(cartaoAg).join("") || `<p class="dica" style="padding:8px">—</p>`}</div>`).join("")}</div>`;
  S.novos.clear(); return html;
};
A.mudaData = (d, el) => { S.data = el.value || hojeISO(); desenhar(); };
A.filtroProf = (d, el) => { S.filtro.prof = el.value; desenhar(); };
A.st = d => {
  // sinal pago + cancelamento: quem pediu decide o destino do sinal
  const a0 = Api.ag(d.id);
  if (d.s === "cancelado" && !d.quem && a0 && a0.sinal && a0.sinal.status === "pago")
    return modal({ titulo: "Quem pediu o cancelamento?", html: `<p>${esc(a0.cliente)} pagou sinal de <b class="ouro">${reais(a0.sinal.valor)}</b>.</p>
      <p class="dica" style="margin-top:6px"><b>O cliente pediu:</b> vale a regra do sinal (no prazo de devolução ele recebe de volta; fora do prazo, o sinal fica com a barbearia).<br><b>A barbearia cancelou:</b> o sinal é devolvido.</p>`,
      botoes: [{ t: "O cliente pediu", a: () => A.st({ ...d, quem: "cliente" }) }, { t: "A barbearia cancelou", cls: "ouro", a: () => A.st({ ...d, quem: "barbearia" }) }] });
  const a = d.quem === "cliente" ? Gestao.cancelarNoBalcao(d.id) : Api.mudarStatus(d.id, d.s);
  if (!a || a.status !== d.s) { fechar(); desenhar(); return; } // o servidor recusou (o aviso dele já apareceu): não mostra "pronto"
  const esp = ["faltou", "cancelado"].includes(d.s) ? G().envios.filter(e => e.auto === "espera" && e.ref === a.id && e.status === "pendente").length : 0;
  if (d.s === "faltou") aviso(`Marcado como falta. O horário voltou para o site.${a.sinal && a.sinal.status === "retido" ? ` Sinal de ${reais(a.sinal.valor)} retido.` : ""}${esp ? ` ${esp} aviso(s) prontos para a lista de espera em Mensagens automáticas.` : ""}`);
  else if (d.s === "cancelado") aviso(`Horário cancelado e liberado no site.${a.sinal && a.sinal.status === "retido" ? ` Sinal de ${reais(a.sinal.valor)} retido (fora do prazo) e lançado no caixa.` : a.sinal && a.sinal.status === "devolver" ? ` Devolva o sinal de ${reais(a.sinal.valor)} ao cliente.` : ""}${esp ? ` ${esp} aviso(s) prontos para a lista de espera.` : ""}`);
  else aviso(`${esc(a.cliente)}: ${STATUS[d.s]}`);
  if (window.Servidor && d.s === "faltou") Servidor.carregar(); // o servidor anotou a falta: busca a contagem certa antes de sugerir bloqueio
  fechar(); desenhar();
  // faltou de novo: sugere bloquear o agendamento online desse cliente
  const c = d.s === "faltou" && a.clienteId ? Gestao.cliente(a.clienteId) : null;
  if (c && Gestao.sugerirBloqueio(c)) modal({ titulo: "Bloquear agendamento online?", html: `<p><b>${esc(c.nome)}</b> já faltou <b>${Gestao.faltas(c)} vezes</b> (${c.faltas.map(f => dC(f.data)).join(", ")}).</p>
    <p class="dica" style="margin-top:8px">Bloqueado, ele não consegue mais agendar pelo site: aparece a mensagem para falar com a barbearia no WhatsApp. A recepção continua podendo agendar por telefone. Dá para desbloquear a qualquer momento na ficha do cliente.</p>`,
    botoes: [{ t: "Agora não", a: fechar }, { t: "Bloquear", cls: "verm", a: () => { Gestao.bloquear(c.id, `${Gestao.faltas(c)} faltas`, S.user.nome); fechar(); desenhar(); aviso(`${esc(c.nome)} bloqueado no agendamento online.`); } }] });
};
A.sinalOk = d => { const a = Gestao.confirmarSinal(d.id); if (a) aviso(`Sinal de ${reais(a.sinal.valor)} de ${esc(a.cliente)} confirmado. Ele entra como pagamento na comanda.`); fechar(); desenhar(); };
A["ver-ag"] = d => {
  const a = Api.ag(d.id); if (!a) return;
  const s = statusReal(a), c = a.clienteId ? Gestao.cliente(a.clienteId) : null;
  const hist = (a.hist || []).map(([t, st]) => `${new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} ${STATUS[st] || st}`).join(" → ");
  modal({ titulo: `${hhmm(a.inicio)} · ${esc(a.cliente)}`, html: `
    <table class="t"><tbody>
      <tr><td class="sub">Status</td><td>${stChip(s)}</td></tr>
      <tr><td class="sub">Data</td><td>${dBR(a.data)} · ${hhmm(a.inicio)} às ${hhmm(a.fim)}</td></tr>
      <tr><td class="sub">Profissional</td><td>${esc(nomeProf(a.barbeiro))}</td></tr>
      <tr><td class="sub">Serviços</td><td>${esc(servNomes(a.servicos))} · <b class="ouro">${reais(a.total)}</b></td></tr>
      <tr><td class="sub">WhatsApp</td><td>${esc(a.fone)}</td></tr>
      <tr><td class="sub">Origem</td><td>${{ site: "Agendou pelo site", balcao: "Balcão (sem agendamento)", telefone: "Recepção / telefone", exemplo: "Agendamento" }[a.origem] || a.origem}</td></tr>
      ${a.obs ? `<tr><td class="sub">Observação</td><td>${esc(a.obs)}</td></tr>` : ""}
      ${(a.extras || []).map(x => `<tr><td class="sub">${esc(x.rotulo)}</td><td>${esc(x.valor)}</td></tr>`).join("")}
      ${a.sinal ? `<tr><td class="sub">Sinal Pix</td><td>${reais(a.sinal.valor)} · ${{ pendente: "aguardando pagamento", pago: "pago", devolver: "a devolver", retido: "retido pela barbearia", expirado: "não pago, horário liberado", transferido: "passou para a nova data", usado: "usado na comanda", cancelado: "cancelado" }[a.sinal.status] || a.sinal.status}${a.sinal.sobra ? ` · <b>devolver ${reais(a.sinal.sobra)}</b> (sobra: o sinal passou do total)` : ""}</td></tr>` : ""}
      ${a.remarcadoPara ? `<tr><td class="sub">Remarcado</td><td>O cliente remarcou pelo site</td></tr>` : ""}
      ${hist ? `<tr><td class="sub">Linha do tempo</td><td class="dica">${hist}</td></tr>` : ""}
    </tbody></table>`,
    botoes: [
      c && { t: "Ficha do cliente", a: () => A.ficha({ id: c.id }) },
      a.sinal && a.sinal.status === "pendente" && { t: "Sinal recebido", cls: "verde", a: () => A.sinalOk({ id: a.id }) },
      a.sinal && a.sinal.status === "pendente" && ["confirmado", "atrasado"].includes(a.status) && { t: "Cancelar: sem comprovante", cls: "verm", a: () => A.semComprovante({ id: a.id }) },
      ["confirmado", "atrasado"].includes(s) && { t: "Cancelar horário", cls: "verm", a: () => { if (confirm("Cancelar? O horário volta a ficar livre no site.")) A.st({ id: a.id, s: "cancelado" }); } },
      ["confirmado", "atrasado"].includes(s) && { t: "Faltou", a: () => A.st({ id: a.id, s: "faltou" }) },
      ["confirmado", "atrasado"].includes(s) && { t: "Cliente chegou", cls: "verde", a: () => A.st({ id: a.id, s: "aguardando" }) },
      s === "aguardando" && { t: "Iniciar atendimento", cls: "ouro", a: () => A.st({ id: a.id, s: "atendimento" }) },
      ["atendimento", "pagamento"].includes(s) && { t: "Fechar comanda", cls: "ouro", a: () => A.finalizar({ id: a.id }) },
    ].filter(Boolean) });
};

/* ================================================================= AGENDA (grade) */
const AG_K = 2; // pixels por minuto: 60 px a cada meia hora
TELAS.agenda = () => {
  const dia = parseISO(S.data), h = CONFIG.horarios[dia.getDay()] || [540, 1260], [ab, fe] = h, k = AG_K;
  const profs = G().profissionais.filter(p => p.ativo), alt = (fe - ab) * k;
  const horas = []; for (let t = Math.ceil(ab / 30) * 30; t <= fe; t += 30) horas.push(t);
  // linha forte na hora cheia e clara na meia hora
  const ini = Math.ceil(ab / 60) * 60 - ab, meia = 30 * k;
  const linhas = `background:repeating-linear-gradient(180deg,transparent 0 ${meia - 1}px,#1a1711 ${meia - 1}px ${meia}px,transparent ${meia}px ${2 * meia - 1}px,#2c2619 ${2 * meia - 1}px ${2 * meia}px);background-position:0 ${(ini - 60) * k}px`;
  const agora = S.data === hojeISO() && minutosAgora() > ab && minutosAgora() < fe ? `<div class="agora" style="top:${(minutosAgora() - ab) * k + 46}px"></div>` : "";
  const cols = profs.map(p => {
    const ags = Api.agendamentos(S.data, p.id), bl = Api.bloqueios(S.data, p.id);
    return `<div class="colp" data-a="agenda-vazio" data-p="${p.id}" style="height:${alt}px;${linhas}">
      ${bl.map(b => `<div class="blk bloq" style="top:${(b.inicio - ab) * k}px;height:${(b.fim - b.inicio) * k - 2}px" data-a="desbloq" data-id="${b.id}" title="Clique para liberar"><b>⛔ ${esc(b.motivo)}</b>${hhmm(b.inicio)}–${hhmm(b.fim)}</div>`).join("")}
      ${ags.map(a => { const s = statusReal(a); return `<div class="blk st-${s}" style="top:${(a.inicio - ab) * k}px;height:${(a.fim - a.inicio) * k - 2}px;${s === "faltou" ? "opacity:.45" : ""}" data-a="ver-ag" data-id="${a.id}"><b>${esc(a.cliente)}</b>${hhmm(a.inicio)} · ${esc(servNomes(a.servicos))}</div>`; }).join("")}</div>`;
  }).join("");
  const nav = n => dataISO(new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + n));
  return `<div class="ferr">
    <button class="b" data-a="agData" data-d="${nav(-1)}">${ic("chevron-left")}</button><input type="date" value="${S.data}" data-ch="mudaData"><button class="b" data-a="agData" data-d="${nav(1)}">${ic("chevron-right")}</button>
    <button class="b" data-a="agData" data-d="${hojeISO()}">Hoje</button>
    <span class="dica">${DIAS_LONGOS[dia.getDay()]} · ${hhmm(ab)} às ${hhmm(fe)} · clique num espaço vazio para marcar</span><span class="sp"></span>
    <button class="b" data-a="bloquear">${ic("ban")}Bloquear horário</button><button class="b ouro" data-a="novo-ag">${ic("plus")}Novo agendamento</button></div>
  <div class="agw"><div class="agg" style="grid-template-columns:56px repeat(${profs.length},minmax(200px,1fr))">
    <div class="cab"></div>${profs.map(p => { const ags = Api.agendamentos(S.data, p.id).filter(a => a.status !== "faltou"); return `<div class="cab">${esc(p.nome)}<small>${ags.length} atend. · ${reais(ags.reduce((t, a) => t + a.total, 0))}</small></div>`; }).join("")}
    <div class="horas" style="height:${alt}px">${horas.map(t => `<span class="${t % 60 ? "meia" : ""}" style="top:${(t - ab) * k}px">${hhmm(t)}</span>`).join("")}</div>${cols}${agora}
  </div></div>`;
};
A.agData = d => { S.data = d.d; desenhar(); };
A["agenda-vazio"] = (d, el, e) => {
  if (e.target !== el) return;
  const dia = parseISO(S.data), [ab] = CONFIG.horarios[dia.getDay()] || [540];
  const min = ab + Math.floor(e.offsetY / AG_K / CONFIG.passo) * CONFIG.passo;
  A["novo-ag"]({ p: d.p, h: min });
};
/* o cliente agendou mas não mandou o comprovante do Pix no WhatsApp: o caixa libera o horário na hora (sem esperar o prazo) */
A.semComprovante = d => {
  const a = Api.ag(d.id); if (!a || !a.sinal || a.sinal.status !== "pendente") return aviso("Esse sinal não está mais pendente.");
  if (!["confirmado", "atrasado"].includes(a.status)) return aviso("O cliente já chegou: não dá para cancelar por falta de comprovante.");
  if (!confirm(`Cancelar o horário de ${a.cliente} às ${hhmm(a.inicio)}?\n\nUse quando o cliente não mandou o comprovante do Pix no WhatsApp. O horário volta para o site na hora.`)) return;
  let c;
  if (window.Servidor) c = Api.atualizar(a.id, { status: "cancelado", canceladoPor: "sinal", sinal: { status: "cancelado" } }); // um pedido só: nada fica pela metade
  else { Api.atualizar(a.id, { canceladoPor: "sinal", sinal: { ...a.sinal, status: "cancelado" } }); c = Api.mudarStatus(a.id, "cancelado"); }
  if (c && c.status === "cancelado") { Gestao.avisarEspera(c); fechar(); desenhar(); aviso(`Horário de ${esc(a.cliente)} cancelado (sem comprovante) e liberado no site.`); }
  else { fechar(); desenhar(); }
};
A.contaConfirmar = d => { if (!window.Servidor) return; const e = Servidor.confirmarConta(d.id); if (e) return aviso(esc(e)); fechar(); desenhar(); aviso("Conta confirmada ✔ O cliente já vê o histórico dele no site."); };
A.desbloq = d => { if (confirm("Liberar este horário? Ele volta a aparecer no site.")) { Api.desbloquear(d.id); desenhar(); } };
A.bloquear = () => {
  const fs = [{ k: "prof", l: "Profissional", t: "select", op: () => G().profissionais.filter(p => p.ativo).map(p => [p.id, p.nome]) }, { k: "data", l: "Dia", t: "date", pad: S.data },
    { k: "ini", l: "Início", t: "time", pad: "12:00" }, { k: "fim", l: "Fim", t: "time", pad: "13:00" }, { k: "motivo", l: "Motivo", pad: "Almoço", w: "full" }];
  modal({ titulo: "Bloquear horário", html: campos(fs) + `<p class="dica" style="margin-top:10px">O período some do site na hora.</p>`, botoes: [{ t: "Bloquear", cls: "ouro", a: () => {
    const v = lerCampos(fs), m = s => { const [a, b] = s.split(":").map(Number); return a * 60 + b; };
    if (m(v.fim) <= m(v.ini)) return aviso("O fim precisa ser depois do início.");
    Api.bloquear(v.data, v.prof, m(v.ini), m(v.fim), v.motivo || "Bloqueado"); fechar(); desenhar(); aviso("Horário bloqueado."); } }] });
};

/* seletor de cliente (busca na carteira ou cadastra na hora) */
function seletorCliente(pref = "") {
  return `<label class="full">Cliente<input id="cliBusca" list="cliLista" placeholder="Digite o nome ou WhatsApp" value="${esc(pref)}" autocomplete="off">
    <datalist id="cliLista">${G().clientes.map(c => `<option value="${esc(c.nome)} · ${esc(c.fone)}">`).join("")}</datalist>
    <small class="dica">Cliente novo? Digite o nome e preencha o WhatsApp ao lado: o cadastro é criado sozinho.</small></label>
    <label>WhatsApp (cliente novo)<input id="cliFone" type="tel" placeholder="(92) 9 0000-0000"></label>`;
}
function lerCliente() {
  const v = ($("#cliBusca").value || "").trim(); if (!v) return null;
  const achado = G().clientes.find(c => `${c.nome} · ${c.fone}` === v);
  if (achado) return achado;
  const fone = ($("#cliFone").value || "").trim();
  if (fone.replace(/\D/g, "").length < 10) { aviso("Cliente novo: informe o WhatsApp com DDD."); return false; }
  const c = Gestao.upsertCliente({ nome: v.split(" · ")[0], fone, origem: "Balcão" }); Gestao.salvar(); return c;
}
function seletorServicos(sel = []) {
  return `<div class="chips-sel" id="servSel">${Object.values(SERV_POR_ID).filter(s => s.ativo !== false).map(s => `<button type="button" class="${sel.includes(s.id) ? "on" : ""}" data-sv="${s.id}">${esc(s.nome)}<small>${reais(s.preco)}</small></button>`).join("")}</div>`;
}
document.addEventListener("click", e => { const b = e.target.closest("[data-sv]"); if (b) { b.classList.toggle("on"); if (typeof A._aoServ === "function") A._aoServ(); } });
const servEscolhidos = () => [...document.querySelectorAll("#servSel .on")].map(b => b.dataset.sv);

A["novo-ag"] = (d = {}) => {
  const fs = [{ k: "prof", l: "Profissional", t: "select", op: () => G().profissionais.filter(p => p.ativo).map(p => [p.id, p.nome]), pad: d.p },
    { k: "data", l: "Dia", t: "date", pad: S.data }, { k: "hora", l: "Horário", t: "time", pad: d.h != null ? hhmm(d.h) : "" }, { k: "obs", l: "Observação", ph: "Opcional" }];
  modal({ titulo: "Novo agendamento (telefone / recepção)", larga: true, html: `<div class="form">${seletorCliente()}${fs.map(f => campo(f, f.pad)).join("")}<label class="full">Serviços</label></div>${seletorServicos()}`,
    botoes: [{ t: "Agendar", cls: "ouro", a: () => {
      const c = lerCliente(); if (c === false) return; if (!c) return aviso("Escolha ou cadastre o cliente.");
      const v = lerCampos(fs), sv = servEscolhidos(); if (!sv.length) return aviso("Escolha ao menos um serviço."); if (!v.hora) return aviso("Informe o horário.");
      const [hh, mm] = v.hora.split(":").map(Number);
      try { Api.criar({ data: v.data, inicio: hh * 60 + mm, barbeiro: v.prof, servicos: sv, cliente: c.nome, fone: c.fone, obs: v.obs, origem: "telefone", clienteId: c.id });
        fechar(); S.data = v.data; desenhar(); aviso("Agendado. O horário saiu do site na hora."); } catch (err) { aviso(err.message); } } }] });
};

/* ================================================================= NOVA VENDA (BALCÃO) */
let VD = { prof: null };
function livreAgora(pid) {
  const ags = Api.agendamentos(hojeISO(), pid).filter(a => !["concluido", "faltou"].includes(a.status)), m = minutosAgora();
  const ocupado = ags.find(a => a.inicio <= m && a.fim > m && a.status !== "confirmado") || ags.find(a => a.inicio <= m + 10 && a.fim > m && ["confirmado", "aguardando"].includes(a.status));
  return ocupado ? { livre: false, ate: ocupado.fim, quem: ocupado.cliente } : { livre: true, prox: ags.find(a => a.inicio > m) };
}
TELAS.venda = () => {
  const profs = G().profissionais.filter(p => p.ativo);
  if (!VD.prof) VD.prof = (profs.find(p => livreAgora(p.id).livre) || profs[0]).id;
  return `<div class="aviso">${ic("info")}<span>Cliente chegou sem agendar? Lance aqui. O sistema reserva o horário do profissional na hora: <b>o mesmo horário some do site</b>, então ninguém agenda por cima.</span></div>
  <div class="g2"><div class="pn cartao">
    <h3>${ic("user")} Cliente</h3><div class="form">${seletorCliente()}</div>
    <h3 style="margin-top:16px">${ic("contact")} Profissional</h3>
    <div class="profs">${profs.map(p => { const l = livreAgora(p.id); return `<button class="prof ${VD.prof === p.id ? "on" : ""}" data-a="vdProf" data-id="${p.id}">${fotoProf(p)}<span><b>${esc(p.nome)}</b>
      <small class="${l.livre ? "pos" : "neg"}">${l.livre ? "● Livre agora" + (l.prox ? ` até ${hhmm(l.prox.inicio)}` : "") : `● Ocupado até ${hhmm(l.ate)}`}</small></span></button>`; }).join("")}</div>
    <h3 style="margin-top:16px">${ic("scissors")} Serviços</h3>${seletorServicos()}
  </div>
  <div class="pn cartao"><h3>${ic("receipt")} Resumo</h3><div id="vdResumo"></div>
    <div style="display:grid;gap:8px;margin-top:14px">
      <button class="b ouro" data-a="vdIniciar" style="justify-content:center;padding:11px">${ic("play")}Iniciar atendimento agora</button>
      <button class="b" data-a="vdFila" style="justify-content:center">${ic("sofa")}Colocar na fila do profissional (próximo horário livre)</button>
      <button class="b" data-a="vdProduto" style="justify-content:center">${ic("shopping-bag")}Só vender produto (sem serviço)</button>
    </div></div></div>`;
};
A._aoServ = () => { const r = $("#vdResumo"); if (!r) return; const sv = servEscolhidos(), dur = sv.reduce((t, id) => t + SERV_POR_ID[id].dur, 0);
  r.innerHTML = sv.length ? `<table class="t"><tbody>${sv.map(id => `<tr><td>${esc(SERV_POR_ID[id].nome)}</td><td class="n">${reais(SERV_POR_ID[id].preco)}</td></tr>`).join("")}</tbody><tfoot><tr><td>Total · ≈ ${dur} min</td><td class="n ouro">${reais(sv.reduce((t, id) => t + SERV_POR_ID[id].preco, 0))}</td></tr></tfoot></table>` : `<p class="dica">Escolha os serviços.</p>`; };
A.vdProf = d => { VD.prof = d.id; document.querySelectorAll(".prof").forEach(b => b.classList.toggle("on", b.dataset.id === d.id)); };
function criarBalcao(modo) {
  const c = lerCliente(); if (c === false) return; if (!c) return aviso("Escolha ou cadastre o cliente.");
  const sv = servEscolhidos(); if (!sv.length) return aviso("Escolha ao menos um serviço.");
  const dur = sv.reduce((t, id) => t + SERV_POR_ID[id].dur, 0), hoje = hojeISO();
  let ini = Math.floor(minutosAgora() / 5) * 5;
  if (modo === "fila" || Api.ocupado(hoje, VD.prof, ini, ini + dur)) {
    const l = []; for (let t = ini; t < 24 * 60; t += 5) if (!Api.ocupado(hoje, VD.prof, t, t + dur)) { l.push(t); break; }
    if (!l.length) return aviso("Sem horário livre hoje para esse profissional.");
    if (modo !== "fila" && !confirm(`${nomeProf(VD.prof)} está ocupado agora. Colocar na fila para as ${hhmm(l[0])}?`)) return;
    ini = l[0]; modo = "fila";
  }
  try {
    const ag = Api.criar({ data: hoje, inicio: ini, barbeiro: VD.prof, servicos: sv, cliente: c.nome, fone: c.fone, origem: "balcao", status: modo === "fila" ? "aguardando" : "atendimento", clienteId: c.id });
    if (modo !== "fila") Api.atualizar(ag.id, { iniciou: minutosAgora() });
    aviso(modo === "fila" ? `Na fila: ${esc(c.nome)} às ${hhmm(ini)} com ${esc(nomeProf(VD.prof))}.` : `Atendimento iniciado: ${esc(c.nome)} com ${esc(nomeProf(VD.prof))}. Horário bloqueado no site.`);
    VD.prof = null; location.hash = "#/fila";
  } catch (e) { aviso(e.message); }
}
A.vdIniciar = () => criarBalcao("agora");
A.vdFila = () => criarBalcao("fila");
A.vdProduto = () => { const c = lerCliente(); if (c === false) return; abrirComanda(Gestao.novaComanda({ clienteId: c ? c.id : null, clienteNome: c ? c.nome : "Cliente avulso", profissional: VD.prof })); };

/* ================================================================= COMANDA (checkout) */
let CK = null;
A.finalizar = d => {
  const a = Api.ag(d.id); if (!a) return;
  if (a.status === "atendimento") Api.mudarStatus(a.id, "pagamento");
  const aberta = G().comandas.find(c => c.agId === a.id && c.status === "aberta");
  abrirComanda(aberta || Gestao.novaComanda({ ag: a }));
};
function abrirComanda(c) { CK = JSON.parse(JSON.stringify(c));
  // sinal já pago pelo Pix entra como o primeiro pagamento da comanda
  const ag = CK.agId ? Api.ag(CK.agId) : null, sn = ag && ag.sinal && ag.sinal.status === "pago" ? ag.sinal : null;
  if (!CK.pagamentos.length) CK.pagamentos = sn ? [{ forma: "pix", valor: Math.min(sn.valor, totalComanda(CK)), auto: false, sinal: true }, { forma: "pix", valor: Math.max(0, r2(totalComanda(CK) - sn.valor)), auto: false }] : [{ forma: "pix", valor: 0, auto: true }];
  desenharComanda(); }
function subtotal() { return r2(CK.itens.reduce((t, x) => t + x.preco * x.qtd, 0)); }
function desenharComanda() {
  const g = G(), cli = CK.clienteId ? Gestao.cliente(CK.clienteId) : null, st = cli ? Gestao.stats()[cli.id] : null;
  const sub = subtotal(), tot = r2(sub - (CK.desconto || 0));
  if (CK.pagamentos.length === 1 && CK.pagamentos[0].auto !== false) CK.pagamentos[0].valor = tot;
  const pago = r2(CK.pagamentos.reduce((t, p) => t + (+p.valor || 0), 0)), falta = r2(tot - pago);
  const pacs = cli ? Gestao.pacotesDoCliente(cli.id) : [];
  const meta = g.config.fidelidade.meta, vis = st ? st.fidVisitas : 0;
  const benef = cli ? Gestao.beneficios(cli).find(b => b.id === "cadastro") : null;
  const cliHtml = cli ? `<div class="cli-box"><span class="av">${iniciais(cli.nome)}</span><div style="flex:1"><b>${esc(cli.nome)}</b> <span class="tag ${st.segmento === "VIP" ? "ouro" : ""}">${st.segmento}</span> ${cli.conta ? `<span class="tag verde">conta no site</span>` : ""}
      <div class="dica">${esc(cli.fone)} · ${st.visitas} visitas · gasto ${reais(st.gasto)}</div>
      ${benef && !CK.cupom ? `<button class="b p verde" data-a="ckBenef" style="margin-top:6px">${ic("gift")}Aplicar ${esc(benef.titulo)}</button>` : ""}
      ${!cli.conta && g.config.conta && g.config.conta.fidSoCadastrados ? `<div class="dica" style="margin-top:4px">Sem conta no site: convide para criar e ganhar ${g.config.conta.descontoCadastro}% e o cartão fidelidade.</div>` : ""}
      ${Gestao.temFidelidade(cli) ? `<div class="fid" title="Cartão fidelidade: a cada ${meta} visitas, ${esc(g.config.fidelidade.premio)}">${Array.from({ length: meta }, (_, i) => `<i class="${i < vis % meta ? "on" : ""}"></i>`).join("")}</div>${vis % meta === meta - 1 ? `<div class="tag verde" style="margin-top:4px">Esta visita completa o cartão: ${esc(g.config.fidelidade.premio)}</div>` : ""}` : ""}
    </div></div>` : `<div class="cli-box"><span class="av">?</span><div>${esc(CK.clienteNome)}<div class="dica">Venda sem cliente identificado</div></div></div>`;
  const usaPac = pacs.length ? CK.itens.map((x, i) => x.tipo === "s" ? pacs.filter(pv => g.pacotes.find(pk => pk.id === pv.pacote).servicos.split(",").includes(x.id)).map(pv => `<button class="b p verde" data-a="ckPac" data-i="${i}" data-pv="${pv.id}">Usar ${esc(g.pacotes.find(pk => pk.id === pv.pacote).nome)} em ${esc(x.nome)} (saldo ${pv.saldo > 900 ? "∞" : pv.saldo})</button>`).join("") : "").join("") : "";
  modal({ titulo: `Comanda · ${esc(CK.clienteNome)}`, larga: true, html: `<div class="cmd"><div>
      ${cliHtml}
      <div class="itens">${CK.itens.map((x, i) => `<div class="it"><span>${esc(x.nome)}${x.tipo === "p" ? ' <span class="tag">produto</span>' : x.tipo === "pac" ? ' <span class="tag verde">pacote</span>' : x.tipo === "venda-pac" ? ' <span class="tag ouro">venda de pacote</span>' : ""}</span>
        <input type="number" min="1" value="${x.qtd}" data-ch="ckQtd" data-i="${i}"><span class="n" style="text-align:right">${reais(x.preco * x.qtd)}</span><button class="b p" data-a="ckTira" data-i="${i}">${ic("x")}</button></div>`).join("") || `<p class="dica" style="padding:10px 0">Nenhum item.</p>`}</div>
      ${usaPac ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${usaPac}</div>` : ""}
      <div class="form" style="margin-top:12px">
        <label>Adicionar serviço<select data-ch="ckAddS"><option value="">—</option>${Object.values(SERV_POR_ID).filter(s => s.ativo !== false).map(s => `<option value="${s.id}">${esc(s.nome)} · ${reais(s.preco)}</option>`).join("")}</select></label>
        <label>Adicionar produto<select data-ch="ckAddP"><option value="">—</option>${g.produtos.filter(p => p.ativo).map(p => `<option value="${p.id}" ${p.estoque <= 0 ? "disabled" : ""}>${esc(p.nome)} · ${reais(p.preco)} (${p.estoque} em estoque)</option>`).join("")}</select></label>
        <label>Vender pacote (Clube Nobre)<select data-ch="ckAddK"><option value="">—</option>${g.pacotes.filter(p => p.ativo).map(p => `<option value="${p.id}">${esc(p.nome)} · ${reais(p.preco)}</option>`).join("")}</select></label>
        <label>Profissional<select data-ch="ckProf">${g.profissionais.map(p => `<option value="${p.id}" ${CK.profissional === p.id ? "selected" : ""}>${esc(p.nome)}</option>`).join("")}</select></label>
      </div></div>
    <div class="tot">
      <div class="l"><span>Subtotal</span><span>${reais(sub)}</span></div>
      <div class="form" style="grid-template-columns:1fr 110px;margin:8px 0"><label>Cupom<input id="ckCupom" value="${esc(CK.cupom || "")}" placeholder="Ex.: NIVER20"></label><label>&nbsp;<button class="b" data-a="ckCupom">Aplicar</button></label></div>
      <div class="l"><span>Desconto${CK.cupom ? ` (${esc(CK.cupom)})` : ""}</span><span><input type="number" step="0.01" min="0" value="${CK.desconto || 0}" data-ch="ckDesc" style="width:90px;text-align:right"></span></div>
      <div class="l g"><span>Total</span><span>${reais(tot)}</span></div>
      <div class="pgs"><div class="dica" style="margin-top:10px">Pagamento</div>${CK.pagamentos.map((p, i) => `<div class="pg"><select data-ch="ckForma" data-i="${i}">${g.config.formas.map(f => `<option value="${f.id}" ${p.forma === f.id ? "selected" : ""}>${f.nome}${f.taxa ? ` (taxa ${String(f.taxa).replace(".", ",")}%)` : ""}</option>`).join("")}</select>
        <input type="number" step="0.01" value="${p.valor}" data-ch="ckValor" data-i="${i}">${i ? `<button class="b p" data-a="ckTiraPg" data-i="${i}">${ic("x")}</button>` : "<span></span>"}</div>`).join("")}
        <button class="b p" data-a="ckDividir" style="margin-top:8px">${ic("split")}Dividir pagamento</button></div>
      <div class="l" style="margin-top:10px"><span>${falta > 0.009 ? "Falta" : falta < -0.009 ? "Troco" : "Conferido"}</span><span class="${Math.abs(falta) > 0.009 ? "neg" : "pos"}">${reais(Math.abs(falta))}</span></div>
      ${CK.pagamentos.some(p => p.forma !== "dinheiro" && p.forma !== "pix") ? `<p class="dica" style="margin-top:6px">Cartão: o valor líquido entra em Contas a receber na data em que a maquininha paga.</p>` : ""}
    </div></div>`,
    botoes: [{ t: "Salvar e deixar aberta", a: () => { Gestao.salvarAberta(CK); fechar(); desenhar(); aviso("Comanda salva em aberto."); } },
      { t: `${ic("check")} Fechar comanda · ${reais(tot)}`, cls: "ouro", a: fecharCK }] });
}
function fecharCK() {
  const tot = r2(subtotal() - (CK.desconto || 0));
  if (!CK.itens.length) return aviso("A comanda está vazia.");
  // sinal maior que o total (ex.: desconto ou serviço trocado): o sinal cobre tudo e a sobra fica marcada para devolver
  const agS = CK.agId ? Api.ag(CK.agId) : null, snS = agS && agS.sinal && agS.sinal.status === "pago" ? agS.sinal : null, sobra = snS ? r2(snS.valor - tot) : 0;
  if (sobra > 0.009) CK.pagamentos = [{ forma: "pix", valor: tot, auto: false, sinal: true }];
  const pago = r2(CK.pagamentos.reduce((t, p) => t + (+p.valor || 0), 0));
  // uso de pacote não pode passar do saldo (somando todos os itens do mesmo pacote) nem da validade
  const uso = {}; CK.itens.filter(x => x.tipo === "pac").forEach(x => uso[x.ref] = (uso[x.ref] || 0) + x.qtd);
  const semSaldo = Object.entries(uso).find(([ref, q]) => { const pv = G().pacotesVendidos.find(y => y.id === ref); return !pv || q > pv.saldo || pv.venc < CK.data; });
  if (semSaldo) return aviso("O uso do pacote passa do saldo ou da validade. Cobre o restante como serviço avulso.");
  if (pago < tot - 0.009) return aviso(`Faltam ${reais(tot - pago)} no pagamento.`);
  if (pago > tot + 0.009) { const din = CK.pagamentos.find(p => p.forma === "dinheiro"); if (!din) return aviso("Pagamento maior que o total. Ajuste os valores."); din.valor = r2(din.valor - (pago - tot)); }
  CK.pagamentos = CK.pagamentos.filter(p => +p.valor > 0).map(p => ({ forma: p.forma, valor: +p.valor }));
  const c = Gestao.fecharComanda(CK), cli = c.clienteId ? Gestao.cliente(c.clienteId) : null, troco = r2(pago - tot);
  if (sobra > 0.009) Api.atualizar(agS.id, { sinal: { ...snS, status: "usado", sobra } });
  const env = G().envios.filter(e => e.auto === "avaliacao" && e.ref === c.id).pop();
  modal({ titulo: "Comanda fechada ✔", html: `<p>${esc(c.clienteNome)} · <b class="ouro">${reais(c.total)}</b> · ${c.pagamentos.map(p => formaCfg(G(), p.forma).nome).join(" + ")}${troco > 0 ? ` · troco ${reais(troco)}` : ""}</p>
    ${sobra > 0.009 ? `<div class="aviso" style="margin-top:10px">${ic("hand-coins")}<span>O sinal (${reais(snS.valor)}) passou do total. <b>Devolva ${reais(sobra)} ao cliente</b> pelo Pix.</span></div>` : ""}
    <p class="dica" style="margin-top:6px">Lançado no caixa, baixado do estoque e somado na comissão de ${esc(nomeProf(c.profissional))}. O horário foi finalizado na agenda.</p>
    ${cli && env ? `<div class="aviso" style="margin-top:14px">${ic("star")}<span>Pedido de avaliação pronto para ${esc(cli.nome.split(" ")[0])}. <div class="wa-bolha">${esc(env.msg)}</div></span></div>` : ""}`,
    botoes: [{ t: "Ver recibo", a: () => verComanda(c.id) }, ...(cli && env ? [{ t: "Enviar no WhatsApp", cls: "wa", a: () => { open(waLink(cli.fone, env.msg), "_blank"); env.status = "enviado"; Gestao.salvar(); fechar(); desenhar(); } }] : []), { t: "Concluir", cls: "ouro", a: () => { fechar(); desenhar(); } }] });
  CK = null;
}
A.ckQtd = (d, el) => { CK.itens[+d.i].qtd = Math.max(1, +el.value || 1); desenharComanda(); };
A.ckTira = d => { CK.itens.splice(+d.i, 1); desenharComanda(); };
A.ckAddS = (d, el) => { const s = SERV_POR_ID[el.value]; if (s) CK.itens.push({ tipo: "s", id: s.id, nome: s.nome, qtd: 1, preco: s.preco, custo: 0 }); desenharComanda(); };
A.ckAddP = (d, el) => { const p = G().produtos.find(x => x.id === el.value); if (p) CK.itens.push({ tipo: "p", id: p.id, nome: p.nome, qtd: 1, preco: p.preco, custo: p.custo }); desenharComanda(); };
A.ckAddK = (d, el) => { const p = G().pacotes.find(x => x.id === el.value); if (p) CK.itens.push({ tipo: "venda-pac", id: p.id, nome: p.nome, qtd: 1, preco: p.preco, custo: 0 }); desenharComanda(); };
A.ckProf = (d, el) => { CK.profissional = el.value; };
A.ckPac = d => { const g = G(), x = CK.itens[+d.i], pv = g.pacotesVendidos.find(y => y.id === d.pv), pk = pv && g.pacotes.find(k => k.id === pv.pacote);
  x.tipo = "pac"; x.preco = 0; x.ref = d.pv; x.nome += " (pacote)"; x.valorRef = pk && pk.qtd ? r2(pk.preco / pk.qtd) : 0; desenharComanda(); };
A.ckCupom = () => { const p = Gestao.cupom($("#ckCupom").value); if (!p) return aviso("Cupom inválido ou vencido.");
  CK.cupom = p.cupom; CK.benefCadastro = false; CK.desconto = Gestao.descontoDe(p, subtotal()); desenharComanda(); aviso(`Cupom ${p.cupom}: ${p.tipo === "%" ? p.valor + "%" : reais(p.valor)} de desconto.`); };
A.ckBenef = () => { const b = Gestao.beneficios(Gestao.cliente(CK.clienteId)).find(x => x.id === "cadastro"); if (!b) return;
  CK.cupom = "BOAS-VINDAS"; CK.benefCadastro = true; CK.desconto = r2(subtotal() * b.pct / 100); desenharComanda(); aviso(`Desconto de boas-vindas: ${b.pct}%.`); };
A.ckDesc = (d, el) => { CK.desconto = Math.min(subtotal(), Math.max(0, +el.value || 0)); desenharComanda(); };
A.ckForma = (d, el) => { CK.pagamentos[+d.i].forma = el.value; desenharComanda(); };
A.ckValor = (d, el) => { CK.pagamentos.forEach(p => p.auto = false); CK.pagamentos[+d.i].valor = +el.value || 0; desenharComanda(); };
A.ckDividir = () => { const tot = r2(subtotal() - (CK.desconto || 0)), pago = CK.pagamentos.reduce((t, p) => t + (+p.valor || 0), 0); CK.pagamentos.forEach(p => p.auto = false);
  CK.pagamentos.push({ forma: "dinheiro", valor: Math.max(0, r2(tot - pago)), auto: false }); desenharComanda(); };
A.ckTiraPg = d => { CK.pagamentos.splice(+d.i, 1); desenharComanda(); };

function verComanda(id) {
  const c = G().comandas.find(x => x.id === id); if (!c) return;
  const l = (a, b) => a.padEnd(28, " ").slice(0, 28) + String(b).padStart(12, " ");
  const txt = [CONFIG.nome.toUpperCase(), CONFIG.endereco, "", `Comanda ${c.id.slice(-6)}  ${dBR(c.data)} ${hhmm(c.hora || 0)}`, `Cliente: ${c.clienteNome}`, `Profissional: ${nomeProf(c.profissional)}`, "-".repeat(40),
    ...c.itens.map(x => l(`${x.qtd}x ${x.nome}`, reais(x.preco * x.qtd))), "-".repeat(40), c.desconto ? l(`Desconto ${c.cupom || ""}`, "-" + reais(c.desconto)) : null, l("TOTAL", reais(c.total)),
    ...c.pagamentos.map(p => l("  " + formaCfg(G(), p.forma).nome, reais(p.valor))), "", "Obrigado pela preferência!", "Documento sem valor fiscal"].filter(x => x !== null).join("\n");
  modal({ titulo: `Comanda ${c.id.slice(-6)}`, html: `<div class="recibo">${esc(txt)}</div>`, botoes: [{ t: "Imprimir", a: () => print() }, { t: "Fechar", cls: "ouro", a: fechar }] });
}
A["ver-comanda"] = d => { const c = G().comandas.find(x => x.id === d.id); if (c && c.status === "aberta") abrirComanda(c); else verComanda(d.id); };
A["ver-comanda-ag"] = d => { const c = G().comandas.find(x => x.agId === d.id); if (c) verComanda(c.id); else aviso("Esta comanda é de exemplo e não tem recibo."); };

/* ================================================================= COMANDAS */
TELAS.comandas = () => {
  const aba = S.aba.comandas || "abertas", g = G(), hoje = hojeISO();
  const de = S.filtro.cDe || somaDias(hoje, -6), ate = S.filtro.cAte || hoje;
  const lista = aba === "abertas" ? g.comandas.filter(c => c.status === "aberta") : g.comandas.filter(c => c.status === "fechada" && c.data >= de && c.data <= ate).sort((a, b) => b.data.localeCompare(a.data) || (b.hora || 0) - (a.hora || 0));
  const tot = lista.reduce((t, c) => t + (c.total ?? totalComanda(c)), 0);
  const porForma = {}; lista.forEach(c => (c.pagamentos || []).forEach(p => porForma[p.forma] = (porForma[p.forma] || 0) + p.valor));
  return `<div class="ferr"><div class="abas"><button class="${aba === "abertas" ? "on" : ""}" data-a="aba" data-t="comandas" data-v="abertas">Em aberto (${g.comandas.filter(c => c.status === "aberta").length})</button><button class="${aba === "fechadas" ? "on" : ""}" data-a="aba" data-t="comandas" data-v="fechadas">Fechadas</button></div>
    ${aba === "fechadas" ? `<span class="dica">de</span><input type="date" value="${de}" data-ch="filtroData" data-k="cDe"><span class="dica">até</span><input type="date" value="${ate}" data-ch="filtroData" data-k="cAte">` : ""}
    <span class="sp"></span><a class="b ouro" href="#/venda">${ic("circle-plus")}Nova venda</a></div>
  ${aba === "fechadas" ? `<div class="kpis">${kpi("Total no período", reais(tot), `${lista.length} comandas`)}${g.config.formas.map(f => kpi(f.nome, reais(porForma[f.id] || 0))).join("")}</div>` : ""}
  <div class="cartao tw"><table class="t"><thead><tr><th>Nº</th><th>Data</th><th>Cliente</th><th>Profissional</th><th>Itens</th><th>Pagamento</th><th>Origem</th><th class="n">Total</th></tr></thead><tbody>
  ${lista.slice(0, 300).map(c => `<tr class="clic" data-a="ver-comanda" data-id="${c.id}"><td class="sub">${c.id.slice(-6)}</td><td>${dC(c.data)} ${hhmm(c.hora || 0)}</td><td>${esc(c.clienteNome)}</td><td>${esc(nomeProf(c.profissional))}</td>
    <td class="sub">${esc(c.itens.map(x => x.nome).join(", "))}</td><td>${(c.pagamentos || []).map(p => `<span class="tag">${formaCfg(g, p.forma).nome}</span>`).join(" ") || `<span class="tag verm">aberta</span>`}</td>
    <td>${c.origem === "site" ? `<span class="tag ouro">site</span>` : `<span class="tag az">balcão</span>`}</td><td class="n">${reais(c.total ?? totalComanda(c))}</td></tr>`).join("") || vazio(aba === "abertas" ? "Nenhuma comanda em aberto." : "Nenhuma comanda no período.")}
  </tbody></table></div>`;
};
A.aba = d => { S.aba[d.t] = d.v; desenhar(); };
A.filtroData = (d, el) => { S.filtro[d.k] = el.value; if (d.k[0] === "h") S.filtro.hPag = 1; desenhar(); };
const POR_PAG = 25;

/* ================================================================= LISTA DE ESPERA */
TELAS.espera = () => {
  const g = G(), livresHoje = Api.livres(hojeISO(), null, 30);
  return `<div class="aviso">${ic("hourglass")}<span>Quem queria um horário que estava cheio fica aqui. Quando alguém cancela ou falta, avise com um toque. Hoje ainda há <b>${livresHoje.length}</b> horários livres${livresHoje.length ? ` (o primeiro às ${hhmm(livresHoje[0].inicio)})` : ""}.</span></div>
  <div class="ferr"><span class="sp"></span><button class="b ouro" data-a="espera-nova">${ic("plus")}Adicionar à lista</button></div>
  <div class="cartao tw"><table class="t"><thead><tr><th>Desde</th><th>Cliente</th><th>WhatsApp</th><th>Quer</th><th>Profissional</th><th>Dia</th><th></th></tr></thead><tbody>
  ${g.espera.map(e => `<tr><td>${dC(e.criado)}</td><td>${esc(e.nome)}</td><td>${esc(e.fone)}</td><td>${esc(e.servico)}</td><td>${esc(e.prof ? nomeProf(e.prof) : "Qualquer")}</td><td>${dC(e.data)} ${esc(e.periodo || "")}</td>
    <td class="n"><a class="b p wa" target="_blank" href="${waLink(e.fone, `Oi, ${e.nome.split(" ")[0]}! Abriu um horário na Meu Nobre${livresHoje.length ? ` hoje às ${hhmm(livresHoje[0].inicio)}` : ""}. Quer que eu reserve para você?`)}">Avisar</a> <button class="b p" data-a="espera-tira" data-id="${e.id}">Remover</button></td></tr>`).join("") || vazio("Ninguém na lista de espera.")}
  </tbody></table></div>`;
};
A["espera-nova"] = () => {
  const fs = [{ k: "nome", l: "Nome" }, { k: "fone", l: "WhatsApp", t: "tel" }, { k: "servico", l: "Serviço desejado", pad: "Corte Degradê" },
    { k: "prof", l: "Profissional", t: "select", op: () => [["", "Qualquer"], ...G().profissionais.map(p => [p.id, p.nome])] }, { k: "data", l: "Dia", t: "date", pad: hojeISO() }, { k: "periodo", l: "Período", t: "select", op: [["Qualquer hora", "Qualquer hora"], ["Manhã", "Manhã"], ["Tarde", "Tarde"], ["Noite", "Noite"]] }];
  modal({ titulo: "Lista de espera", html: campos(fs), botoes: [{ t: "Adicionar", cls: "ouro", a: () => { const v = lerCampos(fs); if (!v.nome || v.fone.replace(/\D/g, "").length < 10) return aviso("Nome e WhatsApp com DDD.");
    G().espera.push({ id: uid("es"), criado: hojeISO(), ...v }); Gestao.salvar(); fechar(); desenhar(); } }] });
};
A["espera-tira"] = d => { const g = G(); g.espera = g.espera.filter(e => e.id !== d.id); Gestao.salvar(); desenhar(); };

/* ================================================================= HISTÓRICO */
TELAS.historico = () => {
  const g = G(), hoje = hojeISO(), de = S.filtro.hDe || somaDias(hoje, -30), ate = S.filtro.hAte || hoje, pf = S.filtro.hProf || "", q = (S.filtro.hQ || "").toLowerCase();
  const fech = g.comandas.filter(c => c.status === "fechada" && c.data >= de && c.data <= ate && (!pf || c.profissional === pf) && (!q || c.clienteNome.toLowerCase().includes(q)))
    .map(c => ({ data: c.data, hora: c.hora || 0, cliente: c.clienteNome, prof: c.profissional, servicos: c.itens.map(x => x.nome).join(", "), valor: c.total, pg: c.pagamentos.map(p => formaCfg(g, p.forma).nome).join(" + "), origem: c.origem, st: "concluido", id: c.id }));
  const perd = Api.todos().filter(a => ["faltou", "cancelado"].includes(a.status) && a.data >= de && a.data <= ate && (!pf || a.barbeiro === pf) && (!q || a.cliente.toLowerCase().includes(q)))
    .map(a => ({ data: a.data, hora: a.inicio, cliente: a.cliente, prof: a.barbeiro, servicos: servNomes(a.servicos), valor: 0, pg: "—", origem: a.origem, st: a.status }));
  const linhas = [...fech, ...perd].sort((a, b) => b.data.localeCompare(a.data) || b.hora - a.hora);
  const pg = Math.min(Math.max(1, S.filtro.hPag || 1), Math.max(1, Math.ceil(linhas.length / POR_PAG)));
  return `<div class="ferr"><span class="dica">de</span><input type="date" value="${de}" data-ch="filtroData" data-k="hDe"><span class="dica">até</span><input type="date" value="${ate}" data-ch="filtroData" data-k="hAte">
    <select data-ch="filtroSel" data-k="hProf"><option value="">Todos os profissionais</option>${g.profissionais.map(p => `<option value="${p.id}" ${pf === p.id ? "selected" : ""}>${esc(p.nome)}</option>`).join("")}</select>
    <input placeholder="Cliente" value="${esc(S.filtro.hQ || "")}" data-ch="filtroSel" data-k="hQ"></div>
  <div class="kpis">${kpi("Atendimentos", fech.length)}${kpi("Faturado", reais(fech.reduce((t, x) => t + x.valor, 0)))}${kpi("Ticket médio", reais(fech.length ? fech.reduce((t, x) => t + x.valor, 0) / fech.length : 0))}${kpi("Faltas e cancelamentos", perd.length, "", perd.length ? "alerta" : "")}</div>
  ${linhas.length > POR_PAG ? paginas(linhas.length, pg, "hPag") : ""}
  <div class="cartao tw"><table class="t"><thead><tr><th>Data</th><th>Cliente</th><th>Profissional</th><th>Serviços / itens</th><th>Pagamento</th><th>Origem</th><th>Status</th><th class="n">Valor</th></tr></thead><tbody>
  ${linhas.slice((pg - 1) * POR_PAG, pg * POR_PAG).map(x => `<tr ${x.id ? `class="clic" data-a="ver-comanda" data-id="${x.id}"` : ""}><td>${dC(x.data)} ${hhmm(x.hora)}</td><td>${esc(x.cliente)}</td><td>${esc(nomeProf(x.prof))}</td><td class="sub">${esc(x.servicos)}</td><td>${esc(x.pg)}</td>
    <td>${x.origem === "site" ? `<span class="tag ouro">site</span>` : x.origem === "balcao" ? `<span class="tag az">balcão</span>` : `<span class="tag">${esc(x.origem === "exemplo" ? "agenda" : x.origem)}</span>`}</td><td>${stChip(x.st)}</td><td class="n">${x.valor ? reais(x.valor) : "—"}</td></tr>`).join("") || vazio("Nada no período.")}
  </tbody></table></div>${paginas(linhas.length, pg, "hPag")}`;
};
A.filtroSel = (d, el) => { S.filtro[d.k] = el.value; if (d.k[0] === "h") S.filtro.hPag = 1; desenhar(); };
/* paginação: barra com primeira, anterior, números, próxima e última */
function paginas(total, pg, chave) {
  const n = Math.ceil(total / POR_PAG);
  if (n <= 1) return total ? `<p class="dica pags-info">${total} registro(s)</p>` : "";
  const ini = Math.max(1, Math.min(pg - 2, n - 4)), nums = [];
  for (let i = ini; i <= Math.min(n, ini + 4); i++) nums.push(i);
  const bt = (p, t, extra = "") => `<button class="b p ${p === pg && !extra ? "on" : ""}" data-a="pag" data-k="${chave}" data-p="${p}" ${extra}>${t}</button>`;
  return `<div class="pags"><span class="dica">${(pg - 1) * POR_PAG + 1}–${Math.min(pg * POR_PAG, total)} de ${total}</span><span class="sp"></span>
    ${bt(1, ic("chevrons-left"), pg === 1 ? "disabled" : "data-x")}${bt(Math.max(1, pg - 1), ic("chevron-left"), pg === 1 ? "disabled" : "data-x")}
    ${nums.map(i => bt(i, i)).join("")}
    ${bt(Math.min(n, pg + 1), ic("chevron-right"), pg === n ? "disabled" : "data-x")}${bt(n, ic("chevrons-right"), pg === n ? "disabled" : "data-x")}</div>`;
}
A.pag = d => { S.filtro[d.k] = +d.p; desenhar(); scrollTo({ top: 0, behavior: "smooth" }); };

/* ================================================================= LIVRO CAIXA */
TELAS.caixa = () => {
  const g = G(), hoje = hojeISO(), cx = g.caixa.aberto && g.caixa.aberto.data === hoje ? g.caixa.aberto : null;
  const saldoCx = Gestao.saldos().find(c => c.id === "caixa").saldo;
  const fechadas = g.comandas.filter(c => c.status === "fechada" && c.data === hoje), porForma = {};
  fechadas.forEach(c => c.pagamentos.forEach(p => porForma[p.forma] = (porForma[p.forma] || 0) + p.valor));
  const de = S.filtro.lDe || somaDias(hoje, -6), ate = S.filtro.lAte || hoje, conta = S.filtro.lConta || "";
  const lanc = g.lancamentos.filter(l => l.data >= de && l.data <= ate && (!conta || l.conta === conta)).sort((a, b) => a.data.localeCompare(b.data));
  const saldoIni = (conta ? [g.contas.find(c => c.id === conta)] : g.contas).reduce((t, c) => t + c.saldoInicial, 0) + g.lancamentos.filter(l => l.data < de && (!conta || l.conta === conta)).reduce((t, l) => t + (l.tipo === "E" ? l.valor : -l.valor), 0);
  let s = saldoIni;
  const linhas = lanc.map(l => { s += l.tipo === "E" ? l.valor : -l.valor; return `<tr><td>${dC(l.data)}</td><td>${esc(l.desc)}</td><td><span class="tag">${esc(l.categoria)}</span></td><td>${esc((g.contas.find(c => c.id === l.conta) || {}).nome || l.conta)}</td>
    <td class="n pos">${l.tipo === "E" ? reais(l.valor) : ""}</td><td class="n neg">${l.tipo === "S" ? reais(l.valor) : ""}</td><td class="n">${reais(s)}</td></tr>`; });
  const tE = lanc.filter(l => l.tipo === "E").reduce((t, l) => t + l.valor, 0), tS = lanc.filter(l => l.tipo === "S").reduce((t, l) => t + l.valor, 0);
  return `<div class="g2"><div class="pn cartao"><h3>${ic("wallet")} Caixa de hoje ${cx ? `<span class="tag verde">aberto às ${hhmm(cx.hora)} · troco ${reais(cx.troco)}</span>` : `<span class="tag verm">fechado</span>`}</h3>
      <div class="kpis" style="margin-bottom:8px">${g.config.formas.map(f => kpi(f.nome, reais(porForma[f.id] || 0))).join("")}${kpi("Na gaveta agora", reais(saldoCx), "dinheiro esperado")}</div>
      <div class="ferr" style="margin:0">${cx ? `<button class="b" data-a="cxMov" data-t="E">${ic("plus")}Suprimento</button><button class="b" data-a="cxMov" data-t="S">${ic("minus")}Sangria / despesa</button><span class="sp"></span><button class="b ouro" data-a="cxFechar">${ic("lock")}Fechar caixa</button>`
        : `<span class="sp"></span><button class="b ouro" data-a="cxAbrir">${ic("lock-open")}Abrir caixa</button>`}</div></div>
    <div class="pn cartao"><h3>${ic("history")} Fechamentos anteriores</h3><table class="t"><tbody>${g.caixa.sessoes.slice(-6).reverse().map(x => `<tr><td>${dC(x.data)}</td><td class="n">${reais(x.esperado)}</td><td class="n ${Math.abs(x.dif) > 0.009 ? "neg" : "pos"}">${x.dif ? (x.dif > 0 ? "+" : "") + reais(x.dif) : "ok"}</td></tr>`).join("") || `<tr><td class="dica">Os fechamentos aparecem aqui.</td></tr>`}</tbody></table></div></div>
  <div class="pn cartao"><h3>${ic("book-open")} Livro caixa <span class="d">todas as entradas e saídas, com saldo</span></h3>
    <div class="ferr"><span class="dica">de</span><input type="date" value="${de}" data-ch="filtroData" data-k="lDe"><span class="dica">até</span><input type="date" value="${ate}" data-ch="filtroData" data-k="lAte">
      <select data-ch="filtroSel" data-k="lConta"><option value="">Todas as contas</option>${g.contas.map(c => `<option value="${c.id}" ${conta === c.id ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}</select><span class="sp"></span>
      <button class="b" data-a="novoLanc">${ic("plus")}Lançamento manual</button></div>
    <div class="tw" style="max-height:520px"><table class="t"><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Conta</th><th class="n">Entrada</th><th class="n">Saída</th><th class="n">Saldo</th></tr></thead>
      <tbody><tr><td></td><td class="sub">Saldo anterior</td><td></td><td></td><td></td><td></td><td class="n">${reais(saldoIni)}</td></tr>${linhas.join("")}</tbody>
      <tfoot><tr><td></td><td>Totais do período</td><td></td><td></td><td class="n pos">${reais(tE)}</td><td class="n neg">${reais(tS)}</td><td class="n">${reais(s)}</td></tr></tfoot></table></div></div>`;
};
A.cxAbrir = () => { const fs = [{ k: "troco", l: "Troco na gaveta (conferido)", t: "money", pad: 150 }];
  modal({ titulo: "Abrir caixa", html: campos(fs), botoes: [{ t: "Abrir", cls: "ouro", a: () => { G().caixa.aberto = { data: hojeISO(), hora: minutosAgora(), troco: lerCampos(fs).troco, usuario: S.user.nome }; Gestao.salvar(); fechar(); desenhar(); } }] }); };
A.cxMov = d => { const fs = [{ k: "valor", l: "Valor", t: "money" }, { k: "desc", l: "Descrição", pad: d.t === "E" ? "Suprimento de troco" : "Sangria para o cofre" },
    { k: "categoria", l: "Categoria", t: "select", op: (d.t === "E" ? ["Suprimento", "Outros"] : ["Sangria", "Transferência", "Material de limpeza", "Café e copa", "Outros"]).map(x => [x, x]) }];
  modal({ titulo: d.t === "E" ? "Suprimento (entrada de dinheiro)" : "Sangria / despesa paga com dinheiro da gaveta", html: campos(fs), botoes: [{ t: "Lançar", cls: "ouro", a: () => { const v = lerCampos(fs); if (!v.valor) return aviso("Informe o valor.");
    Gestao.lancar({ tipo: d.t, desc: v.desc, valor: v.valor, conta: "caixa", categoria: v.categoria });
    if (v.categoria === "Transferência") Gestao.lancar({ tipo: "E", desc: v.desc, valor: v.valor, conta: "banco", categoria: "Transferência" });
    fechar(); desenhar(); } }] }); };
A.cxFechar = () => {
  const esperado = Gestao.saldos().find(c => c.id === "caixa").saldo, fs = [{ k: "contado", l: "Dinheiro contado na gaveta", t: "money", pad: esperado }];
  modal({ titulo: "Fechar caixa", html: `<p>Esperado na gaveta: <b class="ouro">${reais(esperado)}</b></p><div style="margin-top:12px">${campos(fs)}</div><p class="dica" style="margin-top:8px">Se houver diferença, ela é lançada como ajuste e fica registrada no fechamento.</p>`,
    botoes: [{ t: "Fechar caixa", cls: "ouro", a: () => { const g = G(), dif = r2(lerCampos(fs).contado - esperado);
      if (Math.abs(dif) > 0.009) Gestao.lancar({ tipo: dif > 0 ? "E" : "S", desc: "Diferença no fechamento do caixa", valor: Math.abs(dif), conta: "caixa", categoria: "Ajuste de caixa" });
      g.caixa.sessoes.push({ data: hojeISO(), esperado, dif, usuario: S.user.nome, ...g.caixa.aberto }); g.caixa.aberto = null; Gestao.salvar(); fechar(); desenhar(); aviso(dif ? `Caixa fechado com diferença de ${reais(dif)}.` : "Caixa fechado e conferido ✔"); } }] });
};
A.novoLanc = () => { const g = G(), fs = [{ k: "tipo", l: "Tipo", t: "select", op: [["E", "Entrada"], ["S", "Saída"]] }, { k: "data", l: "Data", t: "date", pad: hojeISO() }, { k: "desc", l: "Descrição", w: "full" },
    { k: "valor", l: "Valor", t: "money" }, { k: "conta", l: "Conta", t: "select", op: () => g.contas.map(c => [c.id, c.nome]) }, { k: "categoria", l: "Categoria", pad: "Outros" }];
  modal({ titulo: "Lançamento manual", html: campos(fs), botoes: [{ t: "Lançar", cls: "ouro", a: () => { const v = lerCampos(fs); if (!v.valor || !v.desc) return aviso("Descrição e valor."); Gestao.lancar(v); fechar(); desenhar(); } }] }); };

/* ================================================================= CONTAS A PAGAR / RECEBER */
function stConta(venc, pago) { const h = hojeISO(); return pago ? `<span class="tag verde">pago ${dC(pago)}</span>` : venc < h ? `<span class="tag verm">vencida</span>` : venc === h ? `<span class="tag ouro">vence hoje</span>` : `<span class="tag">em aberto</span>`; }
TELAS.pagar = () => {
  const g = G(), hoje = hojeISO(), aba = S.aba.pagar || "abertas", mes = S.filtro.pMes || hoje.slice(0, 7);
  const lista = g.pagar.filter(p => aba === "abertas" ? !p.pago : aba === "pagas" ? p.pago && mesISO(p.pago) === mes : mesISO(p.venc) === mes).sort((a, b) => a.venc.localeCompare(b.venc));
  const venc = g.pagar.filter(p => !p.pago && p.venc < hoje), sete = g.pagar.filter(p => !p.pago && p.venc >= hoje && p.venc <= somaDias(hoje, 7)), pagoMes = g.pagar.filter(p => p.pago && mesISO(p.pago) === hoje.slice(0, 7));
  const soma = l => reais(l.reduce((t, p) => t + p.valor, 0));
  return `<div class="kpis">${kpi("Vencidas", soma(venc), `${venc.length} conta(s)`, venc.length ? "ruim" : "")}${kpi("Próximos 7 dias", soma(sete), `${sete.length} conta(s)`, sete.length ? "alerta" : "")}${kpi("Em aberto (total)", soma(g.pagar.filter(p => !p.pago)))}${kpi("Pago este mês", soma(pagoMes))}</div>
  <div class="ferr"><div class="abas">${[["abertas", "Em aberto"], ["pagas", "Pagas"], ["todas", "Todas do mês"]].map(([k, t]) => `<button class="${aba === k ? "on" : ""}" data-a="aba" data-t="pagar" data-v="${k}">${t}</button>`).join("")}</div>
    ${aba !== "abertas" ? `<input type="month" value="${mes}" data-ch="filtroSel" data-k="pMes">` : ""}<span class="sp"></span><button class="b ouro" data-a="contaNova" data-t="pagar">${ic("plus")}Nova conta a pagar</button></div>
  <div class="cartao tw"><table class="t"><thead><tr><th>Vencimento</th><th>Descrição</th><th>Fornecedor</th><th>Categoria</th><th>Situação</th><th class="n">Valor</th><th></th></tr></thead><tbody>
  ${lista.map(p => `<tr><td>${dBR(p.venc)}</td><td>${esc(p.desc)}${p.recorrente ? ' <span class="tag">mensal</span>' : ""}</td><td class="sub">${esc((g.fornecedores.find(f => f.id === p.fornecedor) || {}).nome || "—")}</td><td><span class="tag">${esc(p.categoria)}</span></td>
    <td>${stConta(p.venc, p.pago)}</td><td class="n">${reais(p.valor)}</td><td class="n">${p.pago ? "" : `<button class="b p verde" data-a="pagarConta" data-id="${p.id}">Pagar</button> `}<button class="b p" data-a="contaEdit" data-t="pagar" data-id="${p.id}">${ic("pencil")}</button></td></tr>`).join("") || vazio("Nenhuma conta aqui.")}
  </tbody><tfoot><tr><td colspan="5">Total</td><td class="n">${soma(lista)}</td><td></td></tr></tfoot></table></div>`;
};
TELAS.receber = () => {
  const g = G(), hoje = hojeISO(), aba = S.aba.receber || "abertas";
  const lista = g.receber.filter(r => aba === "abertas" ? !r.recebido : r.recebido && r.recebido >= somaDias(hoje, -30)).sort((a, b) => a.venc.localeCompare(b.venc));
  const ab = g.receber.filter(r => !r.recebido), s = l => reais(l.reduce((t, r) => t + r.valor, 0));
  const taxasMes = g.comandas.filter(c => c.status === "fechada" && mesISO(c.data) === hoje.slice(0, 7)).reduce((t, c) => t + (c.taxas || 0), 0);
  return `<div class="kpis">${kpi("A receber em 7 dias", s(ab.filter(r => r.venc <= somaDias(hoje, 7))))}${kpi("A receber em 30 dias", s(ab.filter(r => r.venc <= somaDias(hoje, 30))))}${kpi("Total a receber", s(ab), `${ab.length} lançamentos`)}${kpi("Taxas de cartão no mês", reais(taxasMes), "já descontadas do líquido", "alerta")}</div>
  <div class="ferr"><div class="abas"><button class="${aba === "abertas" ? "on" : ""}" data-a="aba" data-t="receber" data-v="abertas">A receber</button><button class="${aba === "recebidas" ? "on" : ""}" data-a="aba" data-t="receber" data-v="recebidas">Recebidas (30 dias)</button></div>
    <span class="dica">Vendas no cartão entram aqui sozinhas, com a taxa e o prazo da maquininha.</span><span class="sp"></span>${aba === "abertas" ? `<button class="b" data-a="receberLote">${ic("check-check")}Baixar tudo que já venceu</button>` : ""}<button class="b ouro" data-a="contaNova" data-t="receber">${ic("plus")}Nova conta a receber</button></div>
  <div class="cartao tw"><table class="t"><thead><tr><th>Previsão</th><th>Descrição</th><th>Origem</th><th class="n">Bruto</th><th class="n">Taxa</th><th class="n">Líquido</th><th>Situação</th><th></th></tr></thead><tbody>
  ${lista.slice(0, 300).map(r => `<tr><td>${dBR(r.venc)}</td><td>${esc(r.desc)}</td><td><span class="tag ${r.origem === "cartao" ? "az" : ""}">${r.origem === "cartao" ? "cartão" : esc(r.origem || "manual")}</span></td><td class="n sub">${r.bruto ? reais(r.bruto) : ""}</td><td class="n sub">${r.taxa ? reais(r.taxa) : ""}</td>
    <td class="n">${reais(r.valor)}</td><td>${r.recebido ? `<span class="tag verde">recebido ${dC(r.recebido)}</span>` : r.venc < hoje ? `<span class="tag verm">atrasado</span>` : `<span class="tag">a receber</span>`}</td><td class="n">${r.recebido ? "" : `<button class="b p verde" data-a="receberConta" data-id="${r.id}">Receber</button>`}</td></tr>`).join("") || vazio("Nada a receber.")}
  </tbody></table></div>`;
};
A.pagarConta = d => { const g = G(), p = g.pagar.find(x => x.id === d.id), fs = [{ k: "data", l: "Data do pagamento", t: "date", pad: hojeISO() }, { k: "conta", l: "Pago com", t: "select", op: () => g.contas.map(c => [c.id, c.nome]), pad: "banco" }];
  modal({ titulo: `Pagar · ${esc(p.desc)}`, html: `<p>Valor: <b class="ouro">${reais(p.valor)}</b></p><div style="margin-top:12px">${campos(fs)}</div>`, botoes: [{ t: "Confirmar pagamento", cls: "ouro", a: () => { const v = lerCampos(fs); Gestao.pagarConta(p.id, v.conta, v.data); fechar(); desenhar(); aviso("Conta paga e lançada no livro caixa."); } }] }); };
A.receberConta = d => { Gestao.receberConta(d.id); desenhar(); aviso("Recebido e lançado no banco."); };
A.receberLote = () => { const l = G().receber.filter(r => !r.recebido && r.venc <= hojeISO()); l.forEach(r => Gestao.receberConta(r.id)); desenhar(); aviso(`${l.length} recebimento(s) baixado(s).`); };
function camposConta(t) {
  const g = G();
  return t === "pagar" ? [{ k: "desc", l: "Descrição", w: "full" }, { k: "fornecedor", l: "Fornecedor", t: "select", op: () => [["", "—"], ...g.fornecedores.map(f => [f.id, f.nome])] },
    { k: "categoria", l: "Categoria", lista: "catLista", pad: "Outros" }, { k: "valor", l: "Valor", t: "money" }, { k: "venc", l: "Vencimento", t: "date", pad: hojeISO() },
    { k: "parcelas", l: "Repetir (meses)", t: "num", pad: 1, dica: "Ex.: 12 para aluguel. Gera uma conta por mês." }, { k: "recorrente", l: "Despesa fixa mensal", t: "check" }]
    : [{ k: "desc", l: "Descrição", w: "full" }, { k: "origem", l: "Origem", t: "select", op: [["fiado", "Fiado / pendura"], ["pacote", "Pacote parcelado"], ["manual", "Outro"]] }, { k: "valor", l: "Valor", t: "money" }, { k: "venc", l: "Previsão", t: "date", pad: hojeISO() }];
}
A.contaNova = d => { const fs = camposConta(d.t), cats = [...new Set(G().pagar.map(p => p.categoria))];
  modal({ titulo: d.t === "pagar" ? "Nova conta a pagar" : "Nova conta a receber", html: campos(fs) + `<datalist id="catLista">${cats.map(c => `<option value="${esc(c)}">`).join("")}</datalist>`, botoes: [{ t: "Salvar", cls: "ouro", a: () => {
    const v = lerCampos(fs); if (!v.desc || !v.valor) return aviso("Descrição e valor.");
    if (d.t === "pagar") { const n = Math.max(1, Math.min(36, v.parcelas || 1)); for (let i = 0; i < n; i++) { const dt = parseISO(v.venc); dt.setMonth(dt.getMonth() + i);
      G().pagar.push({ id: uid("cp"), desc: n > 1 ? `${v.desc} (${i + 1}/${n})` : v.desc, fornecedor: v.fornecedor, categoria: v.categoria || "Outros", valor: v.valor, venc: dataISO(dt), pago: null, conta: "banco", recorrente: v.recorrente }); } }
    else G().receber.push({ id: uid("cr"), desc: v.desc, valor: v.valor, venc: v.venc, recebido: null, conta: "banco", origem: v.origem });
    Gestao.salvar(); fechar(); desenhar(); } }] }); };
A.contaEdit = d => { const g = G(), p = g.pagar.find(x => x.id === d.id), fs = camposConta("pagar").filter(f => f.k !== "parcelas");
  modal({ titulo: "Editar conta", html: campos(fs, p), botoes: [{ t: "Excluir", cls: "verm", a: () => { if (!confirm("Excluir esta conta?")) return; g.pagar = g.pagar.filter(x => x !== p); g.lancamentos = g.lancamentos.filter(l => l.ref !== p.id); Gestao.salvar(); fechar(); desenhar(); } },
    { t: "Salvar", cls: "ouro", a: () => { Object.assign(p, lerCampos(fs)); Gestao.salvar(); fechar(); desenhar(); } }] }); };

/* ================================================================= BANCOS */
TELAS.bancos = () => {
  const g = G(), saldos = Gestao.saldos();
  return `<div class="kpis">${saldos.map(c => kpi(c.nome, reais(c.saldo), c.id === "caixa" ? "dinheiro em espécie" : "conta e Pix")).join("")}${kpi("Total disponível", reais(saldos.reduce((t, c) => t + c.saldo, 0)), "", "bom")}${kpi("Cartão a receber", reais(g.receber.filter(r => !r.recebido).reduce((t, r) => t + r.valor, 0)), "ainda vai cair na conta")}</div>
  <div class="ferr"><span class="sp"></span><button class="b" data-a="transferir">${ic("arrow-left-right")}Transferir entre contas</button><button class="b ouro" data-a="contaBanco">${ic("plus")}Nova conta</button></div>
  <div class="g2i">${saldos.map(c => { const ult = g.lancamentos.filter(l => l.conta === c.id).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 12);
    return `<div class="pn cartao"><h3>${ic(c.id === "caixa" ? "wallet" : "landmark")} ${esc(c.nome)} <span class="d">saldo ${reais(c.saldo)}</span></h3><table class="t"><tbody>${ult.map(l => `<tr><td>${dC(l.data)}</td><td>${esc(l.desc)}</td><td class="n ${l.tipo === "E" ? "pos" : "neg"}">${l.tipo === "E" ? "+" : "−"} ${reais(l.valor)}</td></tr>`).join("") || vazio("Sem movimento.", 3)}</tbody></table></div>`; }).join("")}</div>
  <div class="aviso az">${ic("info")}<span>No sistema real dá para importar o extrato do banco (arquivo OFX) e conciliar automaticamente com as comandas e as contas pagas.</span></div>`;
};
A.transferir = () => { const g = G(), fs = [{ k: "de", l: "De", t: "select", op: () => g.contas.map(c => [c.id, c.nome]) }, { k: "para", l: "Para", t: "select", op: () => g.contas.map(c => [c.id, c.nome]), pad: "banco" }, { k: "valor", l: "Valor", t: "money" }, { k: "desc", l: "Descrição", pad: "Depósito do caixa no banco" }];
  modal({ titulo: "Transferir entre contas", html: campos(fs), botoes: [{ t: "Transferir", cls: "ouro", a: () => { const v = lerCampos(fs); if (v.de === v.para || !v.valor) return aviso("Escolha contas diferentes e o valor.");
    Gestao.lancar({ tipo: "S", desc: v.desc, valor: v.valor, conta: v.de, categoria: "Transferência" }); Gestao.lancar({ tipo: "E", desc: v.desc, valor: v.valor, conta: v.para, categoria: "Transferência" }); fechar(); desenhar(); } }] }); };
A.contaBanco = () => { const fs = [{ k: "nome", l: "Nome da conta", ph: "Ex.: Banco PJ" }, { k: "saldoInicial", l: "Saldo de hoje", t: "money" }];
  modal({ titulo: "Nova conta", html: campos(fs), botoes: [{ t: "Criar", cls: "ouro", a: () => { const v = lerCampos(fs); if (!v.nome) return; G().contas.push({ id: uid("ct"), ...v }); Gestao.salvar(); fechar(); desenhar(); } }] }); };

/* ================================================================= COMISSÕES */
TELAS.comissoes = () => {
  const g = G(), mes = S.filtro.coMes || hojeISO().slice(0, 7), lista = comissoesPorProf(g, mes + "-01", mes + "-31");
  const pagoDe = id => g.pagar.filter(p => p.ref === `com:${id}:${mes}`);
  const soma = k => lista.reduce((t, x) => t + x[k], 0);
  return `<div class="ferr"><input type="month" value="${mes}" data-ch="filtroSel" data-k="coMes"><span class="dica">Serviço: % do barbeiro sobre o valor cobrado (desconto rateado). Uso do Clube Nobre: conta o valor de uma sessão do pacote. Venda: % sobre produtos e pacotes que ele vendeu. Percentuais em Cadastros → Profissionais.</span>
    <span class="sp"></span><a class="b" href="#/desempenho">${ic("chart-bar-big")}Ver gráficos e relatório</a></div>
  <div class="cartao tw"><table class="t"><thead><tr><th>Profissional</th><th class="n">Atend.</th><th class="n">Serviços</th><th class="n">Usos do clube</th><th class="n">% serviço</th><th class="n">Comissão serviços</th><th class="n">Vendas (produtos + pacotes)</th><th class="n">% venda</th><th class="n">Comissão vendas</th><th class="n">Total</th><th>Situação</th><th></th></tr></thead><tbody>
  ${lista.map(x => { const pg = pagoDe(x.id); return `<tr><td><b>${esc(x.nome)}</b></td><td class="n">${x.atend}</td><td class="n">${reais(x.servicos)}</td><td class="n">${x.usosPacote}</td><td class="n">${x.pct}%</td><td class="n">${reais(x.comServ)}</td>
    <td class="n sub">${reais(x.prod + x.pacotes)}</td><td class="n">${x.pctVenda}%</td><td class="n">${reais(x.comVenda)}</td><td class="n ouro"><b>${reais(x.comissao)}</b></td>
    <td>${pg.length ? (pg.every(p => p.pago) ? `<span class="tag verde">paga</span>` : `<span class="tag ouro">lançada em contas a pagar</span>`) : `<span class="tag">a lançar</span>`}</td>
    <td class="n">${x.comissao > 0 && !pg.length ? `<button class="b p" data-a="lancarCom" data-id="${x.id}" data-m="${mes}" data-v="${x.comissao}">Lançar a pagar</button>` : ""}</td></tr>`; }).join("")}
  </tbody><tfoot><tr><td>Total</td><td class="n">${soma("atend")}</td><td class="n">${reais(soma("servicos"))}</td><td class="n">${soma("usosPacote")}</td><td></td><td class="n">${reais(soma("comServ"))}</td><td class="n">${reais(soma("prod") + soma("pacotes"))}</td><td></td><td class="n">${reais(soma("comVenda"))}</td><td class="n ouro">${reais(soma("comissao"))}</td><td></td><td></td></tr></tfoot></table></div>`;
};

/* ================================================================= DESEMPENHO DA EQUIPE (visão gerencial) */
// filtros de período usados aqui e no app do barbeiro
function periodoRapido(k) { const h = hojeISO(), d = new Date();
  return { hoje: [h, h], ontem: [somaDias(h, -1), somaDias(h, -1)], sete: [somaDias(h, -6), h], mes: [h.slice(0, 8) + "01", h],
    passado: (() => { const a = new Date(d.getFullYear(), d.getMonth() - 1, 1), b = new Date(d.getFullYear(), d.getMonth(), 0); return [dataISO(a), dataISO(b)]; })() }[k] || [h, h]; }
const minDe = s => { if (!s) return null; const [a, b] = s.split(":").map(Number); return a * 60 + b; };
// barras agrupadas: uma barra por barbeiro em cada grupo (ex.: comissão por corte e por barbeiro)
function barrasGrupo(grupos, series) {
  const max = Math.max(1, ...grupos.flatMap(g => series.map(s => g.v[s.id] || 0)));
  return `<div class="leg">${series.map((s, i) => `<span><i class="c${i}"></i>${esc(s.nome)}</span>`).join("")}</div>
  <div class="bgrp">${grupos.map(g => `<div class="gr"><div class="bs">${series.map((s, i) => `<i class="c${i}" style="height:${Math.max(1, (g.v[s.id] || 0) / max * 100)}%" title="${esc(s.nome)} · ${esc(g.n)}: ${reais(g.v[s.id] || 0)}"></i>`).join("")}</div><span title="${esc(g.n)}">${esc(g.n)}</span></div>`).join("")}</div>`;
}
TELAS.desempenho = () => {
  const g = G(), F = S.filtro, h = hojeISO(), de = F.dDe || periodoRapido("mes")[0], ate = F.dAte || h, prof = F.dProf || "";
  const r = Gestao.relatorio({ de, ate, prof, hIni: minDe(F.dHi), hFim: minDe(F.dHf), cliente: F.dCli });
  const profs = g.profissionais.filter(p => p.ativo || r.porProf.some(x => x.id === p.id));
  // comissão por corte e por barbeiro (mesmos filtros, sem o de profissional, para comparar)
  const rTodos = prof ? Gestao.relatorio({ de, ate, hIni: minDe(F.dHi), hFim: minDe(F.dHf), cliente: F.dCli }) : r;
  const porCorte = {}; rTodos.linhas.forEach(l => l.det.filter(x => x.tipo === "s" || x.tipo === "pac").forEach(x => { const n = x.nome.replace(/ \(pacote\)$/, "");
    (porCorte[n] = porCorte[n] || { n, v: {}, t: 0 }).v[l.prof] = (porCorte[n].v[l.prof] || 0) + x.com; porCorte[n].t += x.com; }));
  const grupos = Object.values(porCorte).sort((a, b) => b.t - a.t).slice(0, 8);
  const rapido = [["hoje", "Hoje"], ["ontem", "Ontem"], ["sete", "7 dias"], ["mes", "Este mês"], ["passado", "Mês passado"]];
  return `<div class="ferr">${rapido.map(([k, t]) => { const [a, b] = periodoRapido(k); return `<button class="b ${de === a && ate === b ? "ouro" : ""}" data-a="dRapido" data-k="${k}">${t}</button>`; }).join("")}
    <span class="dica">de</span><input type="date" value="${de}" data-ch="filtroData" data-k="dDe"><span class="dica">até</span><input type="date" value="${ate}" data-ch="filtroData" data-k="dAte">
    <span class="dica">horário</span><input type="time" value="${F.dHi || ""}" step="1800" data-ch="filtroSel" data-k="dHi"><span class="dica">às</span><input type="time" value="${F.dHf || ""}" step="1800" data-ch="filtroSel" data-k="dHf">
    <input placeholder="Cliente" value="${esc(F.dCli || "")}" data-ch="filtroSel" data-k="dCli" style="width:150px">
    ${F.dHi || F.dHf || F.dCli ? `<button class="b p" data-a="dLimpa">${ic("x")}Limpar</button>` : ""}</div>
  ${cartoesEquipe(profs, rTodos, prof)}
  ${rankingEquipe(profs, rTodos, de, ate)}
  <div class="kpis">${kpi("Atendimentos", r.qtd, `${dC(de)} a ${dC(ate)}`)}${kpi("Faturado", reais(r.valor), `ticket ${reais(r.qtd ? r.valor / r.qtd : 0)}`)}${kpi("Comissão de serviços", reais(r.comServ))}${kpi("Comissão de vendas", reais(r.comVenda))}${kpi("Comissão total", reais(r.com), r.valor ? `${Math.round(r.com / r.valor * 100)}% do faturado` : "", "bom")}</div>
  <div class="g2i">
    <div class="pn cartao"><h3>${ic("users")} Comissão por barbeiro <span class="d">serviços + vendas</span></h3>${hbar(rTodos.porProf.map(x => ({ n: nomeProf(x.id), v: r2(x.com), f: `${reais(x.com)} · ${x.qtd} atend.` })).sort((a, b) => b.v - a.v))}
      <h3 style="margin-top:16px">${ic("chart-column")} Comissão por dia ${prof ? `<span class="d">${esc(nomeProf(prof))}</span>` : ""}</h3>${barras(r.porDia.map(d => ({ v: r2(d.com), t: dBR(d.data) })), (d, i, n) => r.porDia.length <= 10 || i % Math.ceil(r.porDia.length / 10) === 0 ? r.porDia[i].data.slice(8) : "")}</div>
    <div class="pn cartao"><h3>${ic("scissors")} Comissão por corte e por barbeiro</h3>${grupos.length ? barrasGrupo(grupos.map(x => ({ n: x.n, v: x.v })), profs.map(p => ({ id: p.id, nome: p.nome }))) : `<p class="dica">Sem atendimentos no período.</p>`}</div>
  </div>
  <div class="pn cartao" style="margin-bottom:14px"><h3>${ic("table")} Por corte / serviço ${prof ? `<span class="d">${esc(nomeProf(prof))}</span>` : ""}</h3><table class="t"><thead><tr><th>Serviço</th><th class="n">Qtd.</th><th class="n">Valor</th><th class="n">Comissão</th><th class="n">Comissão média</th></tr></thead><tbody>
    ${r.porServ.map(s => `<tr><td>${esc(s.nome)}</td><td class="n">${s.qtd}</td><td class="n">${reais(s.valor)}</td><td class="n ouro">${reais(s.com)}</td><td class="n sub">${reais(s.qtd ? s.com / s.qtd : 0)}</td></tr>`).join("") || vazio("Nada no período.", 5)}</tbody></table></div>
  <div class="pn cartao"><h3>${ic("list")} Atendimentos <span class="d">${r.qtd} no filtro</span></h3><div class="tw" style="max-height:480px"><table class="t"><thead><tr><th>Data</th><th>Hora</th><th>Cliente</th><th>Barbeiro</th><th>Itens</th><th class="n">Valor</th><th class="n">Comissão</th></tr></thead><tbody>
    ${r.linhas.slice(0, 400).map(l => `<tr class="clic" data-a="ver-comanda" data-id="${l.id}"><td>${dC(l.data)}</td><td>${hhmm(l.hora)}</td><td>${esc(l.cliente)}</td><td>${esc(nomeProf(l.prof))}</td><td class="sub">${esc(l.itens)}${l.pacote ? ' <span class="tag verde">clube</span>' : ""}</td><td class="n">${reais(l.valor)}</td><td class="n ouro">${reais(l.com)}</td></tr>`).join("") || vazio("Nada no período.", 7)}
    </tbody></table></div></div>`;
};
/* ranking da equipe no período (mesmos filtros de data/horário/cliente, todos os barbeiros) */
const RK_CRIT = [["valor", "Faturamento"], ["qtd", "Atendimentos"], ["ticket", "Ticket médio"], ["nota", "Avaliação"]];
function rankingEquipe(profs, r, de, ate) {
  const crit = RK_CRIT.some(([k]) => k === S.filtro.rkC) ? S.filtro.rkC : "valor";
  const avs = G().avaliacoes.filter(a => a.data >= de && a.data <= ate);
  const lin = profs.map(p => { const x = r.porProf.find(y => y.id === p.id) || { qtd: 0, valor: 0, com: 0 }, av = avs.filter(a => a.profissional === p.id);
    return { p, qtd: x.qtd, valor: r2(x.valor), com: r2(x.com), ticket: x.qtd ? r2(x.valor / x.qtd) : 0, nota: av.length ? av.reduce((t, a) => t + a.nota, 0) / av.length : 0, navs: av.length }; });
  lin.sort((a, b) => b[crit] - a[crit] || b.valor - a.valor);
  const fmt = (l, k) => k === "valor" || k === "ticket" ? reais(l[k]) : k === "qtd" ? `${l.qtd} atend.` : l.navs ? `${l.nota.toFixed(1).replace(".", ",")} ★` : "sem nota";
  const max = Math.max(1e-9, ...lin.map(l => l[crit])), med = ["🥇", "🥈", "🥉"];
  const pod = lin.slice(0, 3), ordem = pod.length === 3 ? [pod[1], pod[0], pod[2]] : pod;   // pódio: 2º, 1º, 3º
  return `<div class="pn cartao rk"><h3>${ic("trophy")} Ranking da equipe <span class="d">${dC(de)} a ${dC(ate)}</span>
      <span class="abas rk-abas">${RK_CRIT.map(([k, t]) => `<button class="${crit === k ? "on" : ""}" data-a="rkCrit" data-v="${k}">${t}</button>`).join("")}</span></h3>
    <div class="rk-podio">${ordem.map(l => { const pos = lin.indexOf(l); return `<div class="rk-deg p${pos + 1}">${fotoProf(l.p, "av rk-av")}<span class="rk-med">${med[pos]}</span>
      <b>${esc(l.p.nome.split(" ")[0])}</b><em>${fmt(l, crit)}</em><div class="rk-base">${pos + 1}º</div></div>`; }).join("")}</div>
    <table class="t rk-t"><thead><tr><th>#</th><th>Barbeiro</th><th class="n">Faturamento</th><th class="n">Atend.</th><th class="n">Ticket</th><th class="n">Avaliação</th><th class="n">Comissão</th><th style="width:22%"></th></tr></thead><tbody>
    ${lin.map((l, i) => `<tr><td><b>${i < 3 ? med[i] : i + 1 + "º"}</b></td><td><span style="display:flex;gap:8px;align-items:center">${fotoProf(l.p, "av mini")}<b>${esc(l.p.nome)}</b></span></td>
      <td class="n">${reais(l.valor)}</td><td class="n">${l.qtd}</td><td class="n">${reais(l.ticket)}</td><td class="n">${l.navs ? l.nota.toFixed(1).replace(".", ",") + " ★" : "—"}</td><td class="n ouro">${reais(l.com)}</td>
      <td><div class="rk-barra"><i style="width:${Math.max(0, l[crit] / max * 100)}%"></i></div></td></tr>`).join("")}</tbody></table></div>`;
}
A.rkCrit = d => { S.filtro.rkC = d.v; desenhar(); };
function cartoesEquipe(profs, r, sel) {
  return `<div class="barbcards">${[{ id: "", nome: "Equipe toda" }, ...profs].map(p => { const x = p.id ? r.porProf.find(y => y.id === p.id) || { qtd: 0, valor: 0, com: 0 } : null;
    return `<button class="bcard ${sel === p.id ? "on" : ""}" data-a="dProf" data-id="${p.id}">${p.id ? fotoProf(p) : `<span class="av">${ic("users")}</span>`}<span class="bi"><b>${esc(p.nome)}</b>
      ${x ? `<span class="bn"><span><em>${x.qtd}</em>atend.</span><span><em>${reais(x.valor)}</em>faturado</span><span><em>${reais(x.com)}</em>comissão</span></span>` : `<small>Clique num barbeiro para ver só ele</small>`}</span></button>`; }).join("")}</div>`;
}
A.dProf = d => { S.filtro.dProf = d.id; desenhar(); };
A.dRapido = d => { const [a, b] = periodoRapido(d.k); S.filtro.dDe = a; S.filtro.dAte = b; desenhar(); };
A.dLimpa = () => { S.filtro.dHi = S.filtro.dHf = S.filtro.dCli = ""; desenhar(); };
A.lancarCom = d => { const g = G(), [y, m] = d.m.split("-").map(Number);
  g.pagar.push({ id: uid("cp"), desc: `Comissão ${nomeProf(d.id)} · ${MESES[m - 1]}`, fornecedor: "", categoria: "Comissões", valor: +d.v, venc: dataISO(new Date(y, m, 5)), pago: null, conta: "banco", ref: `com:${d.id}:${d.m}` });
  Gestao.salvar(); desenhar(); aviso("Comissão lançada em Contas a pagar (vence dia 5)."); };

/* ================================================================= RESULTADO (DRE simples) */
TELAS.resultado = () => {
  const g = G(), mes = S.filtro.rMes || mesAnterior(), r = Gestao.resultado(mes);
  const dias = []; const [y, m] = mes.split("-").map(Number), nd = new Date(y, m, 0).getDate();
  for (let i = 1; i <= nd; i++) { const iso = `${mes}-${pad(i)}`; dias.push({ iso, t: dBR(iso), v: g.comandas.filter(c => c.status === "fechada" && c.data === iso).reduce((t, c) => t + c.total, 0) }); }
  const cs = g.comandas.filter(c => c.status === "fechada" && mesISO(c.data) === mes), formas = {};
  cs.forEach(c => c.pagamentos.forEach(p => formas[p.forma] = (formas[p.forma] || 0) + p.valor));
  const linha = (t, v, cls = "", sub = "") => `<tr class="${cls}"><td>${t}${sub ? ` <span class="dica">${sub}</span>` : ""}</td><td class="n ${v < 0 ? "neg" : ""}">${reais(v)}</td><td class="n sub">${r.bruta ? Math.round(v / r.bruta * 100) + "%" : ""}</td></tr>`;
  return `<div class="ferr"><input type="month" value="${mes}" data-ch="filtroSel" data-k="rMes"><span class="dica">${mesNome(mes)} · regime de competência simplificado</span></div>
  <div class="kpis">${kpi("Faturamento bruto", reais(r.bruta), `${r.atend} atendimentos`)}${kpi("Ticket médio", reais(r.ticket))}${kpi("Lucro do mês", reais(r.lucro), "antes da retirada do dono", r.lucro >= 0 ? "bom" : "ruim")}${kpi("Sobra após retirada", reais(r.sobra), `retirada ${reais(r.retirada)}`, r.sobra >= 0 ? "" : "ruim")}</div>
  <div class="g2"><div class="pn cartao"><h3>${ic("file-spreadsheet")} Demonstrativo do mês</h3><table class="t"><tbody>
    ${linha("Serviços", r.serv)}${linha("Produtos", r.prod)}${r.pac ? linha("Pacotes e planos", r.pac) : ""}
    ${linha("(−) Descontos e cupons", -r.desc)}${linha("(−) Taxas de cartão", -r.taxas)}
    ${linha("= Receita líquida", r.liquida, "ouro")}
    ${linha("(−) Custo dos produtos vendidos", -r.cmv)}${linha("(−) Comissões", -r.com)}
    ${Object.entries(r.desp).map(([k, v]) => linha("(−) " + k, -v)).join("")}
    ${linha("= Lucro do mês", r.lucro, "ouro")}${r.compras ? `<tr><td colspan="3" class="dica">Compras de mercadoria no mês: ${reais(r.compras)} (não entram no lucro; entra o custo do que foi vendido)</td></tr>` : ""}${linha("(−) Retirada do dono", -r.retirada)}${linha("= Sobra no caixa", r.sobra, "ouro")}
  </tbody></table></div>
  <div class="pn cartao"><h3>${ic("credit-card")} Como os clientes pagaram</h3>${hbar(g.config.formas.map(f => ({ n: f.nome, v: formas[f.id] || 0 })))}
    <h3 style="margin-top:18px">${ic("chart-column")} Faturamento por dia</h3>${barras(dias, (d, i) => (i + 1) % 5 === 1 ? String(i + 1) : "")}</div></div>`;
};

/* ================================================================= LUCRO (relatório fácil, pedido do dono 09/12)
   Faturamento total − comissões − despesas − reposição de produtos = lucro da barbearia. */
function periodoLucro() {
  const F = S.filtro, hoje = hojeISO(), k = F.lucP || "mes", d = parseISO(hoje);
  if (k === "hoje") return { k, de: hoje, ate: hoje, t: "Hoje" };
  if (k === "semana") { const ini = somaDias(hoje, -((d.getDay() + 6) % 7)); return { k, de: ini, ate: hoje, t: "Esta semana (desde segunda)" }; }
  if (k === "passado") { const m = mesAnterior(); return { k, de: m + "-01", ate: m + "-31", t: mesNome(m) }; }
  if (k === "datas") { const de = F.lucDe || hoje.slice(0, 8) + "01", ate = F.lucAte || hoje; return { k, de: de <= ate ? de : ate, ate: de <= ate ? ate : de, t: `${dBR(de <= ate ? de : ate)} a ${dBR(de <= ate ? ate : de)}` }; }
  return { k: "mes", de: hoje.slice(0, 8) + "01", ate: hoje, t: mesNome(hoje.slice(0, 7)) + " (até hoje)" };
}
TELAS.lucro = () => {
  const p = periodoLucro(), r = Gestao.resultadoPeriodo(p.de, p.ate);
  const fat = r2(r.bruta - r.desc), despesas = r2(r.totDesp + r.taxas), pct = v => fat > 0 ? Math.round(v / fat * 100) : 0;
  const caixa = (rot, v, sub, cls = "") => `<div class="luc-box ${cls}"><small>${rot}</small><b>${reais(v)}</b><span>${sub}</span></div>`;
  const ativos = r.porProf.filter(x => x.atend || x.comissao);
  const despLin = [...Object.entries(r.desp), ["Taxas da maquininha", r.taxas]].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const base = Math.max(fat, r.com + despesas + r.cmv); // com prejuízo, os custos passam do faturamento: a barra usa o total deles
  const parte = (v, cor, t) => v > 0 && base > 0 ? `<i style="width:${Math.max(0, v / base * 100)}%;background:${cor}" title="${t}: ${reais(v)}"></i>` : "";
  return `<div class="ferr"><div class="abas">${[["hoje", "Hoje"], ["semana", "Esta semana"], ["mes", "Este mês"], ["passado", "Mês passado"], ["datas", "Escolher datas"]].map(([k, t]) => `<button class="${p.k === k ? "on" : ""}" data-a="lucP" data-v="${k}">${t}</button>`).join("")}</div>
    ${p.k === "datas" ? `<input type="date" value="${esc(p.de)}" data-ch="filtroSel" data-k="lucDe"><span class="dica">até</span><input type="date" value="${esc(p.ate)}" data-ch="filtroSel" data-k="lucAte">` : ""}
    <span class="dica">${esc(p.t)} · ${r.atend} atendimentos fechados</span></div>
  <div class="luc-conta cartao">
    ${caixa("Faturamento total", fat, "tudo o que os clientes pagaram", "fat")}<em>−</em>
    ${caixa("Comissões", r.com, `${pct(r.com)}% · salário dos barbeiros`)}<em>−</em>
    ${caixa("Despesas", despesas, `${pct(despesas)}% · contas e maquininha`)}<em>−</em>
    ${caixa("Reposição de produtos", r.cmv, `${pct(r.cmv)}% · capital para reinvestir`)}<em>=</em>
    ${caixa("Lucro da barbearia", r.lucro, fat > 0 ? `${pct(r.lucro)}% do faturamento` : "sem vendas no período", r.lucro >= 0 ? "lucro bom" : "lucro ruim")}
  </div>
  ${fat > 0 ? `<div class="pn cartao"><h3>${ic("coins")} De cada ${reais(100)} que entram</h3>
    <div class="luc-barra">${parte(r.com, "#c9a227", "Comissões")}${parte(despesas, "#b0573f", "Despesas")}${parte(r.cmv, "#5f7fa8", "Reposição de produtos")}${parte(Math.max(0, r.lucro), "#4caf7d", "Lucro")}</div>
    <div class="luc-leg"><span><i style="background:#c9a227"></i>Comissões ${reais(pct(r.com))}</span><span><i style="background:#b0573f"></i>Despesas ${reais(pct(despesas))}</span><span><i style="background:#5f7fa8"></i>Produtos ${reais(pct(r.cmv))}</span><span><i style="background:#4caf7d"></i>Lucro ${reais(Math.max(0, pct(r.lucro)))}</span></div></div>` : ""}
  <div class="g3">
    <div class="pn cartao"><h3>${ic("users")} Comissões por barbeiro <a class="d" href="#/comissoes">detalhes</a></h3>
      <table class="t"><thead><tr><th>Barbeiro</th><th class="n">Atend.</th><th class="n">Comissão</th></tr></thead><tbody>
      ${ativos.map(x => `<tr><td><b>${esc(x.nome)}</b><div class="dica">${x.pct}% serviços · ${x.pctVenda}% vendas</div></td><td class="n">${x.atend}</td><td class="n">${reais(x.comissao)}</td></tr>`).join("") || vazio("Nenhum atendimento no período.", 3)}
      ${ativos.length ? `<tr class="ouro"><td><b>Total</b></td><td class="n">${r.atend}</td><td class="n"><b>${reais(r.com)}</b></td></tr>` : ""}</tbody></table></div>
    <div class="pn cartao"><h3>${ic("receipt")} Despesas <a class="d" href="#/pagar">contas a pagar</a></h3>
      <table class="t"><tbody>${despLin.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${reais(v)}</td></tr>`).join("") || vazio("Nenhuma despesa no período.", 2)}
      ${despLin.length ? `<tr class="ouro"><td><b>Total</b></td><td class="n"><b>${reais(despesas)}</b></td></tr>` : ""}</tbody></table>
      <p class="dica" style="margin-top:8px">Contas com vencimento no período${r.compras ? `. Compras de mercadoria (${reais(r.compras)}) não entram aqui: o que conta é a reposição do que foi vendido` : ""}.</p></div>
    <div class="pn cartao"><h3>${ic("package")} Produtos vendidos</h3>
      <table class="t"><tbody>
        <tr><td>Vendido</td><td class="n">${reais(r.produtos.vendido)}</td></tr>
        <tr><td>(−) Comissão do barbeiro que vendeu</td><td class="n">${reais(r.produtos.comissao)}</td></tr>
        <tr><td>(−) Capital para repor o estoque <span class="dica">custo do produto</span></td><td class="n">${reais(r.produtos.capital)}</td></tr>
        <tr class="ouro"><td><b>= Fica para a barbearia</b></td><td class="n"><b>${reais(r.produtos.sobra)}</b></td></tr></tbody></table>
      <p class="dica" style="margin-top:8px">Separe o valor do capital para comprar os produtos de novo.</p></div>
  </div>
  ${r.retirada ? `<p class="dica">Retirada do dono lançada no período: ${reais(r.retirada)} (não entra no lucro acima).</p>` : ""}`;
};
A.lucP = d => { S.filtro.lucP = d.v; desenhar(); };

/* ---------------- tempo real: site, app do barbeiro e outras abas ---------------- */
function bip() {
  try { const c = new (window.AudioContext || window.webkitAudioContext)(); [0, .18].forEach((t, i) => { const o = c.createOscillator(), gn = c.createGain();
    o.frequency.value = i ? 1320 : 880; gn.gain.setValueAtTime(.18, c.currentTime + t); gn.gain.exponentialRampToValueAtTime(.001, c.currentTime + t + .25);
    o.connect(gn).connect(c.destination); o.start(c.currentTime + t); o.stop(c.currentTime + t + .26); }); } catch {}
}
Api.ouvir(ev => {
  if (ev.tipo === "gestao") Gestao.recarregar();
  if (!S.user) return;
  if (ev.tipo === "novo" && ev.ag && ev.ag.origem === "site") {
    S.novos.add(ev.ag.id); S.naoLidos++; $("#bol").textContent = S.naoLidos; $("#bol").classList.add("on");
    const txt = `${ev.ag.cliente} · ${dC(ev.ag.data)} às ${hhmm(ev.ag.inicio)} · ${servNomes(ev.ag.servicos)} · ${nomeProf(ev.ag.barbeiro)}`;
    aviso("✂️ Novo agendamento pelo site: " + esc(txt)); if (G().config.somNovo) bip();
    if ("Notification" in window && Notification.permission === "granted") new Notification("Novo agendamento · Meu Nobre", { body: txt, icon: "assets/logo.jpg" });
  }
  if (!$("#mg").classList.contains("on") && document.activeElement.tagName !== "INPUT") desenhar(); else desenharMenu();
});
A.sino = async () => { S.naoLidos = 0; $("#bol").classList.remove("on");
  if (!("Notification" in window)) return aviso("Este navegador não mostra notificações.");
  const p = await Notification.requestPermission(); aviso(p === "granted" ? "Notificações ativadas: cada agendamento do site vai apitar aqui ✔" : "Notificações bloqueadas no navegador."); if (p === "granted") bip(); };

/* ---------------- ficha do cliente (usada em várias telas) ---------------- */
A.ficha = d => {
  $("#buscaRes").classList.remove("on");
  const g = G(), c = Gestao.cliente(d.id); if (!c) return; const st = Gestao.stats()[c.id];
  const cs = g.comandas.filter(x => x.clienteId === c.id && x.status === "fechada").sort((a, b) => b.data.localeCompare(a.data));
  const futuros = Api.todos().filter(a => a.clienteId === c.id && a.data >= hojeISO() && ["confirmado", "aguardando"].includes(a.status));
  const pacs = Gestao.pacotesDoCliente(c.id), avs = g.avaliacoes.filter(a => a.clienteId === c.id);
  const fav = Object.entries(st.servicos).sort((a, b) => b[1] - a[1])[0];
  modal({ titulo: esc(c.nome), larga: true, html: `
    <div class="kpis">${kpi("Segmento", st.segmento)}${kpi("Visitas", st.visitas, st.primeira ? `cliente desde ${dC(st.primeira)}` : "")}${kpi("Gasto total", reais(st.gasto), `ticket ${reais(st.ticket)}`)}${kpi("Última visita", st.ultima ? dC(st.ultima) : "—", st.dias != null ? `há ${st.dias} dias` : "")}${kpi("Preferido", fav ? esc((SERV_POR_ID[fav[0]] || {}).nome || fav[0]) : "—", fav ? fav[1] + "×" : "")}</div>
    <div class="g2i"><div><table class="t"><tbody>
      <tr><td class="sub">WhatsApp</td><td>${esc(c.fone)}</td></tr><tr><td class="sub">Aniversário</td><td>${c.nasc ? dC(c.nasc) : "—"}</td></tr>
      <tr><td class="sub">Como conheceu</td><td>${esc(c.origem || "—")}</td></tr><tr><td class="sub">Aceita mensagens</td><td>${c.optin ? "Sim" : "Não"} · push no app: ${c.push ? "ativo" : "não"}</td></tr>
      <tr><td class="sub">Conta no site</td><td>${c.conta ? `Sim, desde ${dC(c.conta.criado)} · boas-vindas ${c.descCadastroUsado ? `usado em ${dC(c.descCadastroUsado)}` : "disponível"}${c.conta.confirmada === false ? `<br><span class="tag ouro">aguardando confirmação</span> criada como “${esc((c.conta.dados || {}).nome || "")}”. Confira no balcão se é mesmo o dono deste WhatsApp. <button class="btn ouro" data-a="contaConfirmar" data-id="${esc(c.id)}">Confirmar conta</button>` : ""}` : "Não criou conta"}</td></tr>
      <tr><td class="sub">Faltas</td><td>${Gestao.faltas(c) ? `${Gestao.faltas(c)} · ${c.faltas.map(f => dC(f.data)).join(", ")}` : "Nenhuma"}${c.bloqueado ? ` · <span class="tag verm">bloqueado no site desde ${dC(c.bloqueado.data)}</span>` : Gestao.sugerirBloqueio(c) ? ` · <span class="tag ouro">sugerido bloquear</span>` : ""}</td></tr>
      <tr><td class="sub">Fidelidade</td><td>${Gestao.temFidelidade(c) ? `${st.fidelidade}/${g.config.fidelidade.meta} visitas` : "Só com conta no site"}</td></tr>
      <tr><td class="sub">Pacotes</td><td>${pacs.map(p => `${esc(g.pacotes.find(k => k.id === p.pacote).nome)} (saldo ${p.saldo > 900 ? "∞" : p.saldo}, vence ${dC(p.venc)})`).join("<br>") || "—"}</td></tr>
      <tr><td class="sub">Próximos horários</td><td>${futuros.map(a => `${dC(a.data)} ${hhmm(a.inicio)} · ${esc(nomeProf(a.barbeiro))}`).join("<br>") || "—"}</td></tr>
      ${avs.length ? `<tr><td class="sub">Avaliações</td><td>${avs.map(a => estrelas(a.nota)).join(" ")}</td></tr>` : ""}
      ${c.obs ? `<tr><td class="sub">Observações</td><td>${esc(c.obs)}</td></tr>` : ""}
    </tbody></table></div>
    <div class="tw" style="max-height:300px"><table class="t"><thead><tr><th>Data</th><th>Itens</th><th>Prof.</th><th class="n">Valor</th></tr></thead><tbody>${cs.slice(0, 40).map(x => `<tr class="clic" data-a="ver-comanda" data-id="${x.id}"><td>${dC(x.data)}</td><td class="sub">${esc(x.itens.map(i => i.nome).join(", "))}</td><td>${esc(nomeProf(x.profissional))}</td><td class="n">${reais(x.total)}</td></tr>`).join("") || vazio("Sem atendimentos ainda.", 4)}</tbody></table></div></div>`,
    botoes: [{ t: "WhatsApp", cls: "wa", a: () => open(waLink(c.fone, `Olá, ${c.nome.split(" ")[0]}!`), "_blank") }, { t: "Editar cadastro", a: () => A["cad-abrir"]({ c: "clientes", id: c.id }) },
      c.bloqueado ? { t: "Desbloquear no site", a: () => { Gestao.desbloquear(c.id); aviso("Cliente desbloqueado: pode agendar pelo site de novo."); A.ficha({ id: c.id }); desenhar(); } }
        : null, // sem bloqueio de clientes (pedido do dono, 09/12): a penalidade é só perder o sinal
      { t: "Agendar", a: () => { fechar(); A["novo-ag"](); setTimeout(() => { $("#cliBusca").value = `${c.nome} · ${c.fone}`; }, 30); } },
      { t: "Nova venda", cls: "ouro", a: () => abrirComanda(Gestao.novaComanda({ clienteId: c.id, clienteNome: c.nome })) }] });
};

/* ---------------- início ---------------- */
// chamada no fim de gestao-2.js, depois que todas as telas existem
function iniciarGestao() {
  try { const id = localStorage.getItem("meunobre.gestao.user"); const u = G().usuarios.find(x => x.id === id && x.ativo); if (u) entrar(u); } catch {}
  icones();
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
}
