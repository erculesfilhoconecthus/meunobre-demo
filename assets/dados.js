/* =====================================================================
   Barbearia Meu Nobre — DEMONSTRAÇÃO
   Este arquivo faz o papel do "servidor" usando o localStorage do navegador.
   No sistema real, estas funções viram chamadas ao banco (Supabase/Postgres)
   e a atualização em tempo real vem do próprio banco.
   ===================================================================== */

const CONFIG = {
  nome: "Barbearia Meu Nobre",
  cidade: "Manaus · AM",
  endereco: "Rua Rouxinol, 344 — Cidade Nova 1, Manaus/AM",
  mapa: "https://www.google.com/maps/dir/?api=1&destination=Rua+Rouxinol+344+Cidade+Nova+1+Manaus+Amazonas",
  instagram: "https://www.instagram.com/barbeariameunobree/",
  // TROCAR: número do WhatsApp da barbearia (só dígitos, com 55 + DDD). Vazio = o cliente escolhe o contato.
  whatsapp: "",
  // dia da semana (0=dom) -> [abre, fecha] em minutos
  horarios: { 0: [13 * 60 + 30, 19 * 60], 1: [540, 1260], 2: [540, 1260], 3: [540, 1260], 4: [540, 1260], 5: [540, 1260], 6: [540, 1260] },
  passo: 15,        // grade de horários (min)
  diasAFrente: 7,   // quantos dias o cliente pode agendar
  // TROCAR: nomes e fotos reais dos barbeiros
  barbeiros: [
    { id: "b1", nome: "Barbeiro 1", papel: "Proprietário", pin: "1111" },
    { id: "b2", nome: "Barbeiro 2", papel: "Barbeiro", pin: "2222" },
    { id: "b3", nome: "Barbeiro 3", papel: "Barbeiro", pin: "3333" },
  ],
};

// Catálogo copiado da tabela de preços enviada. Duração (min) é estimativa — validar com o dono.
const SERVICOS = [
  { cat: "Cortes", itens: [
    ["corte-militar", "Corte Básico (Militar)", 30, 30],
    ["corte-social", "Corte Social", 35, 30],
    ["corte-tesoura", "Corte Social na Tesoura", 40, 45],
    ["corte-degrade", "Corte Degradê", 40, 45],
    ["pezinho", "Pezinho", 15, 15],
    ["sobrancelha", "Sobrancelha", 15, 15],
    ["corte-infantil", "Corte Infantil", 50, 40],
  ]},
  { cat: "Barba e cuidados", itens: [
    ["barboterapia", "Barboterapia", 50, 40],
    ["hidratacao", "Hidratação", 20, 20],
    ["barba-pezinho", "Barba + Pezinho", 60, 45],
  ]},
  { cat: "Combos", itens: [
    ["c-militar-sobr", "Militar + Sobrancelha", 40, 45],
    ["c-social-sobr", "Social Básico + Sobrancelha", 40, 45],
    ["c-degrade-sobr", "Degradê + Sobrancelha", 50, 60],
  ]},
  { cat: "Combos hidratação", itens: [
    ["c-social-hidra", "Social + Hidratação", 50, 50],
    ["c-tesoura-hidra", "Tesoura ou Degradê + Hidratação + Sobrancelha", 70, 75],
  ]},
  { cat: "Combos barba", itens: [
    ["c-corte-barbo", "Qualquer Corte + Barboterapia", 80, 90],
    ["c-barba-especial", "Barba Especial: Corte + Barboterapia + Hidratação + Sobrancelha", 100, 120],
  ]},
  { cat: "Química", itens: [
    ["platinado", "Platinado Global", 100, 120],
    ["pigmentacao", "Barba Pigmentação", 30, 30],
    ["luzes", "Luzes", 100, 120],
    ["selagem", "Selagem", 120, 90],
    ["alinhamento", "Alinhamento", 100, 90],
    ["botox", "Botox Capilar", 90, 60],
  ]},
].map(g => ({ cat: g.cat, itens: g.itens.map(([id, nome, preco, dur]) => ({ id, nome, preco, dur })) }));

const SERV_POR_ID = Object.fromEntries(SERVICOS.flatMap(g => g.itens).map(s => [s.id, s]));

/* ---------- utilidades de data ---------- */
const pad = n => String(n).padStart(2, "0");
const dataISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hhmm = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const moeda = v => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const DIAS_LONGOS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
function minutosAgora() { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
function parseISO(s) { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); }

