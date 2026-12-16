// Páginas do site (servidas pelo Worker). Sem bibliotecas; o JS fica em arquivos próprios por causa da
// Content-Security-Policy (script-src 'self'). Todo texto vindo do servidor entra na página por textContent.

export const CSS = `
:root{--fundo:#f4f5f7;--cartao:#fff;--texto:#1d2330;--suave:#5f6877;--linha:#dfe2e8;--azul:#1f4e8c;--azul2:#e8f0fb;--verde:#1d7a46;--verde2:#e5f5ec;--vermelho:#b3261e;--amarelo:#8a5a00;--amarelo2:#fff4dc;--raio:12px}
*{box-sizing:border-box}
body{margin:0;font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--fundo);color:var(--texto)}
header{background:var(--azul);color:#fff;padding:14px 16px}
header h1{margin:0;font-size:18px;font-weight:650}
header p{margin:2px 0 0;opacity:.85;font-size:14px}
main{max-width:860px;margin:0 auto;padding:14px 12px 120px}
.cartao{background:var(--cartao);border:1px solid var(--linha);border-radius:var(--raio);padding:16px;margin:0 0 14px}
.cartao h2{margin:0 0 12px;font-size:16px}
label{display:block;font-size:13px;color:var(--suave);margin:0 0 4px}
input,select,textarea{width:100%;font:inherit;padding:10px 11px;border:1px solid var(--linha);border-radius:8px;background:#fff;color:inherit}
input:focus,select:focus,textarea:focus{outline:2px solid var(--azul);outline-offset:0;border-color:var(--azul)}
textarea{min-height:120px;resize:vertical}
.grade{display:grid;gap:12px;grid-template-columns:repeat(2,minmax(0,1fr))}
.grade .inteira{grid-column:1/-1}
@media(min-width:640px){.grade.tres{grid-template-columns:2fr 1fr 1fr}}
button,.botao{display:inline-flex;align-items:center;justify-content:center;gap:6px;font:inherit;font-weight:600;border:0;border-radius:10px;padding:11px 16px;min-height:44px;cursor:pointer;text-decoration:none;background:var(--azul2);color:var(--azul)}
button.principal,.botao.principal{background:var(--azul);color:#fff}
button.verde{background:var(--verde);color:#fff}
button.perigo{background:transparent;color:var(--vermelho);padding:8px 10px;min-height:36px}
button:disabled{opacity:.55;cursor:default}
.foto{width:100%;padding:18px;font-size:17px}
.dica{color:var(--suave);font-size:13px;margin:6px 0 0}
.fila div{font-size:14px;padding:6px 0;color:var(--suave)}
.item.lendo{color:var(--suave);font-size:14px}
.item{border:1px solid var(--linha);border-radius:10px;padding:12px;margin:0 0 10px}
.item.alerta{border-color:#e7b54a;background:var(--amarelo2)}
.item .topo{display:flex;justify-content:space-between;align-items:center;margin:0 0 8px;font-weight:650}
.item .grade{grid-template-columns:repeat(2,minmax(0,1fr))}
@media(min-width:640px){.item .grade{grid-template-columns:120px 1fr 140px 120px}}
.total{display:flex;justify-content:space-between;font-size:18px;font-weight:700;padding:6px 2px}
.aviso{background:var(--amarelo2);color:var(--amarelo);border-radius:8px;padding:10px 12px;font-size:14px;margin:8px 0}
.ok{background:var(--verde2);color:var(--verde);border-radius:8px;padding:12px;margin:8px 0}
.erro{background:#fde8e6;color:var(--vermelho);border-radius:8px;padding:10px 12px;margin:8px 0;font-size:14px}
.barra{position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:1px solid var(--linha);padding:10px 12px;display:flex;gap:10px;justify-content:center}
.barra>*{flex:1;max-width:300px}
.salvo{font-size:12px;color:var(--verde);min-height:16px}
details summary{cursor:pointer;font-weight:600;color:var(--azul)}
table{width:100%;border-collapse:collapse;font-size:14px}
th,td{text-align:left;padding:8px 6px;border-bottom:1px solid var(--linha);vertical-align:middle}
th{color:var(--suave);font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:.02em}
td.num,th.num{text-align:right;white-space:nowrap}
.selo{display:inline-block;border-radius:99px;padding:2px 9px;font-size:12px;font-weight:650}
.selo.novo{background:var(--azul2);color:var(--azul)}
.selo.importado{background:var(--verde2);color:var(--verde)}
.selo.falta{background:var(--amarelo2);color:var(--amarelo)}
.selo.aprovado{background:var(--verde2);color:var(--verde)}
.selo.reprovado{background:#fde8e8;color:#b42318}
.selo.aguarda{background:#eef0f3;color:var(--suave)}
.acoes{display:flex;gap:6px;flex-wrap:wrap}
.acoes .botao,.acoes button{min-height:36px;padding:7px 11px;font-size:14px}
.rolagem{overflow-x:auto}
.linha-flex{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.escondido{display:none!important}
.link{font-family:ui-monospace,monospace;font-size:13px;word-break:break-all}
`;

const cabecalhoHtml = (titulo, js) => `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">
<title>${titulo}</title><link rel="stylesheet" href="/estilo.css"><script src="/${js}" defer></script></head>`;

export const PAGINA_VIAJANTE = cabecalhoHtml("Relatório de Despesas de Viagem", "viajante.js") + `
<body>
<header><h1>Relatório de Despesas de Viagem</h1><p id="ola">Carregando…</p></header>
<main>
  <div id="falha" class="erro escondido"></div>
  <div id="enviado" class="cartao escondido"></div>

  <section class="cartao escondido" id="cartaoAprovar">
    <div class="linha-flex" style="justify-content:space-between"><h2 style="margin:0">Relatórios para aprovar</h2>
      <label class="linha-flex" style="margin:0;color:inherit;font-size:14px"><input type="checkbox" id="verDecididos" style="width:auto"> mostrar já decididos</label></div>
    <p class="dica">Relatórios enviados por todos os pastores. Abra o PDF, confira e aprove. Para não aprovar, escreva o motivo.</p>
    <div id="aprovar"></div>
  </section>

  <div id="app" class="escondido">
  <section class="cartao">
    <h2>1. Dados da viagem</h2>
    <div class="grade tres">
      <div><label for="destino">Destino (cidade)</label><input id="destino" autocomplete="off" placeholder="Cuiabá"></div>
      <div><label for="estado">Estado</label><select id="estado"><option value="">—</option></select></div>
      <div><label for="adiantado">Valor adiantado (R$)</label><input id="adiantado" inputmode="decimal" placeholder="0,00"></div>
      <div class="inteira"><label for="motivo">Motivo</label><input id="motivo" placeholder="Ministrar no COMAE Centro Oeste"></div>
      <div class="inteira"><label for="quem">Quem viajou</label><input id="quem"></div>
      <div><label for="saida">Saída</label><input id="saida" type="date"></div>
      <div><label for="retorno">Retorno</label><input id="retorno" type="date"></div>
    </div>
    <div class="dica escondido" id="autoCab"></div>
    <div class="salvo" id="salvoCab"></div>
  </section>

  <section class="cartao">
    <h2>2. Notas e recibos</h2>
    <input id="arquivo" type="file" accept="image/*,application/pdf" multiple class="escondido">
    <button id="fotografar" class="principal foto" type="button">📷 Fotografar ou escolher nota / recibo</button>
    <div style="margin-top:10px"><label for="obs">Observação para as próximas fotos (opcional)</label><input id="obs" placeholder="ex.: para dinâmica com pastores"></div>
    <p class="dica">Tire a foto e pronto: cada nota é lida e lançada sozinha, mesmo que você feche o site. Pode mandar várias fotos de uma vez, ou o PDF do comprovante. O destino e as datas da viagem também são preenchidos pelas notas.</p>
    <div id="fila" class="fila"></div>
  </section>

  <section class="cartao">
    <h2>3. Lançamentos</h2>
    <div id="avisos"></div>
    <div id="lendo"></div>
    <div id="itens"></div>
    <div class="total"><span>Total</span><span id="total">R$ 0,00</span></div>
    <details id="manual" style="margin-top:8px"><summary>+ Lançar sem foto</summary>
      <div class="grade" style="margin-top:10px">
        <div><label for="mData">Data</label><input id="mData" type="date"></div>
        <div><label for="mValor">Valor (R$)</label><input id="mValor" inputmode="decimal" placeholder="56,08"></div>
        <div><label for="mDespesa">Despesa</label><select id="mDespesa"></select></div>
        <div><label for="mDoc">Nº doc.</label><input id="mDoc"></div>
        <div class="inteira"><label for="mFav">Favorecido</label><input id="mFav" placeholder="ConectCar - Tag de Pedágio"></div>
        <div class="inteira"><button id="mLancar" type="button">Lançar</button></div>
      </div>
    </details>
  </section>

  <section class="cartao">
    <h2>4. Resultados da viagem</h2>
    <label for="descricao">O que foi feito em cada dia, forma de pagamento e como fazer o reembolso</label>
    <textarea id="descricao"></textarea>
    <div class="salvo" id="salvoDesc"></div>
  </section>

  <section class="cartao" id="cartaoEnviados">
    <h2>Relatórios enviados</h2>
    <div id="enviados"><p class="dica">Nenhum ainda.</p></div>
  </section>
  </div>
</main>
<div class="barra escondido" id="barra">
  <a class="botao" id="previa" href="#" target="_blank" rel="noopener noreferrer">Ver prévia (PDF)</a>
  <button class="verde" id="enviar" type="button">Enviar relatório</button>
</div>
</body></html>`;

