/* Meu Nobre · Área do cliente (conta no site).
   Na demo a conta fica no localStorage; no sistema real é login do Supabase com código pelo WhatsApp. */

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }, del(k) { try { localStorage.removeItem(k); } catch {} } };
const SESSAO = "meunobre.conta";
const dBR = iso => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "—";
const fmtData = iso => { const d = parseISO(iso); return `${DIAS_LONGOS[d.getDay()]}, ${d.getDate()}/${pad(d.getMonth() + 1)}`; };
function aviso(t) { const el = $("toast"); el.textContent = t; el.classList.add("on"); clearTimeout(aviso.t); aviso.t = setTimeout(() => el.classList.remove("on"), 4200); }
function mascara(el) { el.addEventListener("input", () => { let v = el.value.replace(/\D/g, "").slice(0, 11);
  if (v.length > 6) v = `(${v.slice(0, 2)}) ${v.slice(2, 3)} ${v.slice(3, 7)}-${v.slice(7)}`; else if (v.length > 2) v = `(${v.slice(0, 2)}) ${v.slice(2)}`; el.value = v; }); }
["eFone", "cFone"].forEach(id => mascara($(id)));

const eu = () => { const id = ls.get(SESSAO); const c = id && Gestao.cliente(id); return c && c.conta ? c : null; };
function lembrar(c) { // o site já preenche nome e WhatsApp no agendamento
  const ult = Gestao.dados().comandas.filter(x => x.clienteId === c.id && x.status === "fechada").sort((a, b) => b.data.localeCompare(a.data))[0];
  const ant = ls.get("meunobre.cliente") || {};
  ls.set("meunobre.cliente", { nome: c.nome, fone: c.fone, ultimo: ult ? ult.itens.filter(x => x.tipo === "s" || x.tipo === "pac").map(x => x.id).filter(id => SERV_POR_ID[id]) : ant.ultimo || [] });
}

/* ---------- telas ---------- */
function mostrar() {
  const c = eu(), h = location.hash.replace("#", "");
  const v = c ? "vConta" : h === "criar" ? "vCriar" : "vEntrar";
  ["vEntrar", "vCriar", "vConta"].forEach(x => $(x).classList.toggle("oculto", x !== v));
  $("sair").classList.toggle("oculto", !c);
  const lem = ls.get("meunobre.cliente"); // quem acabou de agendar já chega com nome e WhatsApp preenchidos
  if (lem) { if (!$("cNome").value) $("cNome").value = lem.nome || ""; if (!$("cFone").value) $("cFone").value = lem.fone || ""; if (!$("eFone").value) $("eFone").value = lem.fone || ""; }
  if (v === "vCriar") vantagens();
  if (v === "vConta") conta(c);
  scrollTo(0, 0);
}
addEventListener("hashchange", mostrar);

function vantagens() {
  const g = Gestao.dados(), cfg = g.config, pct = (cfg.conta || {}).descontoCadastro || 0, niver = Gestao.cupom(g.automacoes.aniversario.cupom);
  $("vantagens").innerHTML = [
    pct ? `<div><b>${pct}% de boas-vindas</b>no seu próximo atendimento</div>` : "",
    cfg.fidelidade.ativo ? `<div><b>Cartão fidelidade</b>a cada ${cfg.fidelidade.meta} visitas: ${esc(cfg.fidelidade.premio)}</div>` : "",
    niver ? `<div><b>Presente de aniversário</b>${niver.tipo === "%" ? niver.valor + "%" : reais(niver.valor)} de desconto no mês do seu aniversário</div>` : "",
    `<div><b>Seu histórico</b>cortes, barbeiro, produtos e avaliações num só lugar</div>`].join("");
}

