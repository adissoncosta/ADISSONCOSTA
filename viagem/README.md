# Relatório de Despesas de Viagem pelo WhatsApp

O viajante manda a **foto da nota ou do recibo** (ou o PDF) pelo WhatsApp. O Claude lê o comprovante e faz o **lançamento no relatório**, no mesmo layout do *Relatório de Despesas de Viagem* usado hoje: DATA · Nº DOC. · FAVORECIDO · DESPESA · VALOR, com sub-total, valor adiantado, troco/devolver, custo total, resultados da viagem e vistos. No fim, `fechar` devolve o **PDF pronto para imprimir e assinar**, com as fotos dos comprovantes nas páginas seguintes, e a **planilha de importação do sistema financeiro** (`.xls`, no formato da *PLANILHA MODELO - SIM 2026*) já preenchida, uma linha por lançamento.

```
Viajante: nova viagem
Robô:     🧳 Novo relatório de viagem. Qual o destino? Cidade e estado, ex.: Cuiabá MT
Viajante: Cuiabá MT
Robô:     Qual o motivo da viagem?
Viajante: Ministrar no COMAE Centro Oeste
Robô:     Quem viajou? Responda 1 para "Pr. Elias Torres Rosa" ou escreva…
Viajante: Pr. Elias Torres Rosa e Esposa
Robô:     Data de saída?                    Viajante: 15/10
Robô:     Data de retorno?                  Viajante: 19/10
Robô:     ✅ Cabeçalho pronto: Cuiabá – MT, 15/10/2026 a 19/10/2026. 📸 Agora mande as fotos das notas e recibos.

Viajante: 📷 (foto do cupom do posto)
Robô:     ✅ Lançado nº 1
          15/out · Doc 143135
          Auto Posto Avenida Guará
          Abastecimento · R$ 258,26
          Total da viagem: R$ 258,26 (1 lançamento)

Viajante: 📷 (foto com dois cupons)  legenda: obs para dinâmica com pastores
Robô:     ✅ Lançado nº 2 … ✅ Lançado nº 3 …
Viajante: 📄 voucher-aeropark.pdf
Robô:     ✅ Lançado nº 4 · 19/out · Doc 30384.261013-0037 · Aeropark Estacionamento · Estacionamento · R$ 110,95
Viajante: lançar 56,08 pedágio ConectCar 19/10
Robô:     ✅ Lançado nº 5 …  Total da viagem: R$ 636,87

Viajante: fechar
Robô:     Escreva o texto de "Descrever os resultados da viagem" (ou pular)
Viajante: Viagem para Cuiabá IDPB Fogo e Glória para participar do COMAE…
Robô:     📄 Relatorio de Despesas de Viagem - Cuiaba - 15-10-2026.pdf
          📊 Importacao financeiro - Cuiaba - 15-10-2026.xls
          ✅ Relatório fechado. Imprima, assine e entregue com os comprovantes originais.
```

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

Vai junto com o PDF no `fechar`, na `prévia` e no `reenviar`, ou sozinha com `planilha`. É um `.xls` com as abas **Dados** e **Orientações** do modelo, com os mesmos formatos de célula (datas `dd/mm/yyyy`, valor `#,##0.00`, texto `@`) e sem fórmulas:

| Coluna | Preenchida com | Exemplo |
|---|---|---|
| Data de Competência | Data da despesa | 16/10/2026 |
| Data de Vencimento | Data da despesa | 16/10/2026 |
| Data de Pagamento | Data da despesa (configurável, veja `financeiro.pagamento`) | 16/10/2026 |
| Valor | Valor **negativo** (despesa), como no modelo | -25,98 |
| Categoria | A despesa, ou a categoria do plano de contas configurada em `financeiro.categorias` | Alimentação |
| Descrição | Despesa + viagem + nº do documento | Alimentação viagem Cuiabá MT, Ref NF 92487 |
| Cliente/Fornecedor | Favorecido | WMS Supermercados do Brasil Ltda |
| CNPJ/CPF | CNPJ do emitente, só números (validado; nas NFC-e é conferido pela chave de acesso) | 93209765054047 |
| Centro de Custo | `centro de custo …` da viagem ou `financeiro.centro_custo` | Missões |
| Observações | Relatório, período, quem viajou e a observação do lançamento | Relatório de viagem Cuiabá MT 15/10 a 19/10/2026, Pr. Elias Torres Rosa e Esposa, Para dinâmica com pastores |

