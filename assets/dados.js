/* =====================================================================
   Barbearia Meu Nobre — DEMONSTRAÇÃO
   Este arquivo faz o papel do "servidor" usando o localStorage do navegador.
   No sistema real, estas funções viram chamadas ao banco (Supabase/Postgres)
   e a atualização em tempo real vem do próprio banco.
   ===================================================================== */

const CONFIG = {
  nome: "Barbearia Meu Nobre",
  cidade: "Manaus · AM",
  endereco: "Rua Rouxinol, 344 — Conj. Cidade Nova I, Manaus/AM · CEP 69095-020",
  referencia: "Perto da academia Bluefit da Cidade Nova",
  mapa: "https://www.google.com/maps/dir/?api=1&destination=Barbearia+Meu+Nobre+Rua+Rouxinol+344+Cidade+Nova+1+Manaus+Amazonas",
  rotas: {
    google: "https://www.google.com/maps/dir/?api=1&destination=Barbearia+Meu+Nobre+Rua+Rouxinol+344+Cidade+Nova+1+Manaus+Amazonas",
    waze: "https://waze.com/ul?q=Rua%20Rouxinol%2C%20344%20-%20Cidade%20Nova%2C%20Manaus%20-%20AM&navigate=yes",
    apple: "https://maps.apple.com/?daddr=Rua+Rouxinol+344,+Cidade+Nova,+Manaus+-+AM",
    uber: "https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff%5Bformatted_address%5D=Rua%20Rouxinol%2C%20344%2C%20Cidade%20Nova%2C%20Manaus%20-%20AM&dropoff%5Bnickname%5D=Barbearia%20Meu%20Nobre",
    embed: "https://www.google.com/maps?q=Barbearia+Meu+Nobre+Rua+Rouxinol+344+Cidade+Nova+1+Manaus+Amazonas&output=embed",
  },
  instagram: "https://www.instagram.com/barbeariameunobree/",
  // WhatsApp da barbearia (só dígitos, com 55 + DDD): (92) 98419-8224
  whatsapp: "5592984198224",
  // dia da semana (0=dom) -> [abre, fecha] em minutos. Seg a sáb 10h–21h, domingo 13h30–19h.
  horarios: { 0: [13 * 60 + 30, 19 * 60], 1: [600, 1260], 2: [600, 1260], 3: [600, 1260], 4: [600, 1260], 5: [600, 1260], 6: [600, 1260] },
  passo: 30,        // grade de horários (min): de 30 em 30, pedido do dono
  tolerancia: 0,    // sem tolerância (pedido do dono em 09/12): passou do horário sem o cliente chegar, aparece "Atrasado"
  diasAFrente: 7,   // quantos dias o cliente pode agendar
  // Equipe (09/12): os três aparecem como barbeiros, sem destaque para ninguém (pedido do Jinor).
  // atende = faixa do dia em que o barbeiro pega cliente (vazio = o horário todo da barbearia).
  barbeiros: [
    { id: "b0", nome: "Jinor Colmenares", papel: "Barbeiro", foto: "assets/equipe/jinor.jpg?v=3" },
    { id: "b1", nome: "Eliezer Simanca", papel: "Barbeiro", foto: "assets/equipe/eliezer.jpg" },
    { id: "b2", nome: "Vinicius Castro", papel: "Barbeiro", foto: "assets/equipe/vinicius.jpg", atendeDe: "10:00", atendeAte: "12:00" },
  ],
};

