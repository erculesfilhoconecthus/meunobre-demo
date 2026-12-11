/* Meu Nobre · Gestão — telas: marketing, avaliações, cadastros e meu negócio. Usa os utilitários de gestao.js. */

/* ================================================================= INSTAGRAM */
const DESTINOS = [["site", "Galeria do site", "globe"], ["facebook", "Página do Facebook", "facebook"], ["google", "Perfil no Google", "map-pin"], ["push", "Push para clientes", "bell"]];
TELAS.instagram = () => {
  const ig = G().instagram;
  if (!ig.conectado) return `<div class="g2"><div class="pn cartao" style="padding:26px">
      <h3 style="font-size:1.1rem">${ic("instagram")} Conecte o Instagram da barbearia</h3>
      <p style="color:var(--suave);margin:6px 0 16px">Ele posta no Instagram como sempre. O sistema puxa as publicações sozinho e replica onde ele escolher: galeria do site, Facebook, Google e push para os clientes. Sem postar duas vezes.</p>
      <ol style="margin:0 0 18px 18px;color:#d7ccb6;font-size:.88rem;display:grid;gap:6px">
        <li>A conta precisa ser <b>profissional</b> (comercial ou criador) e estar ligada a uma Página do Facebook.</li>
        <li>Clique em conectar e entre com o Facebook do dono. A Meta pede para autorizar a leitura das publicações.</li>
        <li>Pronto: a cada nova publicação o sistema aplica as regras abaixo.</li></ol>
      <button class="b ouro" data-a="igConectar" style="padding:11px 18px">${ic("instagram")}Conectar ${esc(ig.conta)}</button></div>
    <div class="pn cartao"><h3>${ic("info")} Como funciona no sistema real</h3><p class="dica" style="font-size:.82rem;line-height:1.6">Usa a API oficial da Meta (Instagram Graph API). Ela permite ler as publicações e publicar na Página do Facebook. O Perfil da empresa no Google tem API própria para postagens. Nada de senha guardada: o acesso é por autorização (token), que o dono pode revogar quando quiser.</p></div></div>`;
  return `<div class="pn cartao" style="display:flex;gap:14px;align-items:center;margin-bottom:14px;flex-wrap:wrap"><img src="assets/logo.jpg" style="width:52px;height:52px;border-radius:50%" alt="">
      <div style="flex:1"><b>${esc(ig.conta)}</b> <span class="tag verde">conectado</span><div class="dica">Sincroniza sozinho a cada 15 minutos · ${ig.posts.length} publicações importadas</div></div>
      <button class="b" data-a="igBuscar">${ic("refresh-cw")}Buscar agora</button><button class="b" data-a="igDesconectar">Desconectar</button></div>
    <div class="pn cartao" style="margin-bottom:14px"><h3>${ic("workflow")} Toda nova publicação vai automaticamente para:</h3>
      <div style="display:flex;gap:18px;flex-wrap:wrap">${DESTINOS.map(([k, t, i]) => `<label style="display:flex;gap:8px;align-items:center;font-size:.86rem"><span class="sw"><input type="checkbox" data-ch="igAuto" data-k="${k}" ${ig.auto[k] ? "checked" : ""}><span></span></span>${ic(i)}${t}</label>`).join("")}</div></div>
    <div class="posts">${ig.posts.map(p => `<div class="post cartao"><img src="assets/fotos/${p.arq}" alt="${esc(p.legenda)}" loading="lazy"><div class="i"><b>${esc(p.legenda)}</b><div class="dica">${dBR(p.data)}</div>
      <div class="dest">${DESTINOS.map(([k, t]) => `<span class="tag ${p.replicado[k] ? "verde" : ""}">${p.replicado[k] ? "✓ " : ""}${t.split(" ").pop()}</span>`).join("")}</div>
      <div style="display:flex;gap:6px"><button class="b p" data-a="igReplicar" data-id="${p.id}">${ic("share-2")}Replicar</button><button class="b p" data-a="igCampanha" data-id="${p.id}">${ic("megaphone")}Virar campanha</button></div></div></div>`).join("")}</div>`;
};
A.igConectar = () => modal({ titulo: "Entrar com o Facebook (simulação)", html: `<div style="text-align:center;padding:10px"><div style="font-size:2.4rem">🔐</div>
  <p style="margin:10px 0">A <b>Meu Nobre Gestão</b> quer:</p><ul style="text-align:left;display:grid;gap:6px;font-size:.86rem;color:#d7ccb6;margin-left:18px"><li>Ver as publicações de ${esc(G().instagram.conta)}</li><li>Publicar na Página do Facebook da barbearia</li></ul>
  <p class="dica" style="margin-top:12px">No sistema real esta janela é a da própria Meta. Aqui é só a demonstração.</p></div>`,
  botoes: [{ t: "Cancelar", a: fechar }, { t: "Autorizar", cls: "ouro", a: () => { G().instagram.conectado = true; Gestao.salvar(); fechar(); desenhar(); aviso(`Instagram conectado ✔ ${G().instagram.posts.length} publicações importadas.`); } }] });
A.igDesconectar = () => { G().instagram.conectado = false; Gestao.salvar(); desenhar(); };
A.igAuto = (d, el) => { G().instagram.auto[d.k] = el.checked; Gestao.salvar(); };
function replicar(p, dest) {
  const g = G(), gal = g.negocio.galeria;
  DESTINOS.forEach(([k]) => {
    const quer = !!dest[k];
    if (k === "site") { const i = gal.findIndex(x => x.arq === p.arq); if (quer && i < 0) gal.unshift({ arq: p.arq, cap: p.legenda }); if (!quer && i >= 0) gal.splice(i, 1); }
    if (k === "push" && quer && !p.replicado.push) { Gestao.push(CONFIG.nome, p.legenda, "assets/fotos/" + p.arq);
      g.campanhas.push({ id: uid("cp"), data: hojeISO(), titulo: "Nova publicação", msg: p.legenda, canal: "push", publico: "todos", enviados: g.clientes.filter(c => c.push).length, img: p.arq }); }
    p.replicado[k] = quer;
  });
  Gestao.salvar();
}
A.igReplicar = d => { const p = G().instagram.posts.find(x => x.id === d.id);
  modal({ titulo: "Replicar publicação", html: `<div style="display:grid;grid-template-columns:140px 1fr;gap:14px"><img src="assets/fotos/${p.arq}" style="width:100%;border-radius:10px" alt="">
    <div><b>${esc(p.legenda)}</b><div style="display:grid;gap:10px;margin-top:12px">${DESTINOS.map(([k, t, i]) => `<label style="display:flex;gap:8px;align-items:center;font-size:.86rem"><input type="checkbox" id="rp_${k}" ${p.replicado[k] ? "checked" : ""}>${ic(i)}${t}</label>`).join("")}</div>
    <p class="dica" style="margin-top:10px">Galeria do site: a foto entra em “Trabalhos” na hora. Push: chega em quem ativou os avisos.</p></div></div>`,
    botoes: [{ t: "Aplicar", cls: "ouro", a: () => { const dest = {}; DESTINOS.forEach(([k]) => dest[k] = $("#rp_" + k).checked); replicar(p, dest); fechar(); desenhar(); aviso("Publicação replicada ✔"); } }] }); };
A.igBuscar = () => {
  const g = G(), ig = g.instagram;
  if (ig.posts.some(p => p.arq === "capa.jpg")) return aviso("Nenhuma publicação nova desde a última busca.");
  const p = { id: uid("ig"), arq: "capa.jpg", legenda: "Degradê do dia 🔥 Agenda aberta, link na bio", data: hojeISO(), replicado: { site: false, facebook: false, google: false, push: false } };
  ig.posts.unshift(p); replicar(p, ig.auto); desenhar();
  aviso(`1 publicação nova importada e enviada para: ${DESTINOS.filter(([k]) => ig.auto[k]).map(x => x[1]).join(", ") || "nenhum destino (regras desligadas)"}.`);
};
A.igCampanha = d => { const p = G().instagram.posts.find(x => x.id === d.id); S.rascunho = { titulo: CONFIG.nome, msg: p.legenda + "\nAgende pelo site: {site}", img: p.arq }; location.hash = "#/campanhas"; };