- Os caracteres proibidos pelas orientações do modelo (`' " ! @ # % ¨ & * ( ) ª º § + _ - ? ° [ { } ] : ;`) são trocados por espaço, e os espaços sobrando são tirados.
- A legenda da planilha avisa quais lançamentos ficaram **sem CNPJ** (ex.: voucher de estacionamento) e se falta o **centro de custo**. Corrija com `corrigir 5 cnpj 00.000.000/0000-00` e `centro de custo Missões`.
- Se o sistema recusar uma categoria, configure `financeiro.categorias` com os nomes exatos do plano de contas.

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
| `corrigir 5 cnpj 12.345.678/0001-95` | CNPJ do fornecedor na planilha (`corrigir 5 cnpj não` apaga) |
| `centro de custo Missões` | Centro de custo da planilha desta viagem |
| `prévia` | Manda o PDF e a planilha como estão agora |
| `planilha` | Só a planilha de importação do financeiro (.xls) |
| `fechar` | Finaliza e manda o relatório em PDF e a planilha |
| `relatórios` / `reenviar 2` | Relatórios fechados / manda um de novo |
| `cancelar viagem` | Descarta o relatório em andamento (pede SIM) |
| `ajuda` | Menu |

## Como funciona

```
WhatsApp ──(Green API, webhook)──▶ Worker /whatsapp ──▶ Durable Object "Relatorios"
                                                        ├─ baixa a foto/PDF do comprovante
                                                        ├─ Claude (visão) → lançamentos em JSON
                                                        └─ guarda viagem, lançamentos e fotos
"fechar" ──▶ Green API sendFileByUrl ──▶ GET /r/{id}.pdf?t=assinatura ──▶ PDF montado na hora
```

| Arquivo | Papel |
|---|---|
| `worker.js` | Rotas HTTP, links assinados e Durable Object |
| `relatorio.js` | Conversa, lançamentos, correções, fechamento e histórico |
| `leitor.js` | Leitura do comprovante com o Claude (instruções, esquema JSON e validação) |
| `pdf.js` | PDF no layout do relatório modelo (sem dependências) e páginas dos comprovantes |
| `planilha.js` | Planilha `.xls` de importação do sistema financeiro (BIFF8, sem dependências) |
| `whatsapp.js` | Green API: leitura de texto, foto e documento; o envio é o do emissor de NFS-e |
| `../tests/viagem.test.mjs` | Testes com WhatsApp e Claude simulados (`npm run test:viagem`) |

## Configurar (uma vez)

### 1. Claude (leitura dos comprovantes)

Crie uma chave de API em https://platform.claude.com (*API Keys*). Ela vira o segredo `ANTHROPIC_API_KEY`. Cada comprovante lido é uma chamada ao modelo `claude-opus-5-5`; para gastar menos, troque `MODELO` em `leitor.js` por `claude-sonnet-5-5` ou `claude-haiku-5-5`.

### 2. Green API (WhatsApp)

Pode ser a mesma instância do emissor de NFS-e ou outra. No console, copie `idInstance`, `apiTokenInstance` e `apiUrl`.

> Uma instância da Green API manda os webhooks para **um** endereço só. Se usar a mesma instância do emissor de NFS-e, os dois serviços não podem rodar juntos nela: crie uma segunda instância (outro número) para o relatório de viagem.

### 3. Viajantes autorizados (`VIAGEM_VIAJANTES`)

JSON com quem pode usar e o que sai nas assinaturas do relatório:

