"use strict";
/* SÓ PARA TESTE LOCAL: sobe o servidor com PostgreSQL embutido (PGlite, em memória) e senhas de teste conhecidas.
   Uso: node teste/dev-pglite.js [porta]   — nunca use isto em produção (lá é "npm start" com DATABASE_URL). */
process.env.TZ = "America/Manaus";
const http = require("http");
const { PGlite } = require("@electric-sql/pglite");
const banco = require("../lib/banco");
const { Servico } = require("../lib/servico");
const { Push } = require("../lib/push");
const Seg = require("../lib/seguranca");
const { criarApp } = require("../servidor");

const SENHAS_TESTE = { admin: "Adm!n-teste-91", dono: "Dono-teste-42", recepcao: "Recep-teste-17", eliezer: "Eli-teste-55", vinicius: "Vini-teste-66", jinor: "Jinor-teste-77" };

(async () => {
  const pg = new PGlite();
  const db = await banco.abrir({ pglite: pg, schema: "meunobre_dev" });
  const push = new Push(db, "mailto:teste@meunobre.invalid");
  await push.iniciar();
  const servico = new Servico(db, { push });
  await servico.iniciar();
  for (const [login, s] of Object.entries(SENHAS_TESTE)) await db.query(`UPDATE ${db.S}.usuarios SET senha_hash = $1 WHERE login = $2`, [await Seg.hashSenha(s), login]);
  const app = criarApp({ servico });
  const porta = +process.argv[2] || 9400;
  http.createServer(app).listen(porta, "127.0.0.1", () => console.log(`teste local em http://127.0.0.1:${porta}`));
  setInterval(() => servico.expirarSinais().catch(e => console.error(e)), 30000);
})();

module.exports = { SENHAS_TESTE };