/* ================================================================= CAMPANHAS */
const PUBLICOS = [["todos", "Todos os clientes que aceitam mensagens"], ["sumidos", "Sumidos (sem vir há muito tempo)"], ["vip", "VIP (20% que mais gastam)"], ["aniversario", "Aniversariantes do mês"], ["novos", "Vieram só 1 vez"], ["quimica", "Já fizeram química"]];
TELAS.campanhas = () => {
  const g = G(), r = S.rascunho || (S.rascunho = { titulo: "Meu Nobre", msg: "{nome}, essa semana tem horário sobrando à tarde. Garanta o seu: {site}", publico: "todos", canal: "push", cupom: "", img: "" });
  return `<div class="aviso">${ic("megaphone")}<span><b>Push</b> chega como notificação no celular de quem instalou o app/site e ativou os avisos: grátis e sem depender do WhatsApp. <b>WhatsApp</b>: o sistema monta a lista com a mensagem pronta e você envia com um clique em cada (grátis). Envio 100% automático pelo WhatsApp exige a API oficial, paga por conversa.</span></div>
  <div class="g2"><div class="pn cartao"><h3>${ic("pen-line")} Nova campanha</h3><div class="form">
      <label class="full">Título (aparece em negrito na notificação)<input id="cpTit" value="${esc(r.titulo)}" data-in="cp"></label>
      <label class="full">Mensagem <small class="dica">use {nome}, {cupom} e {site}</small><textarea id="cpMsg" rows="4" data-in="cp">${esc(r.msg)}</textarea></label>
      <label>Público<select id="cpPub" data-ch="cpPrev">${PUBLICOS.map(([k, t]) => `<option value="${k}" ${r.publico === k ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <label>Canal<select id="cpCanal" data-ch="cpPrev">${[["push", "Push no app (grátis)"], ["whatsapp", "WhatsApp (1 clique cada)"], ["ambos", "Push + WhatsApp"]].map(([k, t]) => `<option value="${k}" ${r.canal === k ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <label>Cupom<select id="cpCupom" data-ch="cpPrev"><option value="">Sem cupom</option>${g.promocoes.filter(p => p.ativo && p.cupom).map(p => `<option value="${p.cupom}" ${r.cupom === p.cupom ? "selected" : ""}>${p.cupom} · ${esc(p.nome)}</option>`).join("")}</select></label>
      <label>Imagem<select id="cpImg" data-ch="cpPrev"><option value="">Sem imagem</option>${g.instagram.posts.map(p => `<option value="${p.arq}" ${r.img === p.arq ? "selected" : ""}>${esc(p.legenda)}</option>`).join("")}</select></label>
    </div><div id="cpConta" style="margin-top:12px"></div>
    <div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="b ouro" data-a="cpEnviar">${ic("send")}Enviar campanha</button></div></div>
  <div class="pn cartao"><h3>${ic("smartphone")} Como o cliente vê</h3><div id="cpPrevia"></div></div></div>
  <div class="pn cartao"><h3>${ic("history")} Campanhas enviadas</h3><div class="tw"><table class="t"><thead><tr><th>Data</th><th>Título</th><th>Mensagem</th><th>Canal</th><th>Público</th><th class="n">Enviados</th></tr></thead><tbody>
    ${g.campanhas.slice().reverse().map(c => `<tr><td>${dC(c.data)}</td><td>${esc(c.titulo)}${c.exemplo ? ' <span class="tag">exemplo</span>' : ""}</td><td class="sub">${esc(c.msg.slice(0, 70))}${c.msg.length > 70 ? "…" : ""}</td><td><span class="tag">${c.canal}</span></td><td>${esc((PUBLICOS.find(p => p[0] === c.publico) || [, c.publico])[1])}</td><td class="n">${c.enviados}</td></tr>`).join("") || vazio("Nenhuma campanha ainda.")}
  </tbody></table></div></div>`;
};
function lerRascunho() { if (!$("#cpTit")) return S.rascunho; return S.rascunho = { titulo: $("#cpTit").value, msg: $("#cpMsg").value, publico: $("#cpPub").value, canal: $("#cpCanal").value, cupom: $("#cpCupom").value, img: $("#cpImg").value }; }
function previaCampanha() {
  const r = lerRascunho(); if (!r || !$("#cpPrevia")) return;
  const pub = Gestao.publico(r.publico), comPush = pub.filter(c => c.push).length, ex = pub[0] || { id: null, nome: "Cliente" };
  const txt = Gestao.texto(r.msg, ex.id, { cupom: r.cupom, nome: ex.nome });
  $("#cpConta").innerHTML = `<div class="kpis" style="margin:0">${kpi("Público", pub.length, "aceitam mensagens")}${kpi("Recebem push", r.canal === "whatsapp" ? "—" : comPush, "têm os avisos ativos")}${kpi("WhatsApp", r.canal === "push" ? "—" : pub.length, "mensagens prontas")}</div>`;
  $("#cpPrevia").innerHTML = `<div class="celular"><div class="hora">${hhmm(minutosAgora())}</div>
    ${r.canal !== "whatsapp" ? `<div class="notif"><img src="assets/logo.jpg" alt=""><div style="flex:1"><b>${esc(r.titulo)}</b>${esc(txt)}${r.img ? `<img class="im" src="assets/fotos/${r.img}" alt="">` : ""}</div></div>` : ""}
    ${r.canal !== "push" ? `<div class="wa-bolha">${esc(txt)}</div>` : ""}</div><p class="dica" style="text-align:center;margin-top:8px">Exemplo com ${esc(ex.nome.split(" ")[0])}</p>`;
}
document.addEventListener("input", e => { if (e.target.dataset.in === "cp") previaCampanha(); });
A.cpPrev = previaCampanha;
const _desenharBase = desenhar;
desenhar = function () { _desenharBase(); if (S.tela === "campanhas") previaCampanha(); if (S.tela === "automacoes") icones(); };
A.cpEnviar = () => {
  const r = lerRascunho(), g = G(), pub = Gestao.publico(r.publico); if (!r.msg.trim()) return aviso("Escreva a mensagem.");
  let n = 0;
  if (r.canal !== "whatsapp") { n = pub.filter(c => c.push).length; Gestao.push(r.titulo, Gestao.texto(r.msg, null, { cupom: r.cupom, nome: "cliente" }).replace(/^cliente, /, ""), r.img ? "assets/fotos/" + r.img : undefined, r.publico === "todos" ? undefined : pub.map(c => c.id)); }
  const camp = { id: uid("cp"), data: hojeISO(), titulo: r.titulo, msg: r.msg, canal: r.canal, publico: r.publico, enviados: n, cupom: r.cupom, img: r.img };
  g.campanhas.push(camp); Gestao.salvar();
  if (r.canal === "push") { aviso(`Push enviado para ${n} cliente(s) ✔ (na demo: chega nas abas do site com avisos ativos).`); desenhar(); return; }
  filaWhats(pub.map(c => ({ c, msg: Gestao.texto(r.msg, c.id, { cupom: r.cupom }) })), `Campanha “${r.titulo}”`, camp);
};
function filaWhats(itens, titulo, camp) {
  modal({ titulo: `${titulo} · ${itens.length} mensagens`, larga: true, html: `<p class="dica" style="margin-bottom:10px">Clique em cada botão: abre o WhatsApp com a mensagem pronta numa nova janela, e a lista continua aqui.</p>
    <div class="tw" style="max-height:60vh"><table class="t"><tbody>${itens.map((x, i) => `<tr><td>${esc(x.c.nome)}<div class="dica">${esc(x.c.fone)}</div></td><td class="sub" style="max-width:420px">${esc(x.msg)}</td>
      <td class="n"><a class="b p wa" target="_blank" href="${waLink(x.c.fone, x.msg)}" data-a="waEnviado" data-i="${i}">Enviar</a></td></tr>`).join("")}</tbody></table></div>`,
    botoes: [{ t: "Concluir", cls: "ouro", a: () => { fechar(); desenhar(); } }] });
  A.waEnviado = (d, el) => { el.textContent = "Enviado ✓"; el.classList.remove("wa"); el.classList.add("verde"); const x = itens[+d.i];
    Gestao.registrarEnvio({ auto: camp ? "campanha" : x.auto, clienteId: x.c.id, canal: "whatsapp", msg: x.msg, status: "enviado" }); if (camp) camp.enviados++; Gestao.salvar(); };
}

/* ================================================================= AUTOMAÇÕES */
const REGRAS = [
  ["lembrete", "Lembrete do horário", "Algumas horas antes do horário marcado. Diminui as faltas.", "horas", "horas antes"],
  ["avaliacao", "Pedido de avaliação", "Logo depois que a comanda é fechada.", null],
  ["retorno", "Hora de voltar", "Dias depois do último corte, se ele ainda não marcou o próximo.", "dias", "dias depois"],
  ["falta", "Sentimos sua falta", "Cliente que sumiu, com um cupom para voltar.", "dias", "dias sem vir"],
  ["aniversario", "Feliz aniversário", "No dia do aniversário, com um presente.", null],
  ["boasvindas", "Boas-vindas", "No primeiro agendamento do cliente novo.", null],
];
const NOME_REGRA = { ...Object.fromEntries(REGRAS.map(r => [r[0], r[1]])), espera: "Lista de espera" };
TELAS.automacoes = () => {
  const g = G(), A_ = g.automacoes, fila = Gestao.filaAutomatica(), cupons = g.promocoes.filter(p => p.ativo && p.cupom);
  return `<div class="aviso az">${ic("bot")}<span>As regras rodam sozinhas todo dia e montam a <b>fila de hoje</b>. Push sai na hora e é grátis. WhatsApp sai com 1 clique por mensagem (ou 100% automático com a API oficial do WhatsApp Business, paga por conversa).</span></div>
  <div class="g2"><div>${REGRAS.map(([k, t, desc, par, rot]) => { const r = A_[k], n = fila.filter(f => f.auto === k).length;
    return `<div class="regra cartao"><header><label class="sw"><input type="checkbox" data-ch="autoSet" data-r="${k}" data-k="ativo" ${r.ativo ? "checked" : ""}><span></span></label>
      <div style="flex:1"><b>${t}</b><p>${desc}</p></div>${n ? `<span class="tag ouro">${n} hoje</span>` : ""}</header>
      <div class="corpo"><label class="dica" style="display:grid;gap:4px">Canal<select data-ch="autoSet" data-r="${k}" data-k="canal"><option value="whatsapp" ${r.canal === "whatsapp" ? "selected" : ""}>WhatsApp</option><option value="push" ${r.canal === "push" ? "selected" : ""}>Push no app</option></select></label>
        ${par ? `<label class="dica" style="display:grid;gap:4px">${rot}<input type="number" min="1" value="${r[par]}" data-ch="autoSet" data-r="${k}" data-k="${par}"></label>` : r.cupom !== undefined ? "" : "<span></span>"}
        ${r.cupom !== undefined ? `<label class="dica" style="display:grid;gap:4px">Cupom<select data-ch="autoSet" data-r="${k}" data-k="cupom">${cupons.map(p => `<option ${r.cupom === p.cupom ? "selected" : ""}>${p.cupom}</option>`).join("")}</select></label>` : ""}
        <label class="dica full" style="display:grid;gap:4px;grid-column:1/-1">Mensagem<textarea rows="2" data-ch="autoSet" data-r="${k}" data-k="msg">${esc(r.msg)}</textarea></label></div></div>`; }).join("")}</div>
  <div><div class="pn cartao"><h3>${ic("list-checks")} Fila de hoje <span class="d">${fila.length} mensagens</span></h3>
    ${fila.some(f => g.automacoes[f.auto].canal === "push") ? `<button class="b" data-a="autoPushTodos" style="margin-bottom:10px">${ic("bell")}Enviar todos os push</button>` : ""}
    <div class="tw" style="max-height:560px"><table class="t"><tbody>${fila.map((f, i) => { const canal = g.automacoes[f.auto].canal;
      return `<tr><td><span class="tag ${f.auto === "aniversario" ? "verde" : f.auto === "falta" ? "verm" : "ouro"}">${NOME_REGRA[f.auto]}</span><div style="margin-top:4px"><b>${esc(f.c.nome)}</b></div><div class="dica">${esc(f.info || "")}</div></td>
        <td class="sub" style="font-size:.76rem">${esc(f.msg)}</td><td class="n">${canal === "whatsapp" || !f.c.push ? `<a class="b p wa" target="_blank" rel="noopener" href="${waLink(f.c.fone, f.msg)}" data-a="autoEnviar" data-i="${i}" data-c="whatsapp">WhatsApp</a>` : `<button class="b p ouro" data-a="autoEnviar" data-i="${i}" data-c="push">Push</button>`}
        <button class="b p" data-a="autoPular" data-i="${i}" title="Não enviar">${ic("x")}</button></td></tr>`; }).join("") || vazio("Nada para enviar hoje.", 3)}</tbody></table></div></div>
    <div class="pn cartao" style="margin-top:14px"><h3>${ic("history")} Últimos envios</h3><table class="t"><tbody>${g.envios.filter(e => e.status !== "pendente").slice(-8).reverse().map(e => `<tr><td>${dC(e.data)}</td><td>${esc((Gestao.cliente(e.clienteId) || {}).nome || "—")}</td><td><span class="tag">${esc(NOME_REGRA[(e.auto || "").split(":")[0]] || e.auto)}</span></td><td>${e.status === "pulado" ? '<span class="tag">pulado</span>' : `<span class="tag verde">${e.canal}</span>`}</td></tr>`).join("") || vazio("Nenhum envio ainda.", 4)}</tbody></table></div></div></div>`;
};
A.autoSet = (d, el) => { const r = G().automacoes[d.r]; r[d.k] = el.type === "checkbox" ? el.checked : el.type === "number" ? +el.value : el.value; Gestao.salvar(); if (d.k !== "msg") desenhar(); else aviso("Mensagem salva ✔"); };
function marcarEnvio(f, canal, status) {
  if (f.envio) { const e = G().envios.find(x => x.id === f.envio); if (e) { e.status = status; e.canal = canal; } }
  else Gestao.registrarEnvio({ auto: f.ref ? `${f.auto}:${f.ref}` : f.auto, clienteId: f.c.id, canal, msg: f.msg, status });
  Gestao.salvar();
}
A.autoEnviar = (d, el) => { const f = Gestao.filaAutomatica()[+d.i]; if (!f) return;
  if (d.c === "push") Gestao.push(CONFIG.nome, f.msg, undefined, f.c.id);
  marcarEnvio(f, d.c, "enviado"); setTimeout(desenhar, 300); };
A.autoPular = d => { const f = Gestao.filaAutomatica()[+d.i]; if (f) { marcarEnvio(f, "-", "pulado"); desenhar(); } };
A.autoPushTodos = () => { const g = G(); let n = 0; Gestao.filaAutomatica().forEach(f => { if (g.automacoes[f.auto].canal === "push" && f.c.push) { Gestao.push(CONFIG.nome, f.msg, undefined, f.c.id); marcarEnvio(f, "push", "enviado"); n++; } }); desenhar(); aviso(`${n} push enviado(s).`); };

/* ================================================================= AVALIAÇÕES */
TELAS.avaliacoes = () => {
  const g = G(), avs = g.avaliacoes, aba = S.aba.av || "todas", media = avs.length ? avs.reduce((t, a) => t + a.nota, 0) / avs.length : 0;
  const lista = avs.filter(a => aba === "todas" || (aba === "pendentes" ? a.publicar && !a.publicado && !a.exemplo : a.publicado)).slice().reverse();
  const dist = [5, 4, 3, 2, 1].map(n => ({ n: "★".repeat(n), v: avs.filter(a => a.nota === n).length, f: String(avs.filter(a => a.nota === n).length) }));
  const porProf = g.profissionais.map(p => { const l = avs.filter(a => a.profissional === p.id); return { n: p.nome, v: l.length ? l.reduce((t, a) => t + a.nota, 0) / l.length : 0, f: l.length ? (l.reduce((t, a) => t + a.nota, 0) / l.length).toFixed(1).replace(".", ",") + " ★" : "—" }; });
  return `<div class="kpis">${kpi("Média geral", media.toFixed(1).replace(".", ",") + " ★", `${avs.length} avaliações`)}${kpi("Nota 5", avs.length ? Math.round(avs.filter(a => a.nota === 5).length / avs.length * 100) + "%" : "—")}${kpi("Publicadas no site", avs.filter(a => a.publicado).length)}${kpi("Aguardando aprovação", avs.filter(a => a.publicar && !a.publicado && !a.exemplo).length, "", "alerta")}</div>
  <div class="g2"><div>
    <div class="ferr"><div class="abas">${[["todas", "Todas"], ["pendentes", "Para publicar"], ["publicadas", "Publicadas"]].map(([k, t]) => `<button class="${aba === k ? "on" : ""}" data-a="aba" data-t="av" data-v="${k}">${t}</button>`).join("")}</div>
      <span class="sp"></span><button class="b" data-a="avLink">${ic("link")}Copiar link de avaliação</button><a class="b" href="avaliar.html" target="_blank">${ic("external-link")}Ver a página</a></div>
    ${lista.map(a => `<div class="aval cartao"><div class="cab">${estrelas(a.nota)}<b>${esc(a.clienteNome)}</b><span class="dica">${dBR(a.data)} · ${esc(nomeProf(a.profissional))}</span><span class="sp"></span>
      ${a.exemplo ? `<span class="tag" title="Avaliações de exemplo nunca vão para o site">exemplo da demo</span>` : a.publicar ? `<span class="tag az">cliente autorizou publicar</span>` : `<span class="tag">não autorizou publicar</span>`}
      ${a.publicado ? `<span class="tag verde">no site</span>` : ""}</div>
      ${a.comentario ? `<p>“${esc(a.comentario)}”</p>` : ""}${a.resposta ? `<div class="resp"><b>Resposta:</b> ${esc(a.resposta)}</div>` : ""}
      <div style="display:flex;gap:6px;margin-top:10px"><button class="b p" data-a="avResp" data-id="${a.id}">${ic("reply")}${a.resposta ? "Editar resposta" : "Responder"}</button>
        ${!a.exemplo && a.publicar ? `<button class="b p ${a.publicado ? "" : "verde"}" data-a="avPub" data-id="${a.id}">${a.publicado ? "Tirar do site" : "Publicar no site"}</button>` : ""}
        ${a.nota <= 3 ? `<a class="b p wa" target="_blank" href="${waLink((Gestao.cliente(a.clienteId) || {}).fone, `Oi, ${a.clienteNome.split(" ")[0]}! Vi sua avaliação e quero entender o que podemos melhorar. Pode me contar?`)}">Falar com o cliente</a>` : ""}</div></div>`).join("") || `<p class="dica">Nada aqui.</p>`}
  </div><div>
    <div class="pn cartao" style="margin-bottom:14px"><h3>${ic("star")} Distribuição</h3>${hbar(dist)}</div>
    <div class="pn cartao" style="margin-bottom:14px"><h3>${ic("contact")} Por profissional</h3>${hbar(porProf)}</div>
    <div class="pn cartao"><h3>${ic("map-pin")} Google</h3><p class="dica" style="margin-bottom:8px">Depois de avaliar aqui, todo cliente recebe o convite para avaliar também no Google, com nota alta ou baixa. Filtrar só as boas é proibido pelo Google.</p>
      <label class="dica" style="display:grid;gap:4px">Link de avaliação do Google<input value="${esc(g.negocio.google)}" placeholder="https://g.page/r/..." data-ch="avGoogle"></label></div>
  </div></div>`;
};
A.avPub = d => { const a = G().avaliacoes.find(x => x.id === d.id); a.publicado = !a.publicado; Gestao.salvar(); desenhar(); aviso(a.publicado ? "Publicada na página do site ✔" : "Retirada do site."); };
A.avResp = d => { const a = G().avaliacoes.find(x => x.id === d.id), fs = [{ k: "resposta", l: "Resposta (aparece junto da avaliação no site)", t: "area", w: "full" }];
  modal({ titulo: `Responder ${esc(a.clienteNome)}`, html: campos(fs, a), botoes: [{ t: "Salvar", cls: "ouro", a: () => { a.resposta = lerCampos(fs).resposta; Gestao.salvar(); fechar(); desenhar(); } }] }); };
A.avLink = async () => { const l = location.href.replace(/[^/]*$/, "avaliar.html"); try { await navigator.clipboard.writeText(l); aviso("Link copiado ✔ " + l); } catch { aviso(l); } };
A.avGoogle = (d, el) => { G().negocio.google = el.value.trim(); Gestao.salvar(); aviso("Link do Google salvo ✔"); };

/* ================================================================= CADASTROS (genérico) */
const SIM = v => v ? `<span class="tag verde">sim</span>` : `<span class="tag">não</span>`;
const CAD = {
  clientes: { nome: "cliente", lista: () => G().clientes,
    campos: [{ k: "nome", l: "Nome", w: "full" }, { k: "fone", l: "WhatsApp", t: "tel" }, { k: "nasc", l: "Aniversário", t: "date" }, { k: "email", l: "E-mail" },
      { k: "origem", l: "Como conheceu", t: "select", op: ["Instagram", "Indicação", "Google", "Passou na frente", "Site", "Balcão", "Outro"].map(x => [x, x]) },
      { k: "optin", l: "Aceita receber mensagens e ofertas (LGPD)", t: "check", w: "full" }, { k: "obs", l: "Observações (preferências, alergias...)", t: "area", w: "full" }],
    novo: () => ({ id: uid("c"), nome: "", fone: "", nasc: "", email: "", optin: true, push: false, origem: "Balcão", obs: "", criado: hojeISO() }),
    validar: (v, o) => { if (v.fone.replace(/\D/g, "").length < 10) return "WhatsApp com DDD."; const x = Gestao.clientePorFone(v.fone); if (x && x.id !== o.id) return `Esse WhatsApp já é de ${x.nome}.`; },
    colunas: st => [["Cliente", c => `<b>${esc(c.nome)}</b>${c.exemplo ? "" : ' <span class="tag ouro">novo</span>'}`], ["WhatsApp", c => esc(c.fone)], ["Conta", c => c.conta ? `<span class="tag verde">site</span>` : "—"],
      ["Segmento", c => `<span class="tag ${{ VIP: "ouro", Sumido: "verm", Ativo: "verde" }[st[c.id].segmento] || ""}">${st[c.id].segmento}</span>`], ["Visitas", c => st[c.id].visitas, "n"],
      ["Gasto total", c => reais(st[c.id].gasto), "n"], ["Última visita", c => st[c.id].ultima ? `${dC(st[c.id].ultima)} <span class="dica">(${st[c.id].dias}d)</span>` : "—"], ["Aniversário", c => c.nasc ? dC(c.nasc) : "—"],
      ["Faltas", c => c.bloqueado ? `<span class="tag verm">bloqueado</span>` : Gestao.faltas(c) ? `<span class="tag ${Gestao.sugerirBloqueio(c) ? "ouro" : ""}">${Gestao.faltas(c)}${Gestao.sugerirBloqueio(c) ? " · sugerido bloquear" : ""}</span>` : "—"],
      ["Mensagens", c => SIM(c.optin)], ["Push", c => SIM(c.push)]],
    abrir: id => A.ficha({ id }), filtros: [["", "Todos"], ["VIP", "VIP"], ["Ativo", "Ativos"], ["Sumido", "Sumidos"], ["1ª visita", "1ª visita"]] },
  fornecedores: { nome: "fornecedor", lista: () => G().fornecedores,
    campos: [{ k: "nome", l: "Nome / razão social", w: "full" }, { k: "categoria", l: "Categoria" }, { k: "contato", l: "Contato" }, { k: "fone", l: "Telefone", t: "tel" }, { k: "obs", l: "Observações", t: "area", w: "full" }],
    novo: () => ({ id: uid("f"), nome: "", categoria: "", contato: "", fone: "", obs: "" }),
    colunas: () => [["Fornecedor", f => `<b>${esc(f.nome)}</b>`], ["Categoria", f => `<span class="tag">${esc(f.categoria)}</span>`], ["Contato", f => esc(f.contato)], ["Telefone", f => esc(f.fone)],
      ["Contas em aberto", f => reais(G().pagar.filter(p => p.fornecedor === f.id && !p.pago).reduce((t, p) => t + p.valor, 0)), "n"]],
    excluir: f => G().pagar.some(p => p.fornecedor === f.id) ? "Há contas ligadas a este fornecedor." : null },
  profissionais: { nome: "profissional", lista: () => G().profissionais,
    // comissão, usuário e senha do app: só quem tem "Equipe, logins e senhas" (o dono) vê e muda
    get campos() { return this._campos.filter(f => PODE("equipe") || !["comissao", "comissaoVenda", "h_ac", "login", "senha"].includes(f.k)); },
    _campos: [{ k: "foto", l: "Foto (aparece no site quando o cliente escolhe o barbeiro)", t: "foto", dica: "Foto de rosto, de frente. O sistema recorta quadrada e deixa leve." },
      { k: "nome", l: "Nome (aparece no site)" }, { k: "papel", l: "Função", t: "select", op: ["Barbeiro", "Proprietário", "Barbeiro júnior", "Cabeleireiro"].map(x => [x, x]) },
      { k: "especialidade", l: "Especialidade (aparece no site)", w: "full", ph: "Ex.: degradê e barba" },
      { k: "comissao", l: "Comissão sobre serviços (%)", t: "num" }, { k: "comissaoVenda", l: "Comissão sobre vendas (%)", t: "num", dica: "Produtos e pacotes que ele vender." },
      { k: "atendeDe", l: "Atende a partir de", t: "time", dica: "Vazio = desde a abertura." }, { k: "atendeAte", l: "Atende até", t: "time", dica: "Vazio = até o fechamento. Ex.: só de manhã, até 12:00." },
      { k: "fone", l: "WhatsApp", t: "tel" }, { k: "ativo", l: "Ativo (aparece no site e na agenda)", t: "check" },
      { k: "h_ac", l: "Acesso ao app do barbeiro", t: "h4" },
      { k: "login", l: "Usuário", ph: "ex.: eliezer", dica: "Ele entra em painel.html com usuário e senha." }, { k: "senha", l: "Senha", t: "password", ph: "mínimo 4 caracteres", dica: "Em branco: mantém a senha atual." }],
    novo: () => ({ id: uid("b"), nome: "", papel: "Barbeiro", especialidade: "", comissao: G().config.comissaoPadrao, comissaoVenda: G().config.comissaoVendaPadrao ?? 10, foto: "", fone: "", ativo: true }),
    form: o => { const u = Gestao.usuarioDoProf(o.id); return { ...o, login: u ? u.login : "", senha: "" }; },
    validar: (v, o) => { if (v.comissao < 0 || v.comissao > 100 || v.comissaoVenda < 0 || v.comissaoVenda > 100) return "Comissão entre 0 e 100%.";
      if (v.atendeDe && v.atendeAte && v.atendeAte <= v.atendeDe) return "O horário final do atendimento precisa ser depois do inicial.";
      const u = Gestao.usuarioDoProf(o.id);
      if (v.login || v.senha) { const login = (v.login || "").trim().toLowerCase();
        if (!/^[a-z0-9._-]{3,}$/.test(login)) return "Usuário do app: pelo menos 3 letras ou números, sem espaço.";
        if (G().usuarios.some(x => x.login === login && x !== u)) return "Esse usuário já existe. Escolha outro.";
        if (!u && !v.senha) return "Defina a senha do app do barbeiro.";
        if (v.senha && v.senha.length < 4) return "A senha precisa ter pelo menos 4 caracteres."; } },
    salvar: (o, v, novo) => { const { login, senha, ...dados } = v; delete dados.h_ac; if (!PODE("equipe")) { delete dados.comissao; delete dados.comissaoVenda; } Object.assign(o, dados); if (novo) G().profissionais.push(o);
      const u = Gestao.usuarioDoProf(o.id);
      if ((login || senha) && PODE("equipe")) Gestao.definirAcesso(u || { id: uid("u"), perfil: "Barbeiro" }, { nome: o.nome, login: login || u.login, senha, perfil: "Barbeiro", prof: o.id, ativo: o.ativo });
      else if (u) { u.nome = o.nome; if (PODE("equipe")) u.ativo = o.ativo; else if (!o.ativo) u.ativo = false; } },
    colunas: () => { const de = somaDias(hojeISO(), -30), cs = G().comandas.filter(c => c.status === "fechada" && c.data > de);
      return [["Profissional", p => `<span style="display:flex;gap:8px;align-items:center">${fotoProf(p, "av mini")}<b>${esc(p.nome)}</b></span>`], ["Função", p => esc(p.papel)],
        ["Comissão serviços", p => (p.comissao || 0) + "%", "n"], ["Comissão vendas", p => (p.comissaoVenda || 0) + "%", "n"], ["Atend. 30 dias", p => cs.filter(c => c.profissional === p.id).length, "n"], ["Faturou 30 dias", p => reais(cs.filter(c => c.profissional === p.id).reduce((t, c) => t + c.total, 0)), "n"],
        ["Login do app", p => { const u = Gestao.usuarioDoProf(p.id); return u ? `<span class="tag ${u.ativo ? "verde" : ""}">${esc(u.login)}</span>` : `<span class="tag verm">sem acesso</span>`; }],
        ["Avaliação", p => { const l = G().avaliacoes.filter(a => a.profissional === p.id); return l.length ? (l.reduce((t, a) => t + a.nota, 0) / l.length).toFixed(1).replace(".", ",") + " ★" : "—"; }, "n"], ["Ativo", p => SIM(p.ativo)]]; },
    depois: () => { CONFIG.barbeiros = G().profissionais.filter(p => p.ativo).map(p => ({ id: p.id, nome: p.nome, papel: p.papel, especialidade: p.especialidade, foto: p.foto || "", atendeDe: p.atendeDe || "", atendeAte: p.atendeAte || "" })); },
    excluir: p => G().comandas.some(c => c.profissional === p.id) ? "Este profissional tem histórico. Desmarque “Ativo” em vez de excluir." : null },
  servicos: { nome: "serviço", lista: () => Object.values(SERV_POR_ID),
    campos: [{ k: "nome", l: "Nome", w: "full" }, { k: "cat", l: "Categoria", lista: "catServ" }, { k: "preco", l: "Preço (R$)", t: "money" }, { k: "dur", l: "Duração (min)", t: "num" },
      { k: "ativo", l: "Ativo (aparece no site e na comanda)", t: "check" }],
    novo: () => ({ id: "x-" + Date.now().toString(36), nome: "", cat: "Cortes", preco: 0, dur: 30, ativo: true, novo: true }),
    botoes: `<button class="b" data-a="temposServ">${ic("timer")}Tempo e agendamento</button>`,
    extraForm: () => `<datalist id="catServ">${[...new Set(Object.values(SERV_POR_ID).map(s => s.cat))].map(c => `<option value="${esc(c)}">`).join("")}</datalist><p class="dica" style="margin-top:10px">Preço e duração mudam no site na hora. A duração define o tamanho do horário na agenda.</p>`,
    salvar: (o, v) => { const g = G(); v.ativo = v.ativo !== false;
      if (o.novo) { delete o.novo; Object.assign(o, v); g.servicosExtra.push(o); SERV_POR_ID[o.id] = o; }
      else if (g.servicosExtra.includes(o)) Object.assign(o, v);
      else { g.servicos[o.id] = { nome: v.nome, preco: v.preco, dur: v.dur, ativo: v.ativo }; Object.assign(o, v); } },
    colunas: () => { const de = somaDias(hojeISO(), -30), q = {}; G().comandas.filter(c => c.status === "fechada" && c.data > de).forEach(c => c.itens.forEach(x => { if (x.tipo === "s") q[x.id] = (q[x.id] || 0) + 1; }));
      return [["Serviço", s => `<b>${esc(s.nome)}</b>${s.partes ? ` <span class="tag ouro">combo · avulso ${reais(s.avulso)}</span>` : ""}`], ["Categoria", s => `<span class="tag">${esc(s.cat)}</span>`], ["Preço", s => reais(s.preco), "n"],
        ["Duração", s => s.dur + " min", "n"], ["Vendidos 30 dias", s => q[s.id] || 0, "n"], ["No site", s => SIM(s.ativo !== false)]]; },
    excluir: s => !G().servicosExtra.includes(s) ? "Serviços da tabela original não são excluídos: desmarque “Ativo”." : null,
    remover: s => { const g = G(); g.servicosExtra = g.servicosExtra.filter(x => x !== s); delete SERV_POR_ID[s.id]; } },
  produtos: { nome: "produto", lista: () => G().produtos,
    campos: [{ k: "nome", l: "Produto", w: "full" }, { k: "cat", l: "Categoria", t: "select", op: ["Cuidados", "Perfumaria", "Kits", "Acessórios", "Bebidas", "Uso interno"].map(x => [x, x]) },
      { k: "fornecedor", l: "Fornecedor", t: "select", op: () => [["", "—"], ...G().fornecedores.map(f => [f.id, f.nome])] }, { k: "custo", l: "Custo (R$)", t: "money" }, { k: "preco", l: "Preço de venda (R$)", t: "money" },
      { k: "estoque", l: "Estoque atual", t: "num" }, { k: "minimo", l: "Estoque mínimo (alerta)", t: "num" }, { k: "ativo", l: "Ativo", t: "check" }],
    novo: () => ({ id: uid("p"), nome: "", cat: "Cuidados", fornecedor: "", custo: 0, preco: 0, estoque: 0, minimo: 3, ativo: true }),
    botoes: `<button class="b" data-a="entradaEstoque">${ic("package-plus")}Entrada de mercadoria</button>`,
    // quanto o estoque rende: investido, venda prevista e ganho (antes e depois da comissão de venda do barbeiro)
    topo: () => { const ps = G().produtos.filter(p => p.ativo), inv = ps.reduce((t, p) => t + p.custo * p.estoque, 0), venda = ps.reduce((t, p) => t + p.preco * p.estoque, 0);
      const comPct = Math.max(0, ...G().profissionais.filter(p => p.ativo).map(p => +p.comissaoVenda || 0)), com = venda * comPct / 100, ganho = venda - inv, liq = ganho - com;
      return `<div class="kpis">${kpi("Investido no estoque", reais(inv), `${ps.reduce((t, p) => t + p.estoque, 0)} unidades a preço de custo`)}${kpi("Se vender tudo", reais(venda), "a preço de venda")}
        ${kpi(ganho >= 0 ? "Ganho previsto" : "Prejuízo previsto", reais(ganho), inv ? `${ganho >= 0 ? "+" : ""}${Math.round(ganho / inv * 100)}% sobre o que pagou · margem de ${venda ? Math.round(ganho / venda * 100) : 0}%` : "", ganho >= 0 ? "bom" : "ruim")}
        ${kpi(`Depois da comissão (${comPct}%)`, reais(liq), `${liq >= 0 ? "fica para a barbearia" : "prejuízo para a barbearia"} · ${reais(com)} de comissão de quem vender`, liq >= 0 ? "bom" : "ruim")}</div>`; },
    colunas: () => [["Produto", p => `<b>${esc(p.nome)}</b>`], ["Categoria", p => `<span class="tag">${esc(p.cat)}</span>`], ["Custo", p => reais(p.custo), "n"], ["Venda", p => reais(p.preco), "n"],
      ["Ganho por unidade", p => `<b class="${p.preco - p.custo >= 0 ? "pos" : "neg"}">${reais(p.preco - p.custo)}</b>`, "n"], ["Ganho sobre o custo", p => p.custo ? (v => `<span class="tag ${v >= 0 ? "ouro" : "verm"}">${v >= 0 ? "+" : ""}${v}%</span>`)(Math.round((p.preco - p.custo) / p.custo * 100)) : "—", "n"],
      ["Margem na venda", p => p.preco ? Math.round((p.preco - p.custo) / p.preco * 100) + "%" : "—", "n"], ["Estoque", p => `<span class="tag ${p.estoque <= p.minimo ? "verm" : "verde"}">${p.estoque} un.</span>`, "n"], ["Mínimo", p => p.minimo, "n"], ["Valor em estoque", p => reais(p.custo * p.estoque), "n"]] },
  promocoes: { nome: "promoção", lista: () => G().promocoes,
    campos: [{ k: "nome", l: "Nome", w: "full" }, { k: "tipo", l: "Tipo de desconto", t: "select", op: [["%", "Percentual (%)"], ["R$", "Valor fixo (R$)"]] }, { k: "valor", l: "Desconto", t: "num" },
      { k: "cupom", l: "Cupom", ph: "Ex.: VOLTA15" }, { k: "validade", l: "Válido até (vazio = sem prazo)", t: "date" }, { k: "site", l: "Mostrar no site (faixa em Serviços)", t: "check", w: "full" },
      { k: "texto", l: "Texto que aparece no site", t: "area", w: "full" }, { k: "ativo", l: "Ativa", t: "check" }],
    novo: () => ({ id: uid("pr"), nome: "", tipo: "%", valor: 10, cupom: "", validade: "", site: false, texto: "", auto: "", ativo: true }),
    validar: v => { v.cupom = v.cupom.toUpperCase().replace(/\s/g, ""); },
    colunas: () => { const usos = {}; G().comandas.forEach(c => { if (c.cupom) usos[c.cupom] = (usos[c.cupom] || 0) + 1; });
      return [["Promoção", p => `<b>${esc(p.nome)}</b>${p.auto ? ` <span class="tag az">usada em ${esc(NOME_REGRA[p.auto])}</span>` : ""}`], ["Cupom", p => p.cupom ? `<span class="tag ouro">${esc(p.cupom)}</span>` : "—"], ["Desconto", p => p.tipo === "%" ? p.valor + "%" : reais(p.valor), "n"],
        ["Validade", p => p.validade ? dBR(p.validade) : "sem prazo"], ["No site", p => SIM(p.site)], ["Usos", p => usos[p.cupom] || 0, "n"], ["Ativa", p => SIM(p.ativo)]]; } },
  pacotes: { nome: "pacote", lista: () => G().pacotes,
    // Assinaturas desativadas a pedido do dono (08/12): novos cadastros são só pacote de sessões.
    campos: [{ k: "nome", l: "Nome", w: "full" }, { k: "preco", l: "Preço do pacote (R$)", t: "money" },
      { k: "qtd", l: "Sessões (cortes) no pacote", t: "num" }, { k: "validade", l: "Validade (dias para usar)", t: "num" }, { k: "servicos", l: "Serviços que o cliente pode usar no pacote", t: "servs" },
      { k: "beneficios", l: "Benefícios (um por linha, aparecem no site)", t: "area", w: "full", rows: 4 }, { k: "site", l: "Mostrar no site (seção Clube Nobre)", t: "check" }, { k: "destaque", l: "Destacar no site", t: "check" },
      { k: "ativo", l: "Ativo (pode ser vendido)", t: "check" }],
    novo: () => ({ id: uid("pk"), nome: "", tipo: "pacote", preco: 0, qtd: 4, validade: 60, servicos: "corte-social", beneficios: "", site: false, destaque: false, proposta: false, ativo: true }),
    validar: (v, o) => { if (o.tipo === "assinatura" && v.ativo) return "Assinaturas estão desativadas. Cadastre um pacote de sessões."; if (!v.qtd || v.qtd < 1) return "Informe quantas sessões o pacote tem."; },
    topo: () => painelPacotes(),
    colunas: () => [["Pacote", p => `<b>${esc(p.nome)}</b>${p.tipo === "assinatura" ? ' <span class="tag verm">assinatura desativada</span>' : ""}`], ["Sessões", p => p.tipo === "assinatura" ? "—" : `<span class="tag">${p.qtd} sessões</span>`],
      ["Preço", p => reais(p.preco), "n"], ["Avulso sairia", p => { const av = avulsoPacote(p); return av ? `${reais(av)} <span class="pos">(−${reais(av - p.preco)})</span>` : "—"; }, "n"],
      ["Serviços", p => `<span class="sub">${esc(servNomes(p.servicos.split(",").filter(Boolean)))}</span>`], ["No site", p => SIM(p.site)], ["Vendidos", p => G().pacotesVendidos.filter(x => x.pacote === p.id).length, "n"], ["Ativo", p => SIM(p.ativo)]] },
};
function telaCadastro(chave) {
  const C = CAD[chave], st = chave === "clientes" ? Gestao.stats() : null, cols = C.colunas(st), seg = S.filtro["seg_" + chave] || "";
  let lista = C.lista(); if (seg) lista = lista.filter(c => st[c.id].segmento === seg);
  if (chave === "clientes") lista = lista.slice().sort((a, b) => st[b.id].gasto - st[a.id].gasto);
  return `<div class="ferr"><input placeholder="Buscar ${C.nome}…" data-filtra="tb_${chave}" style="width:260px">
    ${C.filtros ? `<div class="abas">${C.filtros.map(([k, t]) => `<button class="${seg === k ? "on" : ""}" data-a="segFiltro" data-c="${chave}" data-v="${k}">${t}</button>`).join("")}</div>` : ""}
    <span class="dica">${lista.length} registro(s)</span><span class="sp"></span>${C.botoes || ""}${chave === "clientes" ? `<button class="b" data-a="exportar" data-c="clientes">${ic("download")}Exportar</button>` : ""}
    <button class="b ouro" data-a="cad-novo" data-c="${chave}">${ic("plus")}Novo ${C.nome}</button></div>
  ${C.topo ? C.topo() : ""}
  <div class="cartao tw"><table class="t" id="tb_${chave}"><thead><tr>${cols.map(c => `<th class="${c[2] || ""}">${c[0]}</th>`).join("")}</tr></thead><tbody>
  ${lista.map(r => `<tr class="clic" data-a="cad-abrir" data-c="${chave}" data-id="${r.id}">${cols.map(c => `<td class="${c[2] || ""}">${c[1](r)}</td>`).join("")}</tr>`).join("") || vazio("Nada cadastrado.", cols.length)}
  </tbody></table></div>`;
}
["clientes", "fornecedores", "profissionais", "servicos", "produtos", "promocoes", "pacotes"].forEach(k => TELAS[k] = () => telaCadastro(k));
document.addEventListener("input", e => { const id = e.target.dataset.filtra; if (!id) return; const q = e.target.value.toLowerCase();
  document.querySelectorAll(`#${id} tbody tr`).forEach(tr => tr.style.display = tr.textContent.toLowerCase().includes(q) ? "" : "none"); });
A.segFiltro = d => { S.filtro["seg_" + d.c] = d.v; desenhar(); };
A["cad-abrir"] = d => { const C = CAD[d.c], o = C.lista().find(x => x.id === d.id); if (!o) return;
  if (C.abrir && !$("#mg").classList.contains("on")) return C.abrir(o.id); formCadastro(d.c, o); };
A["cad-novo"] = d => formCadastro(d.c, CAD[d.c].novo(), true);
function formCadastro(chave, o, novo) {
  const C = CAD[chave];
  modal({ titulo: `${novo ? "Novo" : "Editar"} ${C.nome}`, larga: chave === "pacotes" || chave === "profissionais", html: campos(C.campos, C.form ? C.form(o) : o) + (C.extraForm ? C.extraForm() : ""),
    botoes: [!novo && { t: "Excluir", cls: "verm", a: () => { const erro = C.excluir ? C.excluir(o) : null; if (erro) return aviso(erro); if (!confirm(`Excluir ${C.nome}?`)) return;
        if (C.remover) C.remover(o); else { const l = C.lista(); l.splice(l.indexOf(o), 1); } Gestao.salvar(); if (C.depois) C.depois(); fechar(); desenhar(); } },
      { t: "Salvar", cls: "ouro", a: () => { const v = lerCampos(C.campos); if (!v[(C.campos.find(f => f.k === "nome") || C.campos[0]).k]) return aviso("Preencha o nome.");
        const erro = C.validar ? C.validar(v, o) : null; if (erro) return aviso(erro);
        if (C.salvar) C.salvar(o, v, novo); else { Object.assign(o, v); if (novo) C.lista().push(o); }
        Gestao.salvar(); if (C.depois) C.depois(); fechar(); desenhar(); aviso(`${esc(C.nome[0].toUpperCase() + C.nome.slice(1))} salvo ✔`); } }].filter(Boolean) });
}
A.entradaEstoque = () => { const g = G(), fs = [{ k: "prod", l: "Produto", t: "select", op: () => g.produtos.map(p => [p.id, `${p.nome} (${p.estoque} un.)`]), w: "full" }, { k: "qtd", l: "Quantidade", t: "num", pad: 6 }, { k: "custo", l: "Custo unitário (R$)", t: "money" },
    { k: "pagar", l: "Lançar em contas a pagar", t: "check", pad: true }, { k: "venc", l: "Vencimento", t: "date", pad: somaDias(hojeISO(), 15) }];
  modal({ titulo: "Entrada de mercadoria", html: campos(fs), botoes: [{ t: "Dar entrada", cls: "ouro", a: () => { const v = lerCampos(fs), p = g.produtos.find(x => x.id === v.prod); if (!v.qtd) return;
    p.estoque += v.qtd; if (v.custo) p.custo = v.custo;
    if (v.pagar) g.pagar.push({ id: uid("cp"), desc: `Compra: ${v.qtd}× ${p.nome}`, fornecedor: p.fornecedor, categoria: "Produtos para revenda", valor: r2(v.qtd * p.custo), venc: v.venc, pago: null, conta: "banco" });
    Gestao.salvar(); fechar(); desenhar(); aviso(`${esc(p.nome)}: estoque agora ${p.estoque} un.`); } }] }); };
A.exportar = () => { const st = Gestao.stats(), linhas = [["Nome", "WhatsApp", "Aniversário", "Segmento", "Visitas", "Gasto", "Última visita", "Aceita mensagens"],
    ...G().clientes.map(c => [c.nome, c.fone, c.nasc, st[c.id].segmento, st[c.id].visitas, st[c.id].gasto.toFixed(2).replace(".", ","), st[c.id].ultima || "", c.optin ? "sim" : "não"])];
  baixar("clientes-meu-nobre.csv", "﻿" + linhas.map(l => l.map(x => `"${String(x).replace(/"/g, '""')}"`).join(";")).join("\n"), "text/csv"); };
function baixar(nome, txt, tipo) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: tipo })); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

