/* Botão "Instalar app" do painel do barbeiro e da gestão (o site do cliente tem o seu próprio).
   Um botão pequeno no canto, com ✕ para fechar (volta depois de 30 dias), e um pop-up com
   "Instalar agora" (Android, Chrome e Edge) ou o passo a passo (iPhone e outros navegadores).
   Configuração na própria tag: <script src="assets/instalar-app.js" data-nome="..." data-chave="..." data-extra="..."></script>
   Qualquer elemento com [data-instalar-app] também abre o pop-up. */
(() => {
  const tag = document.currentScript, cfg = tag ? tag.dataset : {};
  const nome = cfg.nome || "Meu Nobre", chave = "meunobre.instalar." + (cfg.chave || "app"), extra = cfg.extra || "";
  const ua = navigator.userAgent, ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const celular = ios || /android|mobile/i.test(ua);
  const instalado = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  const txt = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let pedido = null;

  const css = document.createElement("style");
  css.textContent = `
.ia-pilula{position:fixed;right:14px;bottom:14px;z-index:900;display:flex;align-items:center;background:#14120e;border:1px solid #a8843b;border-radius:999px;box-shadow:0 10px 30px rgba(0,0,0,.55);font-family:inherit;font-size:.82rem;line-height:1;color:#efe7d6}
.ia-pilula[hidden]{display:none}
.ia-pilula .ia-abre{background:none;border:0;color:inherit;font:inherit;padding:10px 6px 10px 14px;cursor:pointer;display:flex;align-items:center;gap:7px}
.ia-pilula .ia-abre b{color:#f1d48c;font-weight:600}
.ia-pilula .ia-x{background:none;border:0;color:#a99f8c;cursor:pointer;padding:10px 12px 10px 8px;font-size:.9rem;line-height:1}
.ia-pilula .ia-x:hover{color:#efe7d6}
.ia-fundo{position:fixed;inset:0;z-index:950;background:rgba(0,0,0,.65);display:grid;place-items:center;padding:18px}
.ia-fundo[hidden]{display:none}
.ia-caixa{position:relative;width:100%;max-width:390px;background:linear-gradient(180deg,#14120e,#0b0a08);border:1px solid #a8843b;border-radius:16px;padding:24px 22px 20px;text-align:center;color:#efe7d6;box-shadow:0 30px 80px rgba(0,0,0,.6)}
.ia-caixa img{width:64px;height:64px;border-radius:14px;object-fit:cover;border:1px solid #3a3122}
.ia-caixa h2{font-size:1.15rem;margin:12px 0 6px;color:#f1d48c}
.ia-caixa p{color:#a99f8c;font-size:.86rem;margin:0 0 14px;line-height:1.45}
.ia-caixa ul{list-style:none;padding:0;margin:0 0 16px;text-align:left;font-size:.84rem;display:grid;gap:6px}
.ia-caixa li::before{content:"✔ ";color:#d4af5f}
.ia-passos{background:#1d1a14;border:1px solid #3a3122;border-radius:12px;padding:12px;text-align:left;font-size:.84rem;line-height:1.5;margin-bottom:14px}
.ia-passos b{color:#f1d48c}
.ia-bt{width:100%;border:0;border-radius:11px;padding:12px;font-family:inherit;font-size:.92rem;font-weight:600;cursor:pointer;background:linear-gradient(135deg,#f1d48c,#d4af5f 45%,#a8843b);color:#1a1408}
.ia-bt[hidden]{display:none}
.ia-depois{background:none;border:0;color:#a99f8c;font:inherit;font-size:.82rem;margin-top:10px;cursor:pointer;text-decoration:underline}
.ia-fecha{position:absolute;top:10px;right:12px;background:none;border:0;color:#a99f8c;font-size:1.1rem;cursor:pointer;line-height:1}
@media print{.ia-pilula,.ia-fundo{display:none!important}}`;
  document.head.appendChild(css);

  const pilula = document.createElement("div");
  pilula.className = "ia-pilula"; pilula.hidden = true; pilula.setAttribute("role", "region"); pilula.setAttribute("aria-label", "Instalar o app");
  pilula.innerHTML = `<button class="ia-abre" type="button">📲 <b>Instalar app</b></button><button class="ia-x" type="button" aria-label="Fechar e não mostrar por 30 dias" title="Fechar">✕</button>`;
  const fundo = document.createElement("div");
  fundo.className = "ia-fundo"; fundo.hidden = true;
  fundo.innerHTML = `<div class="ia-caixa" role="dialog" aria-modal="true" aria-labelledby="iaTit">
    <button class="ia-fecha" type="button" aria-label="Fechar">✕</button>
    <img src="assets/icone-192.png" alt="">
    <h2 id="iaTit">Instalar ${txt(nome)}</h2>
    <p>${celular ? "Fica na tela inicial do celular, como um app: abre direto, sem barra do navegador." : "Vira um ícone na área de trabalho e no menu Iniciar: abre direto, em janela própria."}</p>
    <ul><li>Abre com um toque, já na tela certa</li><li>Não ocupa espaço: não precisa de loja de apps</li>${extra ? `<li>${txt(extra)}</li>` : ""}</ul>
    <div class="ia-passos" hidden></div>
    <button class="ia-bt" type="button" hidden>📲 Instalar agora</button>
    <button class="ia-depois" type="button">Agora não</button>
  </div>`;
  const $q = s => fundo.querySelector(s);

  const fechar = () => { fundo.hidden = true; };
  const abrir = () => {
    $q(".ia-bt").hidden = !pedido;
    const p = $q(".ia-passos"); p.hidden = !!pedido;
    if (!pedido) p.innerHTML = ios
      ? "No iPhone (Safari): toque em <b>Compartilhar</b> (o quadrado com a seta ↑) e depois em <b>Adicionar à Tela de Início</b>."
      : celular
        ? "No Android: abra o menu <b>⋮</b> do navegador e toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>."
        : "No computador (Chrome ou Edge): clique no ícone de <b>instalar</b> na barra de endereço, ou abra o menu <b>⋮</b> → <b>Instalar este site como aplicativo</b>.";
    fundo.hidden = false; $q(".ia-fecha").focus();
  };
  const esconder = () => { pilula.hidden = true; document.querySelectorAll("[data-instalar-app]").forEach(b => b.hidden = true); };

  const iniciar = () => {
    document.body.append(pilula, fundo);
    if (instalado()) return esconder();
    const visto = +ls.get(chave) || 0;
    if (!(visto && Date.now() - visto < 30 * 864e5)) setTimeout(() => { if (!instalado()) pilula.hidden = false; }, 2500);
    pilula.querySelector(".ia-abre").addEventListener("click", abrir);
    pilula.querySelector(".ia-x").addEventListener("click", () => { pilula.hidden = true; ls.set(chave, String(Date.now())); });
    document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-instalar-app]"); if (b) { e.preventDefault(); abrir(); } });
    $q(".ia-fecha").addEventListener("click", fechar);
    $q(".ia-depois").addEventListener("click", fechar);
    fundo.addEventListener("click", e => { if (e.target === fundo) fechar(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && !fundo.hidden) fechar(); });
    $q(".ia-bt").addEventListener("click", async () => {
      if (!pedido) return;
      const p = pedido; pedido = null;
      p.prompt();
      const r = await p.userChoice.catch(() => ({}));
      fechar();
      if (r.outcome === "accepted") esconder();
    });
  };
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); pedido = e; });
  addEventListener("appinstalled", () => { esconder(); fechar(); });
  if (document.body) iniciar(); else document.addEventListener("DOMContentLoaded", iniciar);
})();