// Catálogo copiado da tabela de preços enviada. Durações do dono (09/12): cada serviço 30 min;
// combos de corte + sobrancelha e de corte + hidratação, 40 min. Química é combinada pelo WhatsApp (whats: true).
const SERVICOS = [
  { cat: "Cortes", itens: [
    ["corte-militar", "Corte Básico (Militar)", 30, 30],
    ["corte-social", "Corte Social", 35, 30],
    ["corte-tesoura", "Corte Social na Tesoura", 40, 30],
    ["corte-degrade", "Corte Degradê", 40, 30],
    ["pezinho", "Pezinho", 15, 30],
    ["sobrancelha", "Sobrancelha", 15, 30],
    ["corte-infantil", "Corte Infantil", 50, 30],
  ]},
  { cat: "Barba e cuidados", itens: [
    ["barboterapia", "Barboterapia", 50, 30],
    ["hidratacao", "Hidratação", 20, 30],
    ["barba-pezinho", "Barba + Pezinho", 60, 30],
  ]},
  { cat: "Combos", itens: [
    ["c-militar-sobr", "Militar + Sobrancelha", 40, 40],
    ["c-social-sobr", "Social Básico + Sobrancelha", 40, 40],
    ["c-degrade-sobr", "Degradê + Sobrancelha", 50, 40],
  ]},
  { cat: "Combos hidratação", itens: [
    ["c-social-hidra", "Social + Hidratação", 50, 40],
    ["c-tesoura-hidra", "Tesoura ou Degradê + Hidratação + Sobrancelha", 70, 40],
  ]},
  { cat: "Combos barba", itens: [
    ["c-corte-barbo", "Qualquer Corte + Barboterapia", 80, 30],
    ["c-barba-especial", "Barba Especial: Corte + Barboterapia + Hidratação + Sobrancelha", 100, 30],
  ]},
  { cat: "Química", itens: [
    ["platinado", "Platinado Global", 100, 120],
    ["pigmentacao", "Barba Pigmentação", 30, 30],
    ["luzes", "Luzes", 100, 120],
    ["selagem", "Selagem", 120, 90],
    ["alinhamento", "Alinhamento", 100, 90],
    ["botox", "Botox Capilar", 90, 60],
  ]},
].map(g => ({ cat: g.cat, itens: g.itens.map(([id, nome, preco, dur]) => ({ id, nome, preco, dur, ...(g.cat === "Química" ? { whats: true } : {}) })) }));

const SERV_POR_ID = Object.fromEntries(SERVICOS.flatMap(g => g.itens).map(s => [s.id, s]));

// Combos: o que eles substituem (preços avulsos reais da tabela) — usado para mostrar a economia e sugerir troca.
const COMBOS = {
  "c-militar-sobr": ["corte-militar", "sobrancelha"],
  "c-social-sobr": ["corte-social", "sobrancelha"],
  "c-degrade-sobr": ["corte-degrade", "sobrancelha"],
  "c-social-hidra": ["corte-social", "hidratacao"],
  "c-tesoura-hidra": ["corte-degrade", "hidratacao", "sobrancelha"],
  "c-corte-barbo": ["corte-degrade", "barboterapia"],
  "c-barba-especial": ["corte-degrade", "barboterapia", "hidratacao", "sobrancelha"],
};
Object.entries(COMBOS).forEach(([id, partes]) => {
  const s = SERV_POR_ID[id]; s.avulso = partes.reduce((t, p) => t + SERV_POR_ID[p].preco, 0); s.partes = partes;
});
// Mais pedidos (TROCAR pelos campeões reais de venda quando o dono informar)
const DESTAQUES = ["c-degrade-sobr", "corte-degrade", "c-barba-especial", "c-corte-barbo", "barboterapia", "platinado"];

// Fotos reais do Instagram da barbearia (autorizadas pelo dono)
const GALERIA = [
  ["t2.jpg", "Degradê + barba alinhada"], ["t4.jpg", "Degradê com risco"], ["t3.jpg", "Textura natural"],
  ["t9.jpg", "Platinado global"], ["t5.jpg", "Social com volume"], ["t6.jpg", "Mullet com desenho"],
  ["t7.jpg", "Barboterapia com toalha quente"], ["t8.jpg", "Atendimento Meu Nobre"],
];

// Estilos de corte (fotos de referência enviadas pelo dono em 08/12). "serv" = serviço da tabela que faz esse estilo.
const ESTILOS = [
  ["low-fade.jpg", "Low Fade", "corte-degrade"], ["mid-fade.jpg", "Mid Fade", "corte-degrade"], ["high-fade.jpg", "High Fade", "corte-degrade"],
  ["taper-fade.jpg", "Taper Fade", "corte-degrade"], ["taper-fade-02.jpg", "Taper Fade", "corte-degrade"], ["taper-fade-03.jpg", "Taper Fade", "corte-degrade"],
  ["burd-fade.jpg", "Burst Fade", "corte-degrade"], ["jit-fade.jpg", "Jit Fade", "corte-degrade"], ["mullet.jpg", "Mullet", "corte-degrade"], ["mullet-02.jpg", "Mullet", "corte-degrade"],
  ["social-na-maquina.jpg", "Social na Máquina", "corte-social"], ["social-na-tesoura.jpg", "Social na Tesoura", "corte-tesoura"],
  ["old-money-camadas-01.jpg", "Old Money (camadas)", "corte-tesoura"], ["old-money-camadas-02.jpg", "Old Money (camadas)", "corte-tesoura"],
  ["social-infantil.jpg", "Social Infantil", "corte-infantil"],
].map(([arq, nome, serv]) => ({ arq, nome, serv }));
// Vídeos curtos da barbearia (sem som automático; o cliente toca se quiser)
// ordem pedida pelo dono (09/12): o corte primeiro, depois as 2 de barba e por último as colorações
const VIDEOS = [
  { arq: "video-corte-01.mp4", capa: "video-corte-01.jpg", titulo: "Corte social com barba" },
  { arq: "video-degrade.mp4", capa: "video-degrade.jpg", titulo: "Degradê com barba alinhada" },
  { arq: "video-barba.mp4", capa: "video-barba.jpg", titulo: "Acabamento da barba na máquina" },
  { arq: "video-coloracao-01.mp4", capa: "video-coloracao-01.jpg", titulo: "Coloração platinada" },
  { arq: "video-coloracao-02.mp4", capa: "video-coloracao-02.jpg", titulo: "Luzes nos cachos" },
];