/* ================================================================= TEMPO DOS SERVIÇOS: todos numa tela só (pedido do dono 09/12) */
const TEMPOS = [10, 15, 20, 30, 40, 45, 50, 60, 75, 90, 120, 150, 180, 240];
A.temposServ = () => {
  if (!PODE("cadastros")) return aviso("Sem permissão para mudar os serviços.");
  const lista = Object.values(SERV_POR_ID).slice().sort((a, b) => (a.cat || "").localeCompare(b.cat || "") || a.nome.localeCompare(b.nome));
  const opc = v => [...new Set([...TEMPOS, v])].sort((a, b) => a - b).map(m => `<option value="${m}" ${m === v ? "selected" : ""}>${m} min</option>`).join("");
  modal({ titulo: "Tempo e agendamento de cada serviço", larga: true, html: `<p class="dica" style="margin-bottom:10px">O tempo define o tamanho do horário na agenda e no site. Em <b>Agendamento</b>, escolha se o cliente marca pelo site ou se o tempo é combinado no WhatsApp (o site mostra o botão do WhatsApp no lugar dos horários). Mudou aqui, vale na hora para os próximos agendamentos.</p>
    <div class="ferr"><input placeholder="Buscar serviço…" data-filtra="tb_tempos" style="width:240px"><span class="sp"></span><span class="dica">Todos de uma vez:</span>
      <button class="b p" data-a="temposTodos" data-v="30">30 min</button><button class="b p" data-a="temposTodos" data-v="40">40 min</button></div>
    <div class="tw" style="max-height:55vh;overflow:auto"><table class="t" id="tb_tempos"><thead><tr><th>Serviço</th><th>Categoria</th><th>Tempo</th><th>Agendamento</th></tr></thead><tbody>
    ${lista.map(sv => `<tr><td><b>${esc(sv.nome)}</b>${sv.partes ? ' <span class="tag ouro">combo</span>' : ""}${sv.whats ? ' <span class="tag az">combina no WhatsApp</span>' : ""}${sv.ativo === false ? ' <span class="tag">inativo</span>' : ""}</td>
      <td><span class="tag">${esc(sv.cat || "")}</span></td><td><select data-tempo="${esc(sv.id)}">${opc(+sv.dur || 30)}</select></td>
      <td>${sv.partes ? '<span class="dica">pelo site</span>' : `<select data-whats="${esc(sv.id)}"><option value="0" ${sv.whats ? "" : "selected"}>Pelo site</option><option value="1" ${sv.whats ? "selected" : ""}>Combinar no WhatsApp</option></select>`}</td></tr>`).join("")}</tbody></table></div>`,
    botoes: [{ t: "Cancelar", a: fechar }, { t: "Salvar tempos", cls: "ouro", a: () => {
      const g = G(); let n = 0;
      document.querySelectorAll("[data-tempo]").forEach(el => { const sv = SERV_POR_ID[el.dataset.tempo], m = +el.value; if (!sv || !(m >= 5 && m <= 480) || m === +sv.dur) return;
        sv.dur = m; n++; if (!g.servicosExtra.includes(sv)) g.servicos[sv.id] = { ...(g.servicos[sv.id] || {}), dur: m }; });
      document.querySelectorAll("[data-whats]").forEach(el => { const sv = SERV_POR_ID[el.dataset.whats], w = el.value === "1"; if (!sv || sv.partes || !!sv.whats === w) return;
        sv.whats = w; n++; if (!g.servicosExtra.includes(sv)) g.servicos[sv.id] = { ...(g.servicos[sv.id] || {}), whats: w }; });
      Gestao.salvar("servicos"); fechar(); desenhar(); aviso(n ? `${n} serviço(s) atualizado(s) ✔` : "Nada mudou."); } }] });
};
A.temposTodos = d => document.querySelectorAll("#tb_tempos tbody tr").forEach(tr => { if (tr.style.display === "none") return; const el = tr.querySelector("[data-tempo]"); if (el) el.value = d.v; });

