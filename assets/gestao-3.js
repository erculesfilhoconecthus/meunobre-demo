/* Meu Nobre · Gestão (parte 3): regras do agendamento online (08/12; ajustes do dono em 09/12)
   Sinal via Pix, cancelar/remarcar pelo cliente (prazo em minutos), folgas e feriados e perguntas extras.
   O bloqueio de clientes saiu da tela a pedido do dono: a única penalidade é perder o sinal. */

TITULOS.regras = "Agendamento online";
const ABAS_REGRAS = [["sinal", "Sinal via Pix", "qr-code"], ["cliente", "Cancelar e remarcar", "calendar-sync"], ["folgas", "Folgas e feriados", "calendar-off"],
  ["campos", "Perguntas no agendamento", "list-checks"]];

TELAS.regras = () => {
  const aba = S.aba.regras || "sinal";
  return `<div class="ferr"><div class="abas">${ABAS_REGRAS.map(([k, t, i]) => `<button class="${aba === k ? "on" : ""}" data-a="aba" data-t="regras" data-v="${k}">${ic(i)}${t}</button>`).join("")}</div></div>
    ${({ sinal: regSinal, cliente: regCliente, folgas: regFolgas, bloqueio: regBloqueio, campos: regCampos }[aba] || regSinal)()}`;
};