export const PAGINA_ENTRAR = cabecalhoHtml("Relatório de Despesas de Viagem – Entrar", "entrar.js") + `
<body>
<header><h1>Relatório de Despesas de Viagem</h1><p>Ministério de Missões</p></header>
<main>
  <section class="cartao" style="max-width:420px;margin:24px auto">
    <h2>Entrar</h2>
    <p class="dica" style="margin-top:0">Digite o seu CPF para abrir o seu relatório.</p>
    <form id="formCpf">
      <label for="cpf">CPF</label><input id="cpf" inputmode="numeric" autocomplete="username" placeholder="000.000.000-00" maxlength="14" required>
      <div style="margin-top:12px"><button class="principal" type="submit" style="width:100%">Entrar</button></div>
    </form>
    <div id="falha" class="erro escondido" style="margin-top:12px"></div>
    <p class="dica">Não consegue entrar? Fale com o financeiro do Ministério de Missões.</p>
  </section>
</main>
</body></html>`;

export const PAGINA_ADMIN = cabecalhoHtml("Painel do financeiro – Relatórios de viagem", "admin.js") + `
<body>
<header><div class="linha-flex" style="justify-content:space-between;max-width:1100px;margin:0 auto"><div><h1>Relatórios de viagem</h1><p>Painel do financeiro</p></div><button id="sair" class="escondido" type="button">Sair</button></div></header>
<main style="max-width:1100px">
  <div id="falha" class="erro escondido"></div>
  <section class="cartao escondido" id="login" style="max-width:380px;margin:30px auto">
    <h2>Entrar</h2>
    <form id="formLogin"><label for="senha">Senha</label><input id="senha" type="password" autocomplete="current-password" required>
    <div style="margin-top:12px"><button class="principal" type="submit" style="width:100%">Entrar</button></div></form>
  </section>

  <div id="painel" class="escondido">
    <section class="cartao" id="config"></section>

    <section class="cartao">
      <div class="linha-flex" style="justify-content:space-between;margin-bottom:10px">
        <h2 style="margin:0">Relatórios enviados</h2>
        <div class="linha-flex">
          <label class="linha-flex" style="margin:0;color:inherit;font-size:14px"><input type="checkbox" id="verImportados" style="width:auto"> mostrar importados</label>
          <button class="principal" id="baixarSel" type="button" disabled>Baixar selecionados (Excel)</button>
        </div>
      </div>
      <div class="rolagem"><table>
        <thead><tr><th><input type="checkbox" id="todos" style="width:auto" aria-label="Selecionar todos"></th><th>Enviado</th><th>Viajante</th><th>Destino</th><th>Período</th><th class="num">Lanç.</th><th class="num">Total</th><th>Situação</th><th></th></tr></thead>
        <tbody id="lista"></tbody>
      </table></div>
      <p class="dica" id="vazio">Nenhum relatório enviado ainda.</p>
    </section>

    <section class="cartao escondido" id="detalhe"></section>

    <section class="cartao">
      <h2>Google Drive</h2>
      <div id="drive"></div>
    </section>

    <section class="cartao" id="cartaoViajantes">
      <h2>Pastores (viajantes)</h2>
      <p class="dica" style="margin-top:0">Cada pastor tem um link pessoal para enviar os relatórios: toque em <strong>Copiar link</strong> e mande para ele pelo WhatsApp. Se um link vazar, use <strong>Novo link</strong> (o antigo para de funcionar).</p>
      <div id="viajantes"></div>
      <details id="novoViajante" style="margin-top:12px"><summary>+ Cadastrar pastor</summary><div id="formViajante" style="margin-top:10px"></div></details>
      <details id="importarCpfs" style="margin-top:12px"><summary>Importar CPFs (colar lista)</summary>
        <div style="margin-top:10px">
          <p class="dica" style="margin-top:0">Cole uma linha por pastor, com o nome completo e o CPF (ex.: <code>João Nunes Santana; 000.000.000-00</code>). Cada linha é ligada ao pastor cujo nome cadastrado está contido nela. O CPF não fica guardado, só a conferência dele.</p>
          <textarea id="textoCpfs" rows="8" autocomplete="off" spellcheck="false"></textarea>
          <label class="linha-flex" style="margin:8px 0;color:inherit"><input type="checkbox" id="nomesCpfs" checked style="width:auto"> Atualizar também o nome completo (assinatura e vistos)</label>
          <button class="principal" type="button" id="botaoImportar">Importar</button>
          <div id="resultadoImportar"></div>
        </div>
      </details>
    </section>
  </div>
</main>
</body></html>`;

// ---------- JS comum ----------