/* ================================================================= CLUBE NOBRE: controle de uso dos pacotes */
function avulsoPacote(p) { const ids = (p.servicos || "").split(",").filter(id => SERV_POR_ID[id]); if (!ids.length || p.tipo !== "pacote") return 0;
  return Math.min(...ids.map(id => SERV_POR_ID[id].preco)) * p.qtd; }
function painelPacotes() {
  const g = G(), f = S.filtro.pacF || "ativos", lista = Gestao.pacotesVendidos(f), todos = Gestao.pacotesVendidos("todos"), mes = hojeISO().slice(0, 7);
  const ativos = todos.filter(x => x.situacao === "Ativo"), vence7 = ativos.filter(x => x.venc <= somaDias(hojeISO(), 7));
  const usosMes = todos.reduce((t, x) => t + (x.usos || []).filter(u => u.data.slice(0, 7) === mes).length, 0);
  const vendaveis = g.pacotes.filter(p => p.tipo === "pacote"), ligados = vendaveis.filter(p => p.ativo && p.site);
  const chave = `<div class="pn cartao pac-chave" style="margin-bottom:14px;display:flex;align-items:center;gap:14px;flex-wrap:wrap;border-color:${ligados.length ? "#2f5a44" : "var(--ouro3)"}">
    <span style="font-size:1.6rem">${ligados.length ? "🟢" : "⏸️"}</span>
    <div style="flex:1;min-width:220px"><b>${ligados.length ? `Pacotes LIGADOS: ${ligados.length} à venda no site e no balcão` : "Pacotes DESLIGADOS: não aparecem no site e não são vendidos"}</b>
      <div class="dica">${vendaveis.map(p => esc(p.nome) + " " + reais(p.preco)).join(" · ") || "Nenhum pacote cadastrado."}</div></div>
    ${PODE("cadastros") && vendaveis.length ? `<button class="b ${ligados.length ? "verm" : "verde"}" data-a="pacChave" data-v="${ligados.length ? "0" : "1"}">${ic("power")}${ligados.length ? "Desligar pacotes" : "Ligar pacotes"}</button>` : ""}</div>`;
  return `${chave}<div class="kpis">${kpi("Pacotes ativos", ativos.length, `${ativos.reduce((t, x) => t + x.saldo, 0)} sessões a usar`)}${kpi("Vendidos no mês", todos.filter(x => x.data.slice(0, 7) === mes).length, reais(todos.filter(x => x.data.slice(0, 7) === mes).reduce((t, x) => t + (x.valor || x.pk.preco || 0), 0)))}
    ${kpi("Usos no mês", usosMes, "cortes feitos pelo pacote")}${kpi("Vencem em 7 dias", vence7.length, vence7.length ? "avise o cliente" : "nenhum", vence7.length ? "alerta" : "")}</div>
  <div class="pn cartao" style="margin-bottom:14px"><h3>${ic("ticket")} Controle de uso dos pacotes <span class="d">saldo, quem atendeu e quando</span></h3>
    <div class="ferr"><div class="abas">${[["ativos", "Ativos"], ["encerrados", "Usados ou vencidos"], ["todos", "Todos"]].map(([k, t]) => `<button class="${f === k ? "on" : ""}" data-a="pacF" data-v="${k}">${t}</button>`).join("")}</div>
      <input placeholder="Buscar cliente…" data-filtra="tb_pacv" style="width:200px"><span class="sp"></span><button class="b ouro" data-a="pacVender">${ic("plus")}Vender pacote</button></div>
    <div class="tw"><table class="t" id="tb_pacv"><thead><tr><th>Cliente</th><th>Pacote</th><th>Comprado</th><th>Vendido por</th><th>Uso</th><th class="n">Saldo</th><th>Vence</th><th>Situação</th><th></th></tr></thead><tbody>
    ${lista.map(x => { const tot = x.total || x.pk.qtd || (x.usados + x.saldo), pct = tot ? Math.round(x.usados / tot * 100) : 0;
      return `<tr><td><b>${esc(x.cli.nome)}</b><div class="dica">${esc(x.cli.fone || "")}</div></td><td>${esc(x.pk.nome || "—")}</td><td>${dC(x.data)}</td><td>${esc(x.vendedor ? nomeProf(x.vendedor) : "—")}</td>
        <td><div class="uso"><i style="width:${pct}%"></i></div><span class="dica">${x.usados} de ${tot} usados</span></td><td class="n"><b class="${x.saldo ? "ouro" : ""}">${x.saldo > 900 ? "∞" : x.saldo}</b></td>
        <td>${dBR(x.venc)}</td><td><span class="tag ${x.situacao === "Ativo" ? "verde" : x.situacao === "Vencido" ? "verm" : ""}">${x.situacao}</span></td>
        <td class="n"><button class="b p" data-a="pacHist" data-id="${x.id}">${ic("history")}Histórico</button>${x.situacao === "Ativo" ? ` <button class="b p verde" data-a="pacUsar" data-id="${x.id}">Registrar uso</button>` : ""}
          ${x.situacao === "Ativo" && x.venc <= somaDias(hojeISO(), 7) ? ` <a class="b p wa" target="_blank" href="${waLink(x.cli.fone, `Oi, ${(x.cli.nome || "").split(" ")[0]}! Seu ${x.pk.nome} na Meu Nobre ainda tem ${x.saldo} corte(s) e vence em ${dC(x.venc)}. Bora agendar? ${Gestao.siteUrl()}`)}">Avisar</a>` : ""}</td></tr>`; }).join("") || vazio("Nenhum pacote aqui.", 9)}
    </tbody></table></div></div>
  <h3 style="font-size:.92rem;margin:4px 0 10px">Pacotes à venda</h3>`;
}
A.pacF = d => { S.filtro.pacF = d.v; desenhar(); };
// liga ou desliga todos os pacotes de sessões de uma vez (site + venda). Quem já comprou continua usando o saldo.
A.pacChave = d => { if (!PODE("cadastros")) return; const liga = d.v === "1", lista = G().pacotes.filter(p => p.tipo === "pacote");
  if (!confirm(liga ? `Ligar ${lista.length} pacote(s)? Eles aparecem no site e podem ser vendidos no balcão.` : "Desligar os pacotes? Eles saem do site e param de ser vendidos. Quem já comprou continua usando o saldo.")) return;
  lista.forEach(p => { p.ativo = liga; p.site = liga; }); Gestao.salvar("pacotes"); desenhar(); aviso(liga ? "Pacotes ligados ✔ Já aparecem no site." : "Pacotes desligados."); };