/* ---------- 1. sinal via Pix ---------- */
function regSinal() {
  const s = Gestao.regras().sinal, pronto = !!(s.chave && s.nome);
  const fs = [{ k: "ativo", l: "Cobrar sinal via Pix para agendar pelo site", t: "check", w: "full" },
    { k: "tipo", l: "Tipo do sinal", t: "select", op: [["%", "Percentual do total"], ["R$", "Valor fixo (R$)"]] }, { k: "valor", l: "Valor (% ou R$)", t: "num" },
    { k: "tipoChave", l: "Tipo da chave Pix", t: "select", op: [["", "Escolha"], ["doc", "CPF ou CNPJ"], ["celular", "Celular"], ["email", "E-mail"], ["aleatoria", "Chave aleatória"]] },
    { k: "chave", l: "Chave Pix da barbearia", ph: "Como está no app do banco", dica: "O QR Code e o copia e cola são gerados a partir desta chave." },
    { k: "nome", l: "Nome no QR Code (até 25 letras)", ph: "Ex.: BARBEARIA MEU NOBRE" }, { k: "cidade", l: "Cidade", ph: "MANAUS" },
    { k: "titular", l: "Quem vai receber: nome do titular", ph: "Como aparece no comprovante do banco", w: "full", dica: "Aparece no site junto do QR Code, para o cliente conferir antes de pagar." },
    { k: "doc", l: "CPF/CNPJ do titular", ph: "00.000.000/0000-00" }, { k: "instituicao", l: "Banco (instituição)", ph: "Ex.: Bco C6 S.A." },
    { k: "prazoMin", l: "Minutos para pagar antes de liberar o horário", t: "num" }, { k: "devolverAteMin", l: "Devolve o sinal se cancelar até (minutos antes)", t: "num", dica: "Fora desse prazo ou se faltar, o sinal fica com a barbearia. 0 = nunca devolve." }];
  const fsV = { ...s, devolverAteMin: Gestao.prazoMin(s, "devolverAte") };
  const ex = Gestao.sinalDe(50) || (s.tipo === "%" ? 50 * s.valor / 100 : s.valor);
  const prev = pronto ? pixCopiaECola({ chave: s.chave, tipoChave: s.tipoChave, nome: s.nome, cidade: s.cidade, valor: ex, txid: "EXEMPLO" }) : "";
  return `<div class="g2"><div class="pn cartao"><h3>${ic("qr-code")} Sinal antecipado via Pix</h3>
      <p class="dica" style="margin-bottom:12px">Com o sinal ligado, o cliente reserva pelo site e paga uma parte pelo Pix. O horário fica segurado pelo prazo abaixo; sem pagamento, volta para a agenda. Na comanda, o sinal já entra como pago. Se o cliente faltar, o sinal fica com a barbearia.</p>
      ${!pronto ? `<div class="aviso" style="margin-bottom:12px">${ic("triangle-alert")}<span>Falta cadastrar a <b>chave Pix</b> e o <b>nome do recebedor</b>. Enquanto isso, o site continua sem cobrar sinal, mesmo com a opção ligada.</span></div>` : ""}
      ${campos(fs, fsV)}
      <div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="b ouro" data-a="regSalvarSinal">${ic("save")}Salvar</button></div></div>
    <div class="pn cartao"><h3>${ic("eye")} Como o cliente vê</h3>
      ${pronto ? `<p class="dica">Exemplo para um atendimento de ${reais(50)}: sinal de <b class="ouro">${reais(ex)}</b>. Chave usada: <b>${esc(normalizarChavePix(s.chave, s.tipoChave))}</b>.</p>
        <div style="background:#fff;border-radius:10px;padding:8px;width:200px;margin:12px auto">${qrSvg(prev)}</div>
        <table class="t" style="margin-bottom:10px"><thead><tr><th colspan="2">Quem vai receber</th></tr></thead><tbody>${quemRecebe(s).map(([k, v]) => `<tr><td class="sub">${esc(k)}</td><td class="n"><b>${esc(v)}</b></td></tr>`).join("")}</tbody></table>
        <textarea readonly rows="4" style="width:100%;font:.72rem monospace">${esc(prev)}</textarea>
        <p class="dica" style="margin-top:8px">Teste: leia o QR Code com o app do banco e confira o nome e o valor. <b>Não precisa pagar.</b></p>`
      : `<p class="dica">O QR Code de exemplo aparece aqui depois que a chave Pix for cadastrada.</p>`}
      <p class="dica" style="margin-top:12px">Na demonstração, a recepção confirma o pagamento com o botão <b>Sinal recebido</b> no cartão do atendimento. No sistema real, o Mercado Pago confirma sozinho.</p></div></div>`;
}
A.regSalvarSinal = () => {
  const v = lerCampos([{ k: "ativo", t: "check" }, { k: "tipo" }, { k: "valor", t: "num" }, { k: "tipoChave" }, { k: "chave" }, { k: "nome" }, { k: "cidade" }, { k: "titular" }, { k: "doc" }, { k: "instituicao" }, { k: "prazoMin", t: "num" }, { k: "devolverAteMin", t: "num" }]);
  if (!PODE("regras")) return aviso("Só o dono muda o sinal e a chave Pix.");
  if (v.valor < 0 || (v.tipo === "%" && v.valor > 100)) return aviso("Percentual entre 0 e 100.");
  if (v.chave && !v.tipoChave) return aviso("Escolha o tipo da chave Pix.");
  if (v.chave && normalizarChavePix(v.chave, v.tipoChave).length > 77) return aviso("Chave Pix grande demais. Confira no app do banco.");
  // confere o formato da chave pelo tipo escolhido (o banco recusa QR com chave errada)
  if (v.chave) { const k = normalizarChavePix(v.chave, v.tipoChave), dig = v.chave.replace(/\D/g, "");
    const okK = { doc: dig.length === 11 || dig.length === 14, celular: /^\+55\d{10,11}$/.test(k), email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(k), aleatoria: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(k) }[v.tipoChave];
    if (!okK) return aviso({ doc: "CPF tem 11 dígitos e CNPJ tem 14. Confira a chave.", celular: "Celular com DDD, por exemplo (92) 98419-8224.", email: "E-mail da chave inválido.", aleatoria: "A chave aleatória tem o formato 8-4-4-4-12 (copie do app do banco)." }[v.tipoChave] || "Confira a chave Pix."); }
  if (v.ativo && (!v.chave || !v.nome)) aviso("Salvo. Para o sinal funcionar no site, cadastre a chave Pix e o nome do recebedor.");
  Object.assign(Gestao.regras().sinal, { ...v, prazoMin: Math.max(5, Math.min(240, v.prazoMin || 30)), devolverAteMin: Math.max(0, Math.min(4320, v.devolverAteMin)), cidade: v.cidade || "MANAUS" }); delete Gestao.regras().sinal.devolverAteH;
  Gestao.salvar("regras"); desenhar(); if (!(v.ativo && (!v.chave || !v.nome))) aviso(v.ativo ? "Sinal via Pix ligado ✔" : "Salvo. O site agenda sem sinal.");
};