```json
[
  {
    "telefones": ["65 99999-0000"],
    "nome": "Pr. Elias Torres Rosa",
    "cargo": "Diretor de Missões Sul, Sudeste e Centro Oeste",
    "quem": "Pr. Elias Torres Rosa e Esposa",
    "visto_nome": "Pr. Joel Moreira dos Santos",
    "visto_cargo": "Diretor Nacional de Missões",
    "financeiro": {
      "centro_custo": "Missões",
      "pagamento": "despesa",
      "categorias": { "Alimentação": "Alimentação", "Pedágio": "Pedágio", "Estacionamento": "Estacionamento" }
    }
  }
]
```

| Campo | No relatório |
|---|---|
| `telefones` | Números de WhatsApp que podem mandar comprovantes (os outros são ignorados) |
| `nome`, `cargo` | Bloco de assinatura do viajante (à direita) |
| `quem` | Opcional. Sugestão para o campo QUEM (o viajante responde `1` para usar) |
| `visto_nome`, `visto_cargo` | Bloco VISTOS (quem aprova) |
| `financeiro.centro_custo` | Opcional. Centro de custo padrão da planilha (a viagem pode trocar com `centro de custo …`) |
| `financeiro.pagamento` | Opcional. Data de Pagamento: `despesa` (padrão, a data da nota), `fechamento` (o dia do `fechar`) ou `vazio` |
| `financeiro.categorias` | Opcional. Troca a despesa pela categoria do plano de contas (ex.: `{"Pedágio": "Pedágios e Estacionamentos"}`) |

### 4. Publicar (GitHub Actions + Cloudflare)

Em *Settings → Secrets and variables → Actions → New repository secret*, crie:

| Segredo | Valor |
|---|---|
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | Os mesmos do servidor de preços (README principal) |
| `ANTHROPIC_API_KEY` | Chave do passo 1 |
| `GREENAPI_INSTANCE`, `GREENAPI_TOKEN`, `GREENAPI_URL` | Dados da instância da Green API |
| `VIAGEM_WEBHOOK_TOKEN` | Uma senha longa inventada por você (ex.: `openssl rand -hex 24`). Protege o webhook e assina os links dos PDFs |
| `VIAGEM_VIAJANTES` | O JSON do passo 3 |

Rode *Actions → Relatório de viagem → Run workflow*. O resumo mostra o endereço (ex.: `https://relatorio-viagem.SEU-USUARIO.workers.dev`). Abrindo esse endereço, `faltam` deve aparecer vazio.

Sem o GitHub: `cd viagem && npm install && npx wrangler deploy`, depois `npx wrangler secret put NOME` para `ANTHROPIC_API_KEY`, `GREENAPI_INSTANCE`, `GREENAPI_TOKEN`, `GREENAPI_URL`, `WEBHOOK_TOKEN` e `VIAJANTES`.

### 5. Ligar o webhook

No console da Green API, em *Settings* da instância:
- *Webhook URL*: `https://relatorio-viagem.SEU-USUARIO.workers.dev/whatsapp`
- *Webhook Authorization Header*: o valor de `VIAGEM_WEBHOOK_TOKEN`
- Ligue *Receive webhooks on incoming messages and files*.

Do WhatsApp autorizado, mande `oi`: a resposta é o menu.

## Segurança e privacidade

- Só os números de `VIAGEM_VIAJANTES` são atendidos; o resto é ignorado sem resposta.
- O webhook só é aceito com o `VIAGEM_WEBHOOK_TOKEN`.
- Os PDFs, as planilhas e os comprovantes só abrem por links assinados (HMAC com o `VIAGEM_WEBHOOK_TOKEN`), que o Green API usa para mandar o arquivo no WhatsApp.
- As fotos ficam no Durable Object da sua conta Cloudflare. `cancelar viagem` apaga as fotos do relatório descartado; as dos relatórios fechados ficam para o `reenviar`.
- As fotos são enviadas à API da Anthropic só para a leitura.
- A leitura pode errar: confira cada lançamento na resposta e use `corrigir` antes de `fechar`.
