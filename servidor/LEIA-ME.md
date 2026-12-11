# Meu Nobre: servidor (Node.js + PostgreSQL)

Back-end da Barbearia Meu Nobre. Ele entrega o site, a área do cliente, a gestão e o app do barbeiro, mantém a **agenda igual em todos os aparelhos** e guarda tudo no banco, com login.

## O que faz
- **Agenda compartilhada.** O cliente agenda pelo site e o horário aparece na hora na gestão e no app do barbeiro, por SSE (`/api/eventos`).
- **Trava contra horário duplo.** O agendamento grava numa transação, com `pg_advisory_xact_lock` por dia e barbeiro e com a linha da gestão travada (`FOR UPDATE`).
- **Regras do servidor.** O preço e a duração vêm do catálogo do próprio site (`assets/dados.js`) e o navegador não muda esses valores. O servidor também valida:
  - horário de funcionamento, grade de 30 min, antecedência e dias à frente;
  - folgas e a faixa de cada barbeiro (por exemplo, o Vinicius só de manhã);
  - serviços "combinar no WhatsApp".
- **Conta do cliente no site.** O cliente cria conta com WhatsApp e senha, vê o histórico e o cartão fidelidade, e cancela ou remarca sozinho dentro do prazo do dono (40 min antes). O servidor decide o prazo e o destino do sinal (devolver, reter ou passar para o novo horário).
- **Proteções do agendamento pelo site:** cliente bloqueado pelo dono não agenda; um mesmo WhatsApp tem no máximo 3 horários futuros; nomes e textos são limpos de código (`<`, `>`...).
- **Avisos push** (Web Push, chaves VAPID geradas e guardadas no banco): a equipe e o barbeiro recebem "Novo agendamento" mesmo com o app fechado; o cliente recebe o lembrete do horário (Gestão → Automações → Lembrete, canal push); as campanhas vão para quem tocou em "Receber ofertas". Só aceita endereços dos serviços de push conhecidos (Google, Mozilla, Apple, Microsoft).
- **Sinal Pix de 50%.** O prazo é contado no servidor. A cada 30 s, quem não pagou é cancelado e o horário volta a ficar livre.
- **Login.** As senhas usam scrypt com sal. A sessão usa um token aleatório de 32 bytes, guardado só como hash SHA-256 e válido por 30 dias.
- **Limite de tentativas.** Login, agendamento e avaliação têm limite por IP.
- **Permissões checadas no servidor:**
  - **Visitante:** vê os horários ocupados como "Reservado", sem nome nem telefone, e não recebe clientes, financeiro, custos nem comissões.
  - **Barbeiro:** vê só os próprios atendimentos e ganhos e muda só o próprio status e os próprios bloqueios. No sinal dos próprios horários ele só marca "recebido", "retido" (falta ou desistência), "usado" (na comanda) e, junto com o cancelamento do horário, "a devolver" ou "cancelado". Desfazer um sinal retido (voltar para pago) só o Dono, o Gerente ou o Administrador, e o lançamento "Sinal retido" daquele horário é estornado na hora.
  - **Cliente com conta:** vê só o próprio cadastro (sem as anotações internas da barbearia), os próprios atendimentos e avaliações.
  - **Equipe** (dono, recepção e outros): grava a gestão. Usuários e senhas só o Dono ou o Administrador mudam. O Dono não cria Administrador nem troca a senha dele. Quem não tem a permissão "financeiro" (ex.: Recepção) não consegue apagar lançamentos, contas, comandas fechadas nem o caixa: o servidor devolve o que sumiu.
- **Dois aparelhos salvando ao mesmo tempo.** Cada gravação da gestão leva a versão em que foi baseada. Se outro aparelho salvou antes, o servidor junta as duas (item por item, pela `id`), sem perder nada. As últimas 200 versões ficam na tabela `gestao_versoes` (serve também de histórico).
- **Auditoria.** A tabela `auditoria` registra logins, agendamentos, mudanças, senhas e gravações da gestão.
- **Arquivos.** O servidor entrega só os arquivos do site, numa lista fixa. A pasta `servidor/`, o `.env` e os testes nunca são servidos.
- **Cabeçalhos de segurança:** CSP, nosniff, X-Frame-Options, Referrer-Policy e HSTS (com `HTTPS=1`).

