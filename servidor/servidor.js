"use strict";
/* Barbearia Meu Nobre — servidor (Node.js + PostgreSQL).
   Entrega o site (index, gestão, app do barbeiro) e a API que deixa a agenda igual em todos os aparelhos.
   Configuração por variáveis de ambiente (ver .env.exemplo). */
process.env.TZ = process.env.TZ || "America/Manaus"; // datas e horários da barbearia (antes de qualquer Date)

const http = require("http");
const fs = require("fs");
const path = require("path");
const banco = require("./lib/banco");
const { Servico, Erro, ehEquipe } = require("./lib/servico");
const { Push } = require("./lib/push");
const { Limite } = require("./lib/seguranca");
const { RAIZ_SITE } = require("./lib/navegador");

const ENV_ARQ = path.join(__dirname, ".env");
if (fs.existsSync(ENV_ARQ) && typeof process.loadEnvFile === "function") process.loadEnvFile(ENV_ARQ);

/* ---------------- arquivos do site ---------------- */
const TIPOS = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon",
  ".mp4": "video/mp4", ".webm": "video/webm", ".woff2": "font/woff2",
};
const PAGINAS = new Set(["/index.html", "/gestao.html", "/painel.html", "/cliente.html", "/avaliar.html", "/manifest.json", "/manifest-gestao.json", "/manifest-site.json", "/sw.js"]);
const PASTA_ASSETS = path.join(RAIZ_SITE, "assets");

function caminhoSeguro(url) {
  if (url === "/") return path.join(RAIZ_SITE, "index.html");
  if (PAGINAS.has(url)) return path.join(RAIZ_SITE, url.slice(1));
  if (!url.startsWith("/assets/") || url.includes("\0")) return null;
  let rel;
  try { rel = decodeURIComponent(url.slice("/assets/".length)); } catch { return null; }
  if (!/^[A-Za-z0-9 ._\-/()]+$/.test(rel) || rel.split("/").some(p => p === ".." || p.startsWith("."))) return null;
  const alvo = path.resolve(PASTA_ASSETS, rel);
  return alvo.startsWith(PASTA_ASSETS + path.sep) && TIPOS[path.extname(alvo).toLowerCase()] ? alvo : null;
}

function cabecalhosSeguranca(res, https) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Content-Security-Policy", [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "connect-src 'self'",
    "frame-src https://www.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join("; "));
  if (https) res.setHeader("Strict-Transport-Security", "max-age=31536000");
}

