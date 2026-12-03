/* =====================================================================
   Meu Nobre · GESTÃO (demonstração)
   Cadastros, comandas, financeiro, marketing e avaliações.
   Na demo tudo fica no localStorage deste navegador. No sistema real cada
   bloco abaixo vira uma tabela no banco (Supabase/Postgres) com login e
   permissões por usuário.
   Carregar DEPOIS de dados.js: este arquivo aplica no site o que o dono
   cadastra (preços, barbeiros, horários, galeria, WhatsApp...).
   ===================================================================== */

const GKEY = "meunobre.gestao.v1";
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const hojeISO = () => dataISO(new Date());
const somaDias = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + n); return dataISO(d); };
const difDias = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5);
const reais = v => (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const mesISO = iso => iso.slice(0, 7);
const r2 = v => Math.round(v * 100) / 100;

/* Formas de pagamento: taxa da maquininha e em quantos dias o dinheiro cai na conta */
const FORMAS_PADRAO = [
  { id: "dinheiro", nome: "Dinheiro", taxa: 0, prazo: 0, conta: "caixa" },
  { id: "pix", nome: "Pix", taxa: 0, prazo: 0, conta: "banco" },
  { id: "debito", nome: "Cartão de débito", taxa: 1.4, prazo: 1, conta: "banco" },
  { id: "credito", nome: "Cartão de crédito", taxa: 3.1, prazo: 30, conta: "banco" },
];
const PERMISSOES = [
  ["inicio", "Início"], ["atendimentos", "Atendimentos e agenda"], ["comandas", "Comandas e vendas"], ["financeiro", "Financeiro"],
  ["marketing", "Marketing e avaliações"], ["cadastros", "Cadastros"], ["suporte", "Pedir alteração ao suporte"], ["negocio", "Meu negócio e sistema (administrador)"],
];
/* "Meu negócio" (site, usuários, configurações, backup) é exclusivo do administrador do sistema (suporte).
   O dono pede as mudanças pela tela Suporte e o administrador executa. */
const PERFIS = {
  Administrador: PERMISSOES.map(p => p[0]).filter(p => p !== "suporte"),
  Dono: ["inicio", "atendimentos", "comandas", "financeiro", "marketing", "cadastros", "suporte"],
  Gerente: ["inicio", "atendimentos", "comandas", "financeiro", "marketing", "cadastros", "suporte"],
  "Recepção": ["inicio", "atendimentos", "comandas", "cadastros"],
};
// senha guardada como resumo (na demo; no sistema real o login é do Supabase Auth)
const hashSenha = s => { let x = 5381; for (const c of "mn:" + s) x = ((x << 5) + x + c.charCodeAt(0)) | 0; return "h" + (x >>> 0).toString(36); };

/* ---------- semente determinística (a demo nasce igual em qualquer computador) ---------- */
function rnd(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function semearGestao() {
  const R = rnd(2026), pick = arr => arr[Math.floor(R() * arr.length)];
  const hoje = hojeISO(), H = new Date();
  const g = {
    versao: 2, criado: hoje,
    negocio: {
      nome: CONFIG.nome, slogan: "A arte de transformar pessoas.", cidade: CONFIG.cidade, endereco: CONFIG.endereco, referencia: CONFIG.referencia,
      sobre: "Mais do que um corte: um momento seu. Profissionais especializados e atendimento com hora marcada, para você entrar, relaxar e sair outra pessoa.",
      whatsapp: "(92) 98419-8224", instagram: CONFIG.instagram, google: "", cnpj: "",
      horarios: JSON.parse(JSON.stringify(CONFIG.horarios)),
      galeria: GALERIA.map(([arq, cap]) => ({ arq, cap })),
    },
    config: { antecedencia: 30, passo: 15, diasAFrente: 7, tolerancia: 10, comissaoPadrao: 40, formas: FORMAS_PADRAO,
      fidelidade: { ativo: true, meta: 10, premio: "Corte Social grátis" }, avaliacaoAuto: true, somNovo: true,
      // Área do cliente: quem cria conta no site ganha o cartão fidelidade e um desconto de boas-vindas
      conta: { fidSoCadastrados: true, descontoCadastro: 10 },
      suporte: { nome: "Suporte do sistema", whatsapp: "" } },
    solicitacoes: [],
    profissionais: [
      { id: "b1", nome: CONFIG.barbeiros[0].nome, papel: "Proprietário", especialidade: "Degradê e barba", pin: "1111", comissao: 0, fone: "", ativo: true },
      { id: "b2", nome: "Barbeiro 2", papel: "Barbeiro", especialidade: "Química e platinado", pin: "2222", comissao: 40, fone: "", ativo: true },
      { id: "b3", nome: "Barbeiro 3", papel: "Barbeiro", especialidade: "Tesoura e infantil", pin: "3333", comissao: 40, fone: "", ativo: true },
    ],
    servicos: {}, servicosExtra: [],
    produtos: [
      ["Pomada efeito matte", "Cuidados", 18, 45, 14, 5], ["Óleo para barba", "Cuidados", 22, 55, 3, 4], ["Shampoo para barba", "Cuidados", 15, 39, 9, 4],
      ["Balm pós-barba", "Cuidados", 16, 42, 6, 3], ["Cera em pó", "Cuidados", 14, 35, 11, 4], ["Pente de madeira", "Acessórios", 6, 20, 15, 5],
      ["Refrigerante lata", "Bebidas", 3, 6, 30, 12], ["Água mineral", "Bebidas", 1.2, 3, 40, 12], ["Cerveja long neck", "Bebidas", 5, 10, 22, 12],
    ].map(([nome, cat, custo, preco, estoque, minimo], i) => ({ id: "p" + (i + 1), nome, cat, custo, preco, estoque, minimo, fornecedor: cat === "Bebidas" ? "f2" : "f1", ativo: true })),
    fornecedores: [
      { id: "f1", nome: "Distribuidora de cosméticos (exemplo)", categoria: "Produtos", contato: "Vendedor", fone: "(92) 3000-0001", obs: "" },
      { id: "f2", nome: "Distribuidora de bebidas (exemplo)", categoria: "Bebidas", contato: "", fone: "(92) 3000-0002", obs: "" },
      { id: "f3", nome: "Proprietário do imóvel", categoria: "Aluguel", contato: "", fone: "", obs: "Vence todo dia 5" },
      { id: "f4", nome: "Energia elétrica", categoria: "Contas de consumo", contato: "", fone: "", obs: "" },
      { id: "f5", nome: "Escritório de contabilidade", categoria: "Serviços", contato: "", fone: "", obs: "" },
    ],
    clientes: [], comandas: [], lancamentos: [], pagar: [], receber: [], avaliacoes: [], campanhas: [], envios: [], espera: [],
    contas: [{ id: "caixa", nome: "Caixa da loja (gaveta)", saldoInicial: 200 }, { id: "banco", nome: "Conta bancária / Pix", saldoInicial: 6500 }],
    caixa: { aberto: null, sessoes: [] },
    promocoes: [
      { id: "pr1", nome: "Aniversariante do mês", tipo: "%", valor: 20, cupom: "NIVER20", validade: "", site: false, auto: "aniversario", ativo: true },
      { id: "pr2", nome: "Volta pra Meu Nobre", tipo: "%", valor: 15, cupom: "VOLTA15", validade: "", site: false, auto: "falta", ativo: true },
      { id: "pr3", nome: "Terça do degradê", tipo: "R$", valor: 5, cupom: "TERCA5", validade: somaDias(hoje, 30), site: true, auto: "", ativo: true, texto: "Toda terça, Corte Degradê com R$ 5 de desconto. Diga o cupom TERCA5 no atendimento." },
    ],
    pacotes: [
      { id: "pk1", nome: "Nobre Corte", tipo: "assinatura", preco: 99, servicos: "corte-social,corte-degrade,pezinho", qtd: 0, validade: 30, site: true, destaque: false, beneficios: "Cortes ilimitados (seg a qui)\nPezinho incluso\n10% em produtos", ativo: true, proposta: true },
      { id: "pk2", nome: "Nobre Completo", tipo: "assinatura", preco: 169, servicos: "c-corte-barbo,sobrancelha", qtd: 0, validade: 30, site: true, destaque: true, beneficios: "Cortes + barba ilimitados (seg a qui)\nSobrancelha inclusa\n1 hidratação por mês\nPrioridade na agenda", ativo: true, proposta: true },
      { id: "pk3", nome: "Nobre Família", tipo: "assinatura", preco: 229, servicos: "corte-social,corte-infantil", qtd: 0, validade: 30, site: true, destaque: false, beneficios: "Pai + 1 filho\n1 corte por semana para cada\n10% em química", ativo: true, proposta: true },
      { id: "pk4", nome: "Pacote 4 degradês", tipo: "pacote", preco: 140, servicos: "corte-degrade", qtd: 4, validade: 60, site: false, destaque: false, beneficios: "4 cortes degradê para usar em 60 dias", ativo: true },
    ],
    pacotesVendidos: [],
    automacoes: {
      lembrete: { ativo: true, canal: "push", horas: 2, msg: "Oi, {nome}! Seu horário na Meu Nobre é hoje às {hora} com {barbeiro}. Até já! 💈" },
      avaliacao: { ativo: true, canal: "whatsapp", msg: "Valeu pela visita, {nome}! 👑 Conta pra gente como foi, leva 10 segundos: {link}" },
      retorno: { ativo: true, canal: "push", dias: 21, msg: "{nome}, faz 3 semanas do seu último corte. Bora deixar no ponto de novo? Escolha seu horário: {site}" },
      falta: { ativo: true, canal: "whatsapp", dias: 35, cupom: "VOLTA15", msg: "{nome}, faz tempo que você não vem e sentimos sua falta! 💈 Volte esta semana com 15% de desconto, cupom {cupom}. Agende: {site}" },
      aniversario: { ativo: true, canal: "whatsapp", cupom: "NIVER20", msg: "Feliz aniversário, {nome}! 🎉 Seu presente: 20% de desconto em qualquer serviço este mês com o cupom {cupom}. Agende: {site}" },
      boasvindas: { ativo: false, canal: "whatsapp", msg: "Bem-vindo à Meu Nobre, {nome}! Salve este número para receber lembretes e novidades. 👑" },
    },
    instagram: { conectado: false, conta: "@barbeariameunobree", auto: { site: true, facebook: true, google: false, push: false }, posts: [] },
    usuarios: [
      { id: "u0", nome: "Administrador do sistema", login: "admin", senha: "", senhaH: "h1pm5cwq", perfil: "Administrador", permissoes: PERFIS.Administrador, ativo: true },
      { id: "u1", nome: "Dono da barbearia", login: "dono", senha: "9999", perfil: "Dono", permissoes: PERFIS.Dono, ativo: true },
      { id: "u2", nome: "Recepção", login: "recepcao", senha: "1234", perfil: "Recepção", permissoes: PERFIS["Recepção"], ativo: true },
    ],
  };

  /* Clientes de exemplo (nomes fictícios) */
  const nomes = ["Carlos Mendes", "João Pedro Lima", "Ricardo Souza", "André Luiz", "Bruno Teixeira", "Felipe Araújo", "Marcos Vinícius", "Thiago Rocha", "Paulo Henrique", "Igor Nogueira",
    "Lucas Ferreira", "Gabriel Costa", "Rafael Batista", "Diego Martins", "Mateus Oliveira", "Vitor Hugo", "Leonardo Silva", "Eduardo Pinheiro", "Rodrigo Castro", "Daniel Moura",
    "Henrique Alves", "Samuel Rezende", "Caio Monteiro", "Renan Farias", "Gustavo Brito", "Alexandre Cunha", "Wesley Santos", "Kevin Albuquerque", "Davi Lucas", "Enzo Gabriel",
    "Fábio Queiroz", "Jonas Ribeiro", "Murilo Tavares", "Otávio Prado", "Pietro Sales", "Raul Cardoso", "Sérgio Dantas", "Tiago Barros", "Ulisses Freitas", "Yuri Campos",
    "Nicolas Amaral", "Heitor Gomes", "Arthur Paiva", "Bernardo Leite", "Vinícius Melo", "Luan Pereira"];
  const sobren = ["Silva", "Souza", "Lima", "Costa", "Rocha", "Araújo", "Melo", "Barros", "Freitas", "Moraes", "Pinto", "Cavalcante", "Nunes", "Ramos", "Vieira", "Brandão", "Teles", "Maciel", "Sena", "Lopes", "Bezerra", "Ferraz", "Matos", "Guedes", "Siqueira", "Andrade", "Viana", "Medeiros", "Dias", "Correia", "Pacheco"];
  const primeiros = nomes.map(n => n.split(" ")[0]);
  for (let i = nomes.length; i < 150; i++) { const n = `${primeiros[(i * 7) % primeiros.length]} ${sobren[(i * 11) % sobren.length]}`; if (!nomes.includes(n)) nomes.push(n); }
  g.clientes = nomes.map((nome, i) => {
    const nasc = new Date(1975 + Math.floor(R() * 32), Math.floor(R() * 12), 1 + Math.floor(R() * 28));
    if (i === 3) { nasc.setMonth(H.getMonth()); nasc.setDate(H.getDate()); }            // aniversário hoje
    if (i === 11 || i === 27) { nasc.setMonth(H.getMonth()); nasc.setDate(Math.min(28, H.getDate() + 3 + i % 5)); } // ainda este mês
    return { id: "c" + (i + 1), nome, fone: `(92) 9${9100 + (i * 17) % 900}-${String(1000 + i * 131).slice(-4)}`, nasc: dataISO(nasc), email: "",
      optin: R() < 0.85, push: R() < 0.4, origem: pick(["Instagram", "Instagram", "Indicação", "Passou na frente", "Google"]), obs: "", criado: somaDias(hoje, -80), exemplo: true };
  });
  // parte dos clientes já criou conta no site (senha de exemplo 1234). Carlos Mendes ainda tem o desconto de boas-vindas.
  g.clientes.forEach((c, i) => { if (i % 3 || i >= 90) return; const desde = somaDias(hoje, -70 + (i % 40));
    c.conta = { senha: hashSenha("1234"), criado: desde }; c.descCadastroUsado = i === 0 ? null : somaDias(desde, 4); });

  /* Histórico: ~75 dias de atendimentos fechados, usando as mesmas regras do caixa */
  const servPop = ["corte-degrade", "corte-degrade", "c-degrade-sobr", "c-degrade-sobr", "corte-social", "corte-militar", "c-corte-barbo", "barboterapia", "barba-pezinho", "c-social-sobr", "corte-infantil", "platinado", "c-barba-especial", "pezinho", "sobrancelha", "luzes", "selagem"];
  const formas = ["pix", "pix", "pix", "pix", "dinheiro", "dinheiro", "debito", "debito", "credito", "credito"];
  const sumidos = new Set(["c5", "c9", "c14", "c22", "c31", "c38"]);   // pararam de vir há mais de 35 dias
  const retorno = new Set(["c2", "c17", "c40"]);                          // última visita há ~21 dias
  for (let d = -75; d <= -1; d++) {
    const iso = somaDias(hoje, d), dia = parseISO(iso).getDay();
    if (!CONFIG.horarios[dia]) continue;
    const qtd = dia === 0 ? 4 + Math.floor(R() * 4) : dia === 6 ? 14 + Math.floor(R() * 6) : 8 + Math.floor(R() * 7);
    for (let k = 0; k < qtd; k++) {
      let cli = pick(g.clientes);
      if (sumidos.has(cli.id) && d > -40) cli = g.clientes[(+cli.id.slice(1) + 7) % g.clientes.length];
      if (retorno.has(cli.id) && d > -21) cli = g.clientes[(+cli.id.slice(1) + 3) % g.clientes.length];
      if (sumidos.has(cli.id) && d > -40) continue;
      const s = SERV_POR_ID[pick(servPop)], prof = pick(g.profissionais);
      const itens = [{ tipo: "s", id: s.id, nome: s.nome, qtd: 1, preco: s.preco, custo: 0 }];
      if (R() < 0.22) { const p = pick(g.produtos); itens.push({ tipo: "p", id: p.id, nome: p.nome, qtd: 1, preco: p.preco, custo: p.custo }); }
      const tot = itens.reduce((t, x) => t + x.preco * x.qtd, 0);
      const hora = (CONFIG.horarios[dia][0]) + Math.floor(R() * ((CONFIG.horarios[dia][1] - CONFIG.horarios[dia][0]) / 30)) * 30;
      const c = { id: "cm" + iso.replace(/-/g, "") + k, data: iso, hora, clienteId: cli.id, clienteNome: cli.nome, profissional: prof.id, itens, desconto: 0, cupom: "",
        pagamentos: [{ forma: pick(formas), valor: tot }], origem: R() < 0.55 ? "site" : "balcao", status: "aberta" };
      fecharComandaEm(g, c, { semEstoque: true, semEnvio: true });
    }
    // toda segunda o dinheiro da gaveta vai para o banco (depósito), deixando o troco
    if (parseISO(iso).getDay() === 1) {
      const sc = g.contas[0].saldoInicial + g.lancamentos.filter(l => l.conta === "caixa").reduce((t, l) => t + (l.tipo === "E" ? l.valor : -l.valor), 0) - 200;
      if (sc > 0) { g.lancamentos.push({ id: uid("lc"), data: iso, tipo: "S", desc: "Depósito do caixa no banco", valor: r2(sc), conta: "caixa", categoria: "Transferência" });
        g.lancamentos.push({ id: uid("lc"), data: iso, tipo: "E", desc: "Depósito do caixa no banco", valor: r2(sc), conta: "banco", categoria: "Transferência" }); }
    }
    // quem está no ponto de voltar: último corte há 21–23 dias
    [...retorno].forEach((id, i) => { if (d !== -21 - i) return; const cli = g.clientes.find(c => c.id === id), s = SERV_POR_ID["corte-degrade"];
      fecharComandaEm(g, { id: "cm" + iso.replace(/-/g, "") + "r" + i, data: iso, hora: 600, clienteId: id, clienteNome: cli.nome, profissional: "b1", itens: [{ tipo: "s", id: s.id, nome: s.nome, qtd: 1, preco: s.preco, custo: 0 }],
        desconto: 0, cupom: "", pagamentos: [{ forma: "pix", valor: s.preco }], origem: "site", status: "aberta" }, { semEstoque: true }); });
  }
  /* Comandas antigas viram avaliações de exemplo (nunca vão para o site) */
  const comentarios = ["Melhor degradê da Cidade Nova.", "Atendimento top, pontual no horário.", "Ambiente muito bom, voltarei.", "Barboterapia sensacional!", "Muito caprichoso no acabamento.",
    "Gostei do corte, só demorou um pouco para começar.", "Agendei pelo site em 1 minuto, perfeito.", "Profissional atencioso, entendeu o que eu queria.", "", "Platinado ficou exatamente como pedi."];
  g.comandas.filter((_, i) => i % 37 === 5).slice(0, 18).forEach((c, i) => {
    g.avaliacoes.push({ id: "av" + i, data: c.data, comanda: c.id, clienteId: c.clienteId, clienteNome: c.clienteNome, profissional: c.profissional,
      nota: i % 9 === 4 ? 3 : i % 4 === 1 ? 4 : 5, comentario: comentarios[i % comentarios.length], publicar: true, publicado: false, exemplo: true, resposta: "" });
  });

  /* Contas a pagar (despesas fixas dos últimos 3 meses e do próximo) */
  const fixas = [["Aluguel do ponto", "f3", "Aluguel", 1800, 5], ["Energia elétrica", "f4", "Contas de consumo", 0, 12], ["Água", "", "Contas de consumo", 95, 15],
    ["Internet", "", "Contas de consumo", 119.9, 20], ["Contabilidade", "f5", "Serviços", 350, 10], ["Simples Nacional (DAS)", "", "Impostos", 0, 20], ["Compra de produtos", "f1", "Produtos para revenda", 0, 25], ["Retirada do dono (pró-labore)", "", "Retirada do dono", 3500, 28]];
  for (let m = -2; m <= 1; m++) {
    const base = new Date(H.getFullYear(), H.getMonth() + m, 1);
    fixas.forEach(([desc, forn, cat, val, dia]) => {
      const venc = dataISO(new Date(base.getFullYear(), base.getMonth(), dia));
      const valor = val || (desc.startsWith("Energia") ? 380 + Math.round(R() * 120) : desc.startsWith("Simples") ? 260 + Math.round(R() * 60) : 450 + Math.round(R() * 300));
      g.pagar.push({ id: uid("cp"), desc: `${desc} · ${MESES[base.getMonth()]}/${String(base.getFullYear()).slice(2)}`, fornecedor: forn, categoria: cat, valor, venc, pago: null, conta: "banco", recorrente: true });
    });
  }
  // paga tudo que venceu, menos uma conta (para mostrar o alerta de vencida)
  const vencidas = g.pagar.filter(p => p.venc < hoje).sort((a, b) => b.venc.localeCompare(a.venc));
  const fica = vencidas.find(p => p.categoria === "Contas de consumo");
  vencidas.filter(p => p !== fica).forEach(p => baixarPagarEm(g, p, p.venc, "banco"));
  /* Comissões já pagas dos meses anteriores */
  for (let m = -2; m <= -1; m++) {
    const ini = new Date(H.getFullYear(), H.getMonth() + m, 1), mm = dataISO(ini).slice(0, 7);
    comissoesPorProf(g, mm + "-01", mm + "-31").forEach(x => { if (x.comissao <= 0) return;
      const p = { id: uid("cp"), desc: `Comissão ${x.nome} · ${MESES[ini.getMonth()]}`, fornecedor: "", categoria: "Comissões", valor: r2(x.comissao), venc: dataISO(new Date(H.getFullYear(), H.getMonth() + m + 1, 5)), pago: null, conta: "banco", ref: "com:" + x.id + ":" + mm };
      g.pagar.push(p); if (p.venc < hoje) baixarPagarEm(g, p, p.venc, "banco"); });
  }
  /* Cartões que já caíram na conta */
  g.receber.filter(r => r.venc < hoje).forEach(r => baixarReceberEm(g, r, r.venc));
  /* Pacote vendido para mostrar o saldo */
  g.pacotesVendidos.push({ id: "pv1", pacote: "pk4", clienteId: "c7", saldo: 2, venc: somaDias(hoje, 34), data: somaDias(hoje, -26) });

  /* Campanhas já enviadas (exemplo) */
  g.campanhas.push(
    { id: "cp-ex1", data: somaDias(hoje, -18), titulo: "Sábado tem horário até 21h", msg: "Sábado a agenda fica aberta até as 21h. Garanta o seu: {site}", canal: "push", publico: "todos", enviados: 17, cupom: "", exemplo: true },
    { id: "cp-ex2", data: somaDias(hoje, -9), titulo: "Terça do degradê", msg: "{nome}, toda terça o degradê sai com R$ 5 de desconto. Cupom TERCA5. {site}", canal: "whatsapp", publico: "sumidos", enviados: 6, cupom: "TERCA5", exemplo: true });

  /* Publicações do Instagram (as fotos reais autorizadas) */
  const legendas = { "t2.jpg": "Degradê + barba alinhada", "t3.jpg": "Textura natural", "t4.jpg": "Degradê com risco", "t5.jpg": "Social com volume",
    "t6.jpg": "Mullet com desenho", "t7.jpg": "Barboterapia com toalha quente", "t8.jpg": "Atendimento Meu Nobre", "t9.jpg": "Platinado global", "t10.jpg": "Sejam bem-vindos à Meu Nobre" };
  g.instagram.posts = Object.entries(legendas).map(([arq, leg], i) => ({ id: "ig" + (i + 1), arq, legenda: leg, data: somaDias(hoje, -(i * 4 + 1)),
    replicado: { site: GALERIA.some(x => x[0] === arq), facebook: false, google: false, push: false } })).reverse();

  /* Caixa do dia aberto e sessões anteriores fechadas */
  g.caixa.aberto = { data: hoje, hora: (CONFIG.horarios[H.getDay()] || [540])[0], troco: 150, usuario: "Recepção" };
  for (let d = -6; d <= -1; d++) { const iso = somaDias(hoje, d); if (!CONFIG.horarios[parseISO(iso).getDay()]) continue;
    const din = g.comandas.filter(c => c.data === iso).reduce((t, c) => t + c.pagamentos.filter(p => p.forma === "dinheiro").reduce((s, p) => s + p.valor, 0), 0);
    g.caixa.sessoes.push({ data: iso, hora: 600, troco: 150, esperado: r2(150 + din), dif: d === -3 ? -5 : 0, usuario: "Recepção" }); }
  /* Lista de espera */
  g.espera.push({ id: "es1", criado: hoje, nome: g.clientes[60].nome, fone: g.clientes[60].fone, servico: "Corte Degradê", prof: "b1", data: hoje, periodo: "Noite" },
    { id: "es2", criado: hoje, nome: g.clientes[71].nome, fone: g.clientes[71].fone, servico: "Platinado Global", prof: "b2", data: somaDias(hoje, 1), periodo: "Tarde" });
  return g;
}

/* ===================== regras de negócio ===================== */
function formaCfg(g, id) { return g.config.formas.find(f => f.id === id) || g.config.formas[0]; }
function totalComanda(c) { return r2(c.itens.reduce((t, x) => t + x.preco * x.qtd, 0) - (c.desconto || 0)); }

function fecharComandaEm(g, c, op = {}) {
  c.total = totalComanda(c); c.status = "fechada"; c.fechada = c.fechada || Date.now();
  c.pagamentos.forEach(p => {
    const f = formaCfg(g, p.forma);
    if (!f.prazo) g.lancamentos.push({ id: uid("lc"), data: c.data, tipo: "E", desc: `Comanda ${c.id.slice(-5)} · ${c.clienteNome}`, valor: p.valor, conta: f.conta, categoria: "Atendimentos", forma: f.id, ref: c.id });
    else g.receber.push({ id: uid("cr"), desc: `${f.nome} · comanda ${c.id.slice(-5)} · ${c.clienteNome}`, clienteId: c.clienteId, valor: r2(p.valor * (1 - f.taxa / 100)), bruto: p.valor, taxa: r2(p.valor * f.taxa / 100),
      venc: somaDias(c.data, f.prazo), recebido: null, conta: f.conta, origem: "cartao", ref: c.id });
    if (f.taxa && !f.prazo) c.taxas = (c.taxas || 0) + r2(p.valor * f.taxa / 100);
    if (f.prazo) c.taxas = (c.taxas || 0) + r2(p.valor * f.taxa / 100);
  });
  if (!op.semEstoque) c.itens.filter(x => x.tipo === "p").forEach(x => { const p = g.produtos.find(y => y.id === x.id); if (p) p.estoque -= x.qtd; });
  c.itens.filter(x => x.tipo === "pac").forEach(x => { const pv = g.pacotesVendidos.find(y => y.id === x.ref); if (pv) pv.saldo = Math.max(0, pv.saldo - 1); });
  c.itens.filter(x => x.tipo === "venda-pac").forEach(x => { const pk = g.pacotes.find(y => y.id === x.id);
    if (pk) g.pacotesVendidos.push({ id: uid("pv"), pacote: pk.id, clienteId: c.clienteId, saldo: pk.tipo === "pacote" ? pk.qtd : 999, venc: somaDias(c.data, pk.validade || 30), data: c.data }); });
  if (!g.comandas.includes(c)) g.comandas.push(c);
  return c;
}
function baixarPagarEm(g, p, data, conta) {
  p.pago = data; p.conta = conta || p.conta || "banco";
  g.lancamentos.push({ id: uid("lc"), data, tipo: "S", desc: p.desc, valor: p.valor, conta: p.conta, categoria: p.categoria, ref: p.id });
}
function baixarReceberEm(g, r, data) {
  r.recebido = data;
  g.lancamentos.push({ id: uid("lc"), data, tipo: "E", desc: r.desc, valor: r.valor, conta: r.conta || "banco", categoria: r.origem === "cartao" ? "Recebimento de cartão" : "Recebimentos", ref: r.id });
}
function comissoesPorProf(g, de, ate) {
  return g.profissionais.map(p => {
    const cs = g.comandas.filter(c => c.status === "fechada" && c.profissional === p.id && c.data >= de && c.data <= ate);
    const serv = cs.reduce((t, c) => t + c.itens.filter(x => x.tipo === "s").reduce((s, x) => s + x.preco * x.qtd, 0), 0);
    const desc = cs.reduce((t, c) => t + (c.desconto || 0), 0);
    const base = Math.max(0, serv - desc);
    return { id: p.id, nome: p.nome, pct: p.comissao, atend: cs.length, servicos: serv, base, comissao: r2(base * p.comissao / 100), prod: cs.reduce((t, c) => t + c.itens.filter(x => x.tipo === "p").reduce((s, x) => s + x.preco * x.qtd, 0), 0) };
  });
}

/* ===================== API da gestão ===================== */
const Gestao = {
  _g: null,
  dados() {
    if (this._g) return this._g;
    let g = null; try { g = JSON.parse(localStorage.getItem(GKEY)); } catch {}
    if (!g || g.versao !== 2) { g = semearGestao(); this._g = g; this.salvar(); }
    this._g = g; return g;
  },
  salvar(evento) {
    try { localStorage.setItem(GKEY, JSON.stringify(this._g)); } catch (e) { console.warn("localStorage cheio", e); }
    if (canal) canal.postMessage({ tipo: "gestao", ev: evento || "salvo" });
  },
  recarregar() { this._g = null; return this.dados(); },
  reiniciar() { try { localStorage.removeItem(GKEY); localStorage.removeItem(CHAVE); } catch {} this._g = null; this.dados(); banco(); this.animarHoje(true); },

  /* ---------- clientes ---------- */
  cliente(id) { return this.dados().clientes.find(c => c.id === id) || null; },
  clientePorFone(fone) { const d = (fone || "").replace(/\D/g, "").slice(-9); return d.length >= 8 ? this.dados().clientes.find(c => c.fone.replace(/\D/g, "").slice(-9) === d) : null; },
  upsertCliente({ nome, fone, origem }) {
    const g = this.dados(); let c = this.clientePorFone(fone);
    if (!c) { c = { id: uid("c"), nome, fone, nasc: "", email: "", optin: true, push: false, origem: origem || "Site", obs: "", criado: hojeISO() }; g.clientes.push(c); }
    return c;
  },
  // estatísticas por cliente: visitas, gasto, última visita, segmento
  stats() {
    const g = this.dados(), m = {};
    const desde = {}; g.clientes.forEach(c => { m[c.id] = { visitas: 0, fidVisitas: 0, gasto: 0, ultima: null, primeira: null, servicos: {} }; desde[c.id] = this.temFidelidade(c) ? (c.conta ? c.conta.criado : "") : null; });
    g.comandas.forEach(c => { if (c.status !== "fechada" || !m[c.clienteId]) return; const s = m[c.clienteId];
      s.visitas++; if (desde[c.clienteId] !== null && c.data >= desde[c.clienteId]) s.fidVisitas++; s.gasto += c.total; if (!s.ultima || c.data > s.ultima) s.ultima = c.data; if (!s.primeira || c.data < s.primeira) s.primeira = c.data;
      c.itens.forEach(x => { if (x.tipo === "s") s.servicos[x.id] = (s.servicos[x.id] || 0) + 1; }); });
    const gastos = Object.values(m).map(s => s.gasto).sort((a, b) => b - a), corteVip = gastos[Math.floor(gastos.length * 0.2)] || 1e9;
    const hoje = hojeISO(), falta = g.automacoes.falta.dias || 35;
    Object.values(m).forEach(s => {
      s.dias = s.ultima ? difDias(s.ultima, hoje) : null;
      s.ticket = s.visitas ? s.gasto / s.visitas : 0;
      s.segmento = !s.visitas ? "Novo" : s.dias >= falta ? "Sumido" : s.gasto >= corteVip ? "VIP" : s.visitas === 1 ? "1ª visita" : "Ativo";
      s.fidelidade = s.fidVisitas % (g.config.fidelidade.meta || 10);
    });
    return m;
  },
  // cartão fidelidade: só para quem tem conta no site (se a regra estiver ligada)
  temFidelidade(c) { const cfg = this.dados().config; return !!(cfg.fidelidade.ativo && c && (c.conta || !(cfg.conta && cfg.conta.fidSoCadastrados))); },

  /* ---------- área do cliente (conta no site) ---------- */
  hashSenha,
  contaCriar({ nome, fone, nasc, email, senha, optin }) {
    const g = this.dados(); let c = this.clientePorFone(fone);
    if (c && c.conta) return { erro: "Este WhatsApp já tem conta. Toque em Entrar." };
    if (!c) c = this.upsertCliente({ nome, fone, origem: "Site" });
    Object.assign(c, { nome, nasc: nasc || c.nasc || "", email: email || c.email || "", optin: optin !== false, conta: { senha: hashSenha(senha), criado: hojeISO() }, descCadastroUsado: null });
    if (!g.clientes.includes(c)) g.clientes.push(c);
    this.salvar("conta"); return { c };
  },
  contaEntrar(fone, senha) { const c = this.clientePorFone(fone); return c && c.conta && c.conta.senha === hashSenha(senha) ? c : null; },
  // vantagens que o cliente tem agora (mostradas na área do cliente e na comanda)
  beneficios(c) {
    const g = this.dados(), out = [], pct = (g.config.conta || {}).descontoCadastro || 0;
    if (c && c.conta && pct && !c.descCadastroUsado) out.push({ id: "cadastro", titulo: `${pct}% de boas-vindas`, texto: "Vale no seu próximo atendimento. É aplicado na hora de pagar.", pct });
    if (c && c.nasc && c.nasc.slice(5, 7) === pad(new Date().getMonth() + 1) && g.automacoes.aniversario.ativo) { const p = this.cupom(g.automacoes.aniversario.cupom);
      if (p) out.push({ id: "aniversario", titulo: `Aniversário: ${p.tipo === "%" ? p.valor + "%" : reais(p.valor)} de desconto`, texto: `Válido este mês com o cupom ${p.cupom}.`, cupom: p.cupom }); }
    return out;
  },
  solicitar({ tipo, texto, urgencia, usuario }) { const g = this.dados(); g.solicitacoes = g.solicitacoes || [];
    const s = { id: uid("sl"), data: hojeISO(), hora: minutosAgora(), tipo, texto, urgencia, usuario, status: "Aberta", resposta: "" }; g.solicitacoes.unshift(s); this.salvar("solicitacao"); return s; },
  aniversariantes(escopo = "hoje") {
    const h = new Date(), md = `${pad(h.getMonth() + 1)}-${pad(h.getDate())}`;
    return this.dados().clientes.filter(c => c.nasc && (escopo === "hoje" ? c.nasc.slice(5) === md : c.nasc.slice(5, 7) === pad(h.getMonth() + 1)));
  },
  publico(seg) {
    const g = this.dados(), st = this.stats();
    const f = { todos: () => true, sumidos: c => st[c.id].segmento === "Sumido", vip: c => st[c.id].segmento === "VIP", aniversario: c => this.aniversariantes("mes").includes(c),
      novos: c => st[c.id].visitas <= 1, quimica: c => ["platinado", "luzes", "selagem", "alinhamento", "botox", "pigmentacao"].some(s => st[c.id].servicos[s]) }[seg] || (() => true);
    return g.clientes.filter(c => c.optin && f(c));
  },

  /* ---------- atendimentos ---------- */
  aoAgendar(ag) {
    const g = this.dados();
    const c = ag.clienteId ? this.cliente(ag.clienteId) : this.upsertCliente({ nome: ag.cliente, fone: ag.fone, origem: ag.origem === "site" ? "Site" : "Balcão" });
    if (c && !ag.clienteId) { ag.clienteId = c.id; Api.atualizar(ag.id, { clienteId: c.id }); }
    this.salvar("agendou");
  },
  // abre a comanda de um atendimento (ou de uma venda avulsa)
  novaComanda({ ag, clienteId, clienteNome, profissional }) {
    const itens = ag ? ag.servicos.map(id => ({ tipo: "s", id, nome: SERV_POR_ID[id].nome, qtd: 1, preco: SERV_POR_ID[id].preco, custo: 0 })) : [];
    return { id: uid("cm"), data: hojeISO(), hora: minutosAgora(), agId: ag ? ag.id : null, clienteId: clienteId || (ag && ag.clienteId) || null,
      clienteNome: clienteNome || (ag && ag.cliente) || "Cliente avulso", profissional: profissional || (ag && ag.barbeiro) || CONFIG.barbeiros[0].id,
      itens, desconto: 0, cupom: "", pagamentos: [], origem: ag ? ag.origem : "balcao", status: "aberta" };
  },
  salvarAberta(c) { const g = this.dados(); const i = g.comandas.findIndex(x => x.id === c.id); if (i >= 0) g.comandas[i] = c; else g.comandas.push(c); this.salvar("comanda"); },
  fecharComanda(c) {
    const g = this.dados();
    const i = g.comandas.findIndex(x => x.id === c.id); if (i >= 0) g.comandas.splice(i, 1);
    fecharComandaEm(g, c);
    if (c.benefCadastro) { const cli = this.cliente(c.clienteId); if (cli) cli.descCadastroUsado = c.data; }
    if (c.agId) Api.mudarStatus(c.agId, "concluido");
    if (g.config.avaliacaoAuto) this.registrarEnvio({ auto: "avaliacao", clienteId: c.clienteId, canal: g.automacoes.avaliacao.canal, msg: this.texto(g.automacoes.avaliacao.msg, c.clienteId, { link: this.linkAvaliacao(c.id) }), status: "pendente", ref: c.id });
    this.salvar("fechou");
    return c;
  },
  cupom(codigo) { const p = this.dados().promocoes.find(x => x.ativo && x.cupom && x.cupom.toUpperCase() === (codigo || "").trim().toUpperCase()); return p && (!p.validade || p.validade >= hojeISO()) ? p : null; },
  descontoDe(p, subtotal) { return !p ? 0 : r2(p.tipo === "%" ? subtotal * p.valor / 100 : Math.min(subtotal, p.valor)); },
  pacotesDoCliente(clienteId) { return this.dados().pacotesVendidos.filter(p => p.clienteId === clienteId && p.saldo > 0 && p.venc >= hojeISO()); },

  /* ---------- financeiro ---------- */
  saldos() {
    const g = this.dados();
    return g.contas.map(c => ({ ...c, saldo: r2(c.saldoInicial + g.lancamentos.filter(l => l.conta === c.id).reduce((t, l) => t + (l.tipo === "E" ? l.valor : -l.valor), 0)) }));
  },
  lancar({ data, tipo, desc, valor, conta, categoria }) { const g = this.dados(); const l = { id: uid("lc"), data: data || hojeISO(), tipo, desc, valor: r2(+valor), conta, categoria: categoria || "Outros" }; g.lancamentos.push(l); this.salvar("lanc"); return l; },
  pagarConta(id, conta, data) { const g = this.dados(); const p = g.pagar.find(x => x.id === id); if (!p || p.pago) return;
    baixarPagarEm(g, p, data || hojeISO(), conta);
    if (p.recorrente && !g.pagar.some(x => x.recorrenteDe === p.id)) { /* a próxima já existe na semente; no real, gera a do mês seguinte */ }
    this.salvar("pagou"); },
  receberConta(id, data) { const g = this.dados(); const r = g.receber.find(x => x.id === id); if (!r || r.recebido) return; baixarReceberEm(g, r, data || hojeISO()); this.salvar("recebeu"); },
  resultado(mes) {
    const g = this.dados(), de = mes + "-01", ate = mes + "-31";
    const cs = g.comandas.filter(c => c.status === "fechada" && c.data >= de && c.data <= ate);
    const soma = (f) => cs.reduce((t, c) => t + c.itens.filter(f).reduce((s, x) => s + x.preco * x.qtd, 0), 0);
    const serv = soma(x => x.tipo === "s"), prod = soma(x => x.tipo === "p"), pac = soma(x => x.tipo === "venda-pac");
    const desc = cs.reduce((t, c) => t + (c.desconto || 0), 0), taxas = cs.reduce((t, c) => t + (c.taxas || 0), 0);
    const cmv = cs.reduce((t, c) => t + c.itens.filter(x => x.tipo === "p").reduce((s, x) => s + (x.custo || 0) * x.qtd, 0), 0);
    const com = comissoesPorProf(g, de, ate).reduce((t, x) => t + x.comissao, 0);
    const desp = {}; let retirada = 0;
    g.pagar.filter(p => p.venc >= de && p.venc <= ate && p.categoria !== "Comissões").forEach(p => { if (p.categoria === "Retirada do dono") retirada += p.valor; else desp[p.categoria] = (desp[p.categoria] || 0) + p.valor; });
    const totDesp = Object.values(desp).reduce((a, b) => a + b, 0);
    const bruta = serv + prod + pac, liquida = bruta - desc - taxas, lucro = r2(liquida - cmv - com - totDesp);
    return { atend: cs.length, serv, prod, pac, bruta, desc, taxas: r2(taxas), liquida, cmv, com, desp, totDesp, lucro, retirada, sobra: r2(lucro - retirada), ticket: cs.length ? (bruta - desc) / cs.length : 0 };
  },
  faturamentoDias(n = 30) {
    const g = this.dados(), out = [];
    for (let i = n - 1; i >= 0; i--) { const iso = somaDias(hojeISO(), -i); out.push({ iso, v: g.comandas.filter(c => c.status === "fechada" && c.data === iso).reduce((t, c) => t + c.total, 0) }); }
    return out;
  },

  /* ---------- marketing ---------- */
  // link do site nas mensagens. Aberto direto do computador (file://) não existe link público: mostra o domínio sugerido.
  siteUrl() { return location.protocol === "file:" ? "meunobre.com.br" : location.href.replace(/[^/]*$/, "").replace(/[?#].*$/, ""); },
  linkAvaliacao(comandaId) { return (location.protocol === "file:" ? "meunobre.com.br/" : location.href.replace(/[?#].*$/, "").replace(/[^/]*$/, "")) + "avaliar.html?c=" + encodeURIComponent(comandaId); },
  texto(modelo, clienteId, extra = {}) {
    const c = this.cliente(clienteId) || { nome: extra.nome || "Cliente" };
    return modelo.replace(/\{nome\}/g, c.nome.split(" ")[0]).replace(/\{site\}/g, this.siteUrl()).replace(/\{cupom\}/g, extra.cupom || "")
      .replace(/\{link\}/g, extra.link || "").replace(/\{hora\}/g, extra.hora || "").replace(/\{barbeiro\}/g, extra.barbeiro || "");
  },
  registrarEnvio(e) { const g = this.dados(); const x = { id: uid("en"), data: hojeISO(), hora: minutosAgora(), ...e }; g.envios.push(x); return x; },
  jaEnviado(auto, clienteId, dias) { const lim = somaDias(hojeISO(), -dias); return this.dados().envios.some(e => e.auto === auto && e.clienteId === clienteId && e.data >= lim && e.status !== "pendente"); },
  // fila de mensagens automáticas de hoje, regra por regra
  filaAutomatica() {
    const g = this.dados(), A = g.automacoes, st = this.stats(), hoje = hojeISO(), fila = [];
    if (A.aniversario.ativo) this.aniversariantes("hoje").forEach(c => { if (!this.jaEnviado("aniversario", c.id, 300)) fila.push({ auto: "aniversario", c, msg: this.texto(A.aniversario.msg, c.id, { cupom: A.aniversario.cupom }) }); });
    if (A.falta.ativo) g.clientes.forEach(c => { const s = st[c.id]; if (s.dias != null && s.dias >= A.falta.dias && s.dias <= A.falta.dias + 60 && c.optin && !this.jaEnviado("falta", c.id, 30)) fila.push({ auto: "falta", c, msg: this.texto(A.falta.msg, c.id, { cupom: A.falta.cupom }), info: `${s.dias} dias sem vir` }); });
    if (A.retorno.ativo) g.clientes.forEach(c => { const s = st[c.id]; const temFuturo = Api.todos().some(a => a.clienteId === c.id && a.data >= hoje && a.status === "confirmado");
      if (s.dias != null && s.dias >= A.retorno.dias && s.dias < A.retorno.dias + 4 && !temFuturo && !this.jaEnviado("retorno", c.id, 15)) fila.push({ auto: "retorno", c, msg: this.texto(A.retorno.msg, c.id), info: `último corte há ${s.dias} dias` }); });
    if (A.lembrete.ativo) Api.agendamentos(hoje).filter(a => a.status === "confirmado" && a.inicio > minutosAgora() && a.inicio - minutosAgora() <= A.lembrete.horas * 60).forEach(a => {
      const c = this.cliente(a.clienteId) || { id: null, nome: a.cliente, fone: a.fone }; if (!this.jaEnviado("lembrete:" + a.id, c.id, 1)) fila.push({ auto: "lembrete", ref: a.id, c, msg: this.texto(A.lembrete.msg, c.id, { nome: a.cliente, hora: hhmm(a.inicio), barbeiro: nomeBarbeiro(a.barbeiro) }), info: `hoje ${hhmm(a.inicio)}` }); });
    if (A.avaliacao.ativo) g.envios.filter(e => e.auto === "avaliacao" && e.status === "pendente").forEach(e => { const c = this.cliente(e.clienteId); if (c) fila.push({ auto: "avaliacao", envio: e.id, c, msg: e.msg, info: "atendido hoje" }); });
    if (A.boasvindas.ativo) g.clientes.filter(c => c.criado === hoje && !this.jaEnviado("boasvindas", c.id, 999)).forEach(c => fila.push({ auto: "boasvindas", c, msg: this.texto(A.boasvindas.msg, c.id) }));
    return fila;
  },
  // dispara um push para quem tem o app/site com avisos ativos (na demo: as abas abertas deste navegador)
  push(titulo, corpo, img) { if (canal) canal.postMessage({ tipo: "push", titulo, corpo, img }); },
  publicarAvaliacao({ comanda, nota, comentario, publicar, nome }) {
    const g = this.dados(), c = g.comandas.find(x => x.id === comanda);
    const a = { id: uid("av"), data: hojeISO(), comanda, clienteId: c ? c.clienteId : null, clienteNome: c ? c.clienteNome : (nome || "Cliente"), profissional: c ? c.profissional : null,
      nota, comentario, publicar: !!publicar, publicado: false, exemplo: false, resposta: "" };
    g.avaliacoes.push(a); this.salvar("avaliacao"); return a;
  },

  /* ---------- usuários ---------- */
  login(login, senha) { return this.dados().usuarios.find(u => u.ativo && u.login === (login || "").trim().toLowerCase() && senha && (u.senhaH ? u.senhaH === hashSenha(senha) : u.senha === senha)) || null; },

  /* ---------- deixa a agenda de hoje com cara de dia real ---------- */
  animarHoje(forcar) {
    const db = banco(); if (!db.novoDia && !forcar) return;
    const g = this.dados(), R = rnd(+hojeISO().replace(/-/g, "")), agora = minutosAgora(); let atrasou = false;
    db.agendamentos.filter(a => a.origem === "exemplo").forEach((a, i) => {
      const c = g.clientes[Math.floor(R() * g.clientes.length)]; a.cliente = c.nome; a.fone = c.fone; a.clienteId = c.id;
      if (a.data !== hojeISO()) return;
      if (a.fim <= agora - 5) a.status = i % 11 === 3 ? "faltou" : "concluido";
      else if (a.inicio <= agora && a.fim > agora) { // o primeiro que já passou da tolerância fica "atrasado" (cliente não chegou)
        if (!atrasou && agora - a.inicio > (CONFIG.tolerancia || 10)) { atrasou = true; a.status = "confirmado"; } else a.status = "atendimento"; }
      else if (a.inicio > agora && a.inicio - agora <= 20 && i % 2) a.status = "aguardando";
    });
    // um atrasado e um aguardando pagamento, para o painel mostrar todos os estados
    const hojeAgs = db.agendamentos.filter(a => a.data === hojeISO()).sort((a, b) => a.inicio - b.inicio);
    const pag = hojeAgs.filter(a => a.status === "concluido").pop(); if (pag) pag.status = "pagamento";
    db.agendamentos.filter(a => a.data === hojeISO() && a.status === "concluido").forEach(a => {
      if (g.comandas.some(c => c.agId === a.id)) return;
      const c = this.novaComanda({ ag: a }); c.hora = a.fim; c.pagamentos = [{ forma: ["pix", "dinheiro", "debito", "credito"][Math.floor(R() * 4)], valor: totalComanda(c) }];
      fecharComandaEm(g, c, { semEstoque: true });
    });
    db.novoDia = false; gravarBanco(db); this.salvar("animou");
  },
};

/* ===================== aplica no site o que o dono cadastrou ===================== */
(function aplicarNoSite() {
  const g = Gestao.dados(), n = g.negocio;
  const wa = (n.whatsapp || "").replace(/\D/g, "");
  Object.assign(CONFIG, { nome: n.nome, endereco: n.endereco, referencia: n.referencia || "", slogan: n.slogan, sobre: n.sobre, google: n.google, whatsapp: wa.length === 10 || wa.length === 11 ? "55" + wa : wa, instagram: n.instagram, horarios: n.horarios,
    antecedencia: g.config.antecedencia, passo: g.config.passo, diasAFrente: g.config.diasAFrente, tolerancia: g.config.tolerancia });
  CONFIG.barbeiros = g.profissionais.filter(p => p.ativo).map(p => ({ id: p.id, nome: p.nome, papel: p.papel, pin: p.pin, especialidade: p.especialidade }));
  // serviços: preço, tempo e ativo/inativo
  Object.entries(g.servicos).forEach(([id, o]) => { if (SERV_POR_ID[id]) Object.assign(SERV_POR_ID[id], o); });
  g.servicosExtra.forEach(s => { SERV_POR_ID[s.id] = s; let cat = SERVICOS.find(x => x.cat === s.cat); if (!cat) { cat = { cat: s.cat, itens: [] }; SERVICOS.push(cat); } if (!cat.itens.includes(s)) cat.itens.push(s); });
  Object.entries(COMBOS).forEach(([id, partes]) => { const s = SERV_POR_ID[id]; s.avulso = partes.reduce((t, p) => t + SERV_POR_ID[p].preco, 0); });
  SERVICOS.forEach(cat => cat.itens.forEach(s => s.cat = s.cat || cat.cat));
  SERVICOS.forEach(cat => cat.itens = cat.itens.filter(s => s.ativo !== false));
  for (let i = SERVICOS.length - 1; i >= 0; i--) if (!SERVICOS[i].itens.length) SERVICOS.splice(i, 1);
  for (let i = DESTAQUES.length - 1; i >= 0; i--) if (SERV_POR_ID[DESTAQUES[i]].ativo === false) DESTAQUES.splice(i, 1);
  GALERIA.splice(0, GALERIA.length, ...n.galeria.map(x => [x.arq, x.cap]));
  Gestao.animarHoje();
})();
