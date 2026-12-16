// Testes do site do relatório de viagem (viagem/site.js): link do viajante, envio e painel do administrador.
import { atenderSite, linkViajante, processarFila } from "../viagem/site.js";

let failed = 0;
const assert = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failed++; };
const JPEG = Uint8Array.from(atob("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCABaADwDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDq7u6+yiICGSZ5X2Kke3JO0t/EQOimovttx/0C7v8A76i/+Lovv+PvTf8Ar5P/AKKkq7QBS+23H/QLu/8AvqL/AOLo+23H/QLu/wDvqL/4urtFAFL7bcf9Au7/AO+ov/i6Pttx/wBAu7/76i/+Lq7RQBnzanJbwyTS6bdrHGpZjuiOABk/x1oVS1n/AJAt/wD9e0n/AKCau0AUr7/j703/AK+T/wCipKu1Svv+PvTf+vk/+ipKu0AFFFFABRRRQBS1n/kC3/8A17Sf+gmrtUtZ/wCQLf8A/XtJ/wCgmrtAFK+/4+9N/wCvk/8AoqSrtUr7/j703/r5P/oqSqmo3k0N3Okc0iFII2jRYwULlnHzHBwOB3HegDYorCN9ex6neROwVliJhidflb/WEEN64UZz7+lXtPuHknmhd5XCIjhpY9jZbcCMYHHy/rQBfooooApaz/yBb/8A69pP/QTV2qWs/wDIFv8A/r2k/wDQTV2gClff8fem/wDXyf8A0VJU8lrDKZS6ZMqCN+Tyozgf+PGoL7/j703/AK+T/wCipKu0AUxplqLqS4KFmdcFWYlR97JA9TuP5n1OZre2itlIiUjPUsxYn8TzU1FABRRRQBS1n/kC3/8A17Sf+gmrtUtZ/wCQLf8A/XtJ/wCgmrtAFK+/4+9N/wCvk/8AoqSrtUr7/j703/r5P/oqSrtABRRRQAUUUUAUtZ/5At//ANe0n/oJq7VLWf8AkC3/AP17Sf8AoJq7QBS1FZd9nLDA83kzFmVCoODG6/xEDqw70fbbj/oF3f8A31F/8XV2igCl9tuP+gXd/wDfUX/xdH224/6Bd3/31F/8XV2igCl9tuP+gXd/99Rf/F0fbbj/AKBd3/31F/8AF1dooAytQmurrT7m3j0y6DyxOilniwCQRz89atFFAH//2Q=="), c => c.charCodeAt(0));

const ELIAS = { telefones: ["65 99999-0000"], nome: "Pr. Elias Torres Rosa", cargo: "Diretor de Missões", quem: "Pr. Elias Torres Rosa e Esposa",
  visto_nome: "Pr. Joel Moreira dos Santos", visto_cargo: "Diretor Nacional de Missões", financeiro: { centro_custo: "Missões" } };
const ANA = { id: "ana", nome: "Pra. Ana", telefones: [] };
const env = { VIAJANTES: JSON.stringify([ELIAS, ANA]), WEBHOOK_TOKEN: "segredo-de-teste-123", ADMIN_SENHA: "senha-forte-do-admin" };

const dados = new Map();
let agora = Date.UTC(2026, 9, 20, 15);
const leituras = [], proximas = [];
let agendado = null;
const ctx = {
  agendar: async ms => { agendado = ms; },
  env,
  store: { get: async k => structuredClone(dados.get(k)), put: async (k, v) => void dados.set(k, structuredClone(v)), delete: async k => void dados.delete(k) },
  ia: { ler: async a => {
    leituras.push(a);
    const p = proximas.shift();
    if (p) return p();
    return { lancamentos: [{ data: "2026-10-16", doc: "92487", cnpj: "93209765054047", favorecido: "WMS Supermercados do Brasil Ltda", despesa: "Alimentação", valor: 25.98 }], problema: "" };
  } },
  agora: () => agora,
};
const B = "https://relatorio.exemplo";
async function req(caminho, { method = "GET", json, body, headers = {}, cookie } = {}) {
  const h = { ...headers };
  if (method !== "GET" && !("X-Relatorio" in h)) h["X-Relatorio"] = "1";
  if (json) h["Content-Type"] = "application/json";
  if (cookie) h.Cookie = cookie;
  const r = await atenderSite(ctx, new Request(B + caminho, { method, headers: h, body: json ? JSON.stringify(json) : body }));
  return r;
}
const corpo = async r => r.headers.get("Content-Type")?.includes("json") ? r.json() : new Uint8Array(await r.arrayBuffer());

const tElias = await linkViajante(env, ELIAS), tAna = await linkViajante(env, ANA);
assert(/^[a-f0-9]{24}$/.test(tElias) && tElias !== tAna && tElias === await linkViajante(env, ELIAS), "stable personal links per traveler");
assert(tElias !== await linkViajante(env, { ...ELIAS, versao_link: 2 }), "versao_link rotates the link");

// ---- páginas ----
let r = await req("/v/" + tElias);
assert(r.status === 200 && r.headers.get("Referrer-Policy") === "no-referrer" && /script-src 'self'/.test(r.headers.get("Content-Security-Policy")) && (await r.text()).includes("Enviar relatório"), "traveler page with security headers");
r = await req("/admin");
assert(r.status === 200 && (await r.text()).includes("Painel do financeiro"), "admin page");
assert((await req("/viajante.js")).headers.get("Content-Type").startsWith("text/javascript") && (await req("/estilo.css")).status === 200, "static assets");
assert(await atenderSite(ctx, new Request(B + "/outra")) === null, "other paths are not the site");

// ---- viajante ----
const V = "/api/v/" + tElias + "/";
r = await req("/api/v/" + "0".repeat(24) + "/estado");
assert(r.status === 404, "unknown link refused");
let j = await corpo(await req(V + "estado"));
assert(j.viajante.nome === "Pr. Elias Torres Rosa" && j.viagem === null && j.categorias.includes("Pedágio") && j.ufs.includes("MT"), "initial state");