A.pacHist = d => { const x = Gestao.pacotesVendidos("todos").find(y => y.id === d.id); if (!x) return;
  modal({ titulo: `${esc(x.pk.nome)} · ${esc(x.cli.nome)}`, html: `<div class="kpis">${kpi("Comprado", dC(x.data), x.vendedor ? "por " + esc(nomeProf(x.vendedor)) : "")}${kpi("Usados", x.usados)}${kpi("Saldo", x.saldo > 900 ? "∞" : x.saldo)}${kpi("Vence", dC(x.venc), x.situacao)}</div>
    <table class="t"><thead><tr><th>#</th><th>Data</th><th>Hora</th><th>Serviço</th><th>Barbeiro</th><th></th></tr></thead><tbody>
    ${(x.usos || []).map((u, i) => `<tr><td>${i + 1}</td><td>${dBR(u.data)}</td><td>${hhmm(u.hora || 0)}</td><td>${esc(u.servico)}</td><td>${esc(nomeProf(u.prof))}</td><td class="n">${u.comanda ? `<button class="b p" data-a="ver-comanda" data-id="${u.comanda}">Comanda</button>` : ""}</td></tr>`).join("") || vazio("Ainda não usou.", 6)}</tbody></table>`,
    botoes: [x.situacao === "Ativo" && { t: "Registrar uso", cls: "verde", a: () => A.pacUsar({ id: x.id }) }, { t: "Fechar", cls: "ouro", a: fechar }].filter(Boolean) }); };
