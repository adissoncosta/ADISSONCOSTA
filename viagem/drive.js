// Arquivo dos documentos no Google Drive do administrador.
//
// Cada nota recebida (site ou WhatsApp) e o PDF de cada relatório enviado vão para:
//   Relatórios de Viagem / Diretores | Supervisores | Missionários / <nome do viajante> / <viagem> / arquivo
// A pasta da viagem nasce "Em andamento - desde 2026-10-15" e é renomeada para
// "2026-10-15 a 2026-10-19 - Cuiabá MT" quando o relatório é enviado.
//
// A conta Google é ligada uma vez pelo painel (OAuth, escopo drive.file: o sistema só enxerga o que ele
// mesmo criou no Drive). O refresh token fica no Durable Object. Os envios entram numa fila (K.driveFila)
// processada pelo alarme do Durable Object, com novas tentativas, para não atrasar o viajante nem perder
// arquivo quando o Google falhar.

import { assinar, iguais } from "./cripto.js";
import { categoriaPadrao } from "./planilha.js";

export const ESCOPO = "https://www.googleapis.com/auth/drive.file";
export const RAIZ = "Relatórios de Viagem";
const PASTA = "application/vnd.google-apps.folder";
const TENTATIVAS = 6;
const DK = {
  conta: "google:conta",          // { refresh, conectado }
  acesso: "google:acesso",        // { token, expira }
  pastas: "google:pastas",        // caminho/viagem → id da pasta no Drive
  fila: "google:fila",            // envios pendentes
  erros: "google:erros",          // últimos envios que desistiram
};

export const driveConfigurado = env => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
const buscar = ctx => ctx.fetch || fetch;
const segredo = env => env.SITE_SEGREDO || env.WEBHOOK_TOKEN || "";

// Grupo da pasta pela categoria do plano de contas (a mesma regra da planilha)
export function grupoDe(pessoa) {
  const cat = categoriaPadrao({ financeiro: pessoa.financeiro || {}, assinatura: { cargo: pessoa.cargo || "" } });
  return /MISSION/.test(cat) ? "Missionários" : /DIRETOR/.test(cat) ? "Diretores" : "Supervisores";
}
const nomePessoa = pessoa => String(pessoa.nome || "Sem nome").trim();
export const nomeViagemAndamento = v => `Em andamento - desde ${new Date(v.criado || Date.now()).toISOString().slice(0, 10)}`;
export const nomeViagemFinal = rel => [rel.saida && rel.retorno ? `${rel.saida} a ${rel.retorno}` : rel.saida || "", [rel.destino, rel.estado].filter(Boolean).join(" ")]
  .filter(Boolean).join(" - ") || "Viagem";
