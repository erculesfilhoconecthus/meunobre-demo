"use strict";
/* Senhas (scrypt com sal), tokens de sessão e limite de tentativas. Só usa o crypto do próprio Node. */
const crypto = require("crypto");

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64, maxmem: 64 * 1024 * 1024 };

function scrypt(senha, sal) {
  return new Promise((ok, falha) => crypto.scrypt(senha, sal, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: SCRYPT.maxmem }, (e, k) => (e ? falha(e) : ok(k))));
}

async function hashSenha(senha) {
  const sal = crypto.randomBytes(16);
  const k = await scrypt(String(senha), sal);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${sal.toString("base64")}$${k.toString("base64")}`;
}

// hash fixo para comparar quando o usuário não existe (o tempo de resposta não revela se o login existe)
let HASH_FALSO = null;
async function conferirSenha(senha, guardado) {
  if (!HASH_FALSO) HASH_FALSO = await hashSenha(crypto.randomBytes(12).toString("hex"));
  const alvo = typeof guardado === "string" && guardado.startsWith("scrypt$") ? guardado : HASH_FALSO;
  const [, N, r, p, salB, kB] = alvo.split("$");
  const esperado = Buffer.from(kB, "base64");
  const k = await new Promise((ok, falha) => crypto.scrypt(String(senha ?? ""), Buffer.from(salB, "base64"), esperado.length, { N: +N, r: +r, p: +p, maxmem: SCRYPT.maxmem }, (e, x) => (e ? falha(e) : ok(x))));
  return alvo === guardado && crypto.timingSafeEqual(k, esperado);
}

const SENHA_MIN = 8;
function senhaFraca(senha) {
  if (typeof senha !== "string" || senha.length < SENHA_MIN) return `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.`;
  if (senha.length > 200) return "Senha longa demais.";
  if (/^(\d)\1+$/.test(senha) || ["123456", "1234567", "12345678", "123456789", "senha123", "654321"].includes(senha)) return "Essa senha é fácil demais de adivinhar. Escolha outra.";
  return null;
}

const novoToken = () => crypto.randomBytes(32).toString("base64url");
const hashToken = t => crypto.createHash("sha256").update(String(t)).digest("hex");
const senhaAleatoria = () => {
  // 10 caracteres sem letras parecidas (0/O, 1/l/I), fácil de ditar por telefone
  const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let s = "";
  for (const b of crypto.randomBytes(10)) s += abc[b % abc.length];
  return s;
};

/* Limite de tentativas por chave (IP, login...) numa janela de tempo. Em memória: vale para 1 processo. */
class Limite {
  constructor(max, janelaMs) { this.max = max; this.janela = janelaMs; this.mapa = new Map(); }
  bater(chave) {
    const agora = Date.now();
    let e = this.mapa.get(chave);
    if (!e || agora - e.inicio > this.janela) { e = { inicio: agora, n: 0 }; this.mapa.set(chave, e); }
    e.n++;
    if (this.mapa.size > 50000) this.limpar();
    return e.n <= this.max;
  }
  zerar(chave) { this.mapa.delete(chave); }
  limpar() { const agora = Date.now(); for (const [k, e] of this.mapa) if (agora - e.inicio > this.janela) this.mapa.delete(k); }
}

module.exports = { hashSenha, conferirSenha, senhaFraca, SENHA_MIN, novoToken, hashToken, senhaAleatoria, Limite };