/* ---------- 2. cancelar e remarcar pelo cliente ---------- */
function regCliente() {
  const c = { ...Gestao.regras().cliente }; c.ateMin = Gestao.prazoMin(c, "ate");
  const fs = [{ k: "cancelar", l: "O cliente pode cancelar sozinho pela área do cliente", t: "check", w: "full" }, { k: "remarcar", l: "O cliente pode remarcar sozinho (escolhe novo dia e horário no site)", t: "check", w: "full" },
    { k: "ateMin", l: "Até quantos minutos antes do horário", t: "num", dica: "Ex.: 40. Depois desse prazo, só pelo WhatsApp, e o sinal fica com a barbearia." }];
  return `<div class="pn cartao" style="max-width:720px"><h3>${ic("calendar-sync")} Cancelar e remarcar pelo cliente</h3>
    <p class="dica" style="margin-bottom:12px">Quando o cliente cancela ou remarca, o horário volta para o site na hora e quem está na <b>lista de espera</b> daquele dia ganha um aviso pronto em Mensagens automáticas.</p>
    ${campos(fs, c)}<div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="b ouro" data-a="regSalvarCliente">${ic("save")}Salvar</button></div></div>`;
}
A.regSalvarCliente = () => { const v = lerCampos([{ k: "cancelar", t: "check" }, { k: "remarcar", t: "check" }, { k: "ateMin", t: "num" }]);
  const r = Gestao.regras().cliente; Object.assign(r, { ...v, ateMin: Math.max(0, Math.min(4320, v.ateMin)) }); delete r.ateH; Gestao.salvar("regras"); desenhar(); aviso("Regras de cancelamento salvas ✔"); };

/* ---------- 3. folgas, férias e feriados ---------- */
function regFolgas() {
  const g = G(), hoje = hojeISO(), fs = (g.folgas || []).slice().sort((a, b) => a.de.localeCompare(b.de));
  const quem = f => f.prof ? esc(nomeProf(f.prof)) : `<span class="tag ouro">Barbearia inteira</span>`;
  return `<div class="aviso">${ic("calendar-off")}<span><b>Para que serve:</b> avisar o site dos dias em que não tem atendimento, para nenhum cliente marcar nesse dia. Exemplos: a barbearia fecha no Natal (escolha <b>Barbearia inteira</b>) ou o Eliezer tira folga na segunda (escolha <b>Eliezer</b>; os outros continuam atendendo). Cadastre com antecedência: quem já tinha marcado continua na agenda e precisa ser avisado.</span></div>
    <div class="ferr"><span class="sp"></span><button class="b ouro" data-a="folgaNova">${ic("plus")}Nova folga ou feriado</button></div>
    <div class="cartao tw"><table class="t"><thead><tr><th>De</th><th>Até</th><th>Quem</th><th>Motivo</th><th>Agendados no período</th><th></th></tr></thead><tbody>
    ${fs.map(f => { const ags = Api.todos().filter(a => a.data >= f.de && a.data <= f.ate && (!f.prof || a.barbeiro === f.prof) && ["confirmado", "aguardando"].includes(a.status));
      return `<tr class="${f.ate < hoje ? "sub" : ""}"><td>${dBR(f.de)}</td><td>${dBR(f.ate)}</td><td>${quem(f)}</td><td>${esc(f.motivo || "")}</td>
      <td>${ags.length ? `<span class="tag verm">${ags.length} cliente(s)</span>` : "—"}</td><td class="n"><button class="b p" data-a="folgaTira" data-id="${f.id}">Remover</button></td></tr>`; }).join("") || vazio("Nenhuma folga ou feriado cadastrado.", 6)}
    </tbody></table></div>`;
}
A.folgaNova = () => {
  const fs = [{ k: "prof", l: "Quem", t: "select", op: () => [["", "Barbearia inteira (fechada)"], ...G().profissionais.filter(p => p.ativo).map(p => [p.id, p.nome])] },
    { k: "motivo", l: "Motivo", ph: "Ex.: Natal, férias, curso", lista: "motivosFolga" }, { k: "de", l: "De", t: "date", pad: hojeISO() }, { k: "ate", l: "Até", t: "date", pad: hojeISO() }];
  modal({ titulo: "Nova folga ou feriado", html: campos(fs) + `<datalist id="motivosFolga"><option>Folga</option><option>Férias</option><option>Feriado</option><option>Natal</option><option>Ano Novo</option><option>Curso</option></datalist>`,
    botoes: [{ t: "Salvar", cls: "ouro", a: () => { const v = lerCampos(fs); if (!v.de || !v.ate) return aviso("Informe as datas."); if (v.ate < v.de) return aviso("A data final é antes da inicial.");
      const g = G(); g.folgas = g.folgas || []; g.folgas.push({ id: uid("fg"), de: v.de, ate: v.ate, prof: v.prof, motivo: v.motivo || (v.prof ? "Folga" : "Fechado") });
      const ags = Api.todos().filter(a => a.data >= v.de && a.data <= v.ate && (!v.prof || a.barbeiro === v.prof) && ["confirmado", "aguardando"].includes(a.status));
      Gestao.salvar("folga"); fechar(); desenhar(); aviso(ags.length ? `Salvo. Atenção: ${ags.length} cliente(s) já agendado(s) nesse período. Avise e remarque.` : "Salvo. O site já não oferece horário nesse período ✔"); } }] });
};
A.folgaTira = d => { const g = G(); if (!confirm("Remover? Os horários voltam a aparecer no site.")) return; g.folgas = g.folgas.filter(f => f.id !== d.id); Gestao.salvar("folga"); desenhar(); };

