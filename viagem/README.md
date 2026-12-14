# Relatório de Despesas de Viagem: site, painel do financeiro e WhatsApp

O pastor (viajante) abre **o link dele no celular**, preenche os dados da viagem e tira **foto das notas e recibos**. O Claude lê cada comprovante e faz o **lançamento no relatório**, no mesmo layout do *Relatório de Despesas de Viagem* usado hoje: DATA · Nº DOC. · FAVORECIDO · DESPESA · VALOR, com sub-total, valor adiantado, troco/devolver, custo total, resultados da viagem e vistos. Ao tocar em **Enviar relatório**, ele recebe o **PDF pronto para imprimir e assinar** (com as fotos dos comprovantes nas páginas seguintes) e o relatório chega ao financeiro.

Só **você**, no **painel do financeiro** (`/admin`, com senha), baixa a **planilha de importação do sistema financeiro** (`.xls`, no formato da *PLANILHA MODELO - SIM 2026*), uma linha por lançamento, de um relatório ou de vários juntos. O viajante não tem acesso à planilha nem ao CNPJ/categoria.

O WhatsApp continua como opção: quem preferir manda as fotos para o número do robô (veja *Comandos no WhatsApp*).

## O site

**Página do viajante** (`/v/<código>`, um link fixo por pessoa, sem senha):

1. **Dados da viagem**: destino (`Cuiabá MT` já separa cidade e estado), motivo, quem viajou, saída, retorno e valor adiantado. Salva sozinho.
2. **Notas e recibos**: botão de foto (várias de uma vez) ou PDF; a foto é reduzida no próprio celular antes de subir. Campo opcional de observação (ex.: _para dinâmica com pastores_). **A foto sobe na hora e a leitura acontece no servidor**: o lançamento aparece sozinho, mesmo que o pastor feche o site. Se a API falhar, tenta de novo em 1 e 2 minutos.
   - **Quando não dá para ler, o site pede o preenchimento à mão**: a nota ilegível aparece com o motivo, o botão *Ver foto* e um formulário (data, valor, despesa, favorecido, nº doc.); *Lançar com esta foto* cria o lançamento ligado à mesma foto. Se só uma parte não foi lida (ex.: a data ou quem recebeu), o lançamento é feito e o cartão pede o que faltou. O relatório só pode ser enviado com tudo preenchido.
   - **Destino, estado, saída e retorno saem das notas** quando o pastor não os preencheu: as datas da primeira e da última nota, e a cidade que mais aparece nas notas (no empate, a que não aparece logo no começo, que costuma ser a cidade de onde ele saiu). O que ele digitar não é trocado.
3. **Lançamentos**: cada nota lida vira um cartão editável (data, nº doc., favorecido, despesa, valor, obs), com *Ver foto* e *Apagar*, avisos de data fora do período e o total. *+ Lançar sem foto* para pedágio, táxi etc.
4. **Resultados da viagem**: o texto do relatório.
5. **Ver prévia (PDF)** e **Enviar relatório**. Depois do envio, o PDF fica na lista *Relatórios enviados*.

**Painel do financeiro** (`/admin`, senha `VIAGEM_ADMIN_SENHA`):

- Lista dos relatórios enviados, os mais novos primeiro, com *Novo* / *Importado* e o aviso **N sem CNPJ**.
- **Excel** de um relatório, ou marque vários e **Baixar selecionados (Excel)**: uma planilha só. Depois ele oferece marcar como *importado*.
- **Detalhes**: categoria e centro de custo do relatório, CNPJ de cada lançamento, a descrição como sai na planilha, a foto de cada comprovante e o PDF.
- **Links dos viajantes**, com *Copiar link* para mandar a cada pastor.
- **Google Drive**: conecta a sua conta Google e mostra o botão *Abrir a pasta no Drive*.

## Arquivo no Google Drive

Com o Drive conectado (passo 6 da configuração), cada documento recebido é guardado automaticamente no **seu** Google Drive:

