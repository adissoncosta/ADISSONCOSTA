// Testes do arquivo no Google Drive (viagem/drive.js), com um Google simulado.
import { urlConectar, concluirConexao, arquivarComprovante, arquivarRelatorio, processarDrive, situacaoDrive, desconectar, nomeComprovante, grupoDe } from "../viagem/drive.js";

let failed = 0;
const assert = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failed++; };

// ---- Google simulado ----
const arquivos = new Map();   // id → { name, mimeType, parents, bytes }
let seq = 0, falharProxima = 0, refreshValido = true, chamadas = [];
const resp = (status, obj, headers = {}) => new Response(obj == null ? null : JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", ...headers } });
async function google(url, op = {}) {
  url = String(url);
  const u = new URL(url);
  chamadas.push(op.method + " " + u.pathname);
  if (u.pathname === "/token") {
    const p = new URLSearchParams(op.body);
    if (p.get("grant_type") === "authorization_code") return p.get("code") === "bom" ? resp(200, { access_token: "a1", refresh_token: "r1", expires_in: 3600, scope: "https://www.googleapis.com/auth/drive.file" }) : resp(400, { error: "invalid_grant" });
    return refreshValido ? resp(200, { access_token: "a" + ++seq, expires_in: 3600 }) : resp(400, { error: "invalid_grant", error_description: "Token has been expired or revoked." });
  }
  if (u.pathname === "/revoke") return resp(200, {});
  if (!/^Bearer a/.test(op.headers?.Authorization || "") && u.pathname !== "/sessao") return resp(401, { error: "auth" });
  if (falharProxima > 0 && u.pathname.startsWith("/upload")) { falharProxima--; return resp(500, { error: "backend" }); }
  if (u.pathname === "/drive/v3/files" && op.method === "GET") {
    const q = u.searchParams.get("q");
    const [, nome, pai] = q.match(/name = '(.*)' and mimeType = '.*' and '(.*)' in parents/);
    const f = [...arquivos].find(([, a]) => a.name === nome.replace(/\\'/g, "'") && a.parents[0] === pai && a.mimeType.includes("folder"));
    return resp(200, { files: f ? [{ id: f[0] }] : [] });
  }
  if (u.pathname === "/drive/v3/files" && op.method === "POST") {
    const m = JSON.parse(op.body);
    if (m.parents[0] !== "root" && !arquivos.has(m.parents[0])) return resp(404, { error: "notFound" });
    const id = "p" + ++seq; arquivos.set(id, { ...m }); return resp(200, { id });
  }
  let r;
  if ((r = u.pathname.match(/^\/drive\/v3\/files\/(\w+)$/)) && op.method === "PATCH") {
    if (!arquivos.has(r[1])) return resp(404, { error: "notFound" });
    Object.assign(arquivos.get(r[1]), JSON.parse(op.body)); return resp(200, { id: r[1] });
  }
  if (u.pathname === "/upload/drive/v3/files") {
    const m = JSON.parse(op.body);
    if (!arquivos.has(m.parents[0])) return resp(404, { error: "notFound" });
    return resp(200, {}, { Location: "https://www.googleapis.com/sessao?nome=" + encodeURIComponent(m.name) + "&pai=" + m.parents[0] + "&tipo=" + encodeURIComponent(op.headers["X-Upload-Content-Type"]) });
  }
  if (u.pathname === "/sessao") {
    const id = "f" + ++seq;
    arquivos.set(id, { name: u.searchParams.get("nome"), parents: [u.searchParams.get("pai")], mimeType: u.searchParams.get("tipo"), bytes: op.body.length });
    return resp(200, { id });
  }
  return resp(404, { error: "rota " + u.pathname });
}

const dados = new Map();
let agora = Date.UTC(2026, 9, 20, 15), agendado = null;
const env = { GOOGLE_CLIENT_ID: "cliente", GOOGLE_CLIENT_SECRET: "segredo", WEBHOOK_TOKEN: "token-de-teste" };
const ctx = {
  env, fetch: google, agora: () => agora, agendar: async ms => { agendado = ms; },
  store: { get: async k => structuredClone(dados.get(k)), put: async (k, v) => void dados.set(k, structuredClone(v)), delete: async k => void dados.delete(k) },
};
const fotos = { foto1: { bytes: new Uint8Array(1000), mime: "image/jpeg" }, foto2: { bytes: new Uint8Array(500), mime: "image/jpeg" }, foto3: { bytes: new Uint8Array(300), mime: "image/png" } };
const fontes = { lerArquivo: async id => fotos[id] || null, gerarPdf: async id => ({ pdf: new Uint8Array(2000), nome: "x.pdf" }) };
const caminho = id => { const p = []; let a = arquivos.get(id); while (a) { p.unshift(a.name); a = arquivos.get(a.parents[0]); } return p.join(" / "); };
const doTipo = t => [...arquivos].filter(([, a]) => !a.mimeType.includes("folder") === (t === "arquivo")).map(([id]) => caminho(id)).sort();

const ELIAS = { nome: "Pr. Elias Torres Rosa", cargo: "Diretor de Missões Sul, Sudeste e Centro Oeste" };
const JOSE = { nome: "Pr. José Dirane", cargo: "Supervisor Regional" };
const viagemE = { id: "v1", criado: Date.UTC(2026, 9, 15, 12) };

// ---- regras ----
assert(grupoDe(ELIAS) === "Diretores" && grupoDe(JOSE) === "Supervisores" && grupoDe({ nome: "X", financeiro: { categoria: "VIAGENS E ESTADIAS DE MISSIONÁRIOS" } }) === "Missionários", "group folder from role");
assert(nomeComprovante([{ n: 2, data: "2026-10-16", favorecido: "WMS Supermercados do Brasil Ltda", despesa: "Alimentação", valor: 25.98 }], "image/jpeg")
  === "2026-10-16 - Nº 2 - WMS Supermercados do Brasil Ltda - Alimentação - R$ 25,98.jpg", "receipt file name");
assert(nomeComprovante([], "image/jpeg", "IMG_001.jpeg") === "Não lido - IMG_001.jpg", "unread file name");

// ---- sem conexão nada entra na fila ----
assert(await arquivarComprovante(ctx, { viajante: ELIAS, viagem: viagemE, arqId: "foto1", mime: "image/jpeg", itens: [] }) === false && !dados.has("google:fila"), "nothing queued before connecting");

// ---- conectar ----
const url = new URL(await urlConectar(ctx, "https://relatorio.exemplo"));
assert(url.origin === "https://accounts.google.com" && url.searchParams.get("scope") === "https://www.googleapis.com/auth/drive.file" && url.searchParams.get("access_type") === "offline"
  && url.searchParams.get("redirect_uri") === "https://relatorio.exemplo/api/admin/google/retorno", "consent URL asks only for drive.file, offline");
const state = url.searchParams.get("state");
const volta = (q) => new URL("https://relatorio.exemplo/api/admin/google/retorno?" + new URLSearchParams(q));
assert((await concluirConexao(ctx, "https://relatorio.exemplo", volta({ code: "bom", state: "1." + "0".repeat(32) }))).erro, "forged state refused");
assert((await concluirConexao(ctx, "https://relatorio.exemplo", volta({ code: "ruim", state }))).erro && !dados.has("google:conta"), "bad code refused");
assert((await concluirConexao(ctx, "https://relatorio.exemplo", volta({ code: "bom", state }))).ok && dados.get("google:conta").refresh === "r1", "account connected and refresh token stored");
agora += 11 * 60e3;
assert((await concluirConexao(ctx, "https://relatorio.exemplo", volta({ code: "bom", state }))).erro, "expired state refused");

// ---- notas e relatório ----
await arquivarComprovante(ctx, { viajante: ELIAS, viagem: viagemE, arqId: "foto1", mime: "image/jpeg", itens: [{ n: 1, data: "2026-10-15", favorecido: "Auto Posto Avenida Guará", despesa: "Abastecimento", valor: 258.26 }] });
await arquivarComprovante(ctx, { viajante: ELIAS, viagem: viagemE, arqId: "foto2", mime: "image/jpeg", itens: [{ n: 2, data: "2026-10-16", favorecido: "WMS", despesa: "Alimentação", valor: 25.98 }, { n: 3, data: "2026-10-16", favorecido: "WMS", despesa: "Alimentação", valor: 4 }] });
await arquivarComprovante(ctx, { viajante: JOSE, viagem: { id: "v2", criado: Date.UTC(2026, 9, 18) }, arqId: "foto3", mime: "image/png", itens: [], original: "tremida.png" });
assert(dados.get("google:fila").length === 3 && agendado === 0, "uploads queued and alarm scheduled");
assert(await processarDrive(ctx, fontes) === 3 && dados.get("google:fila").length === 0, "queue processed");
assert(JSON.stringify(doTipo("arquivo")) === JSON.stringify([
  "Relatórios de Viagem / Diretores / Pr. Elias Torres Rosa / Em andamento - desde 2026-10-15 / 2026-10-15 - Nº 1 - Auto Posto Avenida Guará - Abastecimento - R$ 258,26.jpg",
  "Relatórios de Viagem / Diretores / Pr. Elias Torres Rosa / Em andamento - desde 2026-10-15 / 2026-10-16 - Nº 2, 3 - WMS - Alimentação - R$ 29,98.jpg",
  "Relatórios de Viagem / Supervisores / Pr. José Dirane / Em andamento - desde 2026-10-18 / Não lido - tremida.png",
]), "files land in Relatórios de Viagem / group / person / trip: " + JSON.stringify(doTipo("arquivo")));
assert(doTipo("pasta").filter(p => p === "Relatórios de Viagem").length === 1, "root folder created once");

const rel = { id: "v1", relId: "r1", destino: "Cuiabá", estado: "MT", saida: "2026-10-15", retorno: "2026-10-19", assinatura: ELIAS, financeiro: {} };
await arquivarRelatorio(ctx, rel, "Relatorio de Despesas de Viagem - Cuiaba - 15-10-2026.pdf");
await processarDrive(ctx, fontes);
assert(doTipo("arquivo").includes("Relatórios de Viagem / Diretores / Pr. Elias Torres Rosa / 2026-10-15 a 2026-10-19 - Cuiabá MT / Relatorio de Despesas de Viagem - Cuiaba - 15-10-2026.pdf")
  && doTipo("arquivo").some(p => p.includes("2026-10-15 a 2026-10-19 - Cuiabá MT / 2026-10-15 - Nº 1")), "sent report renames the trip folder and adds the PDF");

// ---- falha do Google: tenta de novo depois ----
falharProxima = 1;
await arquivarComprovante(ctx, { viajante: ELIAS, viagem: { id: "v3", criado: agora }, arqId: "foto1", mime: "image/jpeg", itens: [] });
await processarDrive(ctx, fontes);
let fila = dados.get("google:fila");
assert(fila.length === 1 && fila[0].tentativas === 1 && agendado === 60e3, "Google error keeps it queued with a retry");
assert(await processarDrive(ctx, fontes) === 0, "waits before retrying");
agora += 61e3;
await processarDrive(ctx, fontes);
assert(dados.get("google:fila").length === 0 && doTipo("arquivo").some(p => p.includes("Não lido - foto.jpg")), "retry uploads it");

// ---- pasta apagada no Drive: recria ----
const pastaV1 = dados.get("google:pastas")["viagem:v1"];
for (const [id, a] of [...arquivos]) if (id === pastaV1 || a.parents[0] === pastaV1) arquivos.delete(id);
arquivos.delete(dados.get("google:pastas")["/Relatórios de Viagem/Diretores/Pr. Elias Torres Rosa"]);
await arquivarComprovante(ctx, { viajante: ELIAS, viagem: viagemE, arqId: "foto2", mime: "image/jpeg", itens: [{ n: 9, data: "2026-10-17", favorecido: "Padaria", despesa: "Alimentação", valor: 9 }] });
await processarDrive(ctx, fontes);
assert(dados.get("google:fila").length === 0 && doTipo("arquivo").some(p => p.startsWith("Relatórios de Viagem / Diretores / Pr. Elias Torres Rosa / ") && p.endsWith("Nº 9 - Padaria - Alimentação - R$ 9,00.jpg")), "deleted folders are recreated");

// ---- foto descartada antes de subir ----
await arquivarComprovante(ctx, { viajante: ELIAS, viagem: viagemE, arqId: "sumiu", mime: "image/jpeg", itens: [] });
const antes = arquivos.size;
await processarDrive(ctx, fontes);
assert(dados.get("google:fila").length === 0 && arquivos.size === antes, "discarded photo is skipped");

// ---- acesso retirado: guarda a fila até reconectar ----
refreshValido = false; dados.delete("google:acesso");
await arquivarComprovante(ctx, { viajante: ELIAS, viagem: viagemE, arqId: "foto1", mime: "image/jpeg", itens: [] });
await processarDrive(ctx, fontes);
let sit = await situacaoDrive(ctx);
assert(!sit.conectado && sit.expirou && sit.pendentes === 1 && dados.get("google:fila")[0].tentativas === 0, "revoked access keeps the queue: " + JSON.stringify(sit));
refreshValido = true;
const st2 = new URL(await urlConectar(ctx, "https://relatorio.exemplo")).searchParams.get("state");
await concluirConexao(ctx, "https://relatorio.exemplo", volta({ code: "bom", state: st2 }));
await processarDrive(ctx, fontes);
sit = await situacaoDrive(ctx);
assert(sit.conectado && sit.pendentes === 0 && /^https:\/\/drive\.google\.com\/drive\/folders\/p\d+$/.test(sit.pasta), "reconnecting sends what was waiting: " + JSON.stringify(sit));

await desconectar(ctx);
assert(!(await situacaoDrive(ctx)).conectado && chamadas.includes("POST /revoke"), "disconnect revokes and forgets the account");

console.log(failed ? `\n${failed} teste(s) falharam` : "\nTodos os testes do Google Drive passaram.");
process.exit(failed ? 1 : 0);
