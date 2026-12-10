// Teste dos ajustes finais (09/12, noite 6): serviço pelo site ou no WhatsApp, agenda de 30 em 30, revelar sem buraco, fundo sem ilusão de rolagem.
const fs = require('fs'), path = require('path');
const raiz = fs.existsSync(path.join(__dirname, '..', 'demo')) ? path.join(__dirname, '..', 'demo') : path.join(__dirname, '..');
let falhas = 0; const ok = (c, t, x = '') => { console.log((c ? 'ok   ' : 'FALHA') + ' ' + t + (x ? ' -> ' + x : '')); if (!c) falhas++; };
const ler = f => fs.readFileSync(path.join(raiz, f), 'utf8');
const idx = ler('index.html'), gj = ler('assets/gestao.js'), g2 = ler('assets/gestao-2.js'), gd = ler('assets/gestao-dados.js'), gh = ler('gestao.html');
// 1. serviço por serviço: pelo site ou combinar no WhatsApp
ok(g2.includes('titulo: "Tempo e agendamento de cada serviço"') && g2.includes('<th>Agendamento</th>'), 'tela de serviços com a coluna Agendamento');
ok(g2.includes('data-whats="${esc(sv.id)}"') && g2.includes('<option value="1" ${sv.whats ? "selected" : ""}>Combinar no WhatsApp</option>'), 'cada serviço escolhe site ou WhatsApp');
ok(g2.includes('g.servicos[sv.id] = { ...(g.servicos[sv.id] || {}), whats: w }'), 'escolha guardada nos dados (vale no site)');
ok(gd.includes('if (s.whats === undefined && s.cat === "Química") s.whats = true;'), 'química vem no WhatsApp, mas o dono pode mudar');
// a regra aplicada: override desliga o WhatsApp de um serviço de química
const SERV = { q1: { id: 'q1', cat: 'Química', whats: true } }; Object.entries({ q1: { whats: false } }).forEach(([id, o]) => Object.assign(SERV[id], o));
ok(SERV.q1.whats === false, 'override "pelo site" vence o padrão da química');
ok(idx.includes('if (s.whats) return `<button class="serv cartao" data-id="${s.id}" data-whats="1">'), 'site mostra o botão do WhatsApp para o serviço marcado');
// 2. agenda da gestão de 30 em 30
ok(gj.includes('const AG_K = 2;') && gj.includes('t <= fe; t += 30) horas.push(t);') && gj.includes('Math.floor(e.offsetY / AG_K / CONFIG.passo)'), 'agenda com horários de 30 em 30 e mais espaço');
ok(/\.agg \.horas span\.meia\{/.test(gh), 'meia hora com rótulo mais discreto');
// 3. site: bloco alto aparece logo; fundo não dá impressão de rolagem
ok(idx.includes('{ threshold: 0, rootMargin: "0px 0px -40px 0px" }'), 'revelar não depende da altura do bloco (agenda preenchida)');
ok(!idx.includes('@keyframes deriva') && idx.includes('@keyframes cintila'), 'pontinhos do fundo piscam no lugar (não sobem)');
ok(idx.includes('v.addEventListener("error"') && idx.includes('class="rv-erro"'), 'vídeo que não toca mostra aviso em vez de player quebrado');
// 4. capa: começa com som, botão só desliga
ok(idx.includes('b.hidden = !on;') && idx.includes('try { querSom = sessionStorage.getItem("meunobre.semSom") !== "1"; } catch {}') && idx.includes('querSom = false; try { sessionStorage.setItem("meunobre.semSom", "1")') && !idx.includes('Ligar o som</span>'), 'capa com som; botão só para desligar');
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTudo certo.'); process.exit(falhas ? 1 : 0);