/* ---------- utilidades de data ---------- */
const pad = n => String(n).padStart(2, "0");
const dataISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hhmm = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const moeda = v => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const DIAS_LONGOS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
function minutosAgora() {
  // Só para gerar prints da demonstração num horário de movimento (a página _cap.html grava esta chave). Fora disso, usa o relógio.
  try { const f = localStorage.getItem("meunobre.demo.hora"); if (f) return +f; } catch {}
  const d = new Date(); return d.getHours() * 60 + d.getMinutes();
}
function parseISO(s) { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); }

/* ---------- "banco de dados" da demonstração ---------- */
const CHAVE = "meunobre.demo.v3";   // v3 (08/12): equipe Jinor, Eliezer e Vinicius; sinal Pix, folgas e perguntas extras
const canal = "BroadcastChannel" in window ? new BroadcastChannel("meunobre") : null;

function lerBanco() {
  try { return JSON.parse(localStorage.getItem(CHAVE)) || null; } catch { return null; }
}
function gravarBanco(db, evento) {
  try { localStorage.setItem(CHAVE, JSON.stringify(db)); } catch {}
  if (canal && evento) canal.postMessage(evento);
}

// Agendamentos de exemplo para a agenda não aparecer vazia.
function semearExemplos() {
  if (window.Servidor) return { agendamentos: [], bloqueios: [], criadoEm: dataISO(new Date()) }; // sistema real: nada de exemplo
  const ags = [];
  const nomes = ["Carlos M.", "João P.", "Ricardo S.", "André L.", "Bruno T.", "Felipe A.", "Marcos V.", "Thiago R.", "Paulo H.", "Igor N."];
  const servs = ["corte-degrade", "c-degrade-sobr", "corte-social", "barboterapia", "c-corte-barbo", "corte-militar", "barba-pezinho"];
  let k = 0;
  for (let i = 0; i < 3; i++) {
    const d = new Date(); d.setDate(d.getDate() + i);
    const h = CONFIG.horarios[d.getDay()];
    if (!h) continue;
    CONFIG.barbeiros.forEach((b, bi) => {
      const grade = CONFIG.passo || 30, alinha = m => Math.ceil(m / grade) * grade;
      const mm = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ""); return m ? +m[1] * 60 + +m[2] : null; };
      const ini = Math.max(h[0], mm(b.atendeDe) ?? 0), fim = Math.min(h[1], mm(b.atendeAte) ?? 1440); // respeita quem só atende parte do dia
      let t = ini + bi * grade;
      while (t + 40 <= fim && t < h[1] - 60) {
        if ((k * 7 + bi + i) % 3 !== 0) {
          const s = SERV_POR_ID[servs[k % servs.length]];
          ags.push({ id: "ex" + k, data: dataISO(d), inicio: t, fim: t + s.dur, barbeiro: b.id, servicos: [s.id], total: s.preco,
            cliente: nomes[k % nomes.length], fone: "(92) 9" + (8000 + k * 37) + "-" + (1000 + k * 53), status: "confirmado", origem: "exemplo", criado: Date.now() });
          t = alinha(t + s.dur + (k % 3 ? grade : 0));
        } else t += 2 * grade;
        k++;
      }
    });
  }
  return { agendamentos: ags, bloqueios: [], criadoEm: dataISO(new Date()) };
}