/* ---------- "banco de dados" da demonstração ---------- */
const CHAVE = "meunobre.demo.v1";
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
  const ags = [];
  const nomes = ["Carlos M.", "João P.", "Ricardo S.", "André L.", "Bruno T.", "Felipe A.", "Marcos V.", "Thiago R.", "Paulo H.", "Igor N."];
  const servs = ["corte-degrade", "c-degrade-sobr", "corte-social", "barboterapia", "c-corte-barbo", "corte-militar", "barba-pezinho"];
  let k = 0;
  for (let i = 0; i < 3; i++) {
    const d = new Date(); d.setDate(d.getDate() + i);
    const h = CONFIG.horarios[d.getDay()];
    CONFIG.barbeiros.forEach((b, bi) => {
      let t = h[0] + (bi * 30) % 90;
      while (t < h[1] - 60) {
        if ((k * 7 + bi + i) % 3 !== 0) {
          const s = SERV_POR_ID[servs[k % servs.length]];
          ags.push({ id: "ex" + k, data: dataISO(d), inicio: t, fim: t + s.dur, barbeiro: b.id, servicos: [s.id], total: s.preco,
            cliente: nomes[k % nomes.length], fone: "(92) 9" + (8000 + k * 37) + "-" + (1000 + k * 53), status: "confirmado", origem: "exemplo", criado: Date.now() });
          t += s.dur + 15 * ((k % 3) + 1);
        } else t += 75;
        k++;
      }
    });
  }
  return { agendamentos: ags, bloqueios: [], criadoEm: dataISO(new Date()) };
}

function banco() {
  let db = lerBanco();
  if (!db || db.criadoEm !== dataISO(new Date())) { db = semearExemplos(); gravarBanco(db); }
  return db;
}

const Api = {
  agendamentos(data, barbeiroId) {
    return banco().agendamentos
      .filter(a => a.data === data && (!barbeiroId || a.barbeiro === barbeiroId) && a.status !== "cancelado")
      .sort((a, b) => a.inicio - b.inicio);
  },
  ocupado(data, barbeiroId, inicio, fim) {
    const db = banco();
    const conflitoAg = db.agendamentos.some(a => a.data === data && a.barbeiro === barbeiroId && a.status !== "cancelado" && inicio < a.fim && fim > a.inicio);
    const conflitoBl = db.bloqueios.some(b => b.data === data && b.barbeiro === barbeiroId && inicio < b.fim && fim > b.inicio);
    return conflitoAg || conflitoBl;
  },
  // horários livres para um barbeiro (ou qualquer um) com a duração pedida
  livres(data, barbeiroId, duracao) {
    const d = parseISO(data);
    const [abre, fecha] = CONFIG.horarios[d.getDay()];
    const hoje = data === dataISO(new Date());
    const minimo = hoje ? Math.ceil((minutosAgora() + 30) / CONFIG.passo) * CONFIG.passo : 0;
    const ids = barbeiroId ? [barbeiroId] : CONFIG.barbeiros.map(b => b.id);
    const res = [];
    for (let t = abre; t + duracao <= fecha; t += CONFIG.passo) {
      if (t < minimo) continue;
      const livresAqui = ids.filter(id => !Api.ocupado(data, id, t, t + duracao));
      if (livresAqui.length) res.push({ inicio: t, barbeiros: livresAqui });
    }
    return res;
  },
  criar({ data, inicio, barbeiro, servicos, cliente, fone, obs }) {
    const dur = servicos.reduce((s, id) => s + SERV_POR_ID[id].dur, 0);
    const fim = inicio + dur;
    // Revalida na hora de gravar: se outra pessoa pegou o horário, recusa.
    if (Api.ocupado(data, barbeiro, inicio, fim)) throw new Error("Esse horário acabou de ser reservado por outra pessoa. Escolha outro.");
    const db = banco();
    const ag = { id: "ag" + Date.now(), data, inicio, fim, barbeiro, servicos, cliente, fone, obs: obs || "",
      total: servicos.reduce((s, id) => s + SERV_POR_ID[id].preco, 0), status: "confirmado", origem: "site", criado: Date.now() };
    db.agendamentos.push(ag);
    gravarBanco(db, { tipo: "novo", ag });
    return ag;
  },
  mudarStatus(id, status) {
    const db = banco(); const a = db.agendamentos.find(x => x.id === id);
    if (a) { a.status = status; gravarBanco(db, { tipo: "status", ag: a }); }
  },
  bloquear(data, barbeiro, inicio, fim, motivo) {
    const db = banco(); db.bloqueios.push({ id: "bl" + Date.now(), data, barbeiro, inicio, fim, motivo });
    gravarBanco(db, { tipo: "bloqueio" });
  },
  bloqueios(data, barbeiroId) { return banco().bloqueios.filter(b => b.data === data && b.barbeiro === barbeiroId); },
  desbloquear(id) { const db = banco(); db.bloqueios = db.bloqueios.filter(b => b.id !== id); gravarBanco(db, { tipo: "bloqueio" }); },
  reiniciar() { localStorage.removeItem(CHAVE); gravarBanco(banco(), { tipo: "reset" }); },
  // avisa quando algo muda em outra aba/aparelho (na demo: outra aba do mesmo navegador)
  ouvir(cb) {
    if (canal) canal.onmessage = e => cb(e.data);
    window.addEventListener("storage", e => { if (e.key === CHAVE && !canal) cb({ tipo: "sync" }); });
  },
};

function nomeBarbeiro(id) { return (CONFIG.barbeiros.find(b => b.id === id) || {}).nome || "—"; }