// registrar uso = abre uma comanda já com o corte do pacote (R$ 0 para o cliente; comissão do barbeiro pelo valor da sessão)
A.pacUsar = d => { const g = G(), pv = g.pacotesVendidos.find(y => y.id === d.id), pk = pv && g.pacotes.find(k => k.id === pv.pacote), cli = pv && Gestao.cliente(pv.clienteId); if (!pv || !pk) return;
  const sid = pk.servicos.split(",").filter(Boolean)[0], s = SERV_POR_ID[sid] || { id: sid, nome: "Corte" };
  const c = Gestao.novaComanda({ clienteId: pv.clienteId, clienteNome: cli ? cli.nome : "Cliente" });
  c.itens.push({ tipo: "pac", id: s.id, nome: s.nome + " (pacote)", qtd: 1, preco: 0, custo: 0, ref: pv.id, valorRef: r2(pk.preco / pk.qtd) });
  abrirComanda(c); aviso("Escolha o barbeiro que atendeu e feche a comanda: o saldo baixa sozinho."); };
A.pacVender = () => { const g = G(), pks = g.pacotes.filter(p => p.ativo && p.tipo === "pacote"); if (!pks.length) return aviso("Cadastre um pacote ativo primeiro.");
  modal({ titulo: "Vender pacote", html: `<div class="form">${seletorCliente()}</div><div class="form" style="margin-top:10px">${campo({ k: "pk", l: "Pacote", t: "select", op: pks.map(p => [p.id, `${p.nome} · ${reais(p.preco)}`]) })}</div>
    <p class="dica" style="margin-top:8px">Abre a comanda com o pacote. Escolha quem vendeu (ganha a comissão de venda) e a forma de pagamento.</p>`,
    botoes: [{ t: "Abrir comanda", cls: "ouro", a: () => { const cli = lerCliente(); if (cli === false) return; if (!cli) return aviso("Escolha ou cadastre o cliente.");
      const pk = g.pacotes.find(p => p.id === lerCampos([{ k: "pk" }]).pk), c = Gestao.novaComanda({ clienteId: cli.id, clienteNome: cli.nome });
      c.itens.push({ tipo: "venda-pac", id: pk.id, nome: pk.nome, qtd: 1, preco: pk.preco, custo: 0 }); abrirComanda(c); } }] }); };

/* ================================================================= EQUIPE E SENHAS (dono cria usuários e troca senhas) */
const PERFIS_DONO = ["Barbeiro", "Recepção", "Gerente"];
TELAS.equipe = () => {
  const g = G(), admin = S.user.perfil === "Administrador";
  const lista = g.usuarios.filter(u => admin || u.perfil !== "Administrador");
  return `<div class="aviso">${ic("key-round")}<span><b>Barbeiros</b> entram no <a href="painel.html" target="_blank" style="color:var(--ouro2)">app do barbeiro</a> e veem só a própria agenda, previsto, comissão e relatório. <b>Recepção</b> e <b>Gerente</b> entram aqui no sistema.
    Aqui você cria os acessos, troca as senhas e bloqueia quem saiu. Cada pessoa pode trocar a própria senha depois de entrar.</span></div>
  <div class="ferr"><span class="sp"></span><button class="b" data-a="minhaSenha">${ic("lock")}Trocar minha senha</button><button class="b ouro" data-a="acNovo">${ic("user-plus")}Novo acesso</button></div>
  <div class="cartao tw"><table class="t"><thead><tr><th>Pessoa</th><th>Usuário</th><th>Perfil</th><th>Entra em</th><th>Senha trocada</th><th>Ativo</th><th></th></tr></thead><tbody>
  ${lista.map(u => { const p = u.prof ? Gestao.prof(u.prof) : null, pode = admin || u.perfil !== "Dono" || u.id === S.user.id;
    return `<tr><td><span style="display:flex;gap:8px;align-items:center">${p ? fotoProf(p, "av mini") : `<span class="av mini">${iniciais(u.nome)}</span>`}<b>${esc(u.nome)}</b></span></td><td>${esc(u.login)}</td>
      <td><span class="tag ${u.perfil === "Administrador" ? "verm" : u.perfil === "Dono" ? "ouro" : u.perfil === "Barbeiro" ? "az" : ""}">${esc(u.perfil)}</span></td>
      <td class="sub">${u.perfil === "Barbeiro" ? "App do barbeiro" : "Sistema da barbearia"}</td><td class="sub">${u.trocadaEm ? dC(u.trocadaEm) : "—"}</td><td>${SIM(u.ativo)}</td>
      <td class="n">${pode ? `<button class="b p" data-a="acSenha" data-id="${u.id}">${ic("key-round")}Nova senha</button> <button class="b p" data-a="acEditar" data-id="${u.id}">${ic("pencil")}</button>` : ""}</td></tr>`; }).join("")}</tbody></table></div>`;
};
function formAcesso(u, novo) {
  const g = G(), admin = S.user.perfil === "Administrador", perfis = admin ? [...Object.keys(PERFIS), "Personalizado"] : u.perfil === "Dono" ? ["Dono"] : PERFIS_DONO;
  const livres = g.profissionais.filter(p => !Gestao.usuarioDoProf(p.id) || p.id === u.prof);
  const fs = [{ k: "nome", l: "Nome" }, { k: "login", l: "Usuário (login)", ph: "ex.: vinicius" }, { k: "senha", l: "Senha", t: "password", ph: novo ? "mínimo 4 caracteres" : "em branco: mantém" },
    { k: "perfil", l: "Perfil", t: "select", op: perfis.map(x => [x, x]) },
    { k: "prof", l: "Profissional (só para perfil Barbeiro)", t: "select", op: [["", "—"], ...livres.map(p => [p.id, p.nome])] },
    ...(admin ? [{ k: "permissoes", l: "Pode acessar (vale no perfil Personalizado)", t: "perms" }] : []), { k: "ativo", l: "Ativo (pode entrar)", t: "check" }];
  const unico = p => u.perfil === p && g.usuarios.filter(x => x.perfil === p && x.ativo).length < 2;
  modal({ titulo: novo ? "Novo acesso" : `Acesso de ${esc(u.nome)}`, html: campos(fs, { ...u, senha: "" }) + `<p class="dica" style="margin-top:10px">Barbeiro: escolha o profissional. Ele vê só a agenda e os números dele.</p>`, botoes: [
    !novo && u.id !== S.user.id && { t: "Excluir", cls: "verm", a: () => { if (unico("Administrador") || unico("Dono")) return aviso("Precisa existir ao menos um Dono e um Administrador.");
      if (!confirm(`Excluir o acesso de ${u.nome}?`)) return; g.usuarios = g.usuarios.filter(x => x !== u); Gestao.salvar(); fechar(); desenhar(); } },
    { t: "Salvar", cls: "ouro", a: () => { const v = lerCampos(fs);
      if (v.perfil === "Barbeiro" && !v.prof) return aviso("Escolha o profissional deste barbeiro.");
      if (!novo && (unico("Administrador") || unico("Dono")) && (v.perfil !== u.perfil || !v.ativo)) return aviso("Este é o único acesso desse perfil: mantenha o perfil e ativo.");
      const p = v.prof ? Gestao.prof(v.prof) : null;
      const erro = Gestao.definirAcesso(u, { ...v, nome: v.nome || (p && p.nome), prof: v.perfil === "Barbeiro" ? v.prof : undefined }); if (erro) return aviso(erro);
      if (v.perfil !== "Barbeiro") delete u.prof; fechar(); desenhar(); aviso("Acesso salvo ✔"); } }].filter(Boolean) });
}
A.acNovo = () => formAcesso({ id: uid("u"), nome: "", login: "", senha: "", perfil: "Barbeiro", permissoes: [], ativo: true }, true);
A.acEditar = d => formAcesso(G().usuarios.find(u => u.id === d.id));
A.acSenha = d => { const u = G().usuarios.find(x => x.id === d.id), fs = [{ k: "senha", l: `Nova senha de ${u.nome}`, t: "password", ph: "mínimo 4 caracteres" }, { k: "senha2", l: "Repita a senha", t: "password" }];
  modal({ titulo: "Definir nova senha", html: campos(fs) + `<p class="dica" style="margin-top:8px">Passe a senha para a pessoa pessoalmente ou pelo WhatsApp dela. Ela pode trocar depois de entrar.</p>`,
    botoes: [{ t: "Salvar senha", cls: "ouro", a: () => { const v = lerCampos(fs); if (!v.senha || v.senha.length < 4) return aviso("Informe a nova senha (mínimo 4 caracteres)."); if (v.senha !== v.senha2) return aviso("As senhas não conferem.");
      const erro = Gestao.definirAcesso(u, { ...u, senha: v.senha, prof: u.prof }); if (erro) return aviso(erro); fechar(); desenhar(); aviso(`Senha de ${esc(u.nome)} trocada ✔`); } }] }); };
