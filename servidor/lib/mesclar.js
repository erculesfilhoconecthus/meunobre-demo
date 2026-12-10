"use strict";
/* Junção de três vias da gestão: BASE (o que o aparelho tinha), SERVIDOR (o que está gravado agora) e NOVO (o que o aparelho mandou).
   Assim, duas pessoas salvando ao mesmo tempo não apagam o trabalho uma da outra:
   - campo ou item que só um lado mudou: vale a mudança;
   - os dois mudaram o mesmo campo: vale o que chegou agora (NOVO);
   - listas com "id" (clientes, comandas, lançamentos...) são juntadas item a item;
   - item apagado de um lado e mudado do outro: fica (nada some por engano). */

function igual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => igual(x, b[i]));
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every(k => Object.prototype.hasOwnProperty.call(b, k) && igual(a[k], b[k]));
}

const ehObjeto = x => x !== null && typeof x === "object" && !Array.isArray(x);
const listaComId = x => Array.isArray(x) && x.every(i => ehObjeto(i) && (typeof i.id === "string" || typeof i.id === "number")) && new Set(x.map(i => i.id)).size === x.length;

/* opcoes.naoApagar(caminho): true = itens dessa lista não podem ser apagados por este usuário */
function mesclar(base, serv, novo, opcoes = {}, caminho = "") {
  if (igual(novo, base)) return serv;   // este aparelho não mexeu aqui
  if (igual(serv, base)) return novo;   // ninguém mais mexeu aqui
  if (igual(novo, serv)) return novo;   // os dois fizeram a mesma coisa
  if (ehObjeto(base) && ehObjeto(serv) && ehObjeto(novo)) {
    const out = {};
    const chaves = new Set([...Object.keys(serv), ...Object.keys(novo), ...Object.keys(base)]);
    for (const k of chaves) {
      const v = mesclar(base[k], serv[k], novo[k], opcoes, caminho ? caminho + "." + k : k);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (Array.isArray(serv) && Array.isArray(novo) && (base === undefined || Array.isArray(base)) && listaComId(serv) && listaComId(novo) && listaComId(base || [])) {
    const b = new Map((base || []).map(i => [i.id, i])), s = new Map(serv.map(i => [i.id, i])), n = new Map(novo.map(i => [i.id, i]));
    const protegida = !!(opcoes.naoApagar && opcoes.naoApagar(caminho));
    const ordem = [...serv.map(i => i.id), ...novo.filter(i => !s.has(i.id)).map(i => i.id)];
    const out = [];
    for (const id of ordem) {
      const bi = b.get(id), si = s.get(id), ni = n.get(id);
      if (si !== undefined && ni !== undefined) { out.push(bi === undefined ? ni : mesclar(bi, si, ni, opcoes, caminho + "[]")); continue; }
      if (si !== undefined) { // este aparelho não tem o item
        if (bi === undefined) { out.push(si); continue; }               // é novo no servidor: fica
        if (!igual(si, bi) || protegida) { out.push(si); continue; }    // mudou no servidor ou não pode apagar: fica
        continue;                                                        // apagado aqui e intacto lá: apaga
      }
      if (ni !== undefined) { // o servidor não tem o item
        if (bi === undefined) { out.push(ni); continue; }               // novo deste aparelho
        if (!igual(ni, bi)) out.push(ni);                                // apagado lá mas mudado aqui: fica
      }
    }
    return out;
  }
  return novo; // os dois mudaram o mesmo valor simples: vale o que chegou agora
}

module.exports = { mesclar, igual };