/* ---------- 4. bloqueio de clientes ---------- */
function regBloqueio() {
  const g = G(), n = Gestao.regras().bloqueio.faltas, bloq = g.clientes.filter(c => c.bloqueado), sug = g.clientes.filter(c => Gestao.sugerirBloqueio(c));
  const lin = (c, bt) => `<tr><td><b class="clic" data-a="ficha" data-id="${c.id}">${esc(c.nome)}</b><div class="dica">${esc(c.fone)}</div></td><td>${Gestao.faltas(c)}</td>
    <td class="dica">${(c.faltas || []).map(f => dC(f.data)).join(", ") || "—"}</td><td class="dica">${c.bloqueado ? `${dC(c.bloqueado.data)} · ${esc(c.bloqueado.motivo || "")}` : ""}</td><td class="n">${bt}</td></tr>`;
  return `<div class="g2"><div class="pn cartao"><h3>${ic("user-x")} Regra</h3>
      <p class="dica" style="margin-bottom:12px">Cliente bloqueado não consegue agendar pelo site: vê a mensagem para falar com a barbearia no WhatsApp. A recepção ainda pode agendar por telefone. Use para quem falta sempre ou faz agendamento falso.</p>
      <div class="form"><label>Sugerir bloqueio a partir de quantas faltas<input type="number" id="f_faltas" min="0" value="${n}"><small class="dica">0 = não sugerir. O bloqueio nunca é automático: o dono confirma.</small></label></div>
      <div style="display:flex;justify-content:flex-end;margin-top:12px"><button class="b ouro" data-a="regSalvarBloq">${ic("save")}Salvar</button></div></div>
    <div class="pn cartao"><h3>${ic("triangle-alert")} Sugeridos para bloquear <span class="d">${sug.length}</span></h3>
      <table class="t"><thead><tr><th>Cliente</th><th>Faltas</th><th>Datas</th><th></th><th></th></tr></thead><tbody>
      ${sug.map(c => lin(c, `<button class="b p verm" data-a="bloqCli" data-id="${c.id}">Bloquear</button>`)).join("") || vazio("Ninguém atingiu o limite de faltas.", 5)}</tbody></table></div></div>
    <div class="pn cartao" style="margin-top:14px"><h3>${ic("ban")} Bloqueados <span class="d">${bloq.length}</span></h3>
      <table class="t"><thead><tr><th>Cliente</th><th>Faltas</th><th>Datas</th><th>Bloqueado em</th><th></th></tr></thead><tbody>
      ${bloq.map(c => lin(c, `<button class="b p" data-a="desbloqCli" data-id="${c.id}">Desbloquear</button>`)).join("") || vazio("Nenhum cliente bloqueado.", 5)}</tbody></table></div>`;
}
A.regSalvarBloq = () => { Gestao.regras().bloqueio.faltas = Math.max(0, +$("#f_faltas").value || 0); Gestao.salvar("regras"); desenhar(); aviso("Salvo ✔"); };
A.bloqCli = d => { const c = Gestao.cliente(d.id); if (!c || !confirm(`Bloquear ${c.nome} no agendamento online?`)) return; Gestao.bloquear(c.id, `${Gestao.faltas(c)} faltas`, S.user.nome); desenhar(); aviso("Cliente bloqueado no site."); };
A.desbloqCli = d => { Gestao.desbloquear(d.id); desenhar(); aviso("Cliente desbloqueado ✔"); };