const COMUM = `
"use strict";
const $ = id => document.getElementById(id);
function el(tag, attrs, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else if (k in e && k !== "list") e[k] = v;
    else e.setAttribute(k, v);
  }
  for (const f of filhos.flat()) if (f != null && f !== false) e.append(f instanceof Node ? f : document.createTextNode(String(f)));
  return e;
}
const reais = v => Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dataBr = iso => /^\\d{4}-\\d{2}-\\d{2}$/.test(iso || "") ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : "";
async function api(caminho, opcoes = {}) {
  const r = await fetch(caminho, { credentials: "same-origin", ...opcoes, headers: { "X-Relatorio": "1", ...(opcoes.json ? { "Content-Type": "application/json" } : {}), ...(opcoes.headers || {}) }, body: opcoes.json ? JSON.stringify(opcoes.json) : opcoes.body });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(dados.erro || "Erro " + r.status); e.status = r.status; throw e; }
  return dados;
}
function seloAprovacao(a) {
  if (!a) return el("span", { class: "selo aguarda" }, "Aguardando aprovação");
  return el("span", { class: "selo " + a.decisao, title: a.obs || "" }, (a.decisao === "aprovado" ? "Aprovado" : "Não aprovado") + " · " + a.nome + " · " + dataBr(a.data));
}
function mostrarFalha(msg) { const f = $("falha"); f.textContent = msg; f.classList.toggle("escondido", !msg); if (msg) f.scrollIntoView({ behavior: "smooth", block: "center" }); }
`;

export const JS_ENTRAR = COMUM + `
const campo = $("cpf");
campo.addEventListener("input", () => {
  const d = campo.value.replace(/\\D/g, "").slice(0, 11);
  campo.value = d.replace(/(\\d{3})(\\d)/, "$1.$2").replace(/(\\d{3})\\.(\\d{3})(\\d)/, "$1.$2.$3").replace(/\\.(\\d{3})(\\d{1,2})$/, ".$1-$2");
});
$("formCpf").addEventListener("submit", async e => {
  e.preventDefault();
  const botao = e.target.querySelector("button"); botao.disabled = true; mostrarFalha("");
  try { location.href = (await api("/api/entrar", { method: "POST", json: { cpf: campo.value } })).link; }
  catch (erro) { mostrarFalha(erro.message); botao.disabled = false; }
});
`;