```
Relatórios de Viagem/
├─ Diretores/
│  └─ Pr. Elias Torres Rosa/
│     └─ 2026-10-15 a 2026-10-19 - Cuiabá MT/
│        ├─ 2026-10-15 - Nº 1 - Auto Posto Avenida Guará - Abastecimento - R$ 258,26.jpg
│        ├─ 2026-10-16 - Nº 2 - WMS Supermercados do Brasil Ltda - Alimentação - R$ 25,98.jpg
│        └─ Relatorio de Despesas de Viagem - Cuiaba - 15-10-2026.pdf
└─ Supervisores/
   └─ Pr. José Dirane/
      └─ Em andamento - desde 2026-11-02/
         └─ Não lido - IMG_0042.jpg
```

- **Diretores** ou **Supervisores** pela mesma regra da categoria da planilha (cargo com "Diretor" → Diretores; `financeiro.categoria` com "MISSIONÁRIOS" → Missionários). Uma pasta por pastor.
- A pasta da viagem nasce *Em andamento - desde …* com a primeira nota e é renomeada com período e destino quando o relatório é enviado; o PDF final entra nela.
- Toda foto lançada vai para lá; a que não pôde ser lida vai quando o pastor preenche os dados à mão (já com o nome certo). Foto repetida ou descartada não vai. Vale para o site e para o WhatsApp.
- O envio fica numa fila: se o Google falhar, tenta de novo (1, 2, 4… minutos); se o acesso expirar, guarda tudo e manda quando você reconectar. O painel mostra o que não deu para enviar.
- Permissão pedida ao Google: só `drive.file`, ou seja, o sistema só vê e mexe nos arquivos e pastas que ele mesmo criou. Se você apagar uma pasta, ela é recriada no próximo envio.

## O que ele faz

- **Lê o comprovante com o Claude** (`claude-haiku-5-5`, visão + saída em JSON validado): NFC-e, cupom, nota fiscal, recibo, voucher de estacionamento, extrato de tag de pedágio, em foto ou PDF. Segue as convenções do relatório modelo:
  - **Nº DOC.**: número da NFC-e sem zeros à esquerda (`000143135` → `143135`); código da reserva em vouchers; placa do carro em extratos de tag.
  - **FAVORECIDO**: razão social do emitente em letras normais (`ARCOS DOURADOS COMERCIO DE ALIMENTOS SA` → `Arcos Dourados Comercio de Alimentos`).
  - **DESPESA**: Abastecimento, Alimentação, Hospedagem, Estacionamento, Pedágio, Transporte, Passagem, Material ou Outros.
  - **VALOR**: o total pago (nunca os "tributos aproximados").
- **Uma foto com vários cupons** vira vários lançamentos. Um extrato de pedágio com várias passagens vira um lançamento com o total.
- **Avisa** quando a nota parece repetida (não lança de novo) e quando a data cai fora do período da viagem.
- **Pede o preenchimento à mão** quando não consegue ler: foto ilegível fica guardada e o próximo `lançar 25,98 alimentação WMS 16/10` é ligado a ela; data ou favorecido que não deu para ler são pedidos com `corrigir`. O `fechar` só passa com tudo preenchido.
- **Legenda da foto**: começando com `obs`, vira observação no favorecido (`WMS Supermercados do Brasil Ltda - Para dinâmica com pastores`). Qualquer outra legenda é uma dica para a leitura (ex.: _isso foi pedágio_).
- **Pode começar direto pela foto**: se não houver relatório aberto, ele abre um, lança a nota e pergunta o cabeçalho.
- **Prévia** a qualquer momento e **histórico** dos relatórios fechados, com reenvio do PDF.
- **Comprovantes em PDF** (voucher, extrato) vão junto com o relatório, como arquivos separados; as fotos entram dentro do PDF do relatório, uma por página.

## Planilha do sistema financeiro

Só sai no painel do financeiro. É um `.xls` com as abas **Dados** e **Orientações** do modelo, com os mesmos formatos de célula (datas `dd/mm/yyyy`, valor `#,##0.00`, texto `@`) e sem fórmulas:

Os valores seguem o padrão do **extrato do sistema financeiro** (os relatórios de viagem já importados): o pastor só informa o tipo de despesa, e o resto sai preenchido.

