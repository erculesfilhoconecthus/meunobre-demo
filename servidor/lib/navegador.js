"use strict";
/* Carrega os arquivos do site (assets/dados.js e assets/gestao-dados.js) numa caixa isolada (vm),
   para o servidor usar o MESMO catálogo de serviços, perfis e a semente da gestão que o site usa.
   Nada aqui roda código vindo de fora: são os arquivos do próprio projeto, lidos do disco. */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const RAIZ_SITE = path.join(__dirname, "..", "..");

function contexto() {
  const mem = new Map();
  const localStorage = {
    getItem: k => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: k => mem.delete(k),
  };
  // document mínimo: as funções de tela não são chamadas aqui, só as de dados
  const nada = () => null;
  const document = { getElementById: nada, querySelector: nada, querySelectorAll: () => [], addEventListener: nada, createElement: () => ({ getContext: nada }) };
  const ctx = { console, localStorage, document, Date, Math, JSON, Intl, setTimeout, clearTimeout, setInterval, clearInterval, URLSearchParams };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  return vm.createContext(ctx);
}

function ler(arquivo) {
  return fs.readFileSync(path.join(RAIZ_SITE, "assets", arquivo), "utf8");
}

/* Só o catálogo (dados.js). Recarregado a cada chamada para não herdar ajustes de outra chamada. */
function carregarCatalogo() {
  const ctx = contexto();
  vm.runInContext(ler("dados.js") + "\n;globalThis.__mn = { CONFIG, SERVICOS, SERV_POR_ID, COMBOS, STATUS };", ctx, { filename: "dados.js" });
  return ctx.__mn;
}

/* Catálogo + gestão (para perfis e para a semente inicial). */
function carregarGestao() {
  const ctx = contexto();
  vm.runInContext(ler("dados.js") + "\n;globalThis.__mn = { CONFIG, SERVICOS, SERV_POR_ID, COMBOS, STATUS };", ctx, { filename: "dados.js" });
  vm.runInContext(ler("gestao-dados.js") + "\n;globalThis.__mg = { Gestao, PERFIS, PERMISSOES, semearGestao };", ctx, { filename: "gestao-dados.js" });
  return { ...ctx.__mn, ...ctx.__mg };
}

module.exports = { carregarCatalogo, carregarGestao, RAIZ_SITE };
