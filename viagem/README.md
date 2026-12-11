# Relatório de Despesas de Viagem: site, painel do financeiro e WhatsApp

O pastor (viajante) abre **o link dele no celular**, preenche os dados da viagem e tira **foto das notas e recibos**. O Claude lê cada comprovante e faz o **lançamento no relatório**, no mesmo layout do *Relatório de Despesas de Viagem* usado hoje: DATA · Nº DOC. · FAVORECIDO · DESPESA · VALOR, com sub-total, valor adiantado, troco/devolver, custo total, resultados da viagem e vistos. Ao tocar em **Enviar relatório**, ele recebe o **PDF pronto para imprimir e assinar** (com as fotos dos comprovantes nas páginas seguintes) e o relatório chega ao financeiro.

Só **você**, no **painel do financeiro** (`/admin`, com senha), baixa a **planilha de importação do sistema financeiro** (`.xls`, no formato da *PLANILHA MODELO - SIM 2026*), uma linha por lançamento, de um relatório ou de vários juntos. O viajante não tem acesso à planilha nem ao CNPJ/categoria.

O WhatsApp continua como opção: quem preferir manda as fotos para o número do robô (veja *Comandos no WhatsApp*).

## O site

**Página do viajante** (`/v/<código>`, um link fixo por pessoa, sem senha):

1. **Dados da viagem**: destino (`Cuiabá MT` já separa cidade e estado), motivo, quem viajou, saída, retorno e valor adiantado. Salva sozinho.
2. **Notas e recibos**: botão de foto (várias de uma vez) ou PDF; a foto é reduzida no próprio celular antes de subir. Campo opcional de observação (ex.: _para dinâmica com pastores_). **A foto sobe na hora e a leitura acontece no servidor**: o lançamento aparece sozinho, mesmo que o pastor feche o site. Se a API falhar, tenta de novo em 1 e 2 minutos; se a foto não for comprovante ou estiver ilegível, ela fica na lista com o motivo e os botões *Tentar de novo*, *Lançar à mão* e *Descartar*. Não dá para enviar o relatório com foto ainda sendo lida ou sem leitura.
   - **Destino, estado, saída e retorno saem das notas** quando o pastor não os preencheu: as datas da primeira e da última nota, e a cidade que mais aparece nas notas (no empate, a que não aparece logo no começo, que costuma ser a cidade de onde ele saiu). O que ele digitar não é trocado.
3. **Lançamentos**: cada nota lida vira um cartão editável (data, nº doc., favorecido, despesa, valor, obs), com *Ver foto* e *Apagar*, avisos de data fora do período e o total. *+ Lançar sem foto* para pedágio, táxi etc.
4. **Resultados da viagem**: o texto do relatório.
5. **Ver prévia (PDF)** e **Enviar relatório**. Depois do envio, o PDF fica na lista *Relatórios enviados*.

**Painel do financeiro** (`/admin`, senha `VIAGEM_ADMIN_SENHA`):

- Lista dos relatórios enviados, os mais novos primeiro, com *Novo* / *Importado* e o aviso **N sem CNPJ**.
- **Excel** de um relatório, ou marque vários e **Baixar selecionados (Excel)**: uma planilha só. Depois ele oferece marcar como *importado*.
- **Detalhes**: categoria, centro de custo e data de vencimento/pagamento do relatório, CNPJ de cada lançamento, a descrição como sai na planilha, a foto de cada comprovante e o PDF.
- **Links dos viajantes**, com *Copiar link* para mandar a cada pastor.

## O que ele faz

- **Lê o comprovante com o Claude** (`claude-opus-5-5`, visão + saída em JSON validado): NFC-e, cupom, nota fiscal, recibo, voucher de estacionamento, extrato de tag de pedágio, em foto ou PDF. Segue as convenções do relatório modelo:
  - **Nº DOC.**: número da NFC-e sem zeros à esquerda (`000143135` → `143135`); código da reserva em vouchers; placa do carro em extratos de tag.
  - **FAVORECIDO**: razão social do emitente em letras normais (`ARCOS DOURADOS COMERCIO DE ALIMENTOS SA` → `Arcos Dourados Comercio de Alimentos`).
  - **DESPESA**: Abastecimento, Alimentação, Hospedagem, Estacionamento, Pedágio, Transporte, Passagem, Material ou Outros.
  - **VALOR**: o total pago (nunca os "tributos aproximados").
- **Uma foto com vários cupons** vira vários lançamentos. Um extrato de pedágio com várias passagens vira um lançamento com o total.
- **Avisa** quando a nota parece repetida (não lança de novo), quando a data cai fora do período da viagem e quando a foto está ilegível (sugere lançar à mão).
- **Legenda da foto**: começando com `obs`, vira observação no favorecido (`WMS Supermercados do Brasil Ltda - Para dinâmica com pastores`). Qualquer outra legenda é uma dica para a leitura (ex.: _isso foi pedágio_).
- **Pode começar direto pela foto**: se não houver relatório aberto, ele abre um, lança a nota e pergunta o cabeçalho.
- **Prévia** a qualquer momento e **histórico** dos relatórios fechados, com reenvio do PDF.
- **Comprovantes em PDF** (voucher, extrato) vão junto com o relatório, como arquivos separados; as fotos entram dentro do PDF do relatório, uma por página.

## Planilha do sistema financeiro

