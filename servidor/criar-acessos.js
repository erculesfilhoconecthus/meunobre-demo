"use strict";
/* Cria as senhas dos acessos que ainda não têm senha e mostra UMA vez na tela (anote e entregue a cada pessoa).
   Uso:
     npm run acessos                 -> só quem está sem senha
     npm run acessos -- --login dono -> gera uma senha nova para esse login (derruba as sessões dele)
     npm run acessos -- --conta-cliente 92999991234 -> apaga a CONTA do site desse WhatsApp (cliente esqueceu a senha
                                       ou alguém criou conta com o número dele). O cadastro e o histórico continuam;
                                       o cliente cria a conta de novo pelo site.
   Cada pessoa pode trocar a própria senha depois (gestão: Trocar senha; app do barbeiro: 🔑). */
process.env.TZ = process.env.TZ || "America/Manaus";
const fs = require("fs");
const path = require("path");
const ENV_ARQ = path.join(__dirname, ".env");
if (fs.existsSync(ENV_ARQ) && typeof process.loadEnvFile === "function") process.loadEnvFile(ENV_ARQ);

const banco = require("./lib/banco");
const { Servico } = require("./lib/servico");
const Seg = require("./lib/seguranca");

async function main() {
  if (!process.env.DATABASE_URL) { console.error("Falta DATABASE_URL (veja .env.exemplo)."); process.exit(1); }
  const i = process.argv.indexOf("--login");
  const so = i > 0 ? String(process.argv[i + 1] || "").toLowerCase() : null;
  const k = process.argv.indexOf("--conta-cliente");
  const db = await banco.abrir({ url: process.env.DATABASE_URL, schema: process.env.PGSCHEMA, ssl: process.env.PGSSL === "1" ? true : process.env.PGSSL === "sem-verificar" ? "sem-verificar" : false });
  try {
    await new Servico(db).iniciar();
    if (k > 0) {
      const f9 = String(process.argv[k + 1] || "").replace(/\D/g, "").slice(-9);
      if (f9.length !== 9) { console.log("Informe o WhatsApp com DDD. Ex.: --conta-cliente 92999991234"); return; }
      const c = await db.query(`SELECT cliente_id FROM ${db.S}.contas_cliente WHERE fone9 = $1`, [f9]);
      if (!c.rows.length) { console.log("Nenhuma conta com esse WhatsApp."); return; }
      await new Servico(db).contaRemover({ tipo: "usuario", id: "suporte", perfil: "Administrador" }, c.rows[0].cliente_id);
      console.log("Conta apagada. O cliente pode criar de novo pelo site (o histórico dele continua).");
      return;
    }
    const r = so
      ? await db.query(`SELECT id, login, nome, perfil FROM ${db.S}.usuarios WHERE login = $1`, [so])
      : await db.query(`SELECT id, login, nome, perfil FROM ${db.S}.usuarios WHERE senha_hash IS NULL AND ativo ORDER BY id`);
    if (!r.rows.length) { console.log(so ? `Login "${so}" não encontrado.` : "Todos os acessos já têm senha. Para trocar uma: npm run acessos -- --login <usuario>"); return; }
    console.log("\nAcessos criados (anote agora: as senhas não ficam guardadas em lugar nenhum):\n");
    for (const u of r.rows) {
      const senha = Seg.senhaAleatoria();
      await db.tx(async q => {
        await q(`UPDATE ${db.S}.usuarios SET senha_hash = $1, trocada_em = now() WHERE id = $2`, [await Seg.hashSenha(senha), u.id]);
        await q(`DELETE FROM ${db.S}.sessoes WHERE usuario_id = $1`, [u.id]);
        await q(`INSERT INTO ${db.S}.auditoria (acao, ref) VALUES ('senha-inicial', $1)`, [u.login]);
      });
      console.log(`  ${u.perfil.padEnd(14)} ${u.nome.padEnd(28)} usuário: ${u.login.padEnd(12)} senha: ${senha}`);
    }
    console.log("");
  } finally { await db.fechar(); }
}

main().catch(e => { console.error("Falhou:", e.message); process.exit(1); });