A.minhaSenha = () => { const fs = [{ k: "atual", l: "Senha atual", t: "password" }, { k: "nova", l: "Nova senha", t: "password" }, { k: "nova2", l: "Repita a nova senha", t: "password" }];
  modal({ titulo: "Trocar minha senha", html: campos(fs), botoes: [{ t: "Trocar", cls: "ouro", a: () => { const v = lerCampos(fs); if (v.nova !== v.nova2) return aviso("As senhas novas não conferem.");
    const erro = Gestao.trocarSenha(S.user.id, v.atual, v.nova); if (erro) return aviso(erro); fechar(); aviso("Senha trocada ✔"); } }] }); };

/* ================================================================= MEU NEGÓCIO */
TELAS.apresentacao = () => {
  const n = G().negocio, ordem = [1, 2, 3, 4, 5, 6, 0];
  const fs = [{ k: "nome", l: "Nome da barbearia" }, { k: "slogan", l: "Slogan" }, { k: "endereco", l: "Endereço completo", w: "full" }, { k: "referencia", l: "Ponto de referência", ph: "Perto do..." },
    { k: "cidade", l: "Bairro · cidade" }, { k: "whatsapp", l: "WhatsApp da barbearia (com DDD)", t: "tel", ph: "(92) 9 0000-0000" }, { k: "instagram", l: "Link do Instagram" },
    { k: "google", l: "Link de avaliações no Google" }, { k: "cnpj", l: "CNPJ (opcional)" }, { k: "sobre", l: "Texto “A barbearia” do site", t: "area", w: "full", rows: 3 }];
  return `<div class="aviso">${ic("globe")}<span>Tudo aqui aparece no site do cliente: nome, endereço, WhatsApp que recebe os agendamentos, horários e as fotos da galeria. Salvou, o site já mostra.</span></div>
  <div class="g2"><div class="pn cartao"><h3>${ic("store")} Dados da barbearia</h3>${campos(fs, n)}
      ${!n.whatsapp ? `<p class="tag verm" style="margin-top:10px;display:inline-block">Falta o WhatsApp: sem ele o cliente escolhe o contato na hora de enviar.</p>` : ""}
      <h3 style="margin-top:20px">${ic("clock")} Horário de funcionamento</h3>
      <table class="t"><tbody>${ordem.map(i => { const h = n.horarios[i]; return `<tr><td>${DIAS_LONGOS[i]}</td><td><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="hA${i}" ${h ? "checked" : ""}>aberto</label></td>
        <td><input type="time" id="hI${i}" value="${h ? hhmm(h[0]) : "10:00"}" step="900"></td><td><input type="time" id="hF${i}" value="${h ? hhmm(h[1]) : "21:00"}" step="900"></td></tr>`; }).join("")}</tbody></table>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px"><a class="b" href="index.html" target="_blank">${ic("external-link")}Ver o site</a><button class="b ouro" data-a="salvarNegocio">${ic("save")}Salvar</button></div></div>
    <div class="pn cartao"><h3>${ic("images")} Galeria do site <span class="d">${n.galeria.length} fotos · ordem de exibição</span></h3>
      <div style="display:grid;gap:8px">${n.galeria.map((f, i) => `<div style="display:flex;gap:10px;align-items:center"><img src="assets/fotos/${f.arq}" style="width:54px;height:54px;object-fit:cover;border-radius:8px" alt="">
        <input value="${esc(f.cap)}" data-ch="galCap" data-i="${i}" style="flex:1"><button class="b p" data-a="galMover" data-i="${i}" title="Subir">${ic("arrow-up")}</button><button class="b p verm" data-a="galTira" data-i="${i}" title="Tirar do site">${ic("trash-2")}</button></div>`).join("")}</div>
      <p class="dica" style="margin-top:10px">Para colocar fotos novas: Marketing → Instagram → Replicar → Galeria do site.</p></div></div>`;
};
A.salvarNegocio = () => {
  const n = G().negocio, fs = ["nome", "slogan", "endereco", "referencia", "cidade", "whatsapp", "instagram", "google", "cnpj", "sobre"].map(k => ({ k, t: k === "sobre" ? "area" : "text" }));
  Object.assign(n, lerCampos(fs));
  [0, 1, 2, 3, 4, 5, 6].forEach(i => { const m = s => { const [a, b] = s.split(":").map(Number); return a * 60 + b; };
    n.horarios[i] = $("#hA" + i).checked ? [m($("#hI" + i).value), m($("#hF" + i).value)] : null; });
  Gestao.salvar(); Object.assign(CONFIG, { horarios: n.horarios, endereco: n.endereco, nome: n.nome }); desenhar(); aviso("Salvo ✔ O site já mostra as mudanças.");
};
A.galCap = (d, el) => { G().negocio.galeria[+d.i].cap = el.value; Gestao.salvar(); };
A.galMover = d => { const l = G().negocio.galeria, i = +d.i; if (i > 0) { [l[i - 1], l[i]] = [l[i], l[i - 1]]; Gestao.salvar(); desenhar(); } };
A.galTira = d => { const g = G(), f = g.negocio.galeria.splice(+d.i, 1)[0]; const p = g.instagram.posts.find(x => x.arq === f.arq); if (p) p.replicado.site = false; Gestao.salvar(); desenhar(); };