| Coluna | Preenchida com | Exemplo |
|---|---|---|
| Data de Competência | Data da nota (as três datas são sempre iguais) | 16/10/2026 |
| Data de Vencimento | Data da nota | 16/10/2026 |
| Data de Pagamento | Data da nota | 16/10/2026 |
| Valor | Valor **negativo** (despesa) | -25,98 |
| Categoria | `VIAGENS E ESTADIAS DE DIRETORES` se o cargo do viajante tem "Diretor", senão `VIAGENS E ESTADIAS DE SUPERVISORES` (troque no painel ou com `financeiro.categoria`) | VIAGENS E ESTADIAS DE DIRETORES |
| Descrição | Tipo da despesa no texto do extrato + NFe + relatório, pastor e destino | DESPESA COM LANCHES E REFEIÇÕES NFe 92487, RELATÓRIO DE VIAGEM PR ELIAS TORRES VIAGEM A CUIABÁ |
| Cliente/Fornecedor | Favorecido, em maiúsculas | WMS SUPERMERCADOS DO BRASIL LTDA |
| CNPJ/CPF | CNPJ do emitente, só números (validado; nas NFC-e é conferido pela chave de acesso) | 93209765054047 |
| Centro de Custo | Sempre `MINISTÉRIO DE MISSÕES` (dá para trocar por relatório no painel) | MINISTÉRIO DE MISSÕES |
| Observações | A observação do lançamento, se houver | Para dinâmica com pastores |

Tipo de despesa → início da descrição: Abastecimento → DESPESA COM COMBUSTÍVEIS · Alimentação → DESPESA COM LANCHES E REFEIÇÕES · Hospedagem → DESPESA COM HOSPEDAGEM · Estacionamento → DESPESA COM ESTACIONAMENTO · Pedágio → DESPESA COM PEDÁGIOS · Transporte → DESPESA COM LOCOMOÇÃO · Passagem → DESPESA COM PASSAGENS · Material → DESPESA COM MATERIAIS · Outros → DESPESAS DIVERSAS. O "NFe" só entra quando o nº do documento é uma nota (não em voucher nem em extrato de tag).

- Os caracteres proibidos pelas orientações do modelo (`' " ! @ # % ¨ & * ( ) ª º § + _ - ? ° [ { } ] : ;`) são trocados por espaço, e os espaços sobrando são tirados.
- O "-" do extrato (`NF-e`, ` - RELATÓRIO`) vira `NFe` e vírgula, porque as orientações da planilha de importação proíbem o hífen.
- O painel mostra quais lançamentos ficaram **sem CNPJ** (ex.: voucher de estacionamento). Corrija em *Detalhes* antes de baixar; lá também aparece a descrição de cada linha como vai sair na planilha.

## Comandos no WhatsApp

| Mensagem | O que faz |
|---|---|
| 📸 foto ou 📄 PDF | Lê e lança (legenda `obs …` = observação) |
| `nova viagem` | Começa um relatório e pergunta destino, estado, motivo, quem, saída e retorno |
| `lançar 56,08 pedágio ConectCar 19/10` | Lançamento sem foto |
| `lista` | Lançamentos em ordem de data e o total |
| `corrigir 3 valor 25,90` | Também `data 16/10`, `doc 92487`, `favorecido …`, `despesa Alimentação`, `obs …` |
| `apagar 3` | Tira o lançamento nº 3 |
| `descartar foto` | Descarta a foto que não pôde ser lida (quando ela não é de uma despesa) |
| `destino Cuiabá MT`, `motivo …`, `quem …`, `saída 15/10`, `retorno 19/10` | Corrige o cabeçalho |
| `adiantado 500` | Valor adiantado (calcula troco/devolver) |
| `resultados …` | Texto de "Descrever os resultados da viagem" |
| `prévia` | Manda o PDF como está agora |
| `fechar` | Finaliza, manda o PDF e envia o relatório ao financeiro (painel) |
| `relatórios` / `reenviar 2` | Relatórios fechados / manda um de novo |
| `cancelar viagem` | Descarta o relatório em andamento (pede SIM) |
| `ajuda` | Menu |

## Como funciona

```
Celular do viajante ── /v/<código>, /api/v/… ──┐
WhatsApp ──(Green API)── /whatsapp ────────────┼──▶ Worker ──▶ Durable Object "Relatorios"
Financeiro ── /admin, /api/admin/… (senha) ────┘               ├─ Claude (visão) → lançamentos em JSON
                                                               ├─ viagens, lançamentos e fotos
                                                               └─ relatórios enviados → PDF e .xls na hora
```

