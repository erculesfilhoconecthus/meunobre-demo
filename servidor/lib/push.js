"use strict";
/* Notificações push (Web Push, padrão dos navegadores): chegam mesmo com o app fechado.
   As chaves VAPID são criadas na primeira vez e guardadas no banco. O conteúdo vai criptografado até o aparelho. */
const webpush = require("web-push");

// só servidores de push dos navegadores (evita que alguém use o servidor para chamar endereços internos)
const HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];
function assinaturaValida(sub) {
  if (!sub || typeof sub !== "object" || typeof sub.endpoint !== "string" || sub.endpoint.length > 1000) return false;
  const k = sub.keys || {};
  if (typeof k.p256dh !== "string" || typeof k.auth !== "string" || k.p256dh.length > 200 || k.auth.length > 100) return false;
  if (!/^[A-Za-z0-9_-]+={0,2}$/.test(k.p256dh) || !/^[A-Za-z0-9_-]+={0,2}$/.test(k.auth)) return false;
  try { const u = new URL(sub.endpoint); return u.protocol === "https:" && !u.username && !u.password && HOSTS.some(r => r.test(u.hostname)); } catch { return false; }
}

class Push {
  constructor(db, assunto) { this.db = db; this.S = db.S; this.assunto = assunto; this.chave = null; this.ativo = false; }

  async iniciar() {
    const r = await this.db.query(`SELECT valor FROM ${this.S}.config_servidor WHERE chave = 'vapid'`);
    let v = r.rows[0] && r.rows[0].valor;
    if (!v) {
      v = webpush.generateVAPIDKeys();
      await this.db.query(`INSERT INTO ${this.S}.config_servidor (chave, valor) VALUES ('vapid', $1::jsonb) ON CONFLICT (chave) DO NOTHING`, [JSON.stringify(v)]);
      v = (await this.db.query(`SELECT valor FROM ${this.S}.config_servidor WHERE chave = 'vapid'`)).rows[0].valor;
    }
    this.chave = v.publicKey;
    try { webpush.setVapidDetails(this.assunto, v.publicKey, v.privateKey); this.ativo = true; } catch (e) { console.error("[push] desligado:", e.message); }
  }

  async assinar(sub, { usuarioId = null, clienteId = null, ofertas = false } = {}) {
    if (!assinaturaValida(sub)) return false;
    await this.db.query(
      `INSERT INTO ${this.S}.push_assinaturas (endpoint, p256dh, auth, usuario_id, cliente_id, ofertas) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
         usuario_id = COALESCE(EXCLUDED.usuario_id, ${this.S}.push_assinaturas.usuario_id),
         cliente_id = COALESCE(EXCLUDED.cliente_id, ${this.S}.push_assinaturas.cliente_id),
         ofertas = ${this.S}.push_assinaturas.ofertas OR EXCLUDED.ofertas, atualizado = now()`,
      [sub.endpoint, sub.keys.p256dh, sub.keys.auth, usuarioId, clienteId, !!ofertas]);
    return true;
  }

  async enviarPara(linhas, msg) {
    if (!this.ativo || !linhas.length) return 0;
    const corpo = JSON.stringify({ titulo: String(msg.titulo || "Meu Nobre").slice(0, 80), corpo: String(msg.corpo || "").slice(0, 300), img: msg.img || undefined, url: msg.url || undefined });
    let ok = 0;
    for (let i = 0; i < linhas.length; i += 10) {
      await Promise.all(linhas.slice(i, i + 10).map(async l => {
        try {
          await webpush.sendNotification({ endpoint: l.endpoint, keys: { p256dh: l.p256dh, auth: l.auth } }, corpo, { TTL: 3600, timeout: 10000 });
          ok++;
        } catch (e) {
          // aparelho desinstalou ou cancelou: a assinatura sai da lista
          if (e && (e.statusCode === 404 || e.statusCode === 410)) await this.db.query(`DELETE FROM ${this.S}.push_assinaturas WHERE endpoint = $1`, [l.endpoint]).catch(() => {});
          else console.warn("[push] falhou:", e && (e.statusCode || e.message));
        }
      }));
    }
    return ok;
  }

  // equipe (gestão) e o barbeiro do atendimento
  async paraEquipe(prof, msg) {
    const r = await this.db.query(
      `SELECT p.endpoint, p.p256dh, p.auth FROM ${this.S}.push_assinaturas p JOIN ${this.S}.usuarios u ON u.id = p.usuario_id
        WHERE u.ativo AND (u.perfil <> 'Barbeiro' OR u.prof = $1)`, [prof || ""]);
    return this.enviarPara(r.rows, msg);
  }
  async paraCliente(clienteId, msg) {
    if (!clienteId) return 0;
    const r = await this.db.query(`SELECT endpoint, p256dh, auth FROM ${this.S}.push_assinaturas WHERE cliente_id = $1`, [clienteId]);
    return this.enviarPara(r.rows, msg);
  }
  async paraClientes(ids, msg) {
    if (!ids.length) return 0;
    const r = await this.db.query(`SELECT endpoint, p256dh, auth FROM ${this.S}.push_assinaturas WHERE cliente_id = ANY($1::text[])`, [ids]);
    return this.enviarPara(r.rows, msg);
  }
  async paraOfertas(msg) {
    const r = await this.db.query(`SELECT endpoint, p256dh, auth FROM ${this.S}.push_assinaturas WHERE ofertas AND usuario_id IS NULL`);
    return this.enviarPara(r.rows, msg);
  }
}

module.exports = { Push, assinaturaValida };