export const JS_VIAJANTE = COMUM + `
const token = location.pathname.split("/").pop();
const base = "/api/v/" + token + "/";
let estado = null, timers = {};

function preencherSelect(sel, opcoes, vazio) {
  sel.replaceChildren(...(vazio ? [el("option", { value: "" }, vazio)] : []), ...opcoes.map(o => el("option", { value: o }, o)));
}

async function carregar() {
  try {
    estado = await api(base + "estado");
  } catch (e) { $("ola").textContent = ""; return mostrarFalha(e.message); }
  $("ola").textContent = "Olá, " + estado.viajante.nome;
  preencherSelect($("estado"), estado.ufs, "—");
  preencherSelect($("mDespesa"), estado.categorias);
  $("app").classList.remove("escondido");
  $("barra").classList.remove("escondido");
  $("previa").href = base + "previa.pdf";
  desenhar(estado.viagem);
  desenharEnviados();
  if (estado.viajante.aprovador) carregarAprovacoes();
}

let aprovacoes = [];
async function carregarAprovacoes() {
  try { aprovacoes = (await api(base + "aprovacoes")).relatorios; } catch (e) { return mostrarFalha(e.message); }
  $("cartaoAprovar").classList.remove("escondido");
  desenharAprovacoes();
}
function desenharAprovacoes() {
  const todos = $("verDecididos").checked, l = aprovacoes.filter(r => todos || !r.aprovacao);
  const pend = aprovacoes.filter(r => !r.aprovacao).length;
  $("aprovar").replaceChildren(el("p", { class: "dica", style: "margin-top:0" }, pend ? pend + " aguardando a sua aprovação." : "Nenhum relatório aguardando aprovação."),
    ...l.map(r => {
      const motivo = el("input", { placeholder: "Motivo (obrigatório para não aprovar)", value: "" });
      const msg = el("div");
      const decidir = async decisao => {
        msg.replaceChildren();
        try {
          const res = await api(base + "aprovacoes/" + r.relId, { method: "POST", json: { decisao, obs: motivo.value } });
          r.aprovacao = res.aprovacao; desenharAprovacoes();
        } catch (e) { msg.replaceChildren(el("div", { class: "erro" }, e.message)); }
      };
      return el("div", { style: "padding:12px 0;border-bottom:1px solid var(--linha)" },
        el("div", { class: "linha-flex", style: "justify-content:space-between" },
          el("div", {}, el("strong", {}, r.nome || r.quem), el("div", {}, (r.destino || "Viagem") + (r.estado ? " – " + r.estado : "") + " · " + dataBr(r.saida) + " a " + dataBr(r.retorno)),
            el("div", { class: "dica" }, r.itens + " lançamentos · R$ " + reais(r.total) + " · enviado em " + new Date(r.enviado).toLocaleDateString("pt-BR")), seloAprovacao(r.aprovacao),
            r.aprovacao && r.aprovacao.obs ? el("div", { class: "dica" }, "Motivo: " + r.aprovacao.obs) : null),
          el("a", { class: "botao", href: base + "aprovacoes/" + r.relId + ".pdf", target: "_blank", rel: "noopener noreferrer" }, "Abrir PDF")),
        el("div", { class: "linha-flex", style: "margin-top:8px" }, motivo,
          el("button", { class: "verde", type: "button", onclick: () => decidir("aprovado") }, r.aprovacao && r.aprovacao.decisao === "aprovado" ? "Aprovado ✓" : "Aprovar"),
          el("button", { type: "button", onclick: () => decidir("reprovado") }, "Não aprovar")),
        msg);
    }));
}

function desenhar(v) {
  estado.viagem = v;
  const vv = v || { destino: "", estado: "", motivo: "", quem: "", saida: "", retorno: "", adiantado: 0, descricao: "", itens: [], total: 0 };
  for (const k of ["destino", "estado", "motivo", "saida", "retorno", "descricao"]) if (document.activeElement !== $(k)) $(k).value = vv[k] || "";
  if (document.activeElement !== $("quem")) $("quem").value = vv.quem || "";
  if (!vv.quem && document.activeElement !== $("quem")) $("quem").placeholder = estado.viajante.quem;
  if (document.activeElement !== $("adiantado")) $("adiantado").value = vv.adiantado ? reais(vv.adiantado) : "";
  $("total").textContent = "R$ " + reais(vv.total);
  const NOMES = { destino: "destino", estado: "estado", saida: "saída", retorno: "retorno" };
  const auto = (vv.auto || []).filter(k => NOMES[k]);
  $("autoCab").textContent = auto.length ? "📎 Preenchido pelas notas: " + auto.map(k => NOMES[k]).join(", ") + ". Confira e corrija se precisar." : "";
  $("autoCab").classList.toggle("escondido", !auto.length);
  $("avisos").replaceChildren(...(vv.avisos || []).length ? [el("div", { class: "aviso" }, vv.avisos.join(" "), " ",
    el("button", { type: "button", onclick: async () => { try { desenhar((await api(base + "avisos/lidos", { method: "POST" })).viagem); } catch (e) { mostrarFalha(e.message); } } }, "OK"))] : []);
  $("lendo").replaceChildren(
    ...(vv.pendentes || []).map(p => el("div", { class: "item lendo" }, "⏳ Lendo " + (p.nome ? "“" + p.nome + "”" : "a foto") + "… o lançamento aparece aqui sozinho.")),
    ...(vv.falhas || []).map(cartaoFalha));
  const lista = $("itens");
  const esperando = (vv.pendentes || []).length;
  if (!vv.itens.length) { lista.replaceChildren(esperando ? "" : el("p", { class: "dica" }, "Nenhum lançamento ainda. Fotografe a primeira nota.")); }
  else lista.replaceChildren(...vv.itens.map(itemCartao));
  $("previa").classList.toggle("escondido", !vv.itens.length);
  vigiar(esperando);
}

// Enquanto houver fotos sendo lidas, atualiza a tela a cada 3 s (sem atrapalhar quem está digitando)
let vigia = null;
function vigiar(esperando) {
  clearTimeout(vigia);
  if (!esperando) return;
  vigia = setTimeout(async () => {
    const digitando = document.activeElement && document.activeElement.closest && document.activeElement.closest("#itens, #manual, #lendo");
    if (digitando) return vigiar(esperando);
    try { const e = await api(base + "estado"); desenhar(e.viagem); } catch (err) { vigiar(esperando); }
  }, 3000);
}
async function falha(f, acao) {
  try { desenhar((await api(base + "falha/" + f.id + (acao === "tentar" ? "/tentar" : ""), { method: acao === "tentar" ? "POST" : "DELETE" })).viagem); }
  catch (e) { mostrarFalha(e.message); }
}

// Nota que não deu para ler: pede os dados à mão, ligados à mesma foto
const rascunhos = {};
function cartaoFalha(f) {
  const c = {
    data: el("input", { type: "date" }), valor: el("input", { inputMode: "decimal", placeholder: "25,98" }),
    despesa: el("select", {}, el("option", { value: "" }, "—"), ...estado.categorias.map(x => el("option", { value: x }, x))),
    favorecido: el("input", { placeholder: "Nome da loja, posto, hotel…" }), doc: el("input", { placeholder: "opcional" }),
  };
  // o que já foi digitado sobrevive às atualizações automáticas da tela
  const rasc = rascunhos[f.id] ||= {};
  for (const k in c) { if (rasc[k]) c[k].value = rasc[k]; c[k].addEventListener("input", () => rasc[k] = c[k].value); c[k].addEventListener("change", () => rasc[k] = c[k].value); }
  const msg = el("div");
  const lancarFoto = async () => {
    const dados = {}; for (const k in c) dados[k] = c[k].value;
    try { desenhar((await api(base + "falha/" + f.id + "/preencher", { method: "POST", json: dados })).viagem); mostrarFalha(""); }
    catch (e) { msg.replaceChildren(el("div", { class: "erro" }, e.message)); }
  };
  return el("div", { class: "item alerta" },
    el("div", { class: "aviso" }, "✍️ Não consegui ler esta nota" + (f.problema ? ": " + f.problema.replace(/[.]$/, "").replace(/^./, x => x.toLowerCase()) : "") + ". Olhe a foto e preencha os dados abaixo à mão."),
    el("div", { class: "acoes", style: "margin-bottom:8px" },
      el("a", { class: "botao", href: base + "comprovante/" + f.id, target: "_blank", rel: "noopener noreferrer" }, "Ver foto"),
      el("button", { type: "button", onclick: () => falha(f, "tentar") }, "Ler de novo"),
      el("button", { class: "perigo", type: "button", onclick: () => { if (confirm("Descartar esta foto? Use só se ela não for de uma despesa.")) falha(f, "descartar"); } }, "Descartar")),
    el("div", { class: "grade" },
      el("div", {}, el("label", {}, "Data"), c.data),
      el("div", {}, el("label", {}, "Valor (R$)"), c.valor),
      el("div", {}, el("label", {}, "Despesa"), c.despesa),
      el("div", {}, el("label", {}, "Nº doc."), c.doc),
      el("div", { class: "inteira" }, el("label", {}, "Favorecido (quem recebeu)"), c.favorecido),
      el("div", { class: "inteira" }, el("button", { class: "principal", type: "button", onclick: lancarFoto }, "Lançar com esta foto"))),
    msg);
}

function itemCartao(it) {
  const campo = (rotulo, nome, valor, attrs = {}) => el("div", { class: attrs.inteira ? "inteira" : "" },
    el("label", {}, rotulo),
    nome === "despesa"
      ? el("select", { onchange: e => salvarItem(it.n, { despesa: e.target.value }) }, ...estado.categorias.map(c => el("option", { value: c, selected: c === valor }, c)))
      : el("input", { value: valor ?? "", type: attrs.type || "text", inputMode: attrs.inputmode, onchange: e => salvarItem(it.n, { [nome]: e.target.value }) }));
  return el("div", { class: "item" + (it.foraDoPeriodo || (it.faltando || []).length ? " alerta" : "") },
    el("div", { class: "topo" }, el("span", {}, "Nº " + it.n + " · R$ " + reais(it.valor)),
      el("span", { class: "acoes" },
        it.comprovante ? el("a", { class: "botao", href: base + "comprovante/" + it.comprovante, target: "_blank", rel: "noopener noreferrer" }, "Ver foto") : null,
        el("button", { class: "perigo", type: "button", onclick: () => apagarItem(it) }, "Apagar"))),
    (it.faltando || []).length ? el("div", { class: "aviso" }, "✍️ Não consegui ler " + it.faltando.map(c => ({ data: "a data", favorecido: "quem recebeu (favorecido)" })[c]).join(" e ") + " desta nota. Preencha abaixo" + (it.comprovante ? " (toque em Ver foto)" : "") + ".") : null,
    it.foraDoPeriodo ? el("div", { class: "aviso" }, "A data " + dataBr(it.data) + " está fora do período da viagem. Confira.") : null,
    el("div", { class: "grade" },
      campo("Data", "data", it.data, { type: "date" }),
      campo("Despesa", "despesa", it.despesa),
      campo("Valor (R$)", "valor", reais(it.valor), { inputmode: "decimal" }),
      campo("Nº doc.", "doc", it.doc),
      campo("Favorecido", "favorecido", it.favorecido, { inteira: true }),
      campo("Observação", "obs", it.obs, { inteira: true })));
}

async function salvarItem(n, mud) {
  try { desenhar((await api(base + "item/" + n, { method: "PATCH", json: mud })).viagem); mostrarFalha(""); }
  catch (e) { mostrarFalha(e.message); desenhar(estado.viagem); }
}
async function apagarItem(it) {
  if (!confirm("Apagar o lançamento nº " + it.n + " (" + it.favorecido + ", R$ " + reais(it.valor) + ")?")) return;
  try { desenhar((await api(base + "item/" + it.n, { method: "DELETE" })).viagem); } catch (e) { mostrarFalha(e.message); }
}

function salvarCabecalho(campos, aviso) {
  clearTimeout(timers[aviso]);
  timers[aviso] = setTimeout(async () => {
    const dados = {};
    for (const k of campos) dados[k] = $(k).value;
    try { desenhar((await api(base + "cabecalho", { method: "PUT", json: dados })).viagem); $(aviso).textContent = "✓ Salvo"; mostrarFalha(""); setTimeout(() => $(aviso).textContent = "", 2000); }
    catch (e) { mostrarFalha(e.message); }
  }, 500);
}

// Fotos grandes são reduzidas no celular antes de subir (mais rápido e cabe no relatório); PDF vai como está
async function preparar(arq) {
  if (arq.type === "application/pdf") return { blob: arq, tipo: "application/pdf" };
  try {
    const img = await createImageBitmap(arq, { imageOrientation: "from-image" });
    const esc = Math.min(1, 2000 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * esc); c.height = Math.round(img.height * esc);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.85));
    if (blob) return { blob, tipo: "image/jpeg" };
  } catch (e) { /* formato que o navegador não abre: manda o original */ }
  return { blob: arq, tipo: arq.type || "application/octet-stream" };
}

async function enviarArquivos(lista) {
  const fila = $("fila");
  const obs = $("obs").value.trim();
  let i = 0;
  for (const arq of lista) {
    i++;
    const linha = el("div", {}, "📤 Enviando " + (lista.length > 1 ? "foto " + i + " de " + lista.length : "a foto") + "…");
    fila.append(linha);
    try {
      const { blob, tipo } = await preparar(arq);
      const r = await api(base + "comprovante?obs=" + encodeURIComponent(obs) + "&nome=" + encodeURIComponent(arq.name || ""), { method: "POST", body: blob, headers: { "Content-Type": tipo } });
      desenhar(r.viagem);
      linha.textContent = "✅ Foto recebida. Estou lendo e já lanço sozinho.";
    } catch (e) { linha.textContent = "❌ " + (arq.name || "Foto") + ": " + e.message; }
  }
  setTimeout(() => { for (const d of [...fila.children]) if (d.textContent.startsWith("✅")) d.remove(); }, 6000);
}

async function lancarManual() {
  try {
    const r = await api(base + "lancar", { method: "POST", json: { data: $("mData").value, valor: $("mValor").value, despesa: $("mDespesa").value, doc: $("mDoc").value, favorecido: $("mFav").value } });
    desenhar(r.viagem);
    if (r.repetidos.length) mostrarFalha("Parece repetido: já está no nº " + r.repetidos.join(", ") + ".");
    else { for (const k of ["mData", "mValor", "mDoc", "mFav"]) $(k).value = ""; mostrarFalha(""); }
  } catch (e) { mostrarFalha(e.message); }
}

async function enviarRelatorio() {
  const v = estado.viagem;
  if (v && v.pendentes && v.pendentes.length) return mostrarFalha("Aguarde: ainda estou lendo " + (v.pendentes.length === 1 ? "1 foto." : v.pendentes.length + " fotos."));
  if (!v || !v.itens.length) return mostrarFalha("Lance pelo menos uma nota antes de enviar.");
  if ((v.falhas || []).length) return mostrarFalha("Há nota que não consegui ler: preencha os dados dela à mão (ou descarte, se não for despesa).");
  const inc = v.itens.filter(i => (i.faltando || []).length);
  if (inc.length) return mostrarFalha("Preencha à mão o que não consegui ler nos lançamentos nº " + inc.map(i => i.n).join(", ") + ".");
  if (!$("descricao").value.trim() && !confirm("O campo \\"Resultados da viagem\\" está em branco. Enviar assim mesmo?")) return;
  if (!confirm("Enviar o relatório de " + (v.destino || "viagem") + " com " + v.itens.length + " lançamentos (R$ " + reais(v.total) + ") ao financeiro?\\nDepois de enviado, ele não pode mais ser alterado por aqui.")) return;
  $("enviar").disabled = true;
  try {
    await api(base + "cabecalho", { method: "PUT", json: { descricao: $("descricao").value } });
    const r = await api(base + "enviar", { method: "POST" });
    const caixa = $("enviado");
    caixa.replaceChildren(el("div", { class: "ok" }, "✅ Relatório enviado ao financeiro."),
      el("p", {}, "Baixe o PDF, imprima, assine e entregue com os comprovantes originais."),
      el("a", { class: "botao principal", href: base + "r/" + r.relId + ".pdf" }, "Baixar o PDF"),
      el("p", { class: "dica" }, "Para a próxima viagem, é só voltar a este link."));
    caixa.classList.remove("escondido");
    estado = await api(base + "estado");
    desenhar(estado.viagem); desenharEnviados();
    window.scrollTo({ top: 0, behavior: "smooth" });
    mostrarFalha("");
  } catch (e) { mostrarFalha(e.message); }
  $("enviar").disabled = false;
}

function desenharEnviados() {
  const l = estado.enviados || [];
  $("enviados").replaceChildren(...(l.length ? l.map(h => el("div", { class: "linha-flex", style: "justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--linha)" },
    el("div", {}, el("div", {}, (h.destino || "Viagem") + (h.estado ? " – " + h.estado : "") + " · " + dataBr(h.saida) + " a " + dataBr(h.retorno) + " · R$ " + reais(h.total)),
      seloAprovacao(h.aprovacao), h.aprovacao && h.aprovacao.obs ? el("div", { class: "dica" }, "Motivo: " + h.aprovacao.obs) : null),
    el("a", { class: "botao", href: base + "r/" + h.relId + ".pdf" }, "PDF"))) : [el("p", { class: "dica" }, "Nenhum ainda.")]));
}

document.addEventListener("DOMContentLoaded", () => {
  $("verDecididos").addEventListener("change", desenharAprovacoes);
  for (const k of ["destino", "estado", "motivo", "quem", "saida", "retorno", "adiantado"]) $(k).addEventListener("change", () => salvarCabecalho(["destino", "estado", "motivo", "quem", "saida", "retorno", "adiantado"], "salvoCab"));
  $("destino").addEventListener("change", () => {
    const m = $("destino").value.trim().match(/^(.+?)[\\s,/-]+([A-Za-z]{2})$/);
    if (m && estado.ufs.includes(m[2].toUpperCase())) { $("destino").value = m[1]; $("estado").value = m[2].toUpperCase(); }
  });
  $("descricao").addEventListener("input", () => salvarCabecalho(["descricao"], "salvoDesc"));
  $("fotografar").addEventListener("click", () => $("arquivo").click());
  $("arquivo").addEventListener("change", e => { const l = [...e.target.files]; e.target.value = ""; if (l.length) enviarArquivos(l); });
  $("mLancar").addEventListener("click", lancarManual);
  $("enviar").addEventListener("click", enviarRelatorio);
  carregar();
});
`;