r = await req(V + "cabecalho", { method: "PUT", json: { destino: "Cuiabá" }, headers: { "X-Relatorio": "" } });
assert(r.status === 403, "changes without the site header are refused (CSRF)");
r = await req(V + "cabecalho", { method: "PUT", json: { estado: "XX" } });
assert(r.status === 400, "invalid state refused");
r = await req(V + "cabecalho", { method: "PUT", json: { saida: "2026-10-19", retorno: "2026-10-15" } });
assert(r.status === 400, "return before departure refused");
j = await corpo(await req(V + "cabecalho", { method: "PUT", json: { destino: "Cuiabá", estado: "MT", motivo: "Ministrar no COMAE", saida: "2026-10-15", retorno: "", adiantado: "500" } }));
assert(j.viagem.destino === "Cuiabá" && j.viagem.adiantado === 500 && j.viagem.falta.join() === "quem,retorno", "header saved, missing fields listed: " + j.viagem.falta);

r = await req(V + "comprovante?obs=" + encodeURIComponent("Para dinâmica") + "&nome=nota.jpg", { method: "POST", body: JPEG, headers: { "Content-Type": "image/jpeg" } });
j = await corpo(r);
assert(r.status === 202 && j.viagem.pendentes.length === 1 && j.viagem.itens.length === 0 && agendado === 0 && leituras.length === 0, "photo is received at once and queued for reading");
r = await req(V + "enviar", { method: "POST" });
assert(r.status === 400 && /Aguarde/.test((await corpo(r)).erro), "cannot send while photos are being read");
assert(await processarFila(ctx) === 1, "background reading processes the queue");
j = await corpo(await req(V + "estado"));
assert(j.viagem.pendentes.length === 0 && j.viagem.itens.length === 1 && j.viagem.itens[0].n === 1 && j.viagem.itens[0].obs === "Para dinâmica" && j.viagem.total === 25.98, "entry created automatically after reading");
assert(!("cnpj" in j.viagem.itens[0]), "traveler view does not carry the CNPJ");
assert(leituras[0].arquivo.mime === "image/jpeg" && leituras[0].viagem.destino === "Cuiabá", "reader gets the photo and trip");
assert(dados.get("fila").length === 0, "queue emptied");
await req(V + "comprovante?nome=de-novo.jpg", { method: "POST", body: JPEG, headers: { "Content-Type": "image/jpeg" } });
await processarFila(ctx);
j = await corpo(await req(V + "estado"));
assert(j.viagem.itens.length === 1 && /repetida/.test(j.viagem.avisos[0]) && /nº 1/.test(j.viagem.avisos[0]), "same receipt twice is flagged as repeated: " + j.viagem.avisos);
j = await corpo(await req(V + "avisos/lidos", { method: "POST" }));
assert(j.viagem.avisos.length === 0, "warnings dismissed");