/* ---------- 5. perguntas extras no agendamento ---------- */
const TIPOS_CAMPO = [["texto", "Texto livre"], ["simnao", "Sim ou não"], ["simdetalhe", "Sim ou não + detalhe se Sim"], ["opcoes", "Lista de opções"]];
function regCampos() {
  const cs = Gestao.regras().campos || [];
  return `<div class="aviso">${ic("list-checks")}<span>Perguntas que aparecem no passo "Seus dados" do site. As respostas aparecem no cartão do atendimento, no app do barbeiro e na mensagem do WhatsApp.</span></div>
    <div class="ferr"><span class="sp"></span><button class="b ouro" data-a="campoNovo">${ic("plus")}Nova pergunta</button></div>
    <div class="cartao tw"><table class="t"><thead><tr><th>Pergunta</th><th>Tipo</th><th>Obrigatória</th><th>No site</th><th></th></tr></thead><tbody>
    ${cs.map(c => `<tr><td><b>${esc(c.rotulo)}</b>${c.tipo === "opcoes" ? `<div class="dica">${esc(c.opcoes)}</div>` : c.tipo === "simdetalhe" ? `<div class="dica">Se Sim: ${esc(c.detalhe || "Qual? Em poucas palavras")}</div>` : ""}</td><td>${(TIPOS_CAMPO.find(t => t[0] === c.tipo) || [, c.tipo])[1]}</td>
      <td>${SIM(c.obrigatorio)}</td><td>${SIM(c.ativo)}</td><td class="n"><button class="b p" data-a="campoEditar" data-id="${c.id}">Editar</button> <button class="b p" data-a="campoTira" data-id="${c.id}">Excluir</button></td></tr>`).join("") || vazio("Nenhuma pergunta extra.", 5)}
    </tbody></table></div>`;
}
function formCampo(c) {
  const novo = !c; c = c || { id: uid("cx"), rotulo: "", tipo: "texto", opcoes: "", obrigatorio: false, ativo: true };
  const fs = [{ k: "rotulo", l: "Pergunta", w: "full", ph: "Ex.: Como conheceu a Meu Nobre?" }, { k: "tipo", l: "Tipo de resposta", t: "select", op: TIPOS_CAMPO },
    { k: "opcoes", l: "Opções (separe por ;)", ph: "Instagram; Indicação; Google", dica: "Só para Lista de opções." },
    { k: "detalhe", l: "Pergunta do detalhe (quando Sim)", ph: "Ex.: Qual alergia? Em poucas palavras", dica: "Só para Sim ou não + detalhe. Aparece quando o cliente marca Sim e é obrigatória." },
    { k: "exemplo", l: "Exemplo dentro do campo (opcional)", ph: "Ex.: camarão, pomada com álcool", dica: "Só para Sim ou não + detalhe." }, { k: "obrigatorio", l: "Resposta obrigatória", t: "check" }, { k: "ativo", l: "Mostrar no site", t: "check" }];
  modal({ titulo: novo ? "Nova pergunta" : "Editar pergunta", html: campos(fs, c), botoes: [{ t: "Salvar", cls: "ouro", a: () => {
    const v = lerCampos(fs); if (!v.rotulo) return aviso("Escreva a pergunta."); if (v.tipo === "opcoes" && v.opcoes.split(";").filter(x => x.trim()).length < 2) return aviso("Informe ao menos 2 opções separadas por ;");
    if (v.tipo === "simdetalhe" && !String(v.detalhe || "").trim()) v.detalhe = "Qual? Em poucas palavras";
    Object.assign(c, { ...v, rotulo: v.rotulo.slice(0, 120), detalhe: String(v.detalhe || "").trim().slice(0, 80), exemplo: String(v.exemplo || "").trim().slice(0, 80) }); const r = Gestao.regras(); r.campos = r.campos || []; if (novo) r.campos.push(c);
    Gestao.salvar("regras"); fechar(); desenhar(); aviso("Pergunta salva ✔"); } }] });
}
A.campoNovo = () => formCampo(null);
A.campoEditar = d => formCampo((Gestao.regras().campos || []).find(c => c.id === d.id));
A.campoTira = d => { if (!confirm("Excluir a pergunta? As respostas antigas continuam nos agendamentos.")) return; const r = Gestao.regras(); r.campos = r.campos.filter(c => c.id !== d.id); Gestao.salvar("regras"); desenhar(); };

iniciarGestao();