| Arquivo | Papel |
|---|---|
| `worker.js` | Rotas HTTP, links assinados e Durable Object |
| `site.js` | Site: página do viajante, painel do financeiro e suas APIs (login, cookie, limites) e a fila de leitura das fotos (alarme do Durable Object) |
| `paginas.js` | HTML, CSS e JavaScript das duas páginas |
| `cripto.js` | Assinaturas HMAC e comparação em tempo constante |
| `drive.js` | Arquivo no Google Drive: conexão OAuth, pastas, envio e fila com novas tentativas |
| `relatorio.js` | Conversa, lançamentos, correções, fechamento e histórico |
| `leitor.js` | Leitura do comprovante com o Claude (instruções, esquema JSON e validação) |
| `pdf.js` | PDF no layout do relatório modelo (sem dependências) e páginas dos comprovantes |
| `planilha.js` | Planilha `.xls` de importação do sistema financeiro (BIFF8, sem dependências) |
| `whatsapp.js` | Green API: leitura de texto, foto e documento; o envio é o do emissor de NFS-e |
| `../tests/viagem.test.mjs` | Testes com WhatsApp e Claude simulados (`npm run test:viagem`) |
| `../tests/site.test.mjs` | Testes do site e do painel (`npm run test:site`) |
| `../tests/drive.test.mjs` | Testes do arquivo no Google Drive, com um Google simulado (`npm run test:drive`) |

## Configurar (uma vez)

> Guia completo, passo a passo e sem termos técnicos: [PASSO-A-PASSO.md](PASSO-A-PASSO.md).
>
> Os pastores entram no site (endereço principal) com o **CPF**, cadastrado no painel em *Pastores → Editar*. O CPF não é guardado: só um HMAC dele (com o segredo do servidor) e os 2 últimos dígitos. 10 erros por IP (300 no total) bloqueiam por 15 minutos. O link pessoal continua funcionando.
>
> O quadro atual de diretores e supervisores (`quadro.js`) é cadastrado sozinho no painel na primeira vez que o site abre; depois, as mudanças são feitas pelo painel.

**Caminho curto:** no GitHub crie só o segredo `VIAGEM_ADMIN_SENHA` (os do Cloudflare já existem) e rode a publicação (passo 4). Depois, no painel `/admin`, o cartão **Primeiros passos** pede o resto:

1. **Chave do Claude**: cole a chave (passo 1). O painel testa antes de salvar e nunca mostra a chave de volta, só os 4 últimos caracteres.
2. **Pastores**: em *Pastores (viajantes)* → *+ Cadastrar pastor*: nome, cargo, grupo (Diretores, Supervisores ou Missionários), WhatsApp e quem dá o visto. Cada um ganha um link pessoal (*Copiar link*). *Novo link* invalida o antigo; *Remover* corta o acesso.
3. **Google Drive**: cole o ID do cliente e a chave secreta (passo 6) e clique em *Conectar Google Drive*.

Os segredos do GitHub, se existirem, valem mais que o painel (e o painel não os troca). Os passos abaixo descrevem também o caminho só por segredos.

### 1. Claude (leitura dos comprovantes)

Crie uma chave de API em https://platform.claude.com (*API Keys*). Cole no painel (*Primeiros passos*) ou crie o segredo `ANTHROPIC_API_KEY`. Cada comprovante lido é uma chamada ao modelo `claude-haiku-5-5`, o mais barato do Claude (bem menos de 1 centavo por nota). Se a leitura não estiver boa o bastante, troque `MODELO` em `leitor.js` por `claude-sonnet-5-5` ou `claude-opus-5-5` (mais caros).

### 2. Green API (WhatsApp, opcional)

Sem a Green API o site funciona normalmente; pule este passo e o 5. Pode ser a mesma instância do emissor de NFS-e ou outra. No console, copie `idInstance`, `apiTokenInstance` e `apiUrl`.

> Uma instância da Green API manda os webhooks para **um** endereço só. Se usar a mesma instância do emissor de NFS-e, os dois serviços não podem rodar juntos nela: crie uma segunda instância (outro número) para o relatório de viagem.

