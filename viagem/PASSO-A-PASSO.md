# Passo a passo: colocar o site do Relatório de Viagem no ar

Tempo total: cerca de 30 minutos. Você só precisa de um computador com navegador.

O que já está pronto: o site, o painel do financeiro, a leitura das notas, a planilha de importação e o quadro de diretores e supervisores. A conta do Cloudflare (onde o site fica hospedado) também já está ligada ao GitHub.

O que falta é só com você: criar uma senha, publicar e colar duas chaves no painel.

---

## Parte 1 — Criar a senha do painel (GitHub, 3 minutos)

A senha protege o painel onde só você baixa o Excel.

1. Entre em **github.com** com a sua conta e abra o repositório **ADISSONCOSTA**.
2. Clique em **Settings** (Configurações), no menu de cima do repositório.
3. No menu da esquerda: **Secrets and variables → Actions**.
4. Clique no botão verde **New repository secret**.
5. Preencha:
   - **Name**: `VIAGEM_ADMIN_SENHA`
   - **Secret**: uma senha forte, com **pelo menos 12 caracteres** (ex.: três palavras e um número). Anote num lugar seguro: é ela que abre o painel.
6. Clique em **Add secret**.

## Parte 2 — Publicar o site (GitHub, 5 minutos)

1. No repositório, clique em **Actions** (menu de cima).
2. Na lista da esquerda, clique em **Relatório de viagem**.
3. À direita, clique em **Run workflow**. Em *Use workflow from*, escolha o branch **claude/sharp-bohr-wqgykn** e clique no botão verde **Run workflow**.
4. Espere a bolinha ficar **verde** (2 a 4 minutos). Clique na execução e role até o **resumo**: ali aparece o endereço do site, parecido com
   `https://relatorio-viagem.SEU-USUARIO.workers.dev`
5. Guarde dois endereços:
   - **Painel do financeiro (só você):** o endereço acima + `/admin`
   - Os links dos pastores você pega dentro do painel (Parte 4).

> Se a bolinha ficar vermelha ou aparecer o aviso "Faltam os segredos", confira o nome do segredo da Parte 1 (tem que ser exatamente `VIAGEM_ADMIN_SENHA`) e rode de novo.

## Parte 3 — Ligar a leitura das notas (chave do Claude, 5 minutos)

O Claude é quem lê a foto da nota e faz o lançamento. Cada nota lida custa alguns centavos de dólar, cobrados no cartão cadastrado na conta.

1. Entre em **platform.claude.com** e crie uma conta (ou entre na sua).
2. Em **Billing**, cadastre um cartão e coloque crédito (US$ 5 já dá para centenas de notas).
3. Vá em **API Keys → Create Key**, dê um nome (ex.: *Relatório de viagem*) e clique em criar.
4. **Copie a chave** (começa com `sk-ant-`). Ela só aparece uma vez.
5. Abra o **painel** (`.../admin`), entre com a senha da Parte 1.
6. No cartão **Primeiros passos**, passo **1. Chave do Claude**, cole a chave e clique em **Salvar chave**.
   O painel testa a chave antes de guardar. Depois disso ela nunca mais aparece inteira (só os 4 últimos caracteres).

## Parte 4 — Cadastrar o CPF de cada pastor (10 minutos)

O quadro atual já vem cadastrado no cartão **Pastores (viajantes)**, separado por diretoria:

| Diretoria | Diretor | Supervisores |
|---|---|---|
| Internacional | Pr. João Nunes | Internacional — Pr. Janderson Souza |
| Sul, Sudeste e Centro-Oeste | Pr. Elias Torres Rosa | Oeste — Pr. José Roberto Dirane · Sudeste — Pr. João Carlos · Sul — Pr. Michael Lopes |
| Norte e Nordeste | Pr. Helionildo Moura | Nordeste 01 — Pr. Silvano · Nordeste 02 — Pr. Hudson Fernandes · Nordeste 03 — Pr. Francisco José |

Já vem preenchido:
- **Categoria da planilha:** diretores → *Viagens e estadias de diretores* (Pr. João Nunes → *Viagens estadias do diretor internacional*); supervisores → *Viagens e estadias de supervisores*.
- **Vistos (quem aprova):** o supervisor é aprovado pelo diretor da sua diretoria; o diretor, pelo Pr. Joel Moreira dos Santos (Diretor Nacional de Missões).

