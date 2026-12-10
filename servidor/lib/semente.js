"use strict";
/* Primeira carga do banco: a gestão com os dados REAIS (equipe, serviços, produtos, horários, regras do sinal),
   sem nada da demonstração (clientes fictícios, vendas, avaliações e campanhas de exemplo). */
const { carregarGestao } = require("./navegador");

function sementeReal() {
  const { Gestao } = carregarGestao();
  const g = JSON.parse(JSON.stringify(Gestao.dados()));
  ["clientes", "comandas", "lancamentos", "pagar", "receber", "avaliacoes", "campanhas", "envios", "espera", "folgas", "solicitacoes", "pacotesVendidos"].forEach(k => { g[k] = []; });
  g.caixa = { aberto: null, sessoes: [] };
  g.contas = (g.contas || []).map(c => ({ ...c, saldoInicial: 0 }));
  g.fornecedores = (g.fornecedores || []).filter(f => !/exemplo/i.test(f.nome));
  const fornecedores = new Set(g.fornecedores.map(f => f.id));
  g.produtos = (g.produtos || []).map(p => ({ ...p, fornecedor: fornecedores.has(p.fornecedor) ? p.fornecedor : "" }));
  // promoção que aparece no site só entra se o dono criar (nada de oferta inventada no ar)
  g.promocoes = (g.promocoes || []).map(p => (p.site ? { ...p, ativo: false } : p));
  if (g.instagram) g.instagram.posts = [];
  // logins: sem senha nenhuma; as senhas são criadas com "npm run acessos"
  g.usuarios = (g.usuarios || []).map(u => {
    const { senha, senhaH, ...resto } = u;
    return resto;
  });
  g.criado = new Date().toISOString().slice(0, 10);
  return g;
}

module.exports = { sementeReal };