## Instalar (Linux, servidor com Node 20.12 ou mais novo e PostgreSQL)
```bash
# 1. código
sudo mkdir -p /opt/meunobre && sudo chown $USER /opt/meunobre
git clone https://github.com/erculesfilhoconecthus/meunobre-demo.git /opt/meunobre
cd /opt/meunobre/servidor
npm ci --omit=dev

# 2. banco: usuário próprio, dono só do banco da barbearia
sudo -u postgres psql -c "CREATE ROLE meunobre LOGIN PASSWORD 'SENHA_FORTE_AQUI';"
sudo -u postgres psql -c "CREATE DATABASE meunobre OWNER meunobre;"
#   (ou num banco que já existe: CREATE SCHEMA meunobre AUTHORIZATION meunobre;)

# 3. configuração
cp .env.exemplo .env && nano .env   # DATABASE_URL, PGSCHEMA, SITE_URL...

# 4. senhas iniciais (aparecem UMA vez na tela: anote e entregue a cada pessoa)
npm run acessos            # (rode antes do chown do passo 5, ou com: sudo -u meunobre npm run acessos)

# 5. rodar como serviço + nginx com https
sudo useradd -r -s /usr/sbin/nologin meunobre   # usuário do sistema que roda o Node
sudo chown meunobre:meunobre /opt/meunobre/servidor/.env && sudo chmod 600 /opt/meunobre/servidor/.env   # só o serviço lê a senha do banco
sudo cp meunobre.service /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now meunobre
sudo cp nginx-meunobre.conf /etc/nginx/sites-available/meunobre   # troque SEU_DOMINIO
sudo ln -s /etc/nginx/sites-available/meunobre /etc/nginx/sites-enabled/ && sudo certbot --nginx -d SEU_DOMINIO && sudo systemctl reload nginx
```
As tabelas são criadas sozinhas na primeira vez que o servidor sobe. Na primeira carga entram os dados reais: equipe, serviços, os 10 produtos do dono, horários e as regras do sinal e do Pix. Nenhum dado de exemplo entra.

Conferir: `curl https://SEU_DOMINIO/api/saude` deve responder `{"ok":true}`. O log aparece com `journalctl -u meunobre -f`.

## Atualizar
```bash
cd /opt/meunobre && git pull && cd servidor && npm ci --omit=dev && sudo systemctl restart meunobre
```

## Acessos
- `npm run acessos`: cria a senha de quem ainda está sem senha.
- `npm run acessos -- --login dono`: gera uma senha nova para esse login e derruba as sessões dele.
- `npm run acessos -- --conta-cliente 92999991234`: apaga a conta do site desse WhatsApp (cliente esqueceu a senha ou alguém usou o número dele). O cadastro e o histórico ficam; o cliente cria a conta de novo.
- Cada pessoa troca a própria senha pela tela: na gestão, em "Trocar senha"; no app do barbeiro, no ícone 🔑; o cliente, em "Meus dados". O mínimo é de 8 caracteres.
- Em computador ou celular usado por mais de uma pessoa, use sempre **Sair** no fim (a cópia local dos dados é apagada).
- Logins da primeira carga: `admin` (suporte), `dono`, `recepcao`, `jinor`, `eliezer`, `vinicius`.

## Backup
O backup é o do PostgreSQL. Por exemplo, todo dia:
```bash
pg_dump -n meunobre meunobre | gzip > /backup/meunobre-$(date +%F).sql.gz
```

## Testes (na máquina de desenvolvimento)
- `npm install` e depois `npm test`: 165 conferências com PostgreSQL embutido (PGlite). Cobrem agenda, corrida de 6 pessoas no mesmo horário, permissões, senhas, sinal vencido, conta do cliente, cancelar e remarcar, limites, junção de dois salvamentos, financeiro do app do barbeiro, push e arquivos bloqueados.
- `node teste/dev-pglite.js 9400`: sobe o sistema local com senhas de teste. **Só para teste.**

## Como o site se liga ao servidor
- `assets/modo.js` diz `MN_SERVIDOR = false` no GitHub Pages, onde fica a demonstração com localStorage. Este servidor entrega `true`.
- Com `true`, o `assets/servidor.js` troca as gravações das telas (`Api.*` e `Gestao.salvar`, `login` e senhas) por chamadas à API, e a cópia no navegador vira só cache. As telas não mudaram.

## Limites conhecidos
- **WhatsApp automático.** As mensagens de WhatsApp (confirmação, lembrete, campanha) continuam saindo pela fila da gestão, com um toque para abrir o WhatsApp. Envio 100% automático exige a API oficial do WhatsApp Business (Meta), com aprovação da conta. O lembrete automático sem toque vai por **push**.
- **Push no iPhone** só funciona com o site instalado na tela inicial (iOS 16.4+). Push exige https e `SITE_URL` no `.env`.
- **Conta do cliente sem código por SMS.** A conta é criada com WhatsApp e senha, sem confirmar o número. Se alguém usar o número de outra pessoa, o suporte apaga a conta (`--conta-cliente`) e o dono pode bloquear o cadastro.
- **Gestão em documento único.** Comandas, caixa e financeiro ficam num JSON (`gestao.doc`) com junção automática; a agenda já tem tabelas próprias.
- **Um processo só.** O limite de tentativas e o tempo real ficam na memória. Rode um processo só, sem cluster.
