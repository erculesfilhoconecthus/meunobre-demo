"use strict";
/* Banco PostgreSQL. Em produção usa o pacote "pg" (DATABASE_URL); nos testes, o PGlite (PostgreSQL em WebAssembly).
   Todas as consultas usam parâmetros ($1, $2...): nada de texto do usuário montando SQL. */

function nomeSchema(s) {
  const n = s || "meunobre";
  if (!/^[a-z_][a-z0-9_]{0,40}$/.test(n)) throw new Error("PGSCHEMA inválido: use só letras minúsculas, números e _.");
  return n;
}

async function abrir({ url, schema, ssl, pglite } = {}) {
  const S = nomeSchema(schema);
  let query, tx, fechar;
  if (pglite) {
    query = (sql, p) => pglite.query(sql, p);
    tx = fn => pglite.transaction(t => fn((sql, p) => t.query(sql, p)));
    fechar = async () => {};
  } else {
    const { Pool } = require("pg");
    const pool = new Pool({ connectionString: url, max: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000,
      ssl: ssl ? { rejectUnauthorized: ssl !== "sem-verificar" } : undefined, application_name: "meunobre",
      // nenhuma consulta ou trava fica presa: passou de 10 s, o banco cancela
      statement_timeout: 10000, lock_timeout: 8000, idle_in_transaction_session_timeout: 15000 });
    pool.on("error", e => console.error("[banco] conexão perdida:", e.message));
    query = (sql, p) => pool.query(sql, p);
    tx = async fn => {
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        const r = await fn((sql, p) => c.query(sql, p));
        await c.query("COMMIT");
        return r;
      } catch (e) {
        await c.query("ROLLBACK").catch(() => {});
        throw e;
      } finally { c.release(); }
    };
    fechar = () => pool.end();
  }
  const db = { S, query, tx, fechar };
  await migrar(db);
  return db;
}

async function migrar({ S, query }) {
  const sql = [
    `CREATE SCHEMA IF NOT EXISTS ${S}`,
    `CREATE TABLE IF NOT EXISTS ${S}.gestao (
       id int PRIMARY KEY CHECK (id = 1),
       doc jsonb NOT NULL,
       versao int NOT NULL DEFAULT 1,
       atualizado timestamptz NOT NULL DEFAULT now())`,
    `CREATE TABLE IF NOT EXISTS ${S}.usuarios (
       id text PRIMARY KEY,
       login text NOT NULL UNIQUE,
       nome text NOT NULL,
       perfil text NOT NULL,
       prof text,
       ativo boolean NOT NULL DEFAULT true,
       senha_hash text,
       trocada_em timestamptz)`,
    `CREATE TABLE IF NOT EXISTS ${S}.sessoes (
       token_hash text PRIMARY KEY,
       usuario_id text NOT NULL REFERENCES ${S}.usuarios(id) ON DELETE CASCADE,
       criada timestamptz NOT NULL DEFAULT now(),
       expira timestamptz NOT NULL)`,
    `CREATE INDEX IF NOT EXISTS sessoes_usuario ON ${S}.sessoes (usuario_id)`,
    `CREATE TABLE IF NOT EXISTS ${S}.agendamentos (
       id text PRIMARY KEY,
       data text NOT NULL CHECK (data ~ '^\\d{4}-\\d{2}-\\d{2}$'),
       inicio int NOT NULL CHECK (inicio >= 0 AND inicio < 1440),
       fim int NOT NULL CHECK (fim > inicio AND fim <= 1440),
       barbeiro text NOT NULL,
       status text NOT NULL,
       doc jsonb NOT NULL,
       criado timestamptz NOT NULL DEFAULT now(),
       atualizado timestamptz NOT NULL DEFAULT now())`,
    `CREATE INDEX IF NOT EXISTS agendamentos_dia ON ${S}.agendamentos (data, barbeiro)`,
    `CREATE TABLE IF NOT EXISTS ${S}.bloqueios (
       id text PRIMARY KEY,
       data text NOT NULL CHECK (data ~ '^\\d{4}-\\d{2}-\\d{2}$'),
       barbeiro text NOT NULL,
       inicio int NOT NULL CHECK (inicio >= 0 AND inicio < 1440),
       fim int NOT NULL CHECK (fim > inicio AND fim <= 1440),
       motivo text NOT NULL DEFAULT '')`,
    `CREATE INDEX IF NOT EXISTS bloqueios_dia ON ${S}.bloqueios (data, barbeiro)`,
    `CREATE TABLE IF NOT EXISTS ${S}.auditoria (
       id bigserial PRIMARY KEY,
       quando timestamptz NOT NULL DEFAULT now(),
       usuario_id text,
       acao text NOT NULL,
       ref text,
       detalhe jsonb)`,
    `CREATE INDEX IF NOT EXISTS auditoria_quando ON ${S}.auditoria (quando)`,
    // cópia de cada versão da gestão: base da junção entre aparelhos e recuperação de estragos
    `CREATE TABLE IF NOT EXISTS ${S}.gestao_versoes (
       versao int PRIMARY KEY,
       doc jsonb NOT NULL,
       usuario_id text,
       criado timestamptz NOT NULL DEFAULT now())`,
    // conta do cliente no site (login pelo WhatsApp + senha)
    `CREATE TABLE IF NOT EXISTS ${S}.contas_cliente (
       cliente_id text PRIMARY KEY,
       fone9 text NOT NULL UNIQUE CHECK (fone9 ~ '^\\d{9}$'),
       senha_hash text NOT NULL,
       criada timestamptz NOT NULL DEFAULT now(),
       trocada_em timestamptz)`,
    `CREATE TABLE IF NOT EXISTS ${S}.sessoes_cliente (
       token_hash text PRIMARY KEY,
       cliente_id text NOT NULL REFERENCES ${S}.contas_cliente(cliente_id) ON DELETE CASCADE,
       criada timestamptz NOT NULL DEFAULT now(),
       expira timestamptz NOT NULL)`,
    `CREATE INDEX IF NOT EXISTS sessoes_cliente_cli ON ${S}.sessoes_cliente (cliente_id)`,
    `CREATE TABLE IF NOT EXISTS ${S}.config_servidor (
       chave text PRIMARY KEY,
       valor jsonb NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS ${S}.push_assinaturas (
       endpoint text PRIMARY KEY,
       p256dh text NOT NULL,
       auth text NOT NULL,
       usuario_id text,
       cliente_id text,
       ofertas boolean NOT NULL DEFAULT false,
       criado timestamptz NOT NULL DEFAULT now(),
       atualizado timestamptz NOT NULL DEFAULT now())`,
    `CREATE INDEX IF NOT EXISTS push_usuario ON ${S}.push_assinaturas (usuario_id)`,
    `CREATE INDEX IF NOT EXISTS push_cliente ON ${S}.push_assinaturas (cliente_id)`,
  ];
  for (const s of sql) await query(s);
}

module.exports = { abrir, nomeSchema };
