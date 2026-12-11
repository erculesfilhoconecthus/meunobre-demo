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

/* Formas de pagamento: taxa da maquininha e em quantos dias o dinheiro cai na conta.
   Taxas FIXAS da maquininha Mercado Pago informadas pelo dono (print de 08/12, faixa de R$ 10 mil a R$ 20 mil por mês).
   Só o administrador do sistema muda (Meu negócio → Configurações). */
const TAXAS_MAQUININHA = { fonte: "Mercado Pago · faixa R$ 10 mil a R$ 20 mil/mês (print do dono, 08/12/2026)", debito: 1.22, credito: 3.02, credito12: 11.73 };
const FORMAS_PADRAO = [
  { id: "dinheiro", nome: "Dinheiro", taxa: 0, prazo: 0, conta: "caixa" },
  { id: "pix", nome: "Pix", taxa: 0, prazo: 0, conta: "banco" },
  { id: "debito", nome: "Cartão de débito", taxa: TAXAS_MAQUININHA.debito, prazo: 1, conta: "banco", fixa: true },
  { id: "credito", nome: "Cartão de crédito à vista", taxa: TAXAS_MAQUININHA.credito, prazo: 30, conta: "banco", fixa: true },
  { id: "credito12", nome: "Cartão de crédito parcelado (até 12x)", taxa: TAXAS_MAQUININHA.credito12, prazo: 30, conta: "banco", fixa: true },
];
const PERMISSOES = [
  ["inicio", "Início"], ["atendimentos", "Atendimentos e agenda"], ["comandas", "Comandas e vendas"], ["financeiro", "Financeiro"],
  ["marketing", "Marketing e avaliações"], ["cadastros", "Cadastros"], ["equipe", "Equipe, logins e senhas"], ["regras", "Agendamento online e chave Pix"], ["suporte", "Pedir alteração ao suporte"], ["negocio", "Meu negócio e sistema (administrador)"],
];
/* "Meu negócio" (site, configurações, backup) é exclusivo do administrador do sistema (suporte).
   O dono cria usuários e troca senhas em Cadastros → Equipe e senhas (pedido de 08/12).
   Perfil "Barbeiro": entra só no app do barbeiro (painel.html), ligado a um profissional. */
const PERFIS = {
  Administrador: PERMISSOES.map(p => p[0]).filter(p => p !== "suporte"),
  Dono: ["inicio", "atendimentos", "comandas", "financeiro", "marketing", "cadastros", "equipe", "regras", "suporte"],
  Gerente: ["inicio", "atendimentos", "comandas", "financeiro", "marketing", "cadastros", "suporte"],
  "Recepção": ["inicio", "atendimentos", "comandas", "cadastros"],
  Barbeiro: [],
};
// senha guardada como resumo (na demo; no sistema real o login é do Supabase Auth)
// escapa texto para HTML (usado nas páginas públicas) e só aceita foto da própria demo ou enviada pelo cadastro
const escH = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fotoSegura = u => /^(data:image\/(png|jpe?g|webp);base64,|assets\/)[^"'<>\s]*$/i.test(String(u || "")) ? String(u) : "";
const dBRc = iso => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "";
/* Pix "copia e cola" (BR Code estático, padrão EMV do Banco Central) com valor. O mesmo texto vira o QR Code.
   No sistema real, o Mercado Pago gera a cobrança e confirma o pagamento sozinho. */
function pixCopiaECola({ chave, tipoChave, nome, cidade, valor, txid }) {
  const limpa = (s, n) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9 .\-@+_]/g, "").toUpperCase().trim().slice(0, n);
  const campo = (id, v) => id + String(v.length).padStart(2, "0") + v;
  const conta = campo("00", "br.gov.bcb.pix") + campo("01", normalizarChavePix(chave, tipoChave));
  const tx = (String(txid || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 25)) || "***";
  const p = campo("00", "01") + campo("26", conta) + campo("52", "0000") + campo("53", "986") + (valor ? campo("54", (+valor).toFixed(2)) : "") +
    campo("58", "BR") + campo("59", limpa(nome, 25) || "RECEBEDOR") + campo("60", limpa(cidade, 15) || "MANAUS") + campo("62", campo("05", tx)) + "6304";
  return p + crc16Pix(p);
}
// chave Pix no formato que os bancos aceitam: CPF/CNPJ só dígitos, celular +55DDDNÚMERO, e-mail minúsculo, aleatória (UUID) minúscula
function normalizarChavePix(k, tipo) {
  const s = String(k || "").trim(), dig = s.replace(/\D/g, "");
  if (tipo === "doc") return dig;
  if (tipo === "celular") { const d = dig.replace(/^0+/, ""); return "+" + (d.length <= 11 ? "55" + d : d); } // tira o 0 do DDD (092...)
  if (tipo === "email" || tipo === "aleatoria") return s.toLowerCase().slice(0, 77);
  if (/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(s)) return s.toLowerCase().slice(0, 77);
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return s.toLowerCase();
  if (/^\+?[\d\s().-]+$/.test(s)) { if (s.startsWith("+")) return "+" + dig;
    if (dig.length === 11 && !/^\d{2}9/.test(dig)) return dig;          // CPF (11 dígitos que não parecem celular)
    if (dig.length === 14) return dig;                                    // CNPJ
    if (dig.length === 10 || dig.length === 11) return "+55" + dig;       // celular/telefone com DDD
    if (dig.length === 12 || dig.length === 13) return "+" + dig;         // já com 55
    return dig; }
  return s.slice(0, 77);
}
// "Quem vai receber": dados do titular como aparecem no comprovante do banco (site e prévia na gestão)
function quemRecebe(s) {
  if (!s) return [];
  const dig = String(s.chave || "").replace(/\D/g, ""), tipo = s.tipoChave === "doc" ? (dig.length === 14 ? "CNPJ" : "CPF") : { celular: "celular", email: "e-mail", aleatoria: "chave aleatória" }[s.tipoChave] || "";
  return [["Nome", s.titular || s.nome], ["CPF/CNPJ", s.doc || (s.tipoChave === "doc" ? s.chave : "")], ["Instituição", s.instituicao],
    [tipo === "chave aleatória" ? "Chave aleatória" : tipo ? "Chave de " + tipo : "Chave Pix", s.chave]].filter(([, v]) => v);
}
// CRC16-CCITT (polinômio 0x1021, início 0xFFFF), exigido no fim do código Pix
function crc16Pix(p) { let crc = 0xFFFF; for (let i = 0; i < p.length; i++) { crc ^= p.charCodeAt(i) << 8; for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF; }
  return crc.toString(16).toUpperCase().padStart(4, "0"); }