function banco() {
  let db = lerBanco();
  if (!db || db.criadoEm !== dataISO(new Date())) {
    // Novo dia: refaz os exemplos, mas guarda o que foi agendado de verdade (site, balcão, telefone) de hoje em diante.
    const reais = db ? db.agendamentos.filter(a => a.origem !== "exemplo" && a.data >= dataISO(new Date())) : [];
    const bl = db ? db.bloqueios.filter(b => b.data >= dataISO(new Date())) : [];
    db = semearExemplos(); db.agendamentos.push(...reais); db.bloqueios.push(...bl); db.novoDia = true; gravarBanco(db);
  }
  // sinal Pix não pago dentro do prazo: o horário volta a ficar livre (no sistema real, quem faz isso é o servidor)
  let venceu = false;
  db.agendamentos.forEach(a => { if (a.sinal && a.sinal.status === "pendente" && a.status === "confirmado" && a.sinal.expira && Date.now() > a.sinal.expira) {
    a.status = "cancelado"; a.canceladoPor = "sinal"; a.sinal.status = "expirado"; (a.hist = a.hist || []).push([Date.now(), "cancelado"]); venceu = true; } });
  if (venceu) gravarBanco(db);
  return db;
}

/* Status do atendimento:
   confirmado (agendado) → aguardando (cliente chegou) → atendimento (na cadeira) → pagamento (terminou, falta fechar a comanda) → concluido
   faltou / cancelado. "Atrasado" não é gravado: é calculado (agendado e passou da tolerância sem o cliente chegar). */
const STATUS = {
  confirmado: "Agendado", aguardando: "Aguardando", atendimento: "Em atendimento", pagamento: "Aguardando pagamento",
  concluido: "Finalizado", faltou: "Não compareceu", cancelado: "Cancelado", atrasado: "Atrasado",
};
function statusReal(a) {
  if (a.status === "confirmado" && a.data === dataISO(new Date()) && minutosAgora() > a.inicio + (CONFIG.tolerancia ?? 5)) return "atrasado";
  return a.status;
}