export const JS_ADMIN = COMUM + `
let dados = null, aberto = null;

async function iniciar() {
  try { dados = await api("/api/admin/relatorios"); }
  catch (e) { if (e.status === 401) return mostrarLogin(); return mostrarFalha(e.message); }
  $("login").classList.add("escondido");
  $("painel").classList.remove("escondido");
  $("sair").classList.remove("escondido");
  desenharConfig(); desenharLista(); desenharViajantes(); desenharDrive();
}

function desenharDrive() {
  const d = dados.drive || {}, caixa = $("drive");
  const volta = new URLSearchParams(location.search).get("google");
  const msg = volta === "ok" ? el("div", { class: "ok" }, "✅ Google Drive conectado. As próximas notas e relatórios vão para lá.")
    : volta ? el("div", { class: "erro" }, volta) : null;
  if (volta) history.replaceState(null, "", "/admin");
  const explica = el("p", { class: "dica" }, "Cada nota recebida e o PDF de cada relatório enviado são guardados em ",
    el("strong", {}, "Relatórios de Viagem / Diretores ou Supervisores / nome do pastor / viagem"), ".");
  if (!d.configurado) return caixa.replaceChildren(msg || "", explica, el("div", { class: "aviso" }, "Primeiro preencha o cliente do Google no passo 3 da Configuração (no alto da página)."));
  const erros = (d.erros || []).slice(-3).reverse();
  caixa.replaceChildren(msg || "", explica,
    d.conectado
      ? el("div", {}, el("p", {}, "✅ Conectado" + (d.desde ? " desde " + new Date(d.desde).toLocaleDateString("pt-BR") : "") + (d.pendentes ? " · " + d.pendentes + " arquivo(s) na fila para enviar" : "") + "."),
          el("div", { class: "acoes" },
            d.pasta ? el("a", { class: "botao principal", href: d.pasta, target: "_blank", rel: "noopener noreferrer" }, "Abrir a pasta no Drive") : null,
            el("button", { type: "button", onclick: desligarDrive }, "Desconectar")))
      : el("div", {}, d.expirou ? el("div", { class: "aviso" }, "O acesso ao Google expirou ou foi retirado. Conecte de novo; os arquivos que ficaram esperando serão enviados.") : null,
          el("a", { class: "botao principal", href: "/api/admin/google/conectar" }, "Conectar Google Drive")),
    erros.length ? el("div", { class: "aviso", style: "margin-top:10px" }, "Não consegui enviar: " + erros.map(e => e.arquivo + " (" + e.erro + ")").join("; ")) : "");
}
async function desligarDrive() {
  if (!confirm("Desconectar o Google Drive? Os arquivos que já estão lá continuam lá.")) return;
  try { dados.drive = (await api("/api/admin/google/desconectar", { method: "POST" })).drive; desenharDrive(); } catch (e) { mostrarFalha(e.message); }
}
function mostrarLogin() {
  $("painel").classList.add("escondido"); $("sair").classList.add("escondido");
  $("login").classList.remove("escondido"); $("senha").focus();
}

const selecionados = () => [...document.querySelectorAll(".sel:checked")].map(c => c.value);
function atualizarSel() { $("baixarSel").disabled = !selecionados().length; }

function desenharLista() {
  const ver = $("verImportados").checked;
  const lista = dados.relatorios.filter(r => ver || !r.importado);
  $("vazio").classList.toggle("escondido", lista.length > 0);
  $("vazio").textContent = dados.relatorios.length ? "Todos os relatórios já foram importados." : "Nenhum relatório enviado ainda.";
  $("lista").replaceChildren(...lista.map(r => el("tr", {},
    el("td", {}, el("input", { type: "checkbox", class: "sel", value: r.relId, style: "width:auto", onchange: atualizarSel, "aria-label": "Selecionar" })),
    el("td", {}, new Date(r.enviado).toLocaleDateString("pt-BR")),
    el("td", {}, r.nome || r.quem),
    el("td", {}, (r.destino || "") + (r.estado ? " – " + r.estado : "")),
    el("td", {}, dataBr(r.saida).slice(0, 5) + " a " + dataBr(r.retorno)),
    el("td", { class: "num" }, r.itens),
    el("td", { class: "num" }, "R$ " + reais(r.total)),
    el("td", {}, r.importado ? el("span", { class: "selo importado" }, "Importado") : el("span", { class: "selo novo" }, "Novo"),
      r.semCnpj ? el("span", { class: "selo falta", style: "margin-left:4px" }, r.semCnpj + " sem CNPJ") : null,
      el("div", { style: "margin-top:4px" }, seloAprovacao(r.aprovacao))),
    el("td", {}, el("div", { class: "acoes" },
      el("a", { class: "botao principal", href: "/api/admin/planilha.xls?ids=" + r.relId }, "Excel"),
      el("a", { class: "botao", href: "/api/admin/r/" + r.relId + ".pdf" }, "PDF"),
      el("button", { type: "button", onclick: () => abrir(r.relId) }, "Detalhes"))))));
  $("todos").checked = false; atualizarSel();
}

function copiar(texto, botao) {
  navigator.clipboard.writeText(texto).then(() => { const t = botao.textContent; botao.textContent = "Copiado!"; setTimeout(() => botao.textContent = t, 1500); });
}

// ---------- configuração (primeiros passos) ----------
function desenharConfig() {
  const c = dados.config, caixa = $("config");
  const claudeOk = !!c.claude.origem, pastoresOk = c.viajantes > 0, googleOk = !!(c.google.clienteId && c.google.segredo);
  const passo = (ok, titulo, ...conteudo) => el("div", { class: "item" + (ok ? "" : " alerta") }, el("strong", {}, (ok ? "✅ " : "⬜ ") + titulo), ...conteudo);
  const msg = el("div");
  const salvar = async (json, botao) => {
    botao.disabled = true; msg.replaceChildren(el("p", { class: "dica" }, "Salvando…"));
    try { dados.config = await api("/api/admin/config", { method: "PUT", json }); dados.drive = (await api("/api/admin/relatorios")).drive; desenharConfig(); desenharDrive(); }
    catch (e) { msg.replaceChildren(el("div", { class: "erro" }, e.message)); botao.disabled = false; }
  };
  const chave = el("input", { type: "password", autocomplete: "off", placeholder: "sk-ant-…" });
  const bChave = el("button", { class: "principal", type: "button", onclick: e => salvar({ claude: chave.value }, e.target) }, "Salvar chave");
  const gId = el("input", { value: c.google.origem === "painel" ? c.google.clienteId : "", placeholder: "….apps.googleusercontent.com" });
  const gSeg = el("input", { type: "password", autocomplete: "off", placeholder: c.google.segredo ? "(guardada — preencha só para trocar)" : "GOCSPX-…" });
  const bGoogle = el("button", { class: "principal", type: "button", onclick: e => salvar(Object.assign({ googleId: gId.value }, gSeg.value ? { googleSegredo: gSeg.value } : {}), e.target) }, "Salvar cliente do Google");
  const copiavel = (rotulo, valor) => el("div", { class: "linha-flex", style: "margin:6px 0" }, el("span", { class: "dica" }, rotulo), el("code", { class: "link" }, valor),
    el("button", { type: "button", onclick: e => copiar(valor, e.target) }, "Copiar"));
  const tudo = claudeOk && pastoresOk;
  caixa.replaceChildren(
    el("details", tudo && googleOk ? {} : { open: true },
      el("summary", {}, el("strong", {}, !tudo ? "Primeiros passos: configure o sistema" : googleOk ? "Configuração ✓" : "Configuração ✓ (falta só o Google Drive, opcional)")),
      el("div", { style: "margin-top:10px" },
        passo(claudeOk, "1. Chave do Claude (lê as notas)",
          c.claude.origem === "github" ? el("p", { class: "dica" }, "Está nos segredos do GitHub.")
          : el("div", {}, el("p", { class: "dica" }, claudeOk ? "Guardada (" + c.claude.final + "). Para trocar, cole outra." : "Crie em platform.claude.com → API Keys → Create Key e cole aqui. Ela é testada antes de ser guardada e nunca aparece de novo."),
              el("div", { class: "linha-flex" }, chave, bChave)),
          c.leitura && c.leitura.ultima_falha ? el("p", { class: "erro" }, "⚠️ A última leitura de nota falhou (" + new Date(c.leitura.ultima_falha.em).toLocaleString("pt-BR") + "): "
            + (c.leitura.ultima_falha.codigo === 401 ? "a chave do Claude não foi aceita. Crie uma nova e cole aqui." : /credit|billing|balance/i.test(c.leitura.ultima_falha.mensagem) ? "a conta do Claude está sem crédito. Coloque crédito em platform.claude.com → Billing." : "")
            + " Detalhe: " + (c.leitura.ultima_falha.codigo || "") + " " + c.leitura.ultima_falha.mensagem) : null),
        passo(pastoresOk, "2. Pastores", el("p", { class: "dica" }, pastoresOk ? c.viajantes + " cadastrado(s). Copie o link de cada um no cartão Pastores, mais abaixo." : "Cadastre cada diretor e supervisor no cartão Pastores, mais abaixo, e mande o link para ele.")),
        passo(googleOk, "3. Google Drive (opcional): cliente do Google",
          c.google.origem === "github" ? el("p", { class: "dica" }, "Está nos segredos do GitHub. Agora toque em Conectar Google Drive, mais abaixo.")
          : el("div", {},
              el("p", { class: "dica" }, "No Google Cloud, em Clientes → Criar cliente → Aplicativo da Web, preencha:"),
              copiavel("Origem JavaScript autorizada:", c.google.origemJs),
              copiavel("URI de redirecionamento autorizado:", c.google.redirecionamento),
              el("p", { class: "dica" }, "Depois copie o ID do cliente e a chave secreta para cá:"),
              el("div", { class: "grade" }, el("div", {}, el("label", {}, "ID do cliente"), gId), el("div", {}, el("label", {}, "Chave secreta do cliente"), gSeg)),
              el("div", { style: "margin-top:8px" }, bGoogle),
              googleOk ? el("p", { class: "dica" }, "Pronto. Agora toque em Conectar Google Drive, mais abaixo.") : null)),
        msg)));
}

// ---------- pastores ----------
function formViajante(v) {
  v = v || {};
  const campo = (rotulo, nome, attrs) => { const i = el("input", Object.assign({ value: v[nome] || "" }, attrs || {})); campos[nome] = i; return el("div", { class: (attrs && attrs.inteira) ? "inteira" : "" }, el("label", {}, rotulo), i); };
  const campos = {};
  const grupo = el("select", {}, ...(dados.grupos || ["Diretores", "Supervisores"]).map(g => el("option", { value: g, selected: g === (v.grupo || "Supervisores") }, g)));
  const diretoria = el("select", {}, el("option", { value: "" }, "—"), ...(dados.diretorias || []).map(d => el("option", { value: d, selected: d === v.diretoria }, d)));
  const aprova = el("input", { type: "checkbox", checked: !!v.aprovador, style: "width:auto" });
  const msg = el("div");
  const salvar = async () => {
    const json = { grupo: grupo.value, diretoria: diretoria.value, aprovador: aprova.checked }; for (const k in campos) json[k] = campos[k].value;
    try {
      const r = await api("/api/admin/viajante" + (v.id ? "/" + v.id : ""), { method: v.id ? "PUT" : "POST", json });
      dados.viajantes = r.viajantes; dados.config = await api("/api/admin/config");
      desenharViajantes(); desenharConfig(); $("novoViajante").open = false;
    } catch (e) { msg.replaceChildren(el("div", { class: "erro" }, e.message)); }
  };
  return el("div", {},
    el("div", { class: "grade" },
      campo("Nome (como sai na assinatura)", "nome", { placeholder: "Pr. Elias Torres Rosa", inteira: true }),
      el("div", {}, el("label", {}, "Grupo (categoria e pasta no Drive)"), grupo),
      el("div", {}, el("label", {}, "Diretoria"), diretoria),
      campo("Cargo", "cargo", { placeholder: "Diretor de Missões Sul, Sudeste e Centro Oeste" }),
      campo("Quem viaja (sugestão)", "quem", { placeholder: "Pr. Elias Torres Rosa e Esposa" }),
      campo("CPF (é a senha de entrada)", "cpf", { placeholder: v.cpf ? "cadastrado, final " + v.cpf + " (preencha só para trocar)" : "000.000.000-00", inputMode: "numeric", value: "" }),
      campo("WhatsApp (opcional)", "telefone", { placeholder: "65 99999-0000", inputMode: "tel" }),
      campo("Vistos: nome de quem aprova", "visto_nome", { placeholder: "Pr. Joel Moreira dos Santos" }),
      campo("Vistos: cargo", "visto_cargo", { placeholder: "Diretor Nacional de Missões" })),
    el("label", { class: "linha-flex", style: "margin-top:10px;color:inherit" }, aprova, "Aprova relatórios (vê os relatórios enviados por todos e dá a aprovação)"),
    el("div", { class: "acoes", style: "margin-top:10px" }, el("button", { class: "principal", type: "button", onclick: salvar }, v.id ? "Salvar" : "Cadastrar")),
    msg);
}
async function acaoViajante(v, acao) {
  if (acao === "apagar" && !confirm("Remover " + v.nome + "? O link dele para de funcionar. Os relatórios já enviados continuam no painel.")) return;
  if (acao === "link" && !confirm("Gerar um novo link para " + v.nome + "? O link antigo para de funcionar.")) return;
  try {
    const r = await api("/api/admin/viajante/" + v.id + (acao === "link" ? "/novo-link" : ""), { method: acao === "link" ? "POST" : "DELETE" });
    dados.viajantes = r.viajantes; dados.config = await api("/api/admin/config"); desenharViajantes(); desenharConfig();
  } catch (e) { mostrarFalha(e.message); }
}
async function importarCpfs() {
  const caixa = $("resultadoImportar"), botao = $("botaoImportar");
  botao.disabled = true; caixa.replaceChildren(el("p", { class: "dica" }, "Importando…"));
  try {
    const r = await api("/api/admin/viajantes/importar", { method: "POST", json: { texto: $("textoCpfs").value, nomes: $("nomesCpfs").checked } });
    $("textoCpfs").value = "";
    dados.viajantes = r.viajantes; desenharViajantes();
    caixa.replaceChildren(
      el("div", { class: "ok" }, r.atualizados.length + " pastor(es) atualizado(s)" + (r.atualizados.length ? ": " + r.atualizados.join(", ") : "") + "."),
      r.fora.length ? el("p", { class: "dica" }, "Não ligados a nenhum pastor do quadro (cadastre antes, se forem viajar): " + r.fora.join(", ") + ".") : "",
      r.ignoradas.length ? el("p", { class: "dica" }, "Linhas sem CPF válido: " + r.ignoradas.length + ".") : "");
  } catch (e) { caixa.replaceChildren(el("div", { class: "erro" }, e.message)); }
  botao.disabled = false;
}
function desenharViajantes() {
  $("formViajante").replaceChildren(formViajante());
  if (!dados.viajantes.length) { $("viajantes").replaceChildren(el("p", { class: "dica" }, "Nenhum pastor cadastrado ainda.")); $("novoViajante").open = true; return; }
  let atual = null;
  $("viajantes").replaceChildren(...dados.viajantes.flatMap(v => {
    const titulo = v.diretoria !== atual ? el("h3", { style: "margin:16px 0 0;font-size:15px" }, v.diretoria ? "Diretoria " + v.diretoria : "Outros") : null;
    atual = v.diretoria;
    const url = location.origin + v.link;
    const edicao = el("div", { class: "escondido", style: "margin-top:10px" });
    const supervisor = v.diretoria && !/Diretor/.test(v.grupo);
    const cartao = el("div", { style: "padding:10px 0;border-bottom:1px solid var(--linha)" + (supervisor ? ";padding-left:18px" : "") },
      el("div", { class: "linha-flex", style: "justify-content:space-between" },
        el("div", {}, el("strong", {}, v.nome), " ", el("span", { class: "selo" }, v.grupo), v.aprovador ? el("span", { class: "selo aprovado", style: "margin-left:4px" }, "Aprovador") : null, el("div", { class: "link" }, url)),
        el("div", { class: "acoes" },
          el("button", { class: "principal", type: "button", onclick: e => copiar(url, e.target) }, "Copiar link"),
          v.origem === "painel" ? el("button", { type: "button", onclick: () => { edicao.classList.toggle("escondido"); if (!edicao.firstChild) edicao.append(formViajante(v)); } }, "Editar") : null,
          v.origem === "painel" ? el("button", { type: "button", onclick: () => acaoViajante(v, "link") }, "Novo link") : null,
          v.origem === "painel" ? el("button", { class: "perigo", type: "button", onclick: () => acaoViajante(v, "apagar") }, "Remover") : el("span", { class: "dica" }, "(segredo do GitHub)"))),
      v.origem === "painel" && !v.cpf ? el("div", { class: "erro", style: "margin-top:6px;padding:6px 10px" }, "Sem CPF: ainda não consegue entrar. Toque em Editar e preencha o CPF.") : null,
      v.cpf ? el("div", { class: "dica" }, "Entra com o CPF (final " + v.cpf + ")" + (v.telefone ? "" : " · WhatsApp não cadastrado")) : null,
      edicao);
    return titulo ? [titulo, cartao] : [cartao];
  }));
}

async function abrir(id) {
  try { aberto = (await api("/api/admin/relatorio/" + id)).relatorio; } catch (e) { return mostrarFalha(e.message); }
  const r = aberto, idx = dados.relatorios.find(x => x.relId === id);
  const caixa = $("detalhe");
  const linhas = r.itens.map(i => el("tr", {},
    el("td", {}, "Nº " + i.n), el("td", {}, dataBr(i.data)), el("td", {}, i.favorecido + (i.obs ? " – " + i.obs : ""), el("div", { class: "dica" }, i.despesa + (i.doc ? " · doc " + i.doc : ""))),
    el("td", { class: "num" }, "R$ " + reais(i.valor)),
    el("td", {}, el("input", { value: i.cnpj, "data-n": i.n, "data-campo": "cnpj", placeholder: "sem CNPJ", inputMode: "numeric", style: "min-width:150px" })),
    el("td", { class: "dica", style: "min-width:260px" }, i.descricao, el("div", {}, i.categoria)),
    el("td", {}, i.comprovante ? el("a", { class: "botao", href: "/api/admin/comprovante/" + i.comprovante, target: "_blank", rel: "noopener noreferrer" }, "Foto") : "")));
  caixa.replaceChildren(
    el("div", { class: "linha-flex", style: "justify-content:space-between" }, el("h2", { style: "margin:0" }, (r.destino || "") + (r.estado ? " – " + r.estado : "") + " · " + (r.nome || r.quem)),
      el("button", { type: "button", onclick: () => caixa.classList.add("escondido") }, "Fechar")),
    el("div", {}, seloAprovacao(r.aprovacao), r.aprovacao && r.aprovacao.obs ? el("span", { class: "dica" }, " Motivo: " + r.aprovacao.obs) : null),
    el("p", { class: "dica" }, r.motivo + " · " + dataBr(r.saida) + " a " + dataBr(r.retorno) + " · " + r.quem + " · Total R$ " + reais(r.total) + (r.adiantado ? " · adiantado R$ " + reais(r.adiantado) : "")),
    el("div", { class: "grade", style: "margin:10px 0" },
      el("div", {}, el("label", { for: "cat" }, "Categoria"), el("input", { id: "cat", value: r.categoria, placeholder: r.categoriaPadrao, list: "listaCat" }),
        el("datalist", { id: "listaCat" }, ...r.categorias.map(c => el("option", { value: c })))),
      el("div", {}, el("label", { for: "cc" }, "Centro de custo"), el("input", { id: "cc", value: r.centroCusto, placeholder: r.centroCustoPadrao }))),
    el("div", { class: "rolagem" }, el("table", {}, el("thead", {}, el("tr", {}, ...["", "Data", "Favorecido", "Valor", "CNPJ/CPF", "Descrição na planilha", ""].map((t, k) => el("th", { class: k === 3 ? "num" : "" }, t)))), el("tbody", {}, ...linhas))),
    el("div", { class: "acoes", style: "margin-top:12px" },
      el("button", { class: "principal", type: "button", onclick: salvarDetalhe }, "Salvar ajustes"),
      el("a", { class: "botao", href: "/api/admin/planilha.xls?ids=" + r.relId }, "Baixar Excel"),
      el("a", { class: "botao", href: "/api/admin/r/" + r.relId + ".pdf" }, "PDF"),
      el("button", { type: "button", onclick: () => marcar(r.relId, !idx.importado) }, idx.importado ? "Desmarcar importado" : "Marcar como importado"),
      el("button", { class: "perigo", type: "button", onclick: () => excluirRelatorio(r) }, "Excluir relatório")),
    el("div", { id: "msgDetalhe" }));
  caixa.classList.remove("escondido");
  caixa.scrollIntoView({ behavior: "smooth" });
}

async function salvarDetalhe() {
  const itens = {};
  for (const inp of document.querySelectorAll("#detalhe input[data-n]")) (itens[inp.dataset.n] ||= {})[inp.dataset.campo] = inp.value;
  try {
    await api("/api/admin/relatorio/" + aberto.relId, { method: "PATCH", json: { centroCusto: $("cc").value, categoria: $("cat").value, itens } });
    dados = await api("/api/admin/relatorios"); desenharLista();
    await abrir(aberto.relId);
    $("msgDetalhe").replaceChildren(el("div", { class: "ok" }, "✓ Ajustes salvos. A planilha já sai com eles."));
  } catch (e) { $("msgDetalhe").replaceChildren(el("div", { class: "erro" }, e.message)); }
}

async function excluirRelatorio(r) {
  if (!confirm("Excluir o relatório " + (r.destino || "") + " de " + (r.nome || r.quem) + "? Ele some do painel, da página do pastor e da lista de aprovação. Não dá para desfazer. (Se o Google Drive estiver ligado, apague a cópia lá também.)")) return;
  try {
    await api("/api/admin/relatorio/" + r.relId, { method: "DELETE" });
    $("detalhe").classList.add("escondido"); aberto = null;
    dados = await api("/api/admin/relatorios"); desenharLista();
  } catch (e) { alert(e.message); }
}
async function marcar(id, importado) {
  try { await api("/api/admin/relatorio/" + id + "/importado", { method: "POST", json: { importado } }); dados = await api("/api/admin/relatorios"); desenharLista(); if (aberto?.relId === id) abrir(id); }
  catch (e) { mostrarFalha(e.message); }
}

document.addEventListener("DOMContentLoaded", () => {
  $("formLogin").addEventListener("submit", async e => {
    e.preventDefault();
    try { await api("/api/admin/entrar", { method: "POST", json: { senha: $("senha").value } }); $("senha").value = ""; mostrarFalha(""); iniciar(); }
    catch (err) { mostrarFalha(err.message); }
  });
  $("sair").addEventListener("click", async () => { await api("/api/admin/sair", { method: "POST" }).catch(() => {}); location.reload(); });
  $("botaoImportar").addEventListener("click", importarCpfs);
  $("verImportados").addEventListener("change", desenharLista);
  $("todos").addEventListener("change", e => { for (const c of document.querySelectorAll(".sel")) c.checked = e.target.checked; atualizarSel(); });
  $("baixarSel").addEventListener("click", () => {
    const ids = selecionados();
    if (!ids.length) return;
    location.href = "/api/admin/planilha.xls?ids=" + ids.join(",");
    if (confirm("Planilha baixada. Marcar os " + ids.length + " relatórios como importados?")) Promise.all(ids.map(id => api("/api/admin/relatorio/" + id + "/importado", { method: "POST", json: { importado: true } }))).then(async () => { dados = await api("/api/admin/relatorios"); desenharLista(); });
  });
  iniciar();
});
`;