// QR Code em SVG (biblioteca qrcode-generator, MIT, em assets/vendor). Sem a biblioteca, devolve vazio e fica só o copia e cola.
function qrSvg(texto, tam = 4) { try { const q = qrcode(0, "M"); q.addData(texto); q.make(); return q.createSvgTag({ cellSize: tam, margin: 2, scalable: true }); } catch { return ""; } }
const hashSenha = s => { let x = 5381; for (const c of "mn:" + s) x = ((x << 5) + x + c.charCodeAt(0)) | 0; return "h" + (x >>> 0).toString(36); };

// estoque real enviado pelo dono (compra de 07/12/2026): quantidade, nome, custo e preço de venda. Mínimo para o alerta: 2 (ele pode mudar).
const PRODUTOS_DONO = [
  [7, "Clase A", "Cuidados", 11.99, 40], [10, "Kong", "Cuidados", 14.99, 40], [5, "Fox Verde", "Cuidados", 13.00, 40], [5, "Fox Azul", "Cuidados", 13.50, 40],
  [3, "Óleo", "Cuidados", 15.00, 35], [14, "Leave-in", "Cuidados", 19.50, 40], [11, "Perfume", "Perfumaria", 17.50, 35], [4, "Shampoo Clase A", "Cuidados", 22.00, 40],
  [3, "Pomada P", "Cuidados", 16.75, 30], [5, "Kit Barba", "Kits", 60.00, 100],
].map(([estoque, nome, cat, custo, preco], i) => ({ id: "e" + (i + 1), nome, cat, custo, preco, estoque, minimo: 2, fornecedor: "f1", ativo: true }));