### 3. Viajantes autorizados (`VIAGEM_VIAJANTES`)

Mais simples: cadastre no painel (*Pastores (viajantes)*). Os do painel somam-se aos do segredo. Ou use o segredo, um JSON com quem pode usar e o que sai nas assinaturas do relatório:

```json
[
  {
    "id": "elias",
    "telefones": ["65 99999-0000"],
    "nome": "Pr. Elias Torres Rosa",
    "cargo": "Diretor de Missões Sul, Sudeste e Centro Oeste",
    "quem": "Pr. Elias Torres Rosa e Esposa",
    "visto_nome": "Pr. Joel Moreira dos Santos",
    "visto_cargo": "Diretor Nacional de Missões",
    "financeiro": {
      "categoria": "VIAGENS E ESTADIAS DE DIRETORES",
      "nome_extrato": "PR ELIAS TORRES"
    }
  }
]
```

| Campo | No relatório |
|---|---|
| `telefones` | Números de WhatsApp que podem mandar comprovantes (os outros são ignorados). O link do site é gerado a partir do primeiro |
| `id` | Opcional. Identificador para quem não tem telefone na lista (o link usa ele) |
| `versao_link` | Opcional. Mude (ex.: `2`) para invalidar o link antigo de alguém e gerar outro |
| `nome`, `cargo` | Bloco de assinatura do viajante (à direita) |
| `quem` | Opcional. Sugestão para o campo QUEM (o viajante responde `1` para usar) |
| `visto_nome`, `visto_cargo` | Bloco VISTOS (quem aprova) |
| `financeiro.categoria` | Opcional. Categoria do plano de contas. Sem ela: `VIAGENS E ESTADIAS DE DIRETORES` se o `cargo` tem "Diretor" (ou `VIAGENS ESTADIAS DO DIRETOR INTERNACIONAL` para "Diretor Internacional"), senão `VIAGENS E ESTADIAS DE SUPERVISORES` |
| `financeiro.nome_extrato` | Opcional. Como o nome sai na descrição. Sem ele: título + dois primeiros nomes (`Pr. Elias Torres Rosa` → `PR ELIAS TORRES`) |
| `financeiro.centro_custo` | Opcional. Troca o `MINISTÉRIO DE MISSÕES` |
| `financeiro.categorias` | Opcional. Categoria diferente para um tipo de despesa (ex.: `{"Pedágio": "PEDÁGIOS"}`) |

### 4. Publicar (GitHub Actions + Cloudflare)

Em *Settings → Secrets and variables → Actions → New repository secret*, crie:

| Segredo | Valor |
|---|---|
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | Os mesmos do servidor de preços (README principal) |
| `ANTHROPIC_API_KEY` | Opcional (pode ir pelo painel): chave do passo 1 |
| `VIAGEM_ADMIN_SENHA` | A senha do painel do financeiro (pelo menos 12 caracteres). Só você deve saber |
| `VIAGEM_WEBHOOK_TOKEN` | Opcional. Se não existir, a primeira publicação gera um aleatório e guarda no Cloudflare. Assina os links dos viajantes, o login do painel e os links dos PDFs, e protege o webhook. Trocar ele troca todos os links |
| `GREENAPI_INSTANCE`, `GREENAPI_TOKEN`, `GREENAPI_URL` | Opcional: dados da instância da Green API |
| `VIAGEM_GOOGLE_CLIENT_ID`, `VIAGEM_GOOGLE_CLIENT_SECRET` | Opcional: cliente OAuth do Google para o arquivo no Drive (passo 6) |
| `VIAGEM_ADMIN_WHATSAPP` | Opcional: seu WhatsApp, para receber um aviso a cada relatório enviado |
| `VIAGEM_VIAJANTES` | Opcional (pode ir pelo painel): o JSON do passo 3 |

Rode *Actions → Relatório de viagem → Run workflow*. O resumo mostra o endereço (ex.: `https://relatorio-viagem.SEU-USUARIO.workers.dev`).

Depois abra `https://relatorio-viagem.SEU-USUARIO.workers.dev/admin`, entre com a senha e, em *Pastores (viajantes)*, copie o link de cada pastor e mande para ele (ele pode salvar na tela inicial do celular).