const Api = {
  agendamentos(data, barbeiroId) {
    return banco().agendamentos
      .filter(a => a.data === data && (!barbeiroId || a.barbeiro === barbeiroId) && a.status !== "cancelado")
      .sort((a, b) => a.inicio - b.inicio);
  },
  ag(id) { return banco().agendamentos.find(a => a.id === id) || null; },
  ocupado(data, barbeiroId, inicio, fim, ignorar) {
    const db = banco();
    const conflitoAg = db.agendamentos.some(a => a.id !== ignorar && a.data === data && a.barbeiro === barbeiroId && a.status !== "cancelado" && a.status !== "faltou" && inicio < a.fim && fim > a.inicio);
    const conflitoBl = db.bloqueios.some(b => b.data === data && b.barbeiro === barbeiroId && inicio < b.fim && fim > b.inicio);
    // folga, férias ou feriado cadastrado na Gestão (dia inteiro)
    const folga = typeof Gestao !== "undefined" && Gestao.folgaEm && Gestao.folgaEm(data, barbeiroId);
    // barbeiro que só atende parte do dia (ex.: Vinicius só de manhã): fora da faixa conta como ocupado
    const b = CONFIG.barbeiros.find(x => x.id === barbeiroId), min = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ""); return m ? +m[1] * 60 + +m[2] : null; };
    const de = b && min(b.atendeDe), ate = b && min(b.atendeAte), foraFaixa = (de != null && inicio < de) || (ate != null && fim > ate);
    return conflitoAg || conflitoBl || !!folga || foraFaixa;
  },
  // horários livres para um barbeiro (ou qualquer um) com a duração pedida
  livres(data, barbeiroId, duracao) {
    const d = parseISO(data);
    const [abre, fecha] = CONFIG.horarios[d.getDay()] || [];
    const hoje = data === dataISO(new Date());
    if (abre == null) return [];
    const minimo = hoje ? Math.ceil((minutosAgora() + (CONFIG.antecedencia ?? 30)) / CONFIG.passo) * CONFIG.passo : 0;
    const ids = barbeiroId ? [barbeiroId] : CONFIG.barbeiros.map(b => b.id);
    const res = [];
    for (let t = abre; t + duracao <= fecha; t += CONFIG.passo) {
      if (t < minimo) continue;
      const livresAqui = ids.filter(id => !Api.ocupado(data, id, t, t + duracao));
      if (livresAqui.length) res.push({ inicio: t, barbeiros: livresAqui });
    }
    return res;
  },
  // origem: site | balcao (sem agendamento) | telefone (marcado pela recepção)
  // extras = respostas das perguntas do agendamento; sinal = herdado de uma remarcação (já pago); ignorar = horário antigo (remarcação)
  criar({ data, inicio, barbeiro, servicos, cliente, fone, obs, origem, status, clienteId, extras, sinal, ignorar }) {
    const dur = servicos.reduce((s, id) => s + SERV_POR_ID[id].dur, 0);
    const fim = inicio + dur, temG = typeof Gestao !== "undefined";
    // cliente bloqueado pelo dono (faltas ou agendamento falso) não agenda pelo site
    if ((origem || "site") === "site" && temG && Gestao.bloqueado(fone)) throw new Error("Não foi possível concluir o agendamento pelo site. Fale com a barbearia no WhatsApp.");
    // dia de folga, férias ou feriado: mensagem própria (não é horário tomado por outra pessoa)
    if (temG && Gestao.folgaEm && Gestao.folgaEm(data, barbeiro)) throw new Error("Este dia está fechado para esse barbeiro (folga, férias ou feriado). Escolha outro dia ou outro barbeiro.");
    // Revalida na hora de gravar: se outra pessoa pegou o horário, recusa.
    if (Api.ocupado(data, barbeiro, inicio, fim, ignorar)) throw new Error("Esse horário acabou de ser reservado por outra pessoa. Escolha outro.");
    const db = banco(), id = "ag" + Date.now(), total = servicos.reduce((s, x) => s + SERV_POR_ID[x].preco, 0);
    const ag = { id, data, inicio, fim, barbeiro, servicos, cliente, fone, obs: obs || "", clienteId: clienteId || null, extras: extras || [],
      total, status: status || "confirmado", origem: origem || "site", criado: Date.now(), hist: [[Date.now(), status || "confirmado"]] };
    // sinal via Pix (se o dono ligou): segura o horário por alguns minutos até o pagamento
    if (sinal) ag.sinal = sinal;
    else if ((origem || "site") === "site" && temG && Gestao.sinalAtivo()) { const v = Gestao.sinalDe(total), pz = Gestao.regras().sinal.prazoMin || 30;
      if (v > 0) ag.sinal = { valor: v, status: "pendente", expira: Date.now() + pz * 60000, txid: "MN" + id.slice(-10), pix: Gestao.pix(v, "MN" + id.slice(-10)) }; }
    db.agendamentos.push(ag);
    gravarBanco(db, { tipo: "novo", ag });
    if (typeof Gestao !== "undefined") Gestao.aoAgendar(ag);
    return ag;
  },
  mudarStatus(id, status) {
    const db = banco(); const a = db.agendamentos.find(x => x.id === id);
    if (a) { a.status = status; (a.hist = a.hist || []).push([Date.now(), status]); if (status === "atendimento") a.iniciou = minutosAgora();
      gravarBanco(db, { tipo: "status", ag: a });
      if (typeof Gestao !== "undefined" && Gestao.aoStatus) Gestao.aoStatus(a); }
    return a;
  },
  atualizar(id, patch) {
    const db = banco(); const a = db.agendamentos.find(x => x.id === id);
    if (a) { Object.assign(a, patch); gravarBanco(db, { tipo: "status", ag: a }); }
    return a;
  },
  todos() { return banco().agendamentos; },
  bloquear(data, barbeiro, inicio, fim, motivo) {
    const db = banco(); db.bloqueios.push({ id: "bl" + Date.now(), data, barbeiro, inicio, fim, motivo });
    gravarBanco(db, { tipo: "bloqueio" });
  },
  bloqueios(data, barbeiroId) { return banco().bloqueios.filter(b => b.data === data && b.barbeiro === barbeiroId); },
  desbloquear(id) { const db = banco(); db.bloqueios = db.bloqueios.filter(b => b.id !== id); gravarBanco(db, { tipo: "bloqueio" }); },
  reiniciar() { localStorage.removeItem(CHAVE); gravarBanco(banco(), { tipo: "reset" }); },
  // avisa quando algo muda em outra aba/aparelho (na demo: outra aba do mesmo navegador)
  ouvir(cb) {
    if (canal) canal.addEventListener("message", e => cb(e.data));
    window.addEventListener("storage", e => { if (e.key === CHAVE && !canal) cb({ tipo: "sync" }); });
  },
};

// sistema real: as gravações da agenda passam pelo servidor (assets/servidor.js)
if (window.Servidor) Servidor.ligarApi(Api);

function nomeBarbeiro(id) { return (CONFIG.barbeiros.find(b => b.id === id) || {}).nome || "—"; }