Só sai no painel do financeiro. É um `.xls` com as abas **Dados** e **Orientações** do modelo, com os mesmos formatos de célula (datas `dd/mm/yyyy`, valor `#,##0.00`, texto `@`) e sem fórmulas:

Os valores seguem o padrão do **extrato do sistema financeiro** (os relatórios de viagem já importados): o pastor só informa o tipo de despesa, e o resto sai preenchido.

| Coluna | Preenchida com | Exemplo |
|---|---|---|
| Data de Competência | Data da nota | 16/10/2026 |
| Data de Vencimento | Data de pagamento do relatório: o dia em que foi enviado, ou a que você puser no painel | 23/11/2026 |
| Data de Pagamento | A mesma do vencimento | 23/11/2026 |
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
| `relatorio.js` | Conversa, lançamentos, correções, fechamento e histórico |
| `leitor.js` | Leitura do comprovante com o Claude (instruções, esquema JSON e validação) |
| `pdf.js` | PDF no layout do relatório modelo (sem dependências) e páginas dos comprovantes |
| `planilha.js` | Planilha `.xls` de importação do sistema financeiro (BIFF8, sem dependências) |
| `whatsapp.js` | Green API: leitura de texto, foto e documento; o envio é o do emissor de NFS-e |
| `../tests/viagem.test.mjs` | Testes com WhatsApp e Claude simulados (`npm run test:viagem`) |
| `../tests/site.test.mjs` | Testes do site e do painel (`npm run test:site`) |

## Configurar (uma vez)

### 1. Claude (leitura dos comprovantes)

Crie uma chave de API em https://platform.claude.com (*API Keys*). Ela vira o segredo `ANTHROPIC_API_KEY`. Cada comprovante lido é uma chamada ao modelo `claude-opus-5-5`; para gastar menos, troque `MODELO` em `leitor.js` por `claude-sonnet-5-5` ou `claude-haiku-5-5`.

### 2. Green API (WhatsApp, opcional)

Sem a Green API o site funciona normalmente; pule este passo e o 5. Pode ser a mesma instância do emissor de NFS-e ou outra. No console, copie `idInstance`, `apiTokenInstance` e `apiUrl`.

> Uma instância da Green API manda os webhooks para **um** endereço só. Se usar a mesma instância do emissor de NFS-e, os dois serviços não podem rodar juntos nela: crie uma segunda instância (outro número) para o relatório de viagem.

### 3. Viajantes autorizados (`VIAGEM_VIAJANTES`)

JSON com quem pode usar e o que sai nas assinaturas do relatório:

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
| `financeiro.pagamento` | Opcional. `despesa` põe a data da nota no vencimento/pagamento; `vazio` deixa em branco. Sem ele: a data do relatório |
| `financeiro.categorias` | Opcional. Categoria diferente para um tipo de despesa (ex.: `{"Pedágio": "PEDÁGIOS"}`) |

### 4. Publicar (GitHub Actions + Cloudflare)

Em *Settings → Secrets and variables → Actions → New repository secret*, crie:

| Segredo | Valor |
|---|---|
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | Os mesmos do servidor de preços (README principal) |
| `ANTHROPIC_API_KEY` | Chave do passo 1 |
| `VIAGEM_ADMIN_SENHA` | A senha do painel do financeiro (pelo menos 12 caracteres). Só você deve saber |
| `VIAGEM_WEBHOOK_TOKEN` | Uma senha longa inventada por você (ex.: `openssl rand -hex 24`). Assina os links dos viajantes, o login do painel e os links dos PDFs, e protege o webhook. Trocar ela troca todos os links |
| `GREENAPI_INSTANCE`, `GREENAPI_TOKEN`, `GREENAPI_URL` | Opcional: dados da instância da Green API |
| `VIAGEM_ADMIN_WHATSAPP` | Opcional: seu WhatsApp, para receber um aviso a cada relatório enviado |
| `VIAGEM_VIAJANTES` | O JSON do passo 3 |

Rode *Actions → Relatório de viagem → Run workflow*. O resumo mostra o endereço (ex.: `https://relatorio-viagem.SEU-USUARIO.workers.dev`). Abrindo esse endereço, `faltam` deve aparecer vazio.

Depois abra `https://relatorio-viagem.SEU-USUARIO.workers.dev/admin`, entre com a senha e, em *Links dos viajantes*, copie o link de cada pastor e mande para ele (ele pode salvar na tela inicial do celular).

Sem o GitHub: `cd viagem && npm install && npx wrangler deploy`, depois `npx wrangler secret put NOME` para `ANTHROPIC_API_KEY`, `WEBHOOK_TOKEN`, `ADMIN_SENHA` e `VIAJANTES` (e, se usar WhatsApp, `GREENAPI_INSTANCE`, `GREENAPI_TOKEN`, `GREENAPI_URL` e `ADMIN_WHATSAPP`).

### 5. Ligar o webhook (só com WhatsApp)

No console da Green API, em *Settings* da instância:
- *Webhook URL*: `https://relatorio-viagem.SEU-USUARIO.workers.dev/whatsapp`
- *Webhook Authorization Header*: o valor de `VIAGEM_WEBHOOK_TOKEN`
- Ligue *Receive webhooks on incoming messages and files*.

Do WhatsApp autorizado, mande `oi`: a resposta é o menu.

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
- A leitura pode errar: confira cada lançamento na resposta e corrija antes de enviar (no site, direto no cartão; no WhatsApp, com `corrigir`).