$("eEntrar").onclick = () => {
  const c = Gestao.contaEntrar($("eFone").value, $("eSenha").value);
  if (!c) return aviso("WhatsApp ou senha incorretos.");
  ls.set(SESSAO, c.id); lembrar(c); location.hash = ""; mostrar();
};
$("eSenha").onkeydown = e => { if (e.key === "Enter") $("eEntrar").click(); };
$("esqueci").onclick = e => { e.preventDefault();
  const msg = `Olá! Esqueci a senha da minha conta no site da Meu Nobre. Meu WhatsApp é ${$("eFone").value || "este número"}.`;
  open(`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(msg)}`, "_blank"); };

$("cCriar").onclick = () => {
  const nome = $("cNome").value.trim().replace(/\s+/g, " "), fone = $("cFone").value, senha = $("cSenha").value;
  if (nome.split(" ").length < 2) return aviso("Coloque nome e sobrenome.");
  if (fone.replace(/\D/g, "").length < 10) return aviso("WhatsApp com DDD.");
  if (!$("cNasc").value) return aviso("Informe a data de nascimento para ganhar o presente de aniversário.");
  if (senha.length < 4) return aviso("A senha precisa de pelo menos 4 caracteres.");
  if (!$("cLgpd").checked) return aviso("Marque o aceite dos dados para criar a conta.");
  const r = Gestao.contaCriar({ nome, fone, nasc: $("cNasc").value, email: $("cEmail").value.trim(), senha, optin: $("cOptin").checked });
  if (r.erro) return aviso(r.erro);
  ls.set(SESSAO, r.c.id); lembrar(r.c); location.hash = ""; mostrar(); aviso("Conta criada ✔ Seu desconto de boas-vindas já está ativo.");
};

$("sair").onclick = () => { ls.del(SESSAO); if (window.Servidor) Servidor.sair(); location.hash = "entrar"; mostrar(); };