TELAS.usuarios = () => {
  const g = G();
  return `<div class="aviso">${ic("shield-check")}<span>Cada pessoa entra com o próprio usuário. O perfil define o que ela vê: o <b>Dono</b> vê operação, financeiro, marketing e cadastros, e cria acessos e troca senhas em Cadastros → Equipe e senhas; a recepção não vê o financeiro. <b>Meu negócio</b> (site, configurações e backup) é só do <b>Administrador</b> do sistema. Os barbeiros entram no app do barbeiro com usuário e senha.</span></div>
  <div class="ferr"><span class="sp"></span><button class="b ouro" data-a="usuNovo">${ic("user-plus")}Novo usuário</button></div>
  <div class="cartao tw"><table class="t"><thead><tr><th>Nome</th><th>Usuário</th><th>Perfil</th><th>Pode acessar</th><th>Ativo</th></tr></thead><tbody>
  ${g.usuarios.map(u => `<tr class="clic" data-a="usuEditar" data-id="${u.id}"><td><b>${esc(u.nome)}</b></td><td>${esc(u.login)}</td><td><span class="tag ${u.perfil === "Administrador" ? "verm" : u.perfil === "Dono" ? "ouro" : ""}">${esc(u.perfil)}</span></td>
    <td class="sub">${u.permissoes.map(p => (PERMISSOES.find(x => x[0] === p) || [, p])[1]).join(" · ")}</td><td>${SIM(u.ativo)}</td></tr>`).join("")}</tbody></table></div>
  <div class="pn cartao" style="margin-top:14px"><h3>${ic("table")} Perfis prontos</h3><table class="t"><thead><tr><th>Área</th>${Object.keys(PERFIS).map(p => `<th>${p}</th>`).join("")}</tr></thead><tbody>
    ${PERMISSOES.map(([k, t]) => `<tr><td>${t}</td>${Object.values(PERFIS).map(l => `<td>${l.includes(k) ? "✓" : "—"}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
};
function formUsuario(u, novo) {
  const fs = [{ k: "nome", l: "Nome" }, { k: "login", l: "Usuário (login)" }, { k: "senha", l: "Senha", t: "password", ph: novo ? "mínimo 4 caracteres" : "deixe em branco para manter" }, { k: "perfil", l: "Perfil", t: "select", op: [...Object.keys(PERFIS), "Personalizado"].map(x => [x, x]) },
    { k: "permissoes", l: "Pode acessar (vale no perfil Personalizado)", t: "perms" }, { k: "ativo", l: "Ativo", t: "check" }];
  const unico = p => u.perfil === p && G().usuarios.filter(x => x.perfil === p && x.ativo).length < 2;
  modal({ titulo: novo ? "Novo usuário" : "Editar usuário", html: campos(fs, { ...u, senha: "" }), botoes: [
    !novo && { t: "Excluir", cls: "verm", a: () => { const g = G(); if (unico("Administrador")) return aviso("Precisa existir ao menos um Administrador."); if (unico("Dono")) return aviso("Precisa existir ao menos um Dono.");
      g.usuarios = g.usuarios.filter(x => x !== u); Gestao.salvar(); fechar(); desenhar(); } },
    { t: "Salvar", cls: "ouro", a: () => { const v = lerCampos(fs); v.login = v.login.toLowerCase(); if (!v.nome || !v.login || (novo || v.senha) && v.senha.length < 4) return aviso("Nome, usuário e senha (mínimo 4).");
      if (G().usuarios.some(x => x.login === v.login && x !== u)) return aviso("Esse usuário já existe.");
      if (!novo && unico("Administrador") && (v.perfil !== "Administrador" || !v.ativo)) return aviso("Este é o único Administrador: mantenha o perfil e ativo.");
      if (v.perfil !== "Personalizado") v.permissoes = PERFIS[v.perfil]; if (!v.permissoes.includes("inicio")) v.permissoes.unshift("inicio");
      const senhaNova = v.senha; if (window.Servidor && senhaNova && Servidor.senhaFraca(senhaNova)) return aviso(Servidor.senhaFraca(senhaNova));
      if (v.senha) { v.senhaH = window.Servidor ? "no-servidor" : Gestao.hashSenha(v.senha); } delete v.senha;
      Object.assign(u, v); if (v.senhaH) u.senha = ""; if (novo) G().usuarios.push(u); Gestao.salvar();
      if (window.Servidor && senhaNova) { const e = Servidor.definirSenha(u.id, senhaNova); if (e) return aviso(e); }
      fechar(); desenhar(); aviso("Usuário salvo ✔"); } }].filter(Boolean) });
}
// a tela do administrador usa o mesmo formulário da Equipe (com todos os perfis liberados)
A.usuNovo = () => formAcesso({ id: uid("u"), nome: "", login: "", senha: "", perfil: "Recepção", permissoes: PERFIS["Recepção"], ativo: true }, true);
A.usuEditar = d => formAcesso(G().usuarios.find(u => u.id === d.id));

TELAS.configuracoes = () => {
  const g = G(), c = g.config;
  const fs = [{ k: "h1", l: "Agenda online", t: "h4" }, { k: "antecedencia", l: "Antecedência mínima para agendar (min)", t: "num" }, { k: "passo", l: "Intervalo entre horários (min)", t: "select", op: [[10, "10"], [15, "15"], [20, "20"], [30, "30"]] },
    { k: "diasAFrente", l: "Quantos dias o cliente vê na agenda", t: "num" }, { k: "tolerancia", l: "Tolerância de atraso (min)", t: "num", dica: "Depois disso o atendimento aparece como Atrasado." },
    { k: "h2", l: "Comissão e fidelidade", t: "h4" }, { k: "comissaoPadrao", l: "Comissão padrão sobre serviços (%)", t: "num" }, { k: "comissaoVendaPadrao", l: "Comissão padrão sobre vendas (%)", t: "num" }, { k: "fidAtivo", l: "Cartão fidelidade ativo", t: "check" },
    { k: "fidMeta", l: "Visitas para ganhar o prêmio", t: "num" }, { k: "fidPremio", l: "Prêmio" },
    { k: "h5", l: "Área do cliente", t: "h4" }, { k: "contaFid", l: "Cartão fidelidade só para quem cria conta no site", t: "check", w: "full" },
    { k: "contaDesc", l: "Desconto de boas-vindas ao criar conta (%)", t: "num", dica: "Vale uma vez, no próximo atendimento. 0 = sem desconto." },
    { k: "h3", l: "Avisos", t: "h4" }, { k: "avaliacaoAuto", l: "Pedir avaliação ao fechar a comanda", t: "check" }, { k: "somNovo", l: "Tocar som quando chega agendamento do site", t: "check" },
    { k: "h6", l: "Suporte (quem recebe os pedidos de alteração do dono)", t: "h4" }, { k: "supNome", l: "Nome do suporte" }, { k: "supWhats", l: "WhatsApp do suporte", t: "tel", ph: "(92) 9 0000-0000" }];
  const cc = c.conta || {}, sp = c.suporte || {};
  const val = { ...c, fidAtivo: c.fidelidade.ativo, fidMeta: c.fidelidade.meta, fidPremio: c.fidelidade.premio, contaFid: cc.fidSoCadastrados, contaDesc: cc.descontoCadastro || 0, supNome: sp.nome, supWhats: sp.whatsapp };
  return `<div class="g2"><div class="pn cartao">${campos(fs, val)}
      <h3 style="margin-top:20px">${ic("credit-card")} Formas de pagamento e maquininha</h3>
      <div class="aviso" style="margin:6px 0 10px">${ic("lock")}<span><b>Taxas fixas</b> da maquininha: ${esc(TAXAS_MAQUININHA.fonte)}. Débito ${String(TAXAS_MAQUININHA.debito).replace(".", ",")}% · crédito à vista ${String(TAXAS_MAQUININHA.credito).replace(".", ",")}% · crédito em 12x ${String(TAXAS_MAQUININHA.credito12).replace(".", ",")}%.
        Elas saem do valor que cai na conta (Contas a receber) e aparecem no Resultado do mês. ${S.taxasEdit ? "" : `<button class="b p" data-a="taxasEditar">Mudar taxas</button>`}</span></div>
      <table class="t"><thead><tr><th>Forma</th><th class="n">Taxa %</th><th class="n">Cai em (dias)</th><th>Entra na conta</th></tr></thead><tbody>
      ${c.formas.map((f, i) => `<tr><td>${esc(f.nome)}${f.fixa ? ` <span class="tag ouro">fixa</span>` : ""}</td><td class="n"><input type="number" step="0.01" value="${f.taxa}" id="fx${i}" style="width:80px" ${f.fixa && !S.taxasEdit ? "readonly title=\"Taxa fixa da maquininha\"" : ""}></td><td class="n"><input type="number" value="${f.prazo}" id="fp${i}" style="width:70px"></td>
        <td><select id="fc${i}">${g.contas.map(ct => `<option value="${ct.id}" ${f.conta === ct.id ? "selected" : ""}>${esc(ct.nome)}</option>`).join("")}</select></td></tr>`).join("")}</tbody></table>
      <div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="b ouro" data-a="salvarCfg">${ic("save")}Salvar configurações</button></div></div>
    <div><div class="pn cartao" style="margin-bottom:14px"><h3>${ic("monitor")} Instalar no computador da barbearia</h3><ol class="dica" style="margin-left:18px;display:grid;gap:6px;font-size:.84rem">
        <li>Abra este sistema no Edge ou Chrome.</li><li>Menu ⋯ → <b>Aplicativos → Instalar este site como aplicativo</b>.</li><li>Ele ganha ícone na área de trabalho e abre em janela própria, como um programa.</li>
        <li>Clique no 🔔 do topo e permita as notificações: cada agendamento do site apita no computador.</li></ol>
        <p class="dica" style="margin-top:10px">Os dados ficam na nuvem (no sistema real). Se o computador quebrar, é só entrar de outro.</p></div>
      <div class="pn cartao"><h3>${ic("database")} Dados</h3><p class="dica" style="margin-bottom:10px">Cópia completa de clientes, comandas e financeiro.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="b" data-a="backup">${ic("download")}Baixar cópia (backup)</button><label class="b" style="cursor:pointer">${ic("upload")}Restaurar<input type="file" accept=".json" data-ch="restaurar" hidden></label>
        <button class="b verm" data-a="reiniciar">${ic("rotate-ccw")}Reiniciar demonstração</button></div></div></div></div>`;
};
A.salvarCfg = () => {
  const g = G(), c = g.config, v = lerCampos(["antecedencia", "diasAFrente", "tolerancia", "comissaoPadrao", "comissaoVendaPadrao", "fidMeta", "contaDesc"].map(k => ({ k, t: "num" })).concat([{ k: "passo", t: "num" }, { k: "fidPremio" }, { k: "supNome" }, { k: "supWhats" }, { k: "fidAtivo", t: "check" }, { k: "contaFid", t: "check" }, { k: "avaliacaoAuto", t: "check" }, { k: "somNovo", t: "check" }]));
  c.conta = { fidSoCadastrados: v.contaFid, descontoCadastro: Math.max(0, Math.min(50, v.contaDesc)) }; c.suporte = { nome: v.supNome || "Suporte do sistema", whatsapp: v.supWhats };
  Object.assign(c, { antecedencia: v.antecedencia, passo: v.passo, diasAFrente: v.diasAFrente, tolerancia: v.tolerancia, comissaoPadrao: v.comissaoPadrao, comissaoVendaPadrao: v.comissaoVendaPadrao, avaliacaoAuto: v.avaliacaoAuto, somNovo: v.somNovo });
  S.taxasEdit = false;
  c.fidelidade = { ativo: v.fidAtivo, meta: Math.max(2, v.fidMeta), premio: v.fidPremio };
  c.formas.forEach((f, i) => { f.taxa = +$("#fx" + i).value || 0; f.prazo = +$("#fp" + i).value || 0; f.conta = $("#fc" + i).value; });
  Object.assign(CONFIG, { antecedencia: c.antecedencia, passo: c.passo, diasAFrente: c.diasAFrente, tolerancia: c.tolerancia });
  Gestao.salvar(); desenhar(); aviso("Configurações salvas ✔");
};
A.taxasEditar = () => { if (!confirm("As taxas são as do contrato da maquininha. Só mude se a operadora mudou o contrato. Continuar?")) return; S.taxasEdit = true; desenhar(); };
A.backup = () => baixar(`meu-nobre-backup-${hojeISO()}.json`, JSON.stringify({ gestao: G(), agenda: banco() }), "application/json");
A.restaurar = (d, el) => { const f = el.files[0]; if (!f) return; if (window.Servidor) return aviso("No sistema real o backup é restaurado no servidor, pelo suporte."); f.text().then(t => { try { const o = JSON.parse(t); if (!o.gestao || !o.gestao.clientes) throw 0;
  // backup restaurado vale como está: marca os ajustes únicos para não trocarem os produtos nem a foto que vieram nele
  o.gestao.ajustes = { ...(o.gestao.ajustes || {}), vinicius: 1, estoque0712: 1, bluefit: 1 };
  localStorage.setItem(GKEY, JSON.stringify(o.gestao)); if (o.agenda) localStorage.setItem(CHAVE, JSON.stringify(o.agenda)); location.reload(); } catch { aviso("Arquivo inválido."); } }); };
A.reiniciar = () => { if (confirm("Apagar tudo e voltar a demonstração ao início?")) { Gestao.reiniciar(); location.reload(); } };

/* ================================================================= SUPORTE (dono pede, administrador executa) */
const TIPOS_SOL = ["Site: textos, fotos ou horários", "Preços e serviços do site", "Usuários e acessos", "Configurações e taxas", "Relatório ou ajuste no sistema", "Erro / algo não funciona", "Outro"];
const corSol = s => ({ Aberta: "verm", "Em andamento": "ouro", "Concluída": "verde" }[s] || "");
TELAS.suporte = () => {
  const g = G(), meus = (g.solicitacoes || []).filter(s => s.usuario === S.user.nome), sp = g.config.suporte || {};
  return `<div class="aviso">${ic("life-buoy")}<span>Mudanças no site, nos usuários, nas configurações e cópias de segurança ficam com o <b>${esc(sp.nome || "suporte do sistema")}</b>, dentro do plano mensal. Descreva o que precisa: o pedido fica registrado aqui e você acompanha o andamento.</span></div>
  <div class="g2"><div class="pn cartao"><h3>${ic("send")} Novo pedido</h3>
    <div class="form"><label class="full">O que mudar<select id="solTipo">${TIPOS_SOL.map(t => `<option>${t}</option>`).join("")}</select></label>
      <label class="full">Descreva<textarea id="solTexto" rows="4" placeholder="Ex.: trocar a foto da capa; mudar o horário de domingo para 14h às 19h; criar usuário para o novo recepcionista..."></textarea></label>
      <label>Urgência<select id="solUrg"><option>Normal</option><option>Hoje</option><option>Pode esperar</option></select></label></div>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px"><button class="b ouro" data-a="solEnviar">${ic("send")}Enviar pedido</button></div></div>
  <div class="pn cartao"><h3>${ic("list-checks")} Meus pedidos</h3>
    ${meus.length ? `<table class="t"><tbody>${meus.map(s => `<tr><td>${dC(s.data)}</td><td><b>${esc(s.tipo)}</b><div class="dica">${esc(s.texto)}</div>${s.resposta ? `<div class="dica" style="color:var(--ouro2)">Resposta: ${esc(s.resposta)}</div>` : ""}</td><td><span class="tag ${corSol(s.status)}">${s.status}</span></td></tr>`).join("")}</tbody></table>` : `<p class="dica">Nenhum pedido ainda.</p>`}</div></div>`;
};
A.solEnviar = () => { const texto = $("#solTexto").value.trim(); if (texto.length < 5) return aviso("Descreva o que precisa.");
  const s = Gestao.solicitar({ tipo: $("#solTipo").value, texto, urgencia: $("#solUrg").value, usuario: S.user.nome }), sp = G().config.suporte || {};
  if (sp.whatsapp) open(waLink(sp.whatsapp, `Pedido de alteração · ${CONFIG.nome}\n\n*${s.tipo}* (${s.urgencia})\n${s.texto}\n\nPedido ${s.id.slice(-5)} · ${S.user.nome}`), "_blank");
  desenhar(); aviso(sp.whatsapp ? "Pedido registrado e enviado no WhatsApp do suporte ✔" : "Pedido registrado ✔ O suporte vê na lista dele."); };

TELAS.solicitacoes = () => {
  const l = G().solicitacoes || [];
  return `<div class="aviso">${ic("inbox")}<span>Pedidos de alteração feitos pelo dono. Mude o status e escreva a resposta: ele acompanha em Suporte → Pedir alteração.</span></div>
  <div class="cartao tw"><table class="t"><thead><tr><th>Data</th><th>Quem</th><th>Pedido</th><th>Urgência</th><th>Status</th><th></th></tr></thead><tbody>
  ${l.map(s => `<tr><td>${dC(s.data)} ${hhmm(s.hora || 0)}</td><td>${esc(s.usuario)}</td><td><b>${esc(s.tipo)}</b><div class="dica">${esc(s.texto)}</div>${s.resposta ? `<div class="dica" style="color:var(--ouro2)">Resposta: ${esc(s.resposta)}</div>` : ""}</td>
    <td>${esc(s.urgencia)}</td><td><span class="tag ${corSol(s.status)}">${s.status}</span></td><td><button class="b p" data-a="solTratar" data-id="${s.id}">Atender</button></td></tr>`).join("") || vazio("Nenhum pedido do dono.", 6)}
  </tbody></table></div>`;
};
A.solTratar = d => { const s = G().solicitacoes.find(x => x.id === d.id), fs = [{ k: "status", l: "Status", t: "select", op: ["Aberta", "Em andamento", "Concluída"].map(x => [x, x]) }, { k: "resposta", l: "Resposta para o dono", t: "area", w: "full" }];
  modal({ titulo: esc(s.tipo), html: `<p class="dica" style="margin-bottom:10px">${esc(s.texto)}</p>` + campos(fs, s), botoes: [{ t: "Salvar", cls: "ouro", a: () => { Object.assign(s, lerCampos(fs)); Gestao.salvar(); fechar(); desenhar(); aviso("Pedido atualizado ✔"); } }] }); };

/* Demonstração guiada: abre uma janela específica ao entrar (usado para gerar as prévias). */
A.capComanda = () => { const a = Api.agendamentos(hojeISO()).find(x => ["pagamento", "atendimento"].includes(x.status)); if (a) A.finalizar({ id: a.id }); };
A.capFicha = () => { const st = Gestao.stats(), c = G().clientes.slice().sort((a, b) => st[b.id].gasto - st[a.id].gasto)[0]; A.ficha({ id: c.id }); };
A.capVenda = () => { const c = G().clientes[20]; $("#cliBusca").value = `${c.nome} · ${c.fone}`; ["corte-degrade", "sobrancelha"].forEach(id => document.querySelector(`#servSel [data-sv="${id}"]`).classList.add("on")); A._aoServ(); };
A.capWhats = () => { const f = Gestao.filaAutomatica().filter(x => x.auto === "falta"); filaWhats(f, "Sentimos sua falta"); };

// iniciarGestao() agora roda no fim de gestao-3.js (telas novas precisam existir antes)
try { const ac = sessionStorage.getItem("cap.acao"); if (ac) { sessionStorage.removeItem("cap.acao"); setTimeout(() => A[ac] && A[ac]({}), 400); } } catch {}