**O pastor entra no site com o CPF dele** (é a senha). Por isso, cada um precisa ter o CPF cadastrado; enquanto não tiver, o painel mostra o aviso vermelho "Sem CPF".

**Jeito rápido (todos de uma vez):** no fim do cartão, abra **Importar CPFs (colar lista)**, cole uma linha por pastor no formato `Nome completo; CPF` e clique em **Importar**. Com a opção *Atualizar também o nome completo* marcada, o nome da assinatura e o dos vistos passam a ser o nome completo. Quem não estiver no quadro aparece listado e não é cadastrado.

**Um por um:**
1. Clique em **Editar**.
2. Preencha o **CPF** (os números estão no cadastro da Secretaria de Missões). Confira também o nome completo (como deve sair na assinatura), o cargo e os vistos. Se quiser, coloque o WhatsApp.
3. Clique em **Salvar**. O painel passa a mostrar "Entra com o CPF (final 25)".

O sistema não guarda o número do CPF: guarda só uma assinatura dele, que serve para conferir na hora da entrada, e os 2 últimos dígitos para você saber qual está cadastrado. Para trocar, edite e digite o novo CPF.

Depois mande a todos, pelo WhatsApp, uma mensagem como:

> Paz do Senhor! Os relatórios de viagem agora são feitos pelo site **(endereço do site, Parte 2)**. Entre com o seu CPF, mande as fotos das notas e envie. Salve o endereço na tela inicial do celular.

Outras ações:
- **Copiar link**: o link pessoal do pastor, que abre o relatório dele sem digitar o CPF (útil para quem tem dificuldade).
- **Novo link**: se um link vazar, gera outro e o antigo para de funcionar.
- **Remover**: corta o acesso, pelo CPF e pelo link (os relatórios já enviados continuam no painel).
- **+ Cadastrar pastor**: para alguém novo (missionário, supervisor que entrou etc.).

> **Cuidado:** como o CPF aparece em notas fiscais e cadastros, quem souber o CPF de um pastor consegue entrar no relatório dele. Os relatórios passam sempre pela sua conferência no painel antes de ir para o sistema financeiro. Depois de 10 CPFs errados, o site bloqueia aquele aparelho por 15 minutos.

## Parte 4b — Aprovação dos relatórios (Pr. Joel e Pr. Sergio)

Quem tem a opção **Aprova relatórios** marcada vê, no site, os relatórios enviados por **todos** os pastores e dá a aprovação.

O **Pr. Joel Moreira dos Santos** e o **Pr. Sergio Costa da Silva** já vêm cadastrados como aprovadores. A **Pra. Osmarina Martins de Sena** vem cadastrada como supervisora (Amazonas). Falta só colocar o CPF deles (Parte 4, **Importar CPFs**). Para incluir outro aprovador:

1. No painel, cartão **Pastores**, clique em **+ Cadastrar pastor** (ou em **Editar**, se ele já estiver cadastrado).
2. Preencha: nome **Pr. Joel Moreira dos Santos**, cargo (ex.: *Diretor Nacional de Missões*, como deve sair nos vistos), grupo **Diretores** e o **CPF** dele.
3. Marque **Aprova relatórios** e clique em **Cadastrar**. Aparece o selo **Aprovador** ao lado do nome.

O Pr. Joel entra no mesmo endereço do site, com o CPF dele. No alto da página aparece **Relatórios para aprovar**:
- **Abrir PDF**: o relatório completo, com as fotos das notas.
- **Aprovar**: o relatório fica *Aprovado*, e o PDF passa a sair com o bloco **VISTOS** preenchido com o nome dele, o cargo e a data da aprovação. Se o Google Drive estiver ligado, uma cópia "… - aprovado.pdf" vai para a pasta.
- **Não aprovar**: precisa escrever o motivo. O pastor vê o motivo na lista "Relatórios enviados" e você vê no painel.
- Ele pode mudar a decisão depois (ex.: aprovar depois que o pastor corrigir).

No painel, cada relatório mostra o selo **Aguardando aprovação**, **Aprovado** ou **Não aprovado** (com o motivo em *Detalhes*). A aprovação não bloqueia o Excel: confira o selo antes de importar.

## Parte 5 — Arquivar no Google Drive (opcional, 15 minutos)

Com isso, cada nota recebida e cada relatório enviado vão sozinhos para o seu Drive, em
`Relatórios de Viagem / Diretores ou Supervisores / nome do pastor / viagem`.