function servirArquivo(req, res, arq) {
  fs.stat(arq, (e, st) => {
    if (e || !st.isFile()) return enviarJson(res, 404, { erro: "Não encontrado." });
    const tipo = TIPOS[path.extname(arq).toLowerCase()] || "application/octet-stream";
    const modificado = st.mtime.toUTCString();
    res.setHeader("Content-Type", tipo);
    res.setHeader("Last-Modified", modificado);
    res.setHeader("Cache-Control", /\.(mp4|webm|jpe?g|png|webp|woff2)$/i.test(arq) ? "public, max-age=86400" : "no-cache");
    res.setHeader("Accept-Ranges", "bytes");
    if (req.headers["if-modified-since"] === modificado) { res.writeHead(304); return res.end(); }
    // vídeos tocam em partes (Range), como no GitHub Pages
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
    if (range && (range[1] || range[2])) {
      let ini = range[1] ? +range[1] : st.size - +range[2];
      let fim = range[1] && range[2] ? +range[2] : st.size - 1;
      ini = Math.max(0, ini); fim = Math.min(st.size - 1, fim);
      if (ini > fim) { res.writeHead(416, { "Content-Range": `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { "Content-Range": `bytes ${ini}-${fim}/${st.size}`, "Content-Length": fim - ini + 1 });
      if (req.method === "HEAD") return res.end();
      return fs.createReadStream(arq, { start: ini, end: fim }).on("error", () => res.destroy()).pipe(res);
    }
    res.writeHead(200, { "Content-Length": st.size });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(arq).on("error", () => res.destroy()).pipe(res);
  });
}

/* ---------------- ajudantes HTTP ---------------- */
function enviarJson(res, status, obj) {
  if (res.headersSent) return res.end();
  const corpo = JSON.stringify(obj);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Content-Length": Buffer.byteLength(corpo) });
  res.end(corpo);
}

function lerCorpo(req, max) {
  return new Promise((ok, falha) => {
    const tipo = String(req.headers["content-type"] || "");
    if (!tipo.startsWith("application/json")) return falha(new Erro("Envie JSON.", 415));
    const declarado = +req.headers["content-length"] || 0;
    if (declarado > max) return falha(new Erro("Dados grandes demais.", 413));
    let tam = 0; const partes = [];
    req.on("data", c => { tam += c.length; if (tam > max) { req.destroy(); falha(new Erro("Dados grandes demais.", 413)); } else partes.push(c); });
    req.on("end", () => {
      try { ok({ corpo: JSON.parse(Buffer.concat(partes).toString("utf8") || "{}"), tam }); } catch { falha(new Erro("JSON inválido.", 400)); }
    });
    req.on("error", falha);
  });
}

const LIMITES = { login: 8, loginIp: 30, loginConta: 50, agendar: 20, avaliar: 6, geral: 600, eventosIp: 10, push: 20 };
function criarApp({ servico, confiarProxy = false, https = false, limites = {} }) {
  const L = { ...LIMITES, ...limites };
  const limLogin = new Limite(L.login, 10 * 60 * 1000);     // tentativas a cada 10 min por IP + usuário
  const limLoginIp = new Limite(L.loginIp, 10 * 60 * 1000); // por IP
  const limAgendar = new Limite(L.agendar, 10 * 60 * 1000); // agendamentos pelo site por IP (operadora de celular divide IP entre clientes)
  const limAvaliar = new Limite(L.avaliar, 10 * 60 * 1000);
  const limGeral = new Limite(L.geral, 60 * 1000);          // qualquer chamada da API por IP
  const limLoginConta = new Limite(L.loginConta, 60 * 60 * 1000); // por login, venha de onde vier (ataque distribuído)
  const limPush = new Limite(L.push, 10 * 60 * 1000);
  const eventosPorIp = new Map();
  const ouvintes = new Set();
  const MAX_OUVINTES = 1000;

  function ipDe(req) {
    if (confiarProxy) { const f = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim(); if (f) return f; }
    return req.socket.remoteAddress || "?";
  }
  function token(req) {
    const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(req.headers.authorization || "");
    return m ? m[1] : null;
  }

  // avisa todos os aparelhos abertos (só o tipo da mudança; cada um busca o que pode ver)
  servico.aoMudar = ev => {
    const dado = `data: ${JSON.stringify({ tipo: ev.tipo, id: ev.id || null, versao: ev.versao || null })}\n\n`;
    for (const r of ouvintes) r.write(dado);
  };
  const batida = setInterval(() => { for (const r of ouvintes) r.write(": ok\n\n"); }, 25000);
  batida.unref();

  async function api(req, res, url, ip) {
    if (!limGeral.bater(ip)) return enviarJson(res, 429, { erro: "Muitas requisições. Aguarde um minuto." });
    const tk = token(req);
    const eu = tk ? await servico.quemPorToken(tk) : null;
    const m = req.method;

    if (url === "/api/saude" && m === "GET") return enviarJson(res, 200, { ok: true });

    if (url === "/api/eventos" && m === "GET") {
      const nIp = eventosPorIp.get(ip) || 0;
      if (ouvintes.size >= MAX_OUVINTES || nIp >= L.eventosIp) return enviarJson(res, 429, { erro: "Muitas conexões abertas. Feche algumas abas." });
      eventosPorIp.set(ip, nIp + 1);
      res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store", Connection: "keep-alive", "X-Accel-Buffering": "no" });
      res.write("retry: 5000\n\n");
      ouvintes.add(res);
      req.on("close", () => { ouvintes.delete(res); const n = (eventosPorIp.get(ip) || 1) - 1; if (n > 0) eventosPorIp.set(ip, n); else eventosPorIp.delete(ip); });
      return;
    }

    if (url === "/api/estado" && m === "GET") {
      if (tk && !eu) return enviarJson(res, 401, { erro: "Sessão expirada. Entre de novo." });
      return enviarJson(res, 200, await servico.estado(eu));
    }

    if (url === "/api/login" && m === "POST") {
      const { corpo } = await lerCorpo(req, 4096);
      const login = String(corpo.login || "").trim().toLowerCase().slice(0, 60);
      if (!limLoginIp.bater(ip) || !limLogin.bater(ip + "|" + login) || !limLoginConta.bater("u|" + login)) return enviarJson(res, 429, { erro: "Muitas tentativas. Espere alguns minutos." });
      const r = await servico.login(login, corpo.senha);
      if (!r) return enviarJson(res, 401, { erro: "Usuário ou senha incorretos." });
      limLogin.zerar(ip + "|" + login);
      return enviarJson(res, 200, r);
    }

    if (url === "/api/sair" && m === "POST") {
      if (tk) await servico.sair(tk);
      return enviarJson(res, 200, { ok: true });
    }

    if (url === "/api/agendamentos" && m === "POST") {
      if (!ehEquipe(eu) && !limAgendar.bater(ip)) return enviarJson(res, 429, { erro: "Muitos agendamentos seguidos. Fale com a barbearia no WhatsApp." });
      const { corpo } = await lerCorpo(req, 16 * 1024);
      return enviarJson(res, 201, await servico.criarAgendamento(eu, corpo));
    }

    let mm = /^\/api\/agendamentos\/([A-Za-z0-9_-]{1,60})$/.exec(url);
    if (mm && m === "PATCH") {
      const { corpo } = await lerCorpo(req, 16 * 1024);
      return enviarJson(res, 200, { ag: await servico.mudarAgendamento(eu, mm[1], corpo) });
    }

    if (url === "/api/bloqueios" && m === "POST") {
      const { corpo } = await lerCorpo(req, 4096);
      return enviarJson(res, 201, { bl: await servico.bloquear(eu, corpo) });
    }
    mm = /^\/api\/bloqueios\/([A-Za-z0-9_-]{1,60})$/.exec(url);
    if (mm && m === "DELETE") { await servico.desbloquear(eu, mm[1]); return enviarJson(res, 200, { ok: true }); }

    if (url === "/api/gestao" && m === "PUT") {
      if (!eu) return enviarJson(res, 401, { erro: "Entre com seu usuário." });
      const { corpo, tam } = await lerCorpo(req, 8 * 1024 * 1024);
      return enviarJson(res, 200, await servico.salvarGestao(eu, corpo, tam));
    }

    /* ---- conta do cliente ---- */
    if (url === "/api/conta/criar" && m === "POST") {
      if (!limLoginIp.bater(ip)) return enviarJson(res, 429, { erro: "Muitas tentativas. Espere alguns minutos." });
      const { corpo } = await lerCorpo(req, 4096);
      return enviarJson(res, 201, await servico.contaCriar(corpo));
    }
    if (url === "/api/conta/entrar" && m === "POST") {
      const { corpo } = await lerCorpo(req, 4096);
      const f = String(corpo.fone || "").replace(/\D/g, "").slice(-9);
      if (!limLoginIp.bater(ip) || !limLogin.bater(ip + "|c" + f) || !limLoginConta.bater("c|" + f)) return enviarJson(res, 429, { erro: "Muitas tentativas. Espere alguns minutos." });
      const r = await servico.contaEntrar(corpo.fone, corpo.senha);
      if (!r) return enviarJson(res, 401, { erro: "WhatsApp ou senha incorretos." });
      return enviarJson(res, 200, r);
    }
    if (url === "/api/conta/dados" && m === "POST") {
      const { corpo } = await lerCorpo(req, 4096);
      await servico.contaDados(eu, corpo, tk);
      return enviarJson(res, 200, { ok: true });
    }
    let mc = /^\/api\/conta\/cancelar\/([A-Za-z0-9_-]{1,60})$/.exec(url);
    if (mc && m === "POST") return enviarJson(res, 200, { ag: await servico.cancelarPeloCliente(eu, mc[1]) });
    mc = /^\/api\/clientes\/([A-Za-z0-9_-]{1,60})\/conta\/confirmar$/.exec(url);
    if (mc && m === "POST") { await servico.contaConfirmar(eu, mc[1]); return enviarJson(res, 200, { ok: true }); }
    mc = /^\/api\/clientes\/([A-Za-z0-9_-]{1,60})\/conta$/.exec(url);
    if (mc && m === "DELETE") { await servico.contaRemover(eu, mc[1]); return enviarJson(res, 200, { ok: true }); }

    /* ---- avisos push ---- */
    if (url === "/api/push/assinar" && m === "POST") {
      if (!limPush.bater(ip)) return enviarJson(res, 429, { erro: "Tente mais tarde." });
      const { corpo } = await lerCorpo(req, 4096);
      await servico.assinarPush(eu, corpo);
      return enviarJson(res, 200, { ok: true });
    }
    if (url === "/api/push/campanha" && m === "POST") {
      const { corpo } = await lerCorpo(req, 4096);
      return enviarJson(res, 200, await servico.campanhaPush(eu, corpo));
    }

    if (url === "/api/senha" && m === "POST") {
      if (!eu) return enviarJson(res, 401, { erro: "Entre com seu usuário." });
      const { corpo } = await lerCorpo(req, 4096);
      if (!limLogin.bater(ip + "|senha|" + eu.id)) return enviarJson(res, 429, { erro: "Muitas tentativas. Espere 10 minutos." });
      await servico.trocarSenha(eu, corpo.atual, corpo.nova, tk);
      return enviarJson(res, 200, { ok: true });
    }

    mm = /^\/api\/usuarios\/([A-Za-z0-9_-]{1,60})\/senha$/.exec(url);
    if (mm && m === "POST") {
      if (!eu) return enviarJson(res, 401, { erro: "Entre com seu usuário." });
      const { corpo } = await lerCorpo(req, 4096);
      await servico.definirSenha(eu, mm[1], corpo.nova);
      return enviarJson(res, 200, { ok: true });
    }

    if (url === "/api/avaliacoes" && m === "POST") {
      if (!limAvaliar.bater(ip)) return enviarJson(res, 429, { erro: "Muitas avaliações seguidas. Tente mais tarde." });
      const { corpo } = await lerCorpo(req, 8192);
      return enviarJson(res, 201, await servico.avaliar(eu, corpo));
    }

    return enviarJson(res, 404, { erro: "Não encontrado." });
  }

  const app = async (req, res) => {
    cabecalhosSeguranca(res, https);
    let url;
    try { url = new URL(req.url, "http://x").pathname; } catch { return enviarJson(res, 400, { erro: "Endereço inválido." }); }
    const ip = ipDe(req);
    try {
      if (url.startsWith("/api/")) return await api(req, res, url, ip);
      if (req.method !== "GET" && req.method !== "HEAD") return enviarJson(res, 405, { erro: "Método não permitido." });
      // o site sabe que está no servidor de verdade (no GitHub Pages este arquivo diz "false")
      if (url === "/assets/modo.js") {
        res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" });
        return res.end("window.MN_SERVIDOR = true;\n");
      }
      const arq = caminhoSeguro(url);
      if (!arq) return enviarJson(res, 404, { erro: "Não encontrado." });
      return servirArquivo(req, res, arq);
    } catch (e) {
      if (e && e.publico) return enviarJson(res, e.status || 400, { erro: e.message });
      console.error(new Date().toISOString(), "[erro]", req.method, url, e && e.stack ? e.stack : e);
      return enviarJson(res, 500, { erro: "Erro no servidor. Tente de novo." });
    }
  };
  app.fechar = () => { clearInterval(batida); for (const r of ouvintes) r.end(); ouvintes.clear(); };
  return app;
}

async function iniciar() {
  const url = process.env.DATABASE_URL;
  if (!url) { console.error("Falta DATABASE_URL (veja .env.exemplo)."); process.exit(1); }
  const db = await banco.abrir({ url, schema: process.env.PGSCHEMA, ssl: process.env.PGSSL === "1" ? true : process.env.PGSSL === "sem-verificar" ? "sem-verificar" : false });
  const push = new Push(db, process.env.SITE_URL && /^https:\/\//.test(process.env.SITE_URL) ? process.env.SITE_URL : "mailto:suporte@meunobre.invalid");
  await push.iniciar();
  const servico = new Servico(db, { push });
  await servico.iniciar();
  const app = criarApp({ servico, confiarProxy: process.env.TRUST_PROXY === "1", https: process.env.HTTPS === "1" });
  const srv = http.createServer(app);
  srv.requestTimeout = 20000;
  srv.headersTimeout = 15000;
  srv.keepAliveTimeout = 5000;
  const porta = +process.env.PORT || 3000, host = process.env.HOST || "127.0.0.1";
  srv.listen(porta, host, () => console.log(`Meu Nobre no ar em http://${host}:${porta} (schema ${db.S}, fuso ${process.env.TZ})`));
  const t1 = setInterval(() => servico.expirarSinais().catch(e => console.error("[sinal]", e.message)), 30000);
  const t2 = setInterval(() => servico.limparSessoes().catch(e => console.error("[sessoes]", e.message)), 3600000);
  const t3 = setInterval(() => servico.enviarLembretes().catch(e => console.error("[lembrete]", e.message)), 60000);
  const parar = () => {
    console.log("Encerrando...");
    clearInterval(t1); clearInterval(t2); clearInterval(t3); app.fechar();
    srv.close(() => db.fechar().finally(() => process.exit(0)));
    setTimeout(() => process.exit(0), 10000).unref();
  };
  process.on("SIGTERM", parar);
  process.on("SIGINT", parar);
}

if (require.main === module) iniciar().catch(e => { console.error("Falha ao iniciar:", e.message); process.exit(1); });

module.exports = { criarApp, caminhoSeguro };