Sem o GitHub: `cd viagem && npm install && npx wrangler deploy`, depois `npx wrangler secret put NOME` para `ANTHROPIC_API_KEY`, `WEBHOOK_TOKEN`, `ADMIN_SENHA` e `VIAJANTES` (e, se usar WhatsApp, `GREENAPI_INSTANCE`, `GREENAPI_TOKEN`, `GREENAPI_URL` e `ADMIN_WHATSAPP`).

### 5. Ligar o webhook (só com WhatsApp)

No console da Green API, em *Settings* da instância:
- *Webhook URL*: `https://relatorio-viagem.SEU-USUARIO.workers.dev/whatsapp`
- *Webhook Authorization Header*: o valor de `VIAGEM_WEBHOOK_TOKEN`
- Ligue *Receive webhooks on incoming messages and files*.

Do WhatsApp autorizado, mande `oi`: a resposta é o menu.

### 6. Google Drive (opcional)

Uma vez só, no Google Cloud (com a conta Google onde os arquivos devem ficar):

1. Abra https://console.cloud.google.com, crie um projeto (ex.: *Relatório de Viagem*).
2. *APIs e serviços → Biblioteca*: ative a **Google Drive API**.
3. *APIs e serviços → Tela de consentimento OAuth* (Google Auth Platform): tipo **Externo**, nome do app, seu e-mail. Em *Público-alvo*, clique em **Publicar app** (em produção). Com o app em "Teste" o Google corta o acesso a cada 7 dias. Como o sistema só pede a permissão `drive.file`, não precisa de verificação do Google.
4. *Clientes → Criar cliente*: tipo **Aplicativo da Web**. Em *Origens JavaScript autorizadas* e *URIs de redirecionamento autorizados*, cole os endereços que o painel mostra (com botão *Copiar*); o de redirecionamento é `https://relatorio-viagem.SEU-USUARIO.workers.dev/api/admin/google/retorno`.
5. Copie o *ID do cliente* e a *Chave secreta* para o painel (*Primeiros passos*, passo 3) e salve. Ou, pelo GitHub, para os segredos `VIAGEM_GOOGLE_CLIENT_ID` e `VIAGEM_GOOGLE_CLIENT_SECRET`, e publique de novo.
6. No painel (`/admin`), cartão **Google Drive → Conectar Google Drive**, entre com a sua conta e autorize. Pronto: as próximas notas já vão para o Drive. (O Google pode mostrar "app não verificado"; é o seu próprio app: *Avançado → Acessar*.)

## Segurança e privacidade

- **A planilha só sai do painel**: as rotas do Excel exigem o login do financeiro; o link do viajante recebe 401. O viajante também não vê CNPJ nem categoria.
- Login do painel: cookie assinado `HttpOnly`, `Secure`, `SameSite=Strict`, válido por 12 h; 5 tentativas erradas bloqueiam por 15 minutos.
- O link do viajante é uma assinatura HMAC de 96 bits: só abre a viagem e o histórico daquela pessoa. Se vazar, mude `versao_link` dela.
- As páginas não carregam nada de fora (CSP `script-src 'self'`, sem referrer, sem iframe) e toda mudança exige um cabeçalho próprio do site (proteção contra CSRF).
- Só os números de `VIAGEM_VIAJANTES` são atendidos no WhatsApp; o resto é ignorado sem resposta.
- O webhook só é aceito com o `VIAGEM_WEBHOOK_TOKEN`.
- No WhatsApp, os PDFs e os comprovantes só abrem por links assinados (HMAC com o `VIAGEM_WEBHOOK_TOKEN`), que o Green API usa para mandar o arquivo.
- As fotos ficam no Durable Object da sua conta Cloudflare. Descartar a viagem apaga as fotos dela; as dos relatórios enviados ficam para o PDF e o painel.
- As fotos são enviadas à API da Anthropic só para a leitura.
- Google Drive: o acesso (refresh token) fica guardado no Durable Object, nunca no navegador; a conexão só pode ser iniciada por quem está logado no painel, e a volta do Google é conferida por uma assinatura que vale 10 minutos. *Desconectar* revoga o acesso no Google.
- A leitura pode errar: confira cada lançamento na resposta e corrija antes de enviar (no site, direto no cartão; no WhatsApp, com `corrigir`).