Faça com a **conta Google onde os arquivos devem ficar**.

1. Abra **console.cloud.google.com**. No topo, clique no seletor de projetos → **Novo projeto**. Nome: *Relatório de Viagem*. Clique em **Criar** e depois selecione esse projeto.
2. Menu ☰ → **APIs e serviços → Biblioteca**. Procure **Google Drive API** e clique em **Ativar**.
3. Menu ☰ → **APIs e serviços → Tela de consentimento OAuth** (pode aparecer como *Google Auth Platform*). Clique em **Começar**:
   - Nome do app: *Relatório de Viagem*; e-mail de suporte: o seu.
   - Público: **Externo**.
   - Dados de contato: o seu e-mail. Aceite os termos e clique em **Criar**.
4. Ainda ali, em **Público-alvo**, clique em **Publicar app** e confirme.
   *Importante:* se ficar em "Teste", o Google corta o acesso a cada 7 dias. Não precisa de verificação do Google, porque o sistema só mexe nos arquivos que ele mesmo cria.
5. Em **Clientes → Criar cliente**:
   - Tipo de aplicativo: **Aplicativo da Web**. Nome: *Relatório de Viagem*.
   - **Origens JavaScript autorizadas → Adicionar URI**: cole o endereço que o painel mostra em *Primeiros passos → 3* (botão **Copiar**).
   - **URIs de redirecionamento autorizados → Adicionar URI**: cole o segundo endereço do painel (termina em `/api/admin/google/retorno`).
   - Clique em **Criar**.
6. Vai aparecer o **ID do cliente** e a **Chave secreta do cliente**. Cole os dois no painel, em *Primeiros passos → 3*, e clique em **Salvar cliente do Google**.
7. No cartão **Google Drive** do painel, clique em **Conectar Google Drive**, escolha a sua conta e autorize.
   Se o Google avisar "O Google não verificou este app", é o seu próprio app: clique em **Avançado → Acessar Relatório de Viagem (não seguro)** e depois em **Continuar**.
8. Pronto: o cartão mostra **Conectado** e o botão **Abrir pasta**.

## Parte 6 — Testar (5 minutos)

1. Abra o endereço do site no celular e entre com o CPF de um pastor cadastrado (pode ser o seu, cadastrado como teste).
2. Preencha o motivo da viagem e mande 2 ou 3 fotos de notas.
3. Em alguns segundos os lançamentos aparecem sozinhos; destino e datas são preenchidos pelas notas. Se alguma nota não puder ser lida, o site pede para preencher à mão.
4. Clique em **Enviar relatório**.
5. No painel, o relatório aparece em **Relatórios enviados**: baixe o **Excel** (para importar no sistema financeiro) e o **PDF**.
6. Entre com o CPF do Pr. Joel ou do Pr. Sergio: o relatório aparece em **Relatórios para aprovar**. Abra o PDF e clique em **Aprovar**; no painel ele passa a mostrar **Aprovado**.
7. Se ligou o Drive, confira a pasta no Google Drive.

Depois do teste, no painel, abra o relatório em **Detalhes** e clique em **Excluir relatório**: ele some do painel, da página do pastor e da lista de aprovação. Se o Drive estiver ligado, apague também a cópia que foi para lá; se importou no sistema financeiro, apague lá também.

---

## Dúvidas comuns

- **Esqueci a senha do painel:** crie de novo o segredo `VIAGEM_ADMIN_SENHA` no GitHub (Parte 1, botão de editar) e rode a publicação (Parte 2).
- **Um pastor não consegue entrar:** confira no painel se o CPF dele está cadastrado ("Entra com o CPF, final …") e se os 2 últimos dígitos batem. Se errou muitas vezes, espere 15 minutos. Ou mande o link pessoal dele (*Copiar link*).
- **Mudou o quadro (novo supervisor ou diretor):** no painel, *+ Cadastrar pastor* para quem entrou e *Remover* para quem saiu. Para trocar só o nome ou o cargo, *Editar*.
- **Uma nota saiu com dado errado:** o pastor corrige no próprio site antes de enviar; depois de enviado, você ajusta CNPJ, categoria e centro de custo em *Detalhes*, no painel.
- **Custo:** o Cloudflare e o Google Drive são gratuitos nesse volume; só a leitura das notas pelo Claude é paga, por nota lida (com o Claude Haiku 5.5, bem menos de 1 centavo por nota).