const limparNome = s => String(s || "").replace(/[\\/:*?"<>|\n\r\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 150);
const ext = mime => ({ "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif", "application/pdf": ".pdf" })[mime] || "";
const reais = v => Number(v || 0).toFixed(2).replace(".", ",");

// Nome do arquivo de uma nota: "2026-10-16 - Nº 2 - WMS Supermercados do Brasil Ltda - Alimentação - R$ 25,98.jpg"
export function nomeComprovante(itens, mime, original = "") {
  if (!itens.length) return limparNome(`Não lido - ${original || "foto"}`).replace(/(\.[a-z]{3,4})?$/i, "") + ext(mime);
  const i = itens[0];
  const n = itens.map(x => x.n).join(", ");
  const valor = itens.reduce((s, x) => s + Number(x.valor || 0), 0);
  return limparNome([i.data || "sem data", `Nº ${n}`, i.favorecido, i.despesa, `R$ ${reais(valor)}`].filter(Boolean).join(" - ")) + ext(mime);
}

// ---------- fila ----------

async function enfileirar(ctx, tarefa) {
  if (!driveConfigurado(ctx.env) || !(await ctx.store.get(DK.conta))) return false;
  const fila = (await ctx.store.get(DK.fila)) || [];
  fila.push({ ...tarefa, tentativas: 0 });
  await ctx.store.put(DK.fila, fila.slice(-5000));
  await ctx.agendar?.(0);
  return true;
}

const pessoaDe = vj => ({ nome: vj.nome || vj.assinatura?.nome, cargo: vj.cargo ?? vj.assinatura?.cargo ?? "", financeiro: vj.financeiro || {} });

// Uma nota recebida (já lida). itens = lançamentos criados a partir dela (vazio se não foi lida).
export function arquivarComprovante(ctx, { viajante, viagem, arqId, mime, itens = [], original = "" }) {
  return enfileirar(ctx, { tipo: "arquivo", pessoa: pessoaDe(viajante), viagem: { id: viagem.id, nome: nomeViagemAndamento(viagem) },
    arqId, nome: nomeComprovante(itens, mime, original) });
}

// Relatório enviado: renomeia a pasta da viagem e guarda o PDF
export async function arquivarRelatorio(ctx, rel, nomePdf) {
  const pessoa = pessoaDe({ nome: rel.assinatura?.nome, cargo: rel.assinatura?.cargo, financeiro: rel.financeiro });
  const viagem = { id: rel.id || rel.relId, nome: nomeViagemFinal(rel) };
  if (await enfileirar(ctx, { tipo: "renomear", pessoa, viagem }))
    await enfileirar(ctx, { tipo: "relatorio", pessoa, viagem, relId: rel.relId, nome: limparNome(nomePdf) });
}

// Processa a fila (chamado pelo alarme). gerarPdf(relId) → { pdf, nome }; lerArquivo(id) → { bytes, mime }.
export async function processarDrive(ctx, { gerarPdf, lerArquivo }, limite = 30) {
  let feitos = 0, esperar = false;
  while (feitos < limite) {
    const fila = (await ctx.store.get(DK.fila)) || [];
    const pos = fila.findIndex(t => !t.espera || t.espera <= ctx.agora());
    if (pos < 0) { esperar = fila.length > 0; break; }
    const t = fila[pos];
    feitos++;
    let erro = null;
    try { await executar(ctx, t, { gerarPdf, lerArquivo }); }
    catch (e) { erro = e; console.error("drive:", e.message); }
    if (erro?.semConta) { esperar = false; break; }      // conta desligada ou expirada: espera reconectar
    const atual = (await ctx.store.get(DK.fila)) || [];
    const i = atual.findIndex(x => x.tipo === t.tipo && x.arqId === t.arqId && x.relId === t.relId && x.viagem?.id === t.viagem?.id);
    if (i < 0) continue;
    if (!erro || erro.desistir) {
      atual.splice(i, 1);
      if (erro) await registrarErro(ctx, t, erro.message);
    } else {
      atual[i].tentativas = (atual[i].tentativas || 0) + 1;
      if (atual[i].tentativas >= TENTATIVAS) { atual.splice(i, 1); await registrarErro(ctx, t, erro.message); }
      else { atual[i].espera = ctx.agora() + 60e3 * 2 ** (atual[i].tentativas - 1); esperar = true; }
    }
    await ctx.store.put(DK.fila, atual);
  }
  if (esperar || feitos >= limite) await ctx.agendar?.(feitos >= limite ? 0 : 60e3);
  return feitos;
}

async function registrarErro(ctx, t, msg) {
  const erros = (await ctx.store.get(DK.erros)) || [];
  erros.push({ quando: ctx.agora(), arquivo: t.nome || t.viagem?.nome || t.tipo, pessoa: t.pessoa?.nome, erro: String(msg).slice(0, 200) });
  await ctx.store.put(DK.erros, erros.slice(-20));
}

async function executar(ctx, t, { gerarPdf, lerArquivo }) {
  if (t.tipo === "renomear") {
    const pastas = (await ctx.store.get(DK.pastas)) || {};
    const id = pastas["viagem:" + t.viagem.id];
    if (!id) return pastaViagem(ctx, t);               // ainda não tinha pasta: cria já com o nome final
    try { await google(ctx, "PATCH", `https://www.googleapis.com/drive/v3/files/${id}?fields=id`, { name: limparNome(t.viagem.nome) }); }
    catch (e) { if (e.status === 404) { await esquecerPasta(ctx, "viagem:" + t.viagem.id); return pastaViagem(ctx, t); } throw e; }
    return;
  }
  let arq;
  if (t.tipo === "arquivo") {
    const a = await lerArquivo(t.arqId);
    if (!a) return;                                      // foto descartada antes de subir
    arq = { bytes: a.bytes, mime: a.mime };
  } else if (t.tipo === "relatorio") {
    const p = await gerarPdf(t.relId);
    if (!p) return;
    arq = { bytes: p.pdf, mime: "application/pdf" };
  } else return;
  let pasta = await pastaViagem(ctx, t);
  try { await subir(ctx, pasta, t.nome, arq); }
  catch (e) {
    if (e.status !== 404) throw e;
    // pasta apagada no Drive: esquece os ids guardados e recria o caminho
    await esquecerPasta(ctx, "viagem:" + t.viagem.id);
    await ctx.store.put(DK.pastas, {});
    pasta = await pastaViagem(ctx, t);
    await subir(ctx, pasta, t.nome, arq);
  }
}

async function esquecerPasta(ctx, chave) {
  const pastas = (await ctx.store.get(DK.pastas)) || {};
  delete pastas[chave];
  await ctx.store.put(DK.pastas, pastas);
}

// Raiz / grupo / pessoa / viagem, criando o que faltar (os ids ficam guardados)
async function pastaViagem(ctx, t) {
  const pastas = (await ctx.store.get(DK.pastas)) || {};
  const chaveV = "viagem:" + t.viagem.id;
  if (pastas[chaveV]) return pastas[chaveV];
  let pai = "root", caminho = "";
  for (const nome of [RAIZ, grupoDe(t.pessoa), limparNome(nomePessoa(t.pessoa))]) {
    caminho += "/" + nome;
    if (!pastas[caminho]) pastas[caminho] = await acharOuCriar(ctx, nome, pai);
    pai = pastas[caminho];
  }
  pastas[chaveV] = (await criarPasta(ctx, limparNome(t.viagem.nome), pai)).id;
  await ctx.store.put(DK.pastas, pastas);
  return pastas[chaveV];
}

const aspas = s => String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
async function acharOuCriar(ctx, nome, pai) {
  const q = `name = '${aspas(nome)}' and mimeType = '${PASTA}' and '${pai}' in parents and trashed = false`;
  const r = await google(ctx, "GET", `https://www.googleapis.com/drive/v3/files?fields=files(id)&pageSize=1&q=${encodeURIComponent(q)}`);
  return r.files?.[0]?.id || (await criarPasta(ctx, nome, pai)).id;
}
const criarPasta = (ctx, nome, pai) => google(ctx, "POST", "https://www.googleapis.com/drive/v3/files?fields=id", { name: nome, mimeType: PASTA, parents: [pai] });

// Envio em duas etapas (resumable): serve para fotos e PDFs de até 8 MB
async function subir(ctx, pasta, nome, { bytes, mime }) {
  const token = await tokenAcesso(ctx);
  const ini = await buscar(ctx)("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": mime, "X-Upload-Content-Length": String(bytes.length) },
    body: JSON.stringify({ name: nome, parents: [pasta] }),
  });
  if (!ini.ok) throw await falhaGoogle(ini);
  const r = await buscar(ctx)(ini.headers.get("Location"), { method: "PUT", headers: { "Content-Type": mime }, body: bytes });
  if (!r.ok) throw await falhaGoogle(r);
  return r.json();
}