/* ---------- área logada ---------- */
function conta(c) {
  const g = Gestao.dados(), st = Gestao.stats()[c.id], hoje = hojeISO(), agora = minutosAgora();
  $("ola").textContent = `Olá, ${c.nome.split(" ")[0]}!`;
  $("olaSub").textContent = st.visitas ? `Cliente desde ${dBR(st.primeira)} · ${st.visitas} atendimento${st.visitas > 1 ? "s" : ""}` : "Bem-vindo à Meu Nobre. Seu primeiro atendimento já conta no cartão fidelidade.";

  // próximos horários
  const fone9 = c.fone.replace(/\D/g, "").slice(-9);
  const prox = Api.todos().filter(a => (a.clienteId === c.id || (a.fone || "").replace(/\D/g, "").slice(-9) === fone9) && ["confirmado", "aguardando"].includes(a.status) && (a.data > hoje || (a.data === hoje && a.fim > agora)))
    .sort((a, b) => (a.data + pad(a.inicio)).localeCompare(b.data + pad(b.inicio)));
  // cancelar e remarcar sozinho até X minutos antes (regra do dono: 40 min); depois disso, só pelo WhatsApp e o sinal fica com a barbearia
  $("proximos").innerHTML = prox.map(a => { const pz = Gestao.prazoCliente(a), s = a.sinal;
    const wa = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(`Olá! Preciso mudar meu horário de ${fmtData(a.data)} às ${hhmm(a.inicio)} (código ${a.id.slice(-6)}).`)}`;
    const sinal = !s ? "" : s.status === "pago" ? `<div class="dica">✔ Sinal de ${reais(s.valor)} pago</div>` : s.status === "pendente" ? `<div class="dica ouro">⏳ Sinal de ${reais(s.valor)} aguardando pagamento</div>` : "";
    const lim = new Date(pz.limite), limTxt = `${pad(lim.getDate())}/${pad(lim.getMonth() + 1)} às ${pad(lim.getHours())}:${pad(lim.getMinutes())}`;
    return `<div class="prox"><b>${fmtData(a.data)} às ${hhmm(a.inicio)}</b>
      <div class="sub" style="margin-top:2px">${esc(a.servicos.map(id => (SERV_POR_ID[id] || {}).nome || id).join(" + "))} · ${esc(nomeBarbeiro(a.barbeiro))} · ${reais(a.total)}</div>${sinal}
      <div class="acoes">${pz.remarcar ? `<a class="btn btn-ouro" href="index.html?remarcar=${encodeURIComponent(a.id)}#agendar">Remarcar</a>` : ""}
        ${pz.cancelar ? `<button class="btn btn-linha" data-cancelar="${a.id}">Cancelar</button>` : ""}
        ${!pz.remarcar || !pz.cancelar ? `<a class="btn whats" target="_blank" rel="noopener" href="${wa}">Falar no WhatsApp</a>` : ""}</div>
      <div class="dica" style="margin-top:6px">${pz.cancelar || pz.remarcar ? `Pelo site até ${limTxt} (${pz.ateTxt} antes).` : `O prazo para mudar pelo site (${pz.ateTxt} antes) já passou: fale com a barbearia.${a.sinal && a.sinal.status === "pago" ? " Se cancelar agora, o sinal fica com a barbearia." : ""}`}</div></div>`; }).join("") || `<p class="vazio" style="margin-bottom:10px">Nenhum horário marcado.</p>`;

  // fidelidade
  const meta = g.config.fidelidade.meta;
  if (!Gestao.temFidelidade(c)) $("fidelidade").innerHTML = `<p class="vazio">O cartão fidelidade está pausado no momento.</p>`;
  else { const n = st.fidelidade, falta = meta - n;
    $("fidelidade").innerHTML = `<div class="fid">${Array.from({ length: meta }, (_, i) => `<i class="${i < n ? "on" : ""}">${i < n ? "✂" : ""}</i>`).join("")}</div>
      <p class="sub">${n} de ${meta} visitas. ${falta === 1 ? "<b class=\"ouro\">A próxima visita completa o cartão!</b>" : `Faltam ${falta} para ganhar`} <b class="ouro">${esc(g.config.fidelidade.premio)}</b>.</p>
      ${st.fidVisitas >= meta ? `<p class="nota">Cartões completos até hoje: ${Math.floor(st.fidVisitas / meta)}.</p>` : ""}`; }

  // descontos
  const bs = Gestao.beneficios(c);
  $("beneficios").innerHTML = (bs.map(b => `<div class="benef"><b>${esc(b.titulo)}</b><br>${esc(b.texto)}</div>`).join("") || `<p class="vazio">Nenhum desconto ativo agora.</p>`)
    + (c.nasc ? `<p class="nota">Aniversário cadastrado: ${dBR(c.nasc).slice(0, 5)}. No mês do seu aniversário aparece um presente aqui.</p>` : `<p class="nota">Cadastre sua data de nascimento em Meus dados para ganhar o presente de aniversário.</p>`);

  // histórico
  const cs = g.comandas.filter(x => x.clienteId === c.id && x.status === "fechada").sort((a, b) => b.data.localeCompare(a.data) || (b.hora || 0) - (a.hora || 0));
  $("historico").innerHTML = cs.slice(0, 40).map(x => { const av = g.avaliacoes.find(a => a.comanda === x.id);
    return `<div class="it"><div class="l1"><b>${dBR(x.data)}</b><span>${reais(x.total)}</span></div>
      <div class="dica">${esc(x.itens.map(i => i.nome + (i.qtd > 1 ? ` ×${i.qtd}` : "")).join(" + "))}</div>
      <div class="dica">Atendido por ${esc(nomeBarbeiro(x.profissional))}${x.desconto ? ` · desconto ${reais(x.desconto)}` : ""}</div>
      <div style="margin-top:4px">${av ? `<span class="est">${"★".repeat(av.nota)}</span><span style="opacity:.25" class="est">${"★".repeat(5 - av.nota)}</span> <span class="dica">sua avaliação</span>` : `<a href="avaliar.html?c=${encodeURIComponent(x.id)}">⭐ Avaliar este atendimento</a>`}</div></div>`; }).join("")
    || `<p class="vazio">Seus atendimentos aparecem aqui depois da primeira visita.</p>`;
  $("repetir").classList.toggle("oculto", !cs.length);

  // pacotes
  const pacs = Gestao.pacotesDoCliente(c.id);
  $("pacotes").innerHTML = pacs.map(p => { const k = g.pacotes.find(x => x.id === p.pacote) || {};
    const us = p.usos || [], tot = p.total || k.qtd || (us.length + p.saldo), ult = us[us.length - 1];
    return `<div class="benef"><b>${esc(k.nome)}</b><br>${p.saldo > 900 ? "Uso ilimitado" : `Saldo: <b class="ouro">${p.saldo}</b> de ${tot} corte${tot > 1 ? "s" : ""}`} · válido até ${dBR(p.venc)}
      ${ult ? `<br><small>Último uso: ${dBR(ult.data)} · ${esc(ult.servico)}</small>` : ""}</div>`; }).join("")
    || `<p class="vazio">Você não tem pacote ativo.${g.pacotes.some(p => p.ativo && p.site) ? ` <a class="ouro" href="index.html#clube">Conheça o Clube Nobre</a>.` : ""}</p>`;

  // dados
  $("dNome").value = c.nome; $("dNasc").value = c.nasc || ""; $("dEmail").value = c.email || ""; $("dSenha").value = ""; $("dOptin").checked = !!c.optin;
}

document.addEventListener("click", e => {
  const b = e.target.closest("[data-cancelar]"); if (!b) return;
  const a = Api.ag(b.dataset.cancelar); if (!a) return;
  const pago = a.sinal && a.sinal.status === "pago", dev = Gestao.sinalDevolvivel(a);
  if (!confirm(`Cancelar o horário de ${fmtData(a.data)} às ${hhmm(a.inicio)}?${pago ? `\n\nO sinal de ${reais(a.sinal.valor)} ${dev ? "é devolvido pela barbearia (cancelamento no prazo)." : "fica com a barbearia (cancelamento fora do prazo de devolução)."}` : ""}`)) return;
  if (!Gestao.cancelarPeloCliente(a.id)) { aviso("O prazo para cancelar pelo site já passou. Fale com a barbearia no WhatsApp."); return mostrar(); }
  aviso("Horário cancelado. Ele já foi liberado para outro cliente."); mostrar();
});
$("repetir").onclick = () => { const c = eu(); if (!c) return; lembrar(c); location.href = "index.html#agendar"; };
$("dSalvar").onclick = () => {
  const c = eu(); if (!c) return; const nome = $("dNome").value.trim().replace(/\s+/g, " ");
  if (nome.length < 3) return aviso("Informe seu nome.");
  if ($("dSenha").value && $("dSenha").value.length < 4) return aviso("A nova senha precisa de pelo menos 4 caracteres.");
  if (window.Servidor) { // sistema real: o servidor confere e grava (a senha nunca fica no aparelho)
    const erro = Servidor.salvarConta({ nome, nasc: $("dNasc").value, email: $("dEmail").value.trim(), optin: $("dOptin").checked, senha: $("dSenha").value || undefined });
    if (erro) return aviso(erro);
    const c2 = eu(); if (c2) lembrar(c2); mostrar(); return aviso("Dados salvos ✔");
  }
  Object.assign(c, { nome, nasc: $("dNasc").value, email: $("dEmail").value.trim(), optin: $("dOptin").checked });
  if ($("dSenha").value) c.conta.senha = Gestao.hashSenha($("dSenha").value);
  Gestao.salvar("conta"); lembrar(c); mostrar(); aviso("Dados salvos ✔");
};

// outra aba (gestão, site) mudou os dados: relê antes de qualquer gravação
Api.ouvir(ev => { if (ev.tipo === "gestao") Gestao.recarregar(); });
mostrar();