/* ---------- semente determinística (a demo nasce igual em qualquer computador) ---------- */
function rnd(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function semearGestao() {
  const R = rnd(2026), pick = arr => arr[Math.floor(R() * arr.length)];
  const hoje = hojeISO(), H = new Date();
  const g = {
    versao: 8, criado: hoje,
    negocio: {
      nome: CONFIG.nome, slogan: "A arte de transformar pessoas.", cidade: CONFIG.cidade, endereco: CONFIG.endereco, referencia: CONFIG.referencia,
      sobre: "Mais do que um corte: um momento seu. Profissionais especializados e atendimento com hora marcada, para você entrar, relaxar e sair outra pessoa.",
      whatsapp: "(92) 98419-8224", instagram: CONFIG.instagram, google: "", cnpj: "",
      horarios: JSON.parse(JSON.stringify(CONFIG.horarios)),
      galeria: GALERIA.map(([arq, cap]) => ({ arq, cap })),
    },
    config: { antecedencia: 30, passo: 30, diasAFrente: 7, tolerancia: 0, comissaoPadrao: 50, comissaoVendaPadrao: 10, formas: FORMAS_PADRAO,
      fidelidade: { ativo: true, meta: 10, premio: "Corte Social grátis" }, avaliacaoAuto: true, somNovo: true,
      // Área do cliente: quem cria conta no site ganha o cartão fidelidade e um desconto de boas-vindas
      conta: { fidSoCadastrados: true, descontoCadastro: 10 },
      suporte: { nome: "Suporte do sistema", whatsapp: "" },
      // Regras do agendamento online (Gestão → Cadastros → Agendamento online)
      regras: {
        // Pedido do dono (09/12): sinal de 50% do serviço; cancelar ou remarcar até 40 min antes, senão perde o sinal.
        // Chave Pix = CNPJ enviado por ele (confere com o QR Code do banco). O nome no site é o da barbearia.
        // titular, doc e instituicao (09/12, tarde): aparecem no site em "Quem vai receber", como no comprovante do banco
        sinal: { ativo: true, tipo: "%", valor: 50, tipoChave: "doc", chave: "54.836.881/0001-04", nome: "BARBEARIA MEU NOBRE", cidade: "MANAUS", prazoMin: 30, devolverAteMin: 40,
          titular: "54.836.881 Jinor Joll Colmenares Suarez", doc: "54.836.881/0001-04", instituicao: "Bco C6 S.A." },
        cliente: { cancelar: true, remarcar: true, ateMin: 40 },
        // sem punição além do sinal (pedido do dono): bloqueio desligado
        bloqueio: { faltas: 0 },
        campos: [
          // 11/12: Sim/Não; com Sim abre "Qual?" curto (respostas padronizadas)
          { id: "cx2", rotulo: "Tem alguma alergia?", tipo: "simdetalhe", detalhe: "Qual alergia? Em poucas palavras", opcoes: "", obrigatorio: false, ativo: true },
        ],
      } },
    // folgas, férias e feriados por período (prof "" = barbearia inteira)
    folgas: [],
    solicitacoes: [],
    // comissao = % sobre serviços; comissaoVenda = % sobre produtos e pacotes que o barbeiro vender (valores do dono em 08/12)
    profissionais: [
      // Jinor (09/12): entra como barbeiro, 50% igual aos outros; o resto fica para a barbearia. No site ninguém aparece como dono.
      { id: "b0", nome: "Jinor Colmenares", papel: "Barbeiro", especialidade: "", comissao: 50, comissaoVenda: 10, foto: "assets/equipe/jinor.jpg?v=3", fone: "", ativo: true },
      { id: "b1", nome: "Eliezer Simanca", papel: "Barbeiro", especialidade: "", comissao: 60, comissaoVenda: 10, foto: "assets/equipe/eliezer.jpg", fone: "", ativo: true },
      // Vinicius só atende de manhã (09/12): faixa 10:00–12:00 até o dono confirmar o horário dele
      { id: "b2", nome: "Vinicius Castro", papel: "Barbeiro", especialidade: "", comissao: 50, comissaoVenda: 10, foto: "assets/equipe/vinicius.jpg", fone: "", ativo: true, atendeDe: "10:00", atendeAte: "12:00" },
    ],
    servicos: {}, servicosExtra: [],
    produtos: PRODUTOS_DONO.map(p => ({ ...p })),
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
    /* Pacotes (áudio do dono, 09/12): militar, social, degradê e tesoura; 4 cortes pelo preço de 3 (economiza 1 corte).
       Começam só em janeiro: ficam desligados e fora do site até ele mandar os detalhes e ligar. Corte + barba não entra.
       As assinaturas continuam guardadas como inativas (pedido de 08/12). */
    pacotes: [
      ...[["pk1", "Pacote Militar", "corte-militar"], ["pk4", "Pacote Social", "corte-social"], ["pk5", "Pacote Degradê", "corte-degrade"], ["pk6", "Pacote na Tesoura", "corte-tesoura"]].map(([id, nome, sv]) => {
        const av = SERV_POR_ID[sv].preco; return { id, nome, tipo: "pacote", preco: av * 3, servicos: sv, qtd: 4, validade: 60, site: false, destaque: sv === "corte-degrade",
          beneficios: `4 cortes por ${"R$ " + av * 3} (avulso sairia ${"R$ " + av * 4})\nEconomia de 1 corte\nUse quando quiser, em até 60 dias\nSaldo acompanhado na sua conta`, ativo: false, proposta: true }; }),
      { id: "pk2", nome: "Nobre Corte (assinatura)", tipo: "assinatura", preco: 99, servicos: "corte-social,corte-degrade,pezinho", qtd: 0, validade: 30, site: false, destaque: false, beneficios: "Cortes ilimitados (seg a qui)\nPezinho incluso", ativo: false, proposta: true },
      { id: "pk3", nome: "Nobre Completo (assinatura)", tipo: "assinatura", preco: 169, servicos: "c-corte-barbo,sobrancelha", qtd: 0, validade: 30, site: false, destaque: false, beneficios: "Cortes + barba ilimitados (seg a qui)", ativo: false, proposta: true },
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
      // logins dos barbeiros (app do barbeiro). O dono cria e troca as senhas em Cadastros → Equipe e senhas.
      { id: "u3", nome: "Eliezer Simanca", login: "eliezer", senha: "", senhaH: hashSenha("1111"), perfil: "Barbeiro", prof: "b1", permissoes: [], ativo: true },
      { id: "u4", nome: "Vinicius Castro", login: "vinicius", senha: "", senhaH: hashSenha("2222"), perfil: "Barbeiro", prof: "b2", permissoes: [], ativo: true },
      // Jinor como funcionário (09/12): também tem o app do barbeiro com os ganhos dele (o login "dono" continua para a gestão)
      { id: "u5", nome: "Jinor Colmenares", login: "jinor", senha: "", senhaH: hashSenha("3333"), perfil: "Barbeiro", prof: "b0", permissoes: [], ativo: true },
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
  /* Pacotes só começam em janeiro (pedido do dono, 09/12): a demonstração não traz vendas de pacote. */

  /* Comandas antigas viram avaliações de exemplo (nunca vão para o site) */
  const comentarios = ["Melhor degradê da Cidade Nova.", "Atendimento top, pontual no horário.", "Ambiente muito bom, voltarei.", "Barboterapia sensacional!", "Muito caprichoso no acabamento.",
    "Gostei do corte, só demorou um pouco para começar.", "Agendei pelo site em 1 minuto, perfeito.", "Profissional atencioso, entendeu o que eu queria.", "", "Platinado ficou exatamente como pedi."];
  g.comandas.filter((_, i) => i % 37 === 5).slice(0, 18).forEach((c, i) => {
    g.avaliacoes.push({ id: "av" + i, data: c.data, comanda: c.id, clienteId: c.clienteId, clienteNome: c.clienteNome, profissional: c.profissional,
      nota: i % 9 === 4 ? 3 : i % 4 === 1 ? 4 : 5, comentario: comentarios[i % comentarios.length], publicar: true, publicado: false, exemplo: true, resposta: "" });
  });

  /* Contas a pagar (despesas fixas dos últimos 3 meses e do próximo) */
  const fixas = [["Aluguel do ponto", "f3", "Aluguel", 1800, 5], ["Energia elétrica", "f4", "Contas de consumo", 0, 12], ["Água", "", "Contas de consumo", 95, 15],
    ["Internet", "", "Contas de consumo", 119.9, 20], ["Contabilidade", "f5", "Serviços", 350, 10], ["Simples Nacional (DAS)", "", "Impostos", 0, 20], ["Compra de produtos", "f1", "Produtos para revenda", 0, 25]];
  // sem retirada do dono (09/12): o Jinor recebe como barbeiro, 50% de comissão; o resto é da barbearia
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
  /* Exemplos das regras novas: uma folga do Vinicius e dois clientes que faltaram mais de uma vez */
  g.folgas.push({ id: "fg1", de: somaDias(hoje, 3), ate: somaDias(hoje, 3), prof: "b2", motivo: "Folga (exemplo)" });
  [[44, [-40, -21, -9]], [52, [-30, -12]]].forEach(([i, ds]) => { g.clientes[i].faltas = ds.map((d, k) => ({ data: somaDias(hoje, d), ag: "exf" + i + k })); });
  return g;
}

/* ===================== regras de negócio ===================== */
// 40 → "40 min"; 120 → "2h"; 90 → "1h30"
function txtPrazo(m) { m = +m || 0; if (m < 60) return m + " min"; const h = Math.floor(m / 60), r = m % 60; return h + "h" + (r ? String(r).padStart(2, "0") : ""); }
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
  // uso do pacote: baixa o saldo e guarda quem atendeu, quando e em qual comanda (controle de uso)
  c.itens.filter(x => x.tipo === "pac").forEach(x => { const pv = g.pacotesVendidos.find(y => y.id === x.ref); if (!pv) return;
    pv.saldo = Math.max(0, pv.saldo - (x.qtd || 1));
    (pv.usos = pv.usos || []).push({ data: c.data, hora: c.hora || 0, prof: c.profissional, servico: x.nome.replace(/ \(pacote\)$/, ""), qtd: x.qtd || 1, comanda: c.id }); });
  c.itens.filter(x => x.tipo === "venda-pac").forEach(x => { const pk = g.pacotes.find(y => y.id === x.id);
    if (pk) for (let i = 0; i < (x.qtd || 1); i++) g.pacotesVendidos.push({ id: uid("pv"), pacote: pk.id, clienteId: c.clienteId, total: pk.tipo === "pacote" ? pk.qtd : 999, saldo: pk.tipo === "pacote" ? pk.qtd : 999,
      venc: somaDias(c.data, pk.validade || 30), data: c.data, valor: x.preco, vendedor: c.profissional, comanda: c.id, usos: [] }); });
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
/* Comissão de uma comanda, item a item.
   - Serviço: % de serviço do profissional sobre o valor cobrado (o desconto da comanda é rateado entre os itens).
   - Serviço feito com pacote (Clube Nobre): a base é o valor de uma sessão do pacote (R$ 120 / 4 = R$ 30), para o barbeiro não atender de graça.
   - Venda de produto ou de pacote: % de venda do profissional (comissão de venda). */
function comissaoComanda(g, c) {
  const p = g.profissionais.find(x => x.id === c.profissional) || { comissao: 0, comissaoVenda: 0 };
  const sub = c.itens.reduce((t, x) => t + x.preco * x.qtd, 0), fator = sub > 0 ? Math.max(0, 1 - (c.desconto || 0) / sub) : 1;
  let comS = 0, comV = 0, baseS = 0, baseV = 0;
  const itens = c.itens.map(x => {
    const serv = x.tipo === "s" || x.tipo === "pac", base = r2(x.tipo === "pac" ? (x.valorRef || 0) * x.qtd : x.preco * x.qtd * fator);
    const pct = serv ? (p.comissao || 0) : (p.comissaoVenda || 0), com = r2(base * pct / 100);
    if (serv) { comS += com; baseS += base; } else { comV += com; baseV += base; }
    return { nome: x.nome, tipo: x.tipo, qtd: x.qtd, valor: r2(x.preco * x.qtd), base, pct, com };
  });
  return { serv: r2(comS), venda: r2(comV), total: r2(comS + comV), baseS: r2(baseS), baseV: r2(baseV), itens };
}
function comissoesPorProf(g, de, ate) {
  return g.profissionais.map(p => {
    const cs = g.comandas.filter(c => c.status === "fechada" && c.profissional === p.id && c.data >= de && c.data <= ate);
    const soma = f => cs.reduce((t, c) => t + c.itens.filter(f).reduce((s, x) => s + x.preco * x.qtd, 0), 0);
    const cm = cs.map(c => comissaoComanda(g, c)), tot = k => r2(cm.reduce((t, x) => t + x[k], 0));
    return { id: p.id, nome: p.nome, pct: p.comissao || 0, pctVenda: p.comissaoVenda || 0, atend: cs.length, servicos: soma(x => x.tipo === "s"), prod: soma(x => x.tipo === "p"), pacotes: soma(x => x.tipo === "venda-pac"),
      usosPacote: cs.reduce((t, c) => t + c.itens.filter(x => x.tipo === "pac").length, 0), base: tot("baseS"), baseVenda: tot("baseV"), comServ: tot("serv"), comVenda: tot("venda"), comissao: tot("total") };
  });
}

/* ===================== API da gestão ===================== */
const Gestao = {
  _g: null,
  dados() {
    if (this._g) return this._g;
    let g = null; try { g = JSON.parse(localStorage.getItem(GKEY)); } catch {}
    if (!g || g.versao !== 8) { g = semearGestao(); this._g = g; this.salvar(); }
    // ajuste sem recriar a demo (09/12): foto e sobrenome do Vinicius em quem já tinha os dados salvos
    if (!(g.ajustes && g.ajustes.vinicius)) {
      const b2 = (g.profissionais || []).find(p => p.id === "b2"), u4 = (g.usuarios || []).find(u => u.prof === "b2");
      if (b2 && !b2.foto) { b2.foto = "assets/equipe/vinicius.jpg"; if (b2.nome === "Vinicius") b2.nome = "Vinicius Castro"; }
      if (u4 && u4.nome === "Vinicius") u4.nome = "Vinicius Castro";
      g.ajustes = { ...(g.ajustes || {}), vinicius: 1 }; this._g = g; this.salvar();
    }
    // ponto de referência corrigido pelo dono (09/12): Bluefit da Cidade Nova no lugar do Sumaúma, uma vez só
    if (!(g.ajustes && g.ajustes.bluefit)) {
      if (g.negocio && /suma[uú]ma/i.test(g.negocio.referencia || "")) g.negocio.referencia = CONFIG.referencia;
      g.ajustes = { ...(g.ajustes || {}), bluefit: 1 }; this._g = g; this.salvar();
    }
    // estoque real do dono (09/12): troca os produtos de exemplo pelos dele, uma vez só (as vendas antigas guardam nome e custo)
    if (!(g.ajustes && g.ajustes.estoque0712)) {
      g.produtos = PRODUTOS_DONO.map(p => ({ ...p }));
      g.ajustes = { ...(g.ajustes || {}), estoque0712: 1 }; this._g = g; this.salvar();
    }
    // alergia (11/12): de texto livre para Sim/Não + "Qual?" em quem já tinha os dados salvos, uma vez só
    if (!(g.ajustes && g.ajustes.alergia1112)) {
      const c = ((g.config && g.config.regras && g.config.regras.campos) || []).find(x => x.id === "cx2" && x.tipo === "texto" && /alergi/i.test(x.rotulo || ""));
      if (c) { c.tipo = "simdetalhe"; c.detalhe = "Qual alergia? Em poucas palavras"; }
      g.ajustes = { ...(g.ajustes || {}), alergia1112: 1 }; this._g = g; this.salvar();
    }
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
    if (c.agId) { // sinal pago vira "usado": já entrou como pagamento e não pode ser retido/devolvido depois
      const ag = Api.ag(c.agId); if (ag && ag.sinal && ag.sinal.status === "pago") Api.atualizar(c.agId, { sinal: { ...ag.sinal, status: "usado" } });
      Api.mudarStatus(c.agId, "concluido"); }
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
  resultado(mes) { return this.resultadoPeriodo(mes + "-01", mes + "-31"); },
  /* Resultado de um período qualquer (tela Lucro e Resultado do mês).
     Compra de produtos para revenda não entra como despesa: o que pesa no lucro é o custo do que foi vendido (cmv),
     que é o capital que volta para repor o estoque. Assim a compra não é descontada duas vezes. */
  resultadoPeriodo(de, ate) {
    const g = this.dados();
    const cs = g.comandas.filter(c => c.status === "fechada" && c.data >= de && c.data <= ate);
    const soma = (f) => cs.reduce((t, c) => t + c.itens.filter(f).reduce((s, x) => s + x.preco * x.qtd, 0), 0);
    const serv = soma(x => x.tipo === "s"), prod = soma(x => x.tipo === "p"), pac = soma(x => x.tipo === "venda-pac");
    const desc = cs.reduce((t, c) => t + (c.desconto || 0), 0), taxas = cs.reduce((t, c) => t + (c.taxas || 0), 0);
    const cmv = r2(cs.reduce((t, c) => t + c.itens.filter(x => x.tipo === "p").reduce((s, x) => s + (x.custo || 0) * x.qtd, 0), 0));
    const porProf = comissoesPorProf(g, de, ate), com = r2(porProf.reduce((t, x) => t + x.comissao, 0));
    const comServ = r2(porProf.reduce((t, x) => t + x.comServ, 0)), comVenda = r2(porProf.reduce((t, x) => t + x.comVenda, 0));
    const desp = {}; let retirada = 0, compras = 0;
    g.pagar.filter(p => p.venc >= de && p.venc <= ate && p.categoria !== "Comissões").forEach(p => {
      if (p.categoria === "Retirada do dono") retirada += p.valor; else if (p.categoria === "Produtos para revenda") compras += p.valor; else desp[p.categoria] = (desp[p.categoria] || 0) + p.valor; });
    const totDesp = r2(Object.values(desp).reduce((a, b) => a + b, 0));
    const bruta = serv + prod + pac, liquida = bruta - desc - taxas, lucro = r2(liquida - cmv - com - totDesp);
    // produtos: quanto vendeu, comissão do barbeiro, capital que volta para repor e o que sobra para a barbearia
    const prodLiq = r2(cs.reduce((t, c) => { const sub = c.itens.reduce((s, x) => s + x.preco * x.qtd, 0), f = sub > 0 ? Math.max(0, 1 - (c.desconto || 0) / sub) : 1;
      return t + c.itens.filter(x => x.tipo === "p").reduce((s, x) => s + x.preco * x.qtd * f, 0); }, 0));
    const comProd = r2(cs.reduce((t, c) => t + comissaoComanda(g, c).itens.filter(x => x.tipo === "p").reduce((s, x) => s + x.com, 0), 0));
    return { de, ate, atend: cs.length, serv, prod, pac, bruta, desc, taxas: r2(taxas), liquida, cmv, com, comServ, comVenda, porProf, desp, totDesp, compras: r2(compras), lucro, retirada, sobra: r2(lucro - retirada),
      ticket: cs.length ? (bruta - desc) / cs.length : 0, produtos: { vendido: prodLiq, comissao: comProd, capital: cmv, sobra: r2(prodLiq - comProd - cmv) } };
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
    // lista de espera: horário que abriu por cancelamento, remarcação ou falta
    g.envios.filter(e => e.auto === "espera" && e.status === "pendente" && e.data >= somaDias(hoje, -1)).forEach(e => { const c = this.cliente(e.clienteId); if (c) fila.push({ auto: "espera", envio: e.id, c, msg: e.msg, info: "horário abriu" }); });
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

  /* ---------- regras do agendamento online ---------- */
  regras() { return this.dados().config.regras; },
  // resposta de uma pergunta extra (11/12). Sim/Não + detalhe: "Sim: <até 60 letras>" ou "Não"; com Sim o detalhe é obrigatório.
  // Devolve { ok, valor, falta } (falta = "detalhe" ou "resposta" quando não dá para seguir). Usada no site e nos testes.
  respostaExtra(c, valor, detalhe) {
    let v = String(valor ?? "").trim().slice(0, 140);
    if (c && c.tipo === "simdetalhe") {
      if (v !== "Sim" && v !== "Não") v = "";
      if (v === "Sim") {
        const d = String(detalhe ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
        if (!d) return { ok: false, valor: "", falta: "detalhe" };
        v = "Sim: " + d;
      }
    }
    if (c && c.obrigatorio && !v) return { ok: false, valor: "", falta: "resposta" };
    return { ok: true, valor: v, falta: "" };
  },
  // folga, férias ou feriado no dia: da barbearia inteira (prof "") ou do barbeiro
  folgaEm(data, pid) { return (this.dados().folgas || []).find(f => data >= f.de && data <= f.ate && (!f.prof || !pid || f.prof === pid)) || null; },
  folgaLoja(data) { return (this.dados().folgas || []).find(f => !f.prof && data >= f.de && data <= f.ate) || null; },
  // sinal: só é cobrado se estiver ligado E com a chave Pix e o nome do recebedor cadastrados
  sinalAtivo() { const s = this.regras().sinal; return !!(s && s.ativo && s.chave && s.nome); },
  sinalDe(total) { const s = this.regras().sinal; if (!this.sinalAtivo() || !total) return 0; return r2(s.tipo === "%" ? total * s.valor / 100 : Math.min(total, s.valor)); },
  pix(valor, txid) { const s = this.regras().sinal; return pixCopiaECola({ chave: s.chave, tipoChave: s.tipoChave, nome: s.nome, cidade: s.cidade, valor, txid }); },
  confirmarSinal(agId) { const a = Api.ag(agId); if (!a || !a.sinal) return null;
    return Api.atualizar(agId, { sinal: { ...a.sinal, status: "pago", pagoEm: Date.now() } }); },
  // prazos em MINUTOS (09/12: o dono pediu 40 min). Aceita a regra antiga em horas (ateH / devolverAteH) de dados já gravados.
  prazoMin(o, k) { return o[k + "Min"] != null ? +o[k + "Min"] || 0 : (+o[k + "H"] || 0) * 60; },
  // o cliente pode cancelar ou remarcar sozinho até X minutos antes do horário
  prazoCliente(a) {
    const r = this.regras().cliente, m = this.prazoMin(r, "ate"), d = parseISO(a.data), ini = d.getTime() + a.inicio * 60000, lim = ini - m * 60000;
    const h = new Date(); h.setHours(0, 0, 0, 0); const agora = h.getTime() + minutosAgora() * 60000; // respeita a hora simulada da demo
    return { cancelar: !!r.cancelar && agora <= lim, remarcar: !!r.remarcar && agora <= lim, limite: lim, ateMin: m, ateTxt: txtPrazo(m) };
  },
  // o sinal pago volta para o cliente só se ele cancelar até X minutos antes (regra "devolverAteMin"; 0 = não devolve). Fora disso, perde o sinal.
  sinalDevolvivel(a) { const m = this.prazoMin(this.regras().sinal, "devolverAte"); if (!m) return false;
    const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() + minutosAgora() * 60000 <= parseISO(a.data).getTime() + a.inicio * 60000 - m * 60000; },
  // sinal pago de um horário cancelado: devolve (no prazo) ou fica com a barbearia (entra no caixa)
  destinoSinal(a, motivo) { if (!a.sinal || a.sinal.status !== "pago") return null;
    if (this.sinalDevolvivel(a)) return { ...a.sinal, status: "devolver" };
    if (window.Servidor) return { ...a.sinal, status: "retido" }; // sistema real: o servidor lança no financeiro (uma vez só, com o horário travado)
    this.dados().lancamentos.push({ id: uid("lc"), data: hojeISO(), tipo: "E", desc: `Sinal retido (${motivo}) · ${a.cliente}`, valor: a.sinal.valor, conta: "banco", categoria: "Atendimentos", ref: a.id });
    this.salvar("sinal"); return { ...a.sinal, status: "retido" }; },
  cancelarPeloCliente(agId) {
    const a = Api.ag(agId); if (!a || !this.prazoCliente(a).cancelar) return null;
    const patch = { canceladoPor: "cliente" };
    if (a.sinal && a.sinal.status === "pago") patch.sinal = this.destinoSinal(a, "cancelamento fora do prazo");
    if (a.sinal && a.sinal.status === "pendente") patch.sinal = { ...a.sinal, status: "cancelado" };
    Api.atualizar(agId, patch); Api.mudarStatus(agId, "cancelado"); this.avisarEspera(a); return Api.ag(agId);
  },
  // a recepção ou o barbeiro cancela A PEDIDO DO CLIENTE: vale a mesma regra do sinal (devolve no prazo, retém fora dele)
  cancelarNoBalcao(agId) {
    const a = Api.ag(agId); if (!a || ["cancelado", "faltou", "concluido", "pagamento"].includes(a.status)) return a;
    const patch = { canceladoPor: "cliente" };
    if (a.sinal && a.sinal.status === "pago") patch.sinal = this.destinoSinal(a, "cliente cancelou fora do prazo");
    if (a.sinal && a.sinal.status === "pendente") patch.sinal = { ...a.sinal, status: "cancelado" };
    if (window.Servidor) Api.atualizar(agId, { ...patch, status: "cancelado" }); // sistema real: um pedido só, nada fica pela metade
    else { Api.atualizar(agId, patch); Api.mudarStatus(agId, "cancelado"); }
    this.avisarEspera(a); return Api.ag(agId);
  },
  // quando um horário abre, quem está na lista de espera daquele dia ganha um aviso pronto para enviar
  avisarEspera(a) {
    const g = this.dados(), quem = g.espera.filter(e => e.data === a.data && (!e.prof || e.prof === a.barbeiro)); if (!quem.length) return 0;
    quem.forEach(e => { const c = this.clientePorFone(e.fone) || this.upsertCliente({ nome: e.nome, fone: e.fone, origem: "Lista de espera" });
      if (g.envios.some(x => x.auto === "espera" && x.ref === a.id && x.clienteId === c.id)) return;
      this.registrarEnvio({ auto: "espera", clienteId: c.id, canal: "whatsapp", status: "pendente", ref: a.id,
        msg: `Oi, ${e.nome.split(" ")[0]}! Abriu um horário na Meu Nobre: ${dBRc(a.data)} às ${hhmm(a.inicio)} com ${nomeBarbeiro(a.barbeiro)}. Quer que eu reserve para você?` }); });
    this.salvar("espera"); return quem.length;
  },
  /* faltas e bloqueio de clientes (faltoso ou agendamento falso) */
  registrarFalta(a) {
    // sistema real: o servidor retém o sinal, lança no financeiro e anota a falta (vale também para o app do barbeiro)
    if (window.Servidor) return null;
    const c = a.clienteId ? this.cliente(a.clienteId) : this.clientePorFone(a.fone); if (!c) return null;
    // marcado por conta ainda não confirmada pela equipe: não pesa no cadastro do dono do número
    if (a.conta && (this.dados().clientes || []).some(x => x.conta && x.conta.confirmada === false && x.conta.id === a.conta)) return null;
    c.faltas = c.faltas || []; if (c.faltas.some(f => f.ag === a.id)) return c;
    c.faltas.push({ data: a.data, ag: a.id });
    if (a.sinal && a.sinal.status === "pago") { Api.atualizar(a.id, { sinal: { ...a.sinal, status: "retido" } });
      this.dados().lancamentos.push({ id: uid("lc"), data: a.data, tipo: "E", desc: `Sinal retido por falta · ${a.cliente}`, valor: a.sinal.valor, conta: "banco", categoria: "Atendimentos", ref: a.id }); }
    this.salvar("falta"); return c;
  },
  faltas(c) { return c && c.faltas ? c.faltas.length : 0; },
  sugerirBloqueio(c) { const n = this.regras().bloqueio.faltas || 0; return !!(c && n && !c.bloqueado && this.faltas(c) >= n); },
  bloqueado(fone) { const c = this.clientePorFone(fone); return c && c.bloqueado ? c : null; },
  bloquear(id, motivo, quem) { const c = this.cliente(id); if (!c) return; c.bloqueado = { data: hojeISO(), motivo: motivo || "Faltas", por: quem || "" }; this.salvar("cliente"); },
  desbloquear(id) { const c = this.cliente(id); if (!c) return; delete c.bloqueado; this.salvar("cliente"); },
  // chamado pela agenda (dados.js) sempre que um status muda
  aoStatus(a) { if (a.status === "faltou") this.registrarFalta(a);
    if (a.status === "cancelado" && a.canceladoPor !== "cliente" && a.canceladoPor !== "sinal") { if (a.sinal && a.sinal.status === "pago") Api.atualizar(a.id, { sinal: { ...a.sinal, status: "devolver" } }); // a barbearia cancelou: devolve
      this.avisarEspera(a); } },

  /* ---------- usuários ---------- */
  login(login, senha) { return this.dados().usuarios.find(u => u.ativo && u.login === (login || "").trim().toLowerCase() && senha && (u.senhaH ? u.senhaH === hashSenha(senha) : u.senha === senha)) || null; },
  usuario(id) { return this.dados().usuarios.find(u => u.id === id) || null; },
  usuarioDoProf(pid) { return this.dados().usuarios.find(u => u.perfil === "Barbeiro" && u.prof === pid) || null; },
  // cria ou atualiza o login de um usuário; senha vazia mantém a atual
  definirAcesso(u, { nome, login, senha, perfil, prof, ativo, permissoes }) {
    const g = this.dados(); login = (login || "").trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,}$/.test(login)) return "Usuário: pelo menos 3 letras ou números, sem espaço.";
    if (g.usuarios.some(x => x.login === login && x !== u)) return "Esse usuário já existe. Escolha outro.";
    if (senha && senha.length < 4) return "A senha precisa ter pelo menos 4 caracteres.";
    if (!u.senhaH && !u.senha && !senha) return "Defina uma senha.";
    Object.assign(u, { nome: nome || u.nome, login, perfil: perfil || u.perfil, ativo: ativo !== false });
    if (prof !== undefined) u.prof = prof;
    u.permissoes = u.perfil === "Personalizado" ? (permissoes || u.permissoes || ["inicio"]) : (PERFIS[u.perfil] || []).slice();
    if (senha) { u.senhaH = hashSenha(senha); u.senha = ""; u.trocadaEm = hojeISO(); }
    if (!g.usuarios.includes(u)) g.usuarios.push(u);
    this.salvar("usuario"); return null;
  },
  trocarSenha(uid_, atual, nova) {
    const u = this.usuario(uid_); if (!u) return "Usuário não encontrado.";
    if (!(u.senhaH ? u.senhaH === hashSenha(atual) : u.senha === atual)) return "A senha atual não confere.";
    if (!nova || nova.length < 4) return "A nova senha precisa ter pelo menos 4 caracteres.";
    u.senhaH = hashSenha(nova); u.senha = ""; u.trocadaEm = hojeISO(); this.salvar("usuario"); return null;
  },

  /* ---------- comissão, previsto e relatórios (gestão e app do barbeiro) ---------- */
  prof(id) { return this.dados().profissionais.find(p => p.id === id) || null; },
  comissaoComanda(c) { return comissaoComanda(this.dados(), c); },
  // previsto do dia: agenda (sem faltas e cancelamentos) e o que já foi fechado no caixa
  previstoDia(pid, data = hojeISO()) {
    const g = this.dados(), ags = Api.agendamentos(data, pid).filter(a => !["faltou", "cancelado"].includes(a.status));
    const pctDe = id => (this.prof(id) || {}).comissao || 0;
    const valor = ags.reduce((t, a) => t + a.total, 0), com = r2(ags.reduce((t, a) => t + a.total * pctDe(a.barbeiro) / 100, 0));
    const fech = g.comandas.filter(c => c.status === "fechada" && c.data === data && (!pid || c.profissional === pid));
    const cm = fech.map(c => comissaoComanda(g, c));
    const feitoCom = r2(cm.reduce((t, x) => t + x.total, 0)), feitoVal = r2(fech.reduce((t, c) => t + c.total, 0));
    const pend = ags.filter(a => !["concluido"].includes(a.status));
    return { qtd: ags.length, valor, com, feitos: fech.length, feitoVal, feitoCom, vendaCom: r2(cm.reduce((t, x) => t + x.venda, 0)),
      aFazer: pend.length, aFazerVal: pend.reduce((t, a) => t + a.total, 0), aFazerCom: r2(pend.reduce((t, a) => t + a.total * pctDe(a.barbeiro) / 100, 0)) };
  },
  /* Relatório de atendimentos com comissão. Filtros: período, profissional, faixa de horário (minutos) e cliente.
     Devolve as linhas e os totais por dia, por serviço/corte e por profissional. */
  relatorio({ de, ate, prof, hIni, hFim, cliente } = {}) {
    const g = this.dados(), q = (cliente || "").trim().toLowerCase();
    const cs = g.comandas.filter(c => c.status === "fechada" && c.data >= de && c.data <= ate && (!prof || c.profissional === prof)
      && (hIni == null || (c.hora || 0) >= hIni) && (hFim == null || (c.hora || 0) < hFim) && (!q || (c.clienteNome || "").toLowerCase().includes(q)));
    const linhas = cs.map(c => { const cm = comissaoComanda(g, c);
      return { id: c.id, data: c.data, hora: c.hora || 0, cliente: c.clienteNome, prof: c.profissional, itens: c.itens.map(x => x.nome).join(", "), valor: c.total,
        servicos: r2(c.itens.filter(x => x.tipo === "s").reduce((t, x) => t + x.preco * x.qtd, 0)), pacote: c.itens.some(x => x.tipo === "pac"),
        comServ: cm.serv, comVenda: cm.venda, com: cm.total, det: cm.itens }; }).sort((a, b) => b.data.localeCompare(a.data) || b.hora - a.hora);
    const porDia = {}, porServ = {}, porProf = {};
    linhas.forEach(l => {
      const d = porDia[l.data] = porDia[l.data] || { data: l.data, qtd: 0, valor: 0, com: 0 }; d.qtd++; d.valor += l.valor; d.com += l.com;
      const pp = porProf[l.prof] = porProf[l.prof] || { id: l.prof, qtd: 0, valor: 0, com: 0, comServ: 0, comVenda: 0 }; pp.qtd++; pp.valor += l.valor; pp.com += l.com; pp.comServ += l.comServ; pp.comVenda += l.comVenda;
      l.det.filter(x => x.tipo === "s" || x.tipo === "pac").forEach(x => { const n = x.nome.replace(/ \(pacote\)$/, "");
        const s = porServ[n] = porServ[n] || { nome: n, qtd: 0, valor: 0, com: 0 }; s.qtd += x.qtd; s.valor += x.base; s.com += x.com; });
    });
    const tot = k => r2(linhas.reduce((t, l) => t + l[k], 0));
    return { linhas, porDia: Object.values(porDia).sort((a, b) => a.data.localeCompare(b.data)), porServ: Object.values(porServ).sort((a, b) => b.com - a.com),
      porProf: Object.values(porProf), qtd: linhas.length, valor: tot("valor"), com: tot("com"), comServ: tot("comServ"), comVenda: tot("comVenda") };
  },
  /* ---------- pacotes (Clube Nobre): saldo e histórico de uso ---------- */
  pacotesVendidos(filtro = "ativos") {
    const g = this.dados(), h = hojeISO();
    return g.pacotesVendidos.map(pv => ({ ...pv, pk: g.pacotes.find(k => k.id === pv.pacote) || {}, cli: this.cliente(pv.clienteId) || { nome: "—" },
      usados: (pv.usos || []).reduce((t, u) => t + (u.qtd || 1), 0), situacao: pv.saldo <= 0 ? "Usado" : pv.venc < h ? "Vencido" : "Ativo" }))
      .filter(x => filtro === "todos" || (filtro === "ativos" ? x.situacao === "Ativo" : x.situacao !== "Ativo")).sort((a, b) => b.data.localeCompare(a.data));
  },

  /* ---------- deixa a agenda de hoje com cara de dia real ---------- */
  animarHoje(forcar) {
    const db = banco(); if (!db.novoDia && !forcar) return;
    const g = this.dados(), R = rnd(+hojeISO().replace(/-/g, "")), agora = minutosAgora(); let atrasou = false;
    db.agendamentos.filter(a => a.origem === "exemplo").forEach((a, i) => {
      const c = g.clientes[Math.floor(R() * g.clientes.length)]; a.cliente = c.nome; a.fone = c.fone; a.clienteId = c.id;
      if (a.data !== hojeISO()) return;
      if (a.fim <= agora - 5) a.status = i % 11 === 3 ? "faltou" : "concluido";
      else if (a.inicio <= agora && a.fim > agora) { // o primeiro que já passou da tolerância fica "atrasado" (cliente não chegou)
        if (!atrasou && agora - a.inicio > (CONFIG.tolerancia ?? 5)) { atrasou = true; a.status = "confirmado"; } else a.status = "atendimento"; }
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
    db.agendamentos.filter(a => a.data === hojeISO() && a.status === "faltou").forEach(a => { const c = this.cliente(a.clienteId);
      if (c) { c.faltas = c.faltas || []; if (!c.faltas.some(f => f.ag === a.id)) c.faltas.push({ data: a.data, ag: a.id }); } });
    db.novoDia = false; gravarBanco(db); this.salvar("animou");
  },
};

/* ===================== aplica no site o que o dono cadastrou ===================== */
// sistema real: gestão gravada no servidor, login e senhas conferidos lá (assets/servidor.js)
if (window.Servidor) Servidor.ligarGestao(Gestao);

(function aplicarNoSite() {
  const g = Gestao.dados(), n = g.negocio;
  const wa = (n.whatsapp || "").replace(/\D/g, "");
  Object.assign(CONFIG, { nome: n.nome, endereco: n.endereco, referencia: n.referencia || "", slogan: n.slogan, sobre: n.sobre, google: n.google, whatsapp: wa.length === 10 || wa.length === 11 ? "55" + wa : wa, instagram: n.instagram, horarios: n.horarios,
    antecedencia: g.config.antecedencia, passo: g.config.passo, diasAFrente: g.config.diasAFrente, tolerancia: g.config.tolerancia });
  CONFIG.barbeiros = g.profissionais.filter(p => p.ativo).map(p => ({ id: p.id, nome: p.nome, papel: p.papel, especialidade: p.especialidade, foto: p.foto || "", atendeDe: p.atendeDe || "", atendeAte: p.atendeAte || "" }));
  // serviços: preço, tempo e ativo/inativo
  Object.entries(g.servicos).forEach(([id, o]) => { if (SERV_POR_ID[id]) Object.assign(SERV_POR_ID[id], o); });
  g.servicosExtra.forEach(s => { if (s.whats === undefined && s.cat === "Química") s.whats = true; SERV_POR_ID[s.id] = s; let cat = SERVICOS.find(x => x.cat === s.cat); if (!cat) { cat = { cat: s.cat, itens: [] }; SERVICOS.push(cat); } if (!cat.itens.includes(s)) cat.itens.push(s); });
  Object.entries(COMBOS).forEach(([id, partes]) => { const s = SERV_POR_ID[id]; s.avulso = partes.reduce((t, p) => t + SERV_POR_ID[p].preco, 0); });
  SERVICOS.forEach(cat => cat.itens.forEach(s => s.cat = s.cat || cat.cat));
  SERVICOS.forEach(cat => cat.itens = cat.itens.filter(s => s.ativo !== false));
  for (let i = SERVICOS.length - 1; i >= 0; i--) if (!SERVICOS[i].itens.length) SERVICOS.splice(i, 1);
  for (let i = DESTAQUES.length - 1; i >= 0; i--) if (SERV_POR_ID[DESTAQUES[i]].ativo === false) DESTAQUES.splice(i, 1);
  GALERIA.splice(0, GALERIA.length, ...n.galeria.map(x => [x.arq, x.cap]));
  Gestao.animarHoje();
})();