async function google(ctx, metodo, url, corpo) {
  for (let i = 0; i < 2; i++) {
    const token = await tokenAcesso(ctx, i > 0);
    const r = await buscar(ctx)(url, { method: metodo, headers: { Authorization: `Bearer ${token}`, ...(corpo ? { "Content-Type": "application/json; charset=UTF-8" } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined });
    if (r.status === 401 && i === 0) continue;
    if (!r.ok) throw await falhaGoogle(r);
    return r.json();
  }
}

async function falhaGoogle(r) {
  const t = await r.text().catch(() => "");
  const e = new Error(`Google respondeu ${r.status}: ${t.slice(0, 200)}`);
  e.status = r.status;
  return e;
}

async function tokenAcesso(ctx, renovar = false) {
  const atual = await ctx.store.get(DK.acesso);
  if (!renovar && atual && atual.expira > ctx.agora() + 60e3) return atual.token;
  const conta = await ctx.store.get(DK.conta);
  if (!conta?.refresh || !driveConfigurado(ctx.env)) { const e = new Error("Google Drive não conectado."); e.semConta = true; throw e; }
  const r = await buscar(ctx)("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: ctx.env.GOOGLE_CLIENT_ID, client_secret: ctx.env.GOOGLE_CLIENT_SECRET, refresh_token: conta.refresh, grant_type: "refresh_token" }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) {
    const e = new Error("Não consegui renovar o acesso ao Google Drive: " + (j.error_description || j.error || r.status));
    if (j.error === "invalid_grant") { e.semConta = true; await ctx.store.put(DK.conta, { ...conta, invalido: true }); }
    throw e;
  }
  await ctx.store.put(DK.acesso, { token: j.access_token, expira: ctx.agora() + (j.expires_in || 3600) * 1000 });
  return j.access_token;
}

// ---------- ligação da conta (painel do administrador) ----------

const redirecionamento = origem => origem + "/api/admin/google/retorno";

export async function urlConectar(ctx, origem) {
  const exp = ctx.agora() + 10 * 60e3;
  const state = `${exp}.${await assinar(segredo(ctx.env), "google:" + exp)}`;
  const p = new URLSearchParams({ client_id: ctx.env.GOOGLE_CLIENT_ID, redirect_uri: redirecionamento(origem), response_type: "code",
    scope: ESCOPO, access_type: "offline", prompt: "consent", include_granted_scopes: "true", state });
  return "https://accounts.google.com/o/oauth2/v2/auth?" + p;
}

// Volta do Google: confere o state assinado (o cookie do painel não vem nesse redirecionamento) e guarda o token
export async function concluirConexao(ctx, origem, url) {
  const [exp, sig] = String(url.searchParams.get("state") || "").split(".");
  if (!exp || !sig || Number(exp) < ctx.agora() || !(await iguais(segredo(ctx.env), await assinar(segredo(ctx.env), "google:" + exp), sig)))
    return { erro: "O pedido de conexão expirou. Tente de novo pelo painel." };
  if (url.searchParams.get("error")) return { erro: "A conexão com o Google foi cancelada." };
  const code = url.searchParams.get("code");
  if (!code) return { erro: "O Google não mandou a autorização." };
  const r = await buscar(ctx)("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: ctx.env.GOOGLE_CLIENT_ID, client_secret: ctx.env.GOOGLE_CLIENT_SECRET, redirect_uri: redirecionamento(origem), grant_type: "authorization_code" }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.refresh_token) return { erro: "O Google não liberou o acesso (" + (j.error_description || j.error || r.status) + "). Tente de novo." };
  if (!String(j.scope || ESCOPO).includes(ESCOPO)) return { erro: "Marque a permissão do Google Drive na tela do Google e tente de novo." };
  await ctx.store.put(DK.conta, { refresh: j.refresh_token, conectado: ctx.agora() });
  await ctx.store.put(DK.acesso, { token: j.access_token, expira: ctx.agora() + (j.expires_in || 3600) * 1000 });
  await ctx.store.put(DK.pastas, {});
  await ctx.agendar?.(0);                                  // manda o que ficou esperando
  return { ok: true };
}

export async function desconectar(ctx) {
  const conta = await ctx.store.get(DK.conta);
  if (conta?.refresh) await buscar(ctx)("https://oauth2.googleapis.com/revoke", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token: conta.refresh }) }).catch(() => {});
  for (const k of [DK.conta, DK.acesso, DK.pastas, DK.fila]) await ctx.store.delete(k);
}

export async function situacaoDrive(ctx) {
  const conta = await ctx.store.get(DK.conta);
  const pastas = (await ctx.store.get(DK.pastas)) || {};
  return {
    configurado: driveConfigurado(ctx.env),
    conectado: !!conta?.refresh && !conta.invalido,
    expirou: !!conta?.invalido,
    desde: conta?.conectado || null,
    pasta: pastas["/" + RAIZ] ? `https://drive.google.com/drive/folders/${pastas["/" + RAIZ]}` : null,
    pendentes: ((await ctx.store.get(DK.fila)) || []).length,
    erros: (await ctx.store.get(DK.erros)) || [],
  };
}