// foto ilegível → fica em "não consegui ler", com tentar de novo
proximas.push(() => ({ lancamentos: [], problema: "A foto está tremida." }));
j = await corpo(await req(V + "comprovante?nome=tremida.jpg", { method: "POST", body: JPEG, headers: { "Content-Type": "image/jpeg" } }));
const tremida = j.recebido;
await processarFila(ctx);
j = await corpo(await req(V + "estado"));
assert(j.viagem.falhas.length === 1 && j.viagem.falhas[0].problema === "A foto está tremida." && j.viagem.itens.length === 1, "unreadable photo is listed with the reason");
assert((await req(V + "comprovante/" + tremida)).status === 200, "traveler can see the unreadable photo");
r = await req(V + "enviar", { method: "POST" });
assert(r.status === 400 && /não pôde ser lida/.test((await corpo(r)).erro), "cannot send with unread photos");
ctx.env.ANTHROPIC_API_KEY = "sk-ant-teste";
proximas.push(() => { throw Object.assign(new Error("400 sobrecarga"), { status: 400, error: { type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low (sk-ant-api03-abc)" } } }); });
j = await corpo(await req(V + "falha/" + tremida + "/tentar", { method: "POST" }));
assert(j.viagem.falhas.length === 0 && j.viagem.pendentes.length === 1, "retry puts it back in the queue");
await processarFila(ctx);
j = await corpo(await req(V + "estado"));
assert(j.viagem.pendentes.length === 1 && agendado === 30e3, "API error keeps it queued and schedules a retry");
assert(await processarFila(ctx) === 0, "waits before retrying");
{
  const { situacaoLeitura } = await import("../viagem/site.js");
  const l = await situacaoLeitura(ctx.store);
  assert(l.ultima_falha?.codigo === 400 && l.ultima_falha.tipo === "invalid_request_error" && /credit balance/.test(l.ultima_falha.mensagem) && !/abc/.test(l.ultima_falha.mensagem), "reading failure recorded without the key");
}
agora += 61e3;
proximas.push(() => ({ lancamentos: [{ data: "2026-10-15", doc: "143135", cnpj: "48539282000126", favorecido: "Auto Posto Avenida Guará", despesa: "Abastecimento", valor: 258.26 }], problema: "" }));
await processarFila(ctx);
j = await corpo(await req(V + "estado"));
assert(j.viagem.pendentes.length === 0 && j.viagem.itens.length === 2 && j.viagem.itens[0].favorecido === "Auto Posto Avenida Guará", "retry reads and enters it");
assert((await (await import("../viagem/site.js")).situacaoLeitura(ctx.store)).ultima_falha === null, "a good reading clears the warning");
delete ctx.env.ANTHROPIC_API_KEY;
proximas.push(() => { throw new Error("Falta a chave do Claude: configure no painel do financeiro."); });
j = await corpo(await req(V + "comprovante", { method: "POST", body: JPEG, headers: { "Content-Type": "image/jpeg" } }));
const semChave = j.recebido;
await processarFila(ctx);
j = await corpo(await req(V + "estado"));
assert(j.viagem.pendentes.length === 0 && /ainda não foi ligada/.test(j.viagem.falhas.find(f => f.id === semChave)?.problema), "without the Claude key: says so at once, no retries");
await req(V + "falha/" + semChave, { method: "DELETE" });
await req(V + "item/" + j.viagem.itens[0].n, { method: "DELETE" });
proximas.push(() => ({ lancamentos: [], problema: "Não é comprovante." }));
j = await corpo(await req(V + "comprovante", { method: "POST", body: JPEG, headers: { "Content-Type": "image/jpeg" } }));
const lixo = j.recebido;
await processarFila(ctx);
j = await corpo(await req(V + "falha/" + lixo, { method: "DELETE" }));
assert(j.viagem.falhas.length === 0 && !dados.has("arq:" + lixo) && (await req(V + "comprovante/" + lixo)).status === 404, "discarded photo is deleted");

// não deu para ler → o viajante preenche à mão, ligado à mesma foto
proximas.push(() => ({ lancamentos: [], problema: "A foto está escura." }));
j = await corpo(await req(V + "comprovante?obs=" + encodeURIComponent("Café da equipe"), { method: "POST", body: JPEG, headers: { "Content-Type": "image/jpeg" } }));
const escura = j.recebido;
await processarFila(ctx);
r = await req(V + "falha/" + escura + "/preencher", { method: "POST", json: { valor: "18,50", despesa: "Alimentação" } });
assert(r.status === 400 && /quem recebeu, data/.test((await corpo(r)).erro), "manual fill asks for the missing fields");
j = await corpo(await req(V + "falha/" + escura + "/preencher", { method: "POST", json: { valor: "18,50", despesa: "Alimentação", favorecido: "Padaria Pão Quente", data: "2026-10-17", doc: "321" } }));
let man = j.viagem.itens.find(i => i.favorecido === "Padaria Pão Quente");
assert(j.viagem.falhas.length === 0 && man && man.valor === 18.5 && man.comprovante === escura && man.obs === "Café da equipe" && man.faltando.length === 0
  && (await req(V + "comprovante/" + escura)).status === 200, "hand-filled entry is linked to the photo");
await req(V + "item/" + man.n, { method: "DELETE" });

// leitura parcial: lança e pede o que faltou
proximas.push(() => ({ lancamentos: [{ data: "", doc: "55", cnpj: "", favorecido: "", despesa: "Alimentação", valor: 7 }], problema: "" }));
await req(V + "comprovante", { method: "POST", body: JPEG, headers: { "Content-Type": "image/jpeg" } });
await processarFila(ctx);
j = await corpo(await req(V + "estado"));
const parc = j.viagem.itens.find(i => i.doc === "55");
assert(parc && parc.faltando.join() === "data,favorecido", "partly read entry lists what to fill by hand");
r = await req(V + "enviar", { method: "POST" });
assert(r.status === 400 && new RegExp("nº " + parc.n + " \\(a data e quem recebeu").test((await corpo(r)).erro), "cannot send until the missing fields are filled");
j = await corpo(await req(V + "item/" + parc.n, { method: "PATCH", json: { data: "2026-10-17", favorecido: "Lanchonete" } }));
assert(j.viagem.itens.find(i => i.n === parc.n).faltando.length === 0, "filling in clears the request");
await req(V + "item/" + parc.n, { method: "DELETE" });
r = await req(V + "comprovante", { method: "POST", body: new Uint8Array([1, 2]), headers: { "Content-Type": "text/html" } });
assert(r.status === 400, "other file types refused");
j = await corpo(await req(V + "estado"));
const foto = j.viagem.itens[0].comprovante;
r = await req(V + "comprovante/" + foto);
assert(r.status === 200 && r.headers.get("Content-Type") === "image/jpeg", "traveler sees own receipt photo");
assert((await req("/api/v/" + tAna + "/comprovante/" + foto)).status === 404, "another traveler cannot see it");

// cabeçalho tirado das notas (viajante que não preencheu nada)
const VA = "/api/v/" + tAna + "/";
const nota = (data, cidade, uf, valor) => () => ({ lancamentos: [{ data, doc: String(valor * 100), cnpj: "", favorecido: "Loja " + valor, despesa: "Alimentação", valor, cidade, uf }], problema: "" });
proximas.push(nota("2026-10-15", "Guarulhos", "SP", 10), nota("2026-10-16", "Cuiabá", "MT", 11), nota("2026-10-17", "Cuiabá", "MT", 12), nota("2026-10-19", "Guarulhos", "SP", 13));
for (let k = 0; k < 4; k++) await req(VA + "comprovante", { method: "POST", body: JPEG, headers: { "Content-Type": "image/jpeg" } });
await processarFila(ctx);
j = (await corpo(await req(VA + "estado"))).viagem;
assert(j.itens.length === 4 && j.destino === "Cuiabá" && j.estado === "MT" && j.saida === "2026-10-15" && j.retorno === "2026-10-19" && j.auto.join() === "saida,retorno,destino,estado",
  "destination and dates come from the receipts: " + JSON.stringify([j.destino, j.estado, j.saida, j.retorno, j.auto]));
await req(VA + "cabecalho", { method: "PUT", json: { destino: "Várzea Grande" } });
proximas.push(nota("2026-10-18", "Rondonópolis", "MT", 14), nota("2026-10-18", "Rondonópolis", "MT", 15), nota("2026-10-18", "Rondonópolis", "MT", 16));
for (let k = 0; k < 3; k++) await req(VA + "comprovante", { method: "POST", body: JPEG, headers: { "Content-Type": "image/jpeg" } });
await processarFila(ctx);
j = (await corpo(await req(VA + "estado"))).viagem;
assert(j.itens.length === 7 && j.destino === "Várzea Grande" && j.estado === "MT", "a typed destination is not replaced");
await req(VA + "descartar", { method: "POST" });

j = await corpo(await req(V + "lancar", { method: "POST", json: { data: "2026-10-19", valor: "56,08", despesa: "Pedágio", doc: "QOX2H61", favorecido: "ConectCar - Tag de Pedágio" } }));
const nm = j.lancados[0].n;
assert(nm > 1 && j.lancados.length === 1 && j.viagem.total === 82.06, "manual entry");
r = await req(V + "lancar", { method: "POST", json: { valor: "abc", despesa: "Pedágio" } });
assert(r.status === 400, "manual entry needs value and category");

j = await corpo(await req(V + "item/" + nm, { method: "PATCH", json: { valor: "56,10", data: "2026-10-18", favorecido: "ConectCar" } }));
const i2 = j.viagem.itens.find(i => i.n === nm);
assert(i2.valor === 56.1 && i2.data === "2026-10-18" && i2.favorecido === "ConectCar", "edit entry");
r = await req(V + "item/" + nm, { method: "PATCH", json: { despesa: "Foguete" } });
assert(r.status === 400, "invalid category refused");
j = await corpo(await req(V + "item/" + nm, { method: "PATCH", json: { data: "2026-12-25" } }));
assert(j.viagem.itens.find(i => i.n === nm).foraDoPeriodo === false && j.viagem.retorno === "2026-12-25" && j.viagem.auto.includes("retorno") && !j.viagem.auto.includes("saida"),
  "empty return date follows the receipts, typed departure stays: " + JSON.stringify([j.viagem.saida, j.viagem.retorno, j.viagem.auto]));

r = await req(V + "previa.pdf");
const pdf = new TextDecoder("latin1").decode(await corpo(r));
assert(r.status === 200 && r.headers.get("Content-Type") === "application/pdf" && pdf.startsWith("%PDF") && /\/Count 2\b/.test(pdf), "preview PDF with the photo page");

r = await req(V + "enviar", { method: "POST" });
assert(r.status === 400 && /: quem\.$/.test((await corpo(r)).erro), "cannot send with incomplete header");
j = await corpo(await req(V + "cabecalho", { method: "PUT", json: { quem: "Pr. Elias Torres Rosa e Esposa", retorno: "2026-10-19", descricao: "Viagem para Cuiabá." } }));
assert(j.viagem.itens.find(i => i.n === nm).foraDoPeriodo === true, "date far outside the trip is flagged");
await req(V + "item/" + nm, { method: "PATCH", json: { data: "2026-10-19" } });
j = await corpo(await req(V + "enviar", { method: "POST" }));
const relId = j.relId;
assert(j.ok && /^[a-f0-9]{16}$/.test(relId) && !dados.has("viagem:5565999990000"), "report sent and trip cleared");
j = await corpo(await req(V + "estado"));
assert(j.viagem === null && j.enviados.length === 1 && j.enviados[0].total === 82.08, "traveler sees the sent report");
r = await req(V + "r/" + relId + ".pdf");
assert(r.status === 200 && r.headers.get("Content-Type") === "application/pdf", "traveler downloads own PDF");
assert((await req("/api/v/" + tAna + "/r/" + relId + ".pdf")).status === 404, "another traveler cannot download it");
assert((await req("/api/admin/planilha.xls?ids=" + relId)).status === 401, "traveler (no admin session) cannot download the spreadsheet");
assert((await req(V + "planilha.xls")).status === 404, "there is no spreadsheet route for travelers");

// ---- administrador ----
r = await req("/api/admin/relatorios");
assert(r.status === 401, "admin API needs login");
r = await req("/api/admin/entrar", { method: "POST", json: { senha: "errada" } });
assert(r.status === 401 && !r.headers.get("Set-Cookie"), "wrong password");
r = await req("/api/admin/entrar", { method: "POST", json: { senha: "senha-forte-do-admin" }, headers: { "X-Relatorio": "" } });
assert(r.status === 403, "login needs the site header");
r = await req("/api/admin/entrar", { method: "POST", json: { senha: "senha-forte-do-admin" } });
const sc = r.headers.get("Set-Cookie");
assert(r.status === 200 && /HttpOnly/.test(sc) && /Secure/.test(sc) && /SameSite=Strict/.test(sc), "login sets a secure cookie: " + sc);
const ck = sc.split(";")[0];

j = await corpo(await req("/api/admin/relatorios", { cookie: ck }));
assert(j.relatorios.length === 1 && j.relatorios[0].relId === relId && j.relatorios[0].origem === "site" && j.relatorios[0].semCnpj === 1 && j.relatorios[0].nome === "Pr. Elias Torres Rosa", "admin lists the report");
assert(j.viajantes.length === 2 && j.viajantes[0].link === "/v/" + tElias, "admin sees traveler links");
j = await corpo(await req("/api/admin/relatorio/" + relId, { cookie: ck }));
assert(j.relatorio.itens.length === 2 && j.relatorio.itens[0].cnpj === "93209765054047" && j.relatorio.centroCustoPadrao === "Missões" && j.relatorio.categoriaPadrao === "VIAGENS E ESTADIAS DE DIRETORES"
  && /^DESPESA COM .*RELATÓRIO DE VIAGEM PR ELIAS TORRES VIAGEM A CUIABÁ$/.test(j.relatorio.itens[0].descricao), "admin report detail has CNPJ, category and description: " + JSON.stringify(j.relatorio.itens[0]));

r = await req("/api/admin/relatorio/" + relId, { method: "PATCH", cookie: ck, json: { itens: { [nm]: { cnpj: "16.577.631/0002-98" } } } });
assert(r.status === 400, "invalid CNPJ refused in admin");
r = await req("/api/admin/relatorio/" + relId, { method: "PATCH", cookie: ck, json: { itens: { [nm]: { cnpj: "16.577.631/0002-99" } } }, headers: { "X-Relatorio": "" } });
assert(r.status === 403, "admin changes need the site header (CSRF)");
j = await corpo(await req("/api/admin/relatorio/" + relId, { method: "PATCH", cookie: ck, json: { centroCusto: "Missões Centro Oeste", categoria: "VIAGENS E ESTADIAS DE SUPERVISORES", itens: { [nm]: { cnpj: "16.577.631/0002-99", categoria: "Pedágios" } } } }));
assert(j.relatorio.itens.find(i => i.n === nm).cnpj === "16577631000299" && j.relatorio.itens.find(i => i.n === nm).categoria === "Pedágios" && j.relatorio.centroCusto === "Missões Centro Oeste"
  && j.relatorio.categoria === "VIAGENS E ESTADIAS DE SUPERVISORES" && j.relatorio.itens.find(i => i.n === 1).categoria === "VIAGENS E ESTADIAS DE SUPERVISORES", "admin fixes CNPJ, category and cost center");
j = await corpo(await req("/api/admin/relatorios", { cookie: ck }));
assert(j.relatorios[0].semCnpj === 0, "index updated after fix");

r = await req("/api/admin/planilha.xls?ids=" + relId, { cookie: ck });
const xls = await corpo(r);
const u16 = new TextDecoder("utf-16le").decode(xls) + new TextDecoder("utf-16le").decode(xls.slice(1));
assert(r.status === 200 && r.headers.get("Content-Type") === "application/vnd.ms-excel" && /attachment; filename="Importacao financeiro - Cuiaba - 15-10-2026.xls"/.test(r.headers.get("Content-Disposition"))
  && xls[0] === 0xd0 && u16.includes("Pedágios") && u16.includes("Missões Centro Oeste") && u16.includes("16577631000299"), "admin downloads the spreadsheet with the fixes");
r = await req("/api/admin/planilha.xls?ids=", { cookie: ck });
assert(r.status === 404, "spreadsheet needs a report");
assert((await req("/api/admin/r/" + relId + ".pdf", { cookie: ck })).status === 200 && (await req("/api/admin/comprovante/" + foto, { cookie: ck })).status === 200, "admin downloads PDF and receipt");

j = await corpo(await req("/api/admin/relatorio/" + relId + "/importado", { method: "POST", cookie: ck, json: { importado: true } }));
j = await corpo(await req("/api/admin/relatorios", { cookie: ck }));
assert(j.relatorios[0].importado === agora, "mark as imported");

// ---- configuração e pastores pelo painel ----
ctx.envBase = { ...env };
ctx.testarClaude = async k => { if (k.endsWith("ruim-ruim-ruim")) throw new Error("401 invalid x-api-key"); };
j = await corpo(await req("/api/admin/config", { cookie: ck }));
assert(j.claude.origem === null && j.google.redirecionamento === B + "/api/admin/google/retorno" && j.viajantes === 2, "config view: nothing set, shows redirect URI");
r = await req("/api/admin/config", { method: "PUT", cookie: ck, json: { claude: "chave-errada" } });
assert(r.status === 400, "Claude key format checked");
r = await req("/api/admin/config", { method: "PUT", cookie: ck, json: { claude: "sk-ant-api03-" + "x".repeat(30) + "ruim-ruim-ruim" } });
assert(r.status === 400 && !ctx.env.ANTHROPIC_API_KEY && !dados.get("config")?.ANTHROPIC_API_KEY, "a key that fails the test is not stored");
const CHAVE = "sk-ant-api03-" + "a".repeat(40) + "WXYZ";
r = await req("/api/admin/config", { method: "PUT", cookie: ck, json: { claude: CHAVE, googleId: "123-abc.apps.googleusercontent.com", googleSegredo: "GOCSPX-segredo_teste1" } });
let txt = await r.text();
j = JSON.parse(txt);
assert(r.status === 200 && j.claude.origem === "painel" && j.claude.final === "…WXYZ" && j.google.segredo === true && !txt.includes(CHAVE) && !txt.includes("GOCSPX"), "keys saved, never shown back");
assert(ctx.env.ANTHROPIC_API_KEY === CHAVE && ctx.env.GOOGLE_CLIENT_ID === "123-abc.apps.googleusercontent.com", "keys take effect at once");
r = await req("/api/admin/config", { method: "PUT", cookie: ck, json: { googleId: "nao-e-google" } });
assert(r.status === 400, "Google client ID format checked");
ctx.envBase.GOOGLE_CLIENT_SECRET = "do-github";
r = await req("/api/admin/config", { method: "PUT", cookie: ck, json: { googleSegredo: "outro-segredo-123" } });
assert(r.status === 400, "a GitHub secret cannot be replaced from the panel");
delete ctx.envBase.GOOGLE_CLIENT_SECRET;
j = await corpo(await req("/api/admin/config", { method: "PUT", cookie: ck, json: { googleId: "", googleSegredo: "" } }));
assert(j.google.origem === null && !ctx.env.GOOGLE_CLIENT_ID && !ctx.env.GOOGLE_CLIENT_SECRET, "empty value removes a key");
r = await req("/api/admin/config", { method: "PUT", cookie: "painel=1.2", json: { claude: CHAVE } });
assert(r.status === 401, "config needs the admin session");

r = await req("/api/admin/viajante", { method: "POST", cookie: ck, json: { nome: "X", grupo: "Supervisores" } });
assert(r.status === 400, "pastor name required");
r = await req("/api/admin/viajante", { method: "POST", cookie: ck, json: { nome: "Pr. Marcos Lima", grupo: "Supervisores", telefone: "123" } });
assert(r.status === 400, "bad phone refused");
j = await corpo(await req("/api/admin/viajante", { method: "POST", cookie: ck, json: { nome: "Pr. Marcos Lima", cargo: "Supervisor Regional", grupo: "Supervisores", telefone: "65 98888-1111" } }));
const marcos = j.viajantes.find(v => v.nome === "Pr. Marcos Lima");
assert(marcos && marcos.origem === "painel" && marcos.grupo === "Supervisores" && j.viajantes.find(v => v.nome === ELIAS.nome).origem === "github", "pastor registered in the panel");
j = await corpo(await req("/api/" + marcos.link.slice(1) + "/estado"));
assert(j.viajante?.nome === "Pr. Marcos Lima", "panel pastor's link works");
j = await corpo(await req("/api/admin/viajante/" + marcos.id, { method: "PUT", cookie: ck, json: { nome: "Pr. Marcos Lima Souza", grupo: "Diretores", telefone: "65 97777-2222" } }));
const m2 = j.viajantes.find(v => v.id === marcos.id);
assert(m2.nome === "Pr. Marcos Lima Souza" && m2.grupo === "Diretores" && m2.link === marcos.link && m2.cargo === "Supervisor Regional", "editing keeps the link and other fields");
j = await corpo(await req("/api/admin/viajante/" + marcos.id + "/novo-link", { method: "POST", cookie: ck }));
const m3 = j.viajantes.find(v => v.id === marcos.id);
assert(m3.link !== marcos.link && (await req("/api/" + marcos.link.slice(1) + "/estado")).status === 404 && (await req("/api/" + m3.link.slice(1) + "/estado")).status === 200, "new link replaces the old one");
await req("/api/admin/viajante/" + marcos.id, { method: "DELETE", cookie: ck });
assert((await req("/api/" + m3.link.slice(1) + "/estado")).status === 404, "removed pastor's link stops working");
assert((await req("/api/admin/viajante/" + "f".repeat(16), { method: "DELETE", cookie: ck })).status === 404, "unknown pastor 404");

// ---- quadro atual de diretores e supervisores ----
{
  const { iniciarQuadro, quadroAtual } = await import("../viagem/quadro.js");
  const q = quadroAtual();
  assert(q.length === 10 && q.filter(p => /^Diretor/.test(p.cargo)).length === 3, "roster: 3 directors and 7 supervisors");
  const oeste = q.find(p => p.nome === "Pr. José Roberto Dirane"), nunes = q.find(p => p.nome === "Pr. João Nunes");
  assert(oeste.visto_nome === "Pr. Elias Torres Rosa" && oeste.financeiro.categoria === "VIAGENS E ESTADIAS DE SUPERVISORES" && oeste.diretoria === "Sul, Sudeste e Centro-Oeste", "supervisor approved by his director");
  assert(nunes.financeiro.categoria === "VIAGENS ESTADIAS DO DIRETOR INTERNACIONAL" && nunes.visto_cargo === "Diretor Nacional de Missões", "international director category");
  const m = new Map(), st = { get: async k => m.get(k), put: async (k, v) => void m.set(k, v) };
  assert(await iniciarQuadro(st) === true && m.get("viajantes:painel").length === 10, "roster loaded on first start");
  m.set("viajantes:painel", []);
  assert(await iniciarQuadro(st) === false && m.get("viajantes:painel").length === 0, "roster never reloaded over the panel");
  {
    const { atualizarQuadro } = await import("../viagem/quadro.js");
    const m2 = new Map(), s2 = { get: async k => m2.get(k), put: async (k, v) => void m2.set(k, v) };
    const base = quadroAtual(); base.push({ id: "x", nome: "Pr. Sergio Costa", cargo: "Supervisor" });
    m2.set("viajantes:painel", base);
    assert(await atualizarQuadro(s2) === 3, "adds Joel and Osmarina, marks Sergio approver");
    const l = m2.get("viajantes:painel");
    assert(l.length === 13 && l.filter(v => /Sergio/.test(v.nome)).length === 1, "existing Sergio not duplicated");
    assert(l.find(v => v.id === "x").aprovador === true && l.find(v => /Joel/.test(v.nome)).aprovador === true, "Sergio and Joel approve");
    const osm = l.find(v => /Osmarina/.test(v.nome));
    assert(osm.visto_nome === "Pr. Helionildo Moura" && osm.financeiro.categoria === "VIAGENS E ESTADIAS DE SUPERVISORES" && !osm.aprovador, "Osmarina supervisor in Norte e Nordeste");
    l.splice(l.indexOf(osm), 1);
    assert(await atualizarQuadro(s2) === 0 && m2.get("viajantes:painel").length === 12, "runs once: a removed person is not re-added");
    const m3 = new Map(), s3 = { get: async k => m3.get(k), put: async (k, v) => void m3.set(k, v) };
    await iniciarQuadro(s3); await atualizarQuadro(s3);
    assert(m3.get("viajantes:painel").length === 13, "fresh install gets 13 people");
  }
  // no painel: agrupados por diretoria, diretor primeiro
  const antes = dados.get("viajantes:painel");
  dados.set("viajantes:painel", q); ctx.env.VIAJANTES_PAINEL = q;
  j = await corpo(await req("/api/admin/relatorios", { cookie: ck }));
  const nomes = j.viajantes.map(v => v.nome);
  assert(nomes[0] === "Pr. João Nunes" && nomes[1] === "Pr. Janderson Souza" && nomes.indexOf("Pr. Helionildo Moura") === 6 && nomes.at(-1) === "Pra. Ana", "panel lists by directorate: " + nomes.join(", "));
  assert(j.viajantes[0].grupo === "Diretor Internacional" && j.viajantes[2].grupo === "Diretores" && j.viajantes[3].grupo === "Supervisores" && j.grupos.includes("Diretor Internacional"), "groups shown");
  j = await corpo(await req("/api/admin/viajante/" + oeste.id, { method: "PUT", cookie: ck, json: { telefone: "67 99335-5453" } }));
  const o2 = j.viajantes.find(v => v.id === oeste.id);
  assert(o2.telefone === "5567993355453" && o2.diretoria === "Sul, Sudeste e Centro-Oeste" && o2.grupo === "Supervisores", "adding WhatsApp keeps directorate and group");
  r = await req("/api/admin/viajante/" + oeste.id, { method: "PUT", cookie: ck, json: { diretoria: "Marte" } });
  assert(r.status === 400, "unknown directorate refused");
  dados.set("viajantes:painel", antes); ctx.env.VIAJANTES_PAINEL = antes || [];
}

// ---- entrada do pastor pelo CPF ----
{
  const CPF = "529.982.247-25", CPF2 = "111.444.777-35";
  const entrar = (cpf, ip = "1.1.1.1", headers = {}) => req("/api/entrar", { method: "POST", json: { cpf }, headers: { "CF-Connecting-IP": ip, ...headers } });
  r = await req("/");
  assert(r.status === 200 && (await r.text()).includes("Digite o seu CPF") && (await req("/entrar.js")).status === 200, "home page asks for the CPF");
  j = await corpo(await req("/api/admin/viajante", { method: "POST", cookie: ck, json: { nome: "Pr. Silvano", grupo: "Supervisores", cpf: "123.456.789-00" } }));
  assert(j.erro && /CPF inválido/.test(j.erro), "invalid CPF refused in the panel");
  j = await corpo(await req("/api/admin/viajante", { method: "POST", cookie: ck, json: { nome: "Pr. Silvano", grupo: "Supervisores", cpf: CPF } }));
  const sil = j.viajantes.find(v => v.nome === "Pr. Silvano");
  const guardado = JSON.stringify(dados.get("viajantes:painel"));
  assert(sil.cpf === "25" && !guardado.includes("52998224725") && !guardado.includes(CPF) && !JSON.stringify(j).includes("52998224725"), "CPF stored only as a signature + last 2 digits");
  r = await req("/api/admin/viajante", { method: "POST", cookie: ck, json: { nome: "Pr. Outro", grupo: "Supervisores", cpf: "52998224725" } });
  assert(r.status === 400, "same CPF cannot be used twice");
  j = await corpo(await entrar("52998224725"));
  assert(j.link === sil.link && (await req("/api" + j.link + "/estado")).status === 200, "CPF login opens the pastor's own report");
  assert((await entrar(CPF, "1.1.1.1", { "X-Relatorio": "" })).status === 403, "CPF login needs the site header");
  j = await corpo(await req("/api/admin/viajante/" + sil.id, { method: "PUT", cookie: ck, json: { telefone: "65 99999-1234", cpf: "" } }));
  assert(j.viajantes.find(v => v.id === sil.id).cpf === "25" && (await entrar(CPF)).status === 200, "editing without CPF keeps it");
  await req("/api/admin/viajante/" + sil.id, { method: "PUT", cookie: ck, json: { cpf: CPF2 } });
  assert((await entrar(CPF)).status === 401 && (await entrar(CPF2)).status === 200, "changing the CPF replaces the old one");
  r = await entrar("000.000.000-00", "2.2.2.2");
  assert(r.status === 401 && /inválido/.test((await r.json()).erro), "invalid CPF message");
  r = await entrar("390.533.447-05", "2.2.2.2");
  assert(r.status === 401 && /não cadastrado/.test((await r.json()).erro), "unknown CPF message");
  for (let k = 0; k < 8; k++) await entrar("390.533.447-05", "2.2.2.2");
  assert((await entrar(CPF2, "2.2.2.2")).status === 429 && (await entrar(CPF2, "3.3.3.3")).status === 200, "10 wrong tries block that address for 15 min, not the others");
  agora += 16 * 60e3;
  assert((await entrar(CPF2, "2.2.2.2")).status === 200, "block expires");
  agora -= 16 * 60e3;
  await req("/api/admin/viajante/" + sil.id, { method: "DELETE", cookie: ck });
  assert((await entrar(CPF2)).status === 401, "removed pastor cannot enter");
}

// ---- importar CPFs de uma lista colada ----
{
  const { quadroAtual } = await import("../viagem/quadro.js");
  const dv = b => { const s = [...b].reduce((t, d, i) => t + Number(d) * (b.length + 1 - i), 0) % 11; return s < 2 ? 0 : 11 - s; };
  const gerar = n => { const b = String(100000000 + n * 7919).slice(0, 9); const d1 = dv(b); return b + d1 + dv(b + d1); };
  const fmt = c => c.slice(0, 3) + "." + c.slice(3, 6) + "." + c.slice(6, 9) + "-" + c.slice(9);
  const antes = dados.get("viajantes:painel");
  const q = quadroAtual(); dados.set("viajantes:painel", q); ctx.env.VIAJANTES_PAINEL = q;
  const C = Array.from({ length: 12 }, (_, i) => gerar(i + 1));
  const texto = [
    "João Nunes Santana; " + fmt(C[0]),
    "ELIAS TORRES ROSA DIRETOR REGIONAL MM SÃO PAULO DIRETOR SUL / SUDESTE / CENTRO OESTE " + fmt(C[1]) + " 30/11/2026",
    "Hudson Bezerra Fernandes\t" + fmt(C[2]).replace(".", "..").replace(/\.(\d{3})-/, "..$1-"),
    "SILVANO DA SILVA VIEIRA; " + C[3],
    "Francisco José Pinheiro Oliveira; " + fmt(C[4]),
    "Francisco José Pinheiro Oliveira; " + fmt(C[4]),
    "Osmarina Martins de Sena; " + fmt(C[5]),
    "Linha sem CPF nenhum",
    "João Carlos de Souza; 123.456.789-00",
  ].join("\n");
  r = await req("/api/admin/viajantes/importar", { method: "POST", cookie: ck, json: { texto, nomes: true } });
  j = await r.json();
  assert(r.status === 200 && j.atualizados.length === 5, "5 pastors updated from the list: " + (j.atualizados || []).join(", "));
  assert(j.fora.some(f => /Osmarina/i.test(f)) && j.ignoradas.length === 2, "people outside the roster and lines without a valid CPF are reported");
  const nunes = j.viajantes.find(v => /Nunes/.test(v.nome)), sup = j.viajantes.find(v => v.nome === "Pr. Janderson Souza");
  assert(nunes.nome === "Pr. João Nunes Santana" && nunes.cpf === C[0].slice(-2), "full name and CPF set: " + nunes.nome);
  assert(sup.visto_nome === "Pr. João Nunes Santana" && j.viajantes.find(v => /Silvano/.test(v.nome)).nome === "Pr. Silvano da Silva Vieira", "approvals follow the director's new name; title case keeps connectors");
  assert(j.viajantes.find(v => /Elias/.test(v.nome)).nome === "Pr. Elias Torres Rosa", "raw payroll line sets the CPF without a bad name");
  assert(!JSON.stringify(dados.get("viajantes:painel")).includes(C[0]), "imported CPFs are not stored");
  assert((await corpo(await req("/api/entrar", { method: "POST", json: { cpf: fmt(C[2]) }, headers: { "CF-Connecting-IP": "9.9.9.9" } }))).nome === "Pr. Hudson Bezerra Fernandes", "CPF written with a double dot still works");
  r = await req("/api/admin/viajantes/importar", { method: "POST", cookie: ck, json: { texto: "Pr. Silvano; " + fmt(C[0]) } });
  assert(r.status === 200 && (await r.json()).fora.length === 1, "a CPF already used by another pastor is refused");
  assert((await req("/api/admin/viajantes/importar", { method: "POST", cookie: "x=1", json: { texto } })).status === 401, "import needs the admin session");
  dados.set("viajantes:painel", antes); ctx.env.VIAJANTES_PAINEL = antes || [];
}

// ---- aprovação dos relatórios (ex.: Pr. Joel, Diretor Nacional) ----
{
  const JOEL = "111.444.777-35";
  j = await corpo(await req("/api/admin/viajante", { method: "POST", cookie: ck, json: { nome: "Pr. Joel Moreira dos Santos", cargo: "Diretor Nacional de Missões", grupo: "Diretores", cpf: JOEL, aprovador: true } }));
  const joelPainel = j.viajantes.find(v => v.nome === "Pr. Joel Moreira dos Santos");
  assert(joelPainel.aprovador === true, "panel marks the approver");
  const J = "/api" + (await corpo(await req("/api/entrar", { method: "POST", json: { cpf: JOEL }, headers: { "CF-Connecting-IP": "7.7.7.7" } }))).link + "/";
  j = await corpo(await req(J + "estado"));
  assert(j.viajante.aprovador === true, "approver flag in his page state");
  assert((await req(V + "aprovacoes")).status === 404 && (await req(V + "aprovacoes/" + relId + ".pdf")).status === 404, "a normal pastor cannot see other reports");
  j = await corpo(await req(J + "aprovacoes"));
  assert(j.relatorios.length >= 1 && j.relatorios.some(x => x.relId === relId && x.nome === "Pr. Elias Torres Rosa" && x.aprovacao === null), "approver sees everyone's reports");
  r = await req(J + "aprovacoes/" + relId + ".pdf");
  assert(r.status === 200 && r.headers.get("Content-Type") === "application/pdf", "approver opens the PDF");
  r = await req(J + "aprovacoes/" + relId, { method: "POST", json: { decisao: "reprovado" } });
  assert(r.status === 400, "not approving needs a reason");
  r = await req(J + "aprovacoes/" + relId, { method: "POST", json: { decisao: "aprovado" }, headers: { "X-Relatorio": "" } });
  assert(r.status === 403, "decision needs the site header");
  r = await req(V + "aprovacoes/" + relId, { method: "POST", json: { decisao: "aprovado" } });
  assert(r.status === 404, "a normal pastor cannot approve");
  r = await req(J + "aprovacoes/" + relId, { method: "POST", json: { decisao: "reprovado", obs: "Falta a nota do hotel" } });
  assert(r.status === 200, "approver can refuse with a reason");
  j = await corpo(await req(V + "estado"));
  assert(j.enviados.find(x => x.relId === relId).aprovacao.obs === "Falta a nota do hotel", "pastor sees the reason");
  j = await corpo(await req(J + "aprovacoes/" + relId, { method: "POST", json: { decisao: "aprovado" } }));
  assert(j.aprovacao.decisao === "aprovado" && j.aprovacao.nome === "Pr. Joel Moreira dos Santos" && j.aprovacao.data === "2026-10-20", "approve after correction");
  j = await corpo(await req("/api/admin/relatorios", { cookie: ck }));
  assert(j.relatorios.find(x => x.relId === relId).aprovacao.decisao === "aprovado", "finance panel shows the approval");
  j = await corpo(await req("/api/admin/relatorio/" + relId, { cookie: ck }));
  assert(j.relatorio.aprovacao.nome === "Pr. Joel Moreira dos Santos", "finance detail shows who approved");
  const pdfTxt = new TextDecoder("latin1").decode(new Uint8Array(await (await req("/api/admin/r/" + relId + ".pdf", { cookie: ck })).arrayBuffer()));
  const hx = t => "<" + [...new TextEncoder().encode(t)].map(c => c.toString(16).padStart(2, "0")).join("") + ">";
  assert(pdfTxt.includes(hx("VISTOS: APROVADO PELO SITE")) && pdfTxt.includes(hx("Pr. Joel Moreira dos Santos")) && pdfTxt.includes(hx("DATA: 20/10/2026")), "approved PDF carries the approval in VISTOS");
  j = await corpo(await req("/api/admin/viajante/" + joelPainel.id, { method: "PUT", cookie: ck, json: { aprovador: false } }));
  assert((await req(J + "aprovacoes")).status === 404, "removing the role closes the list");
  // excluir um relatório (ex.: o de teste)
  r = await req("/api/admin/relatorio/" + relId, { method: "DELETE", cookie: ck, headers: { "X-Relatorio": "" } });
  assert(r.status === 403, "deleting a report needs the site header");
  assert((await req("/api/admin/relatorio/" + relId, { method: "DELETE" })).status === 401, "deleting a report needs the admin login");
  r = await req("/api/admin/relatorio/" + relId, { method: "DELETE", cookie: ck });
  assert(r.status === 200, "admin deletes a report");
  j = await corpo(await req("/api/admin/relatorios", { cookie: ck }));
  assert(!j.relatorios.some(x => x.relId === relId), "deleted report leaves the panel");
  j = await corpo(await req(V + "estado"));
  assert(!j.enviados.some(x => x.relId === relId), "deleted report leaves the pastor's page");
  assert((await req("/api/admin/relatorio/" + relId, { cookie: ck })).status === 404, "deleted report is gone");
  await req("/api/admin/viajante/" + joelPainel.id, { method: "DELETE", cookie: ck });
}

// sessões: cookie adulterado, expirado e sair
const [exp, sig] = ck.split("=")[1].split(".");
assert((await req("/api/admin/relatorios", { cookie: "painel=" + (Number(exp) + 9e9) + "." + sig })).status === 401, "tampered cookie refused");
agora += 13 * 3600e3;
assert((await req("/api/admin/relatorios", { cookie: ck })).status === 401, "session expires after 12 h");
r = await req("/api/admin/sair", { method: "POST", cookie: ck });
assert(r.status === 401, "expired session cannot do anything");

// limite de tentativas de senha
for (let i = 0; i < 5; i++) await req("/api/admin/entrar", { method: "POST", json: { senha: "x" + i } });
r = await req("/api/admin/entrar", { method: "POST", json: { senha: "senha-forte-do-admin" } });
assert(r.status === 429, "blocked after 5 wrong passwords");
agora += 16 * 60e3;
r = await req("/api/admin/entrar", { method: "POST", json: { senha: "senha-forte-do-admin" } });
assert(r.status === 200, "unblocked after 15 minutes");

// sem ADMIN_SENHA o painel não abre
const semSenha = { ...ctx, env: { ...env, ADMIN_SENHA: "" } };
r = await atenderSite(semSenha, new Request(B + "/api/admin/entrar", { method: "POST", headers: { "X-Relatorio": "1", "Content-Type": "application/json" }, body: JSON.stringify({ senha: "" }) }));
assert(r.status === 503, "admin disabled without ADMIN_SENHA");

if (failed) { console.log(`\n${failed} teste(s) falharam`); process.exit(1); }
console.log("\nTodos os testes do site passaram.");
