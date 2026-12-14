// Testes do Relatório de Despesas de Viagem pelo WhatsApp (viagem/), com WhatsApp e Claude simulados.
import { lerWebhook } from "../viagem/whatsapp.js";
import { receberMensagem, gerarPdf, gerarPlanilha, lerData, categoria } from "../viagem/relatorio.js";
import { linhasPlanilha, montarXls, limpar } from "../viagem/planilha.js";
import { lerComprovante, validar } from "../viagem/leitor.js";
import { preencherPelasNotas } from "../viagem/relatorio.js";
import { montarPdf, infoJpeg, quebrarLinhas } from "../viagem/pdf.js";

let failed = 0;
const assert = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) failed++; };
const JPEG = Uint8Array.from(atob("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCABaADwDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDq7u6+yiICGSZ5X2Kke3JO0t/EQOimovttx/0C7v8A76i/+Lovv+PvTf8Ar5P/AKKkq7QBS+23H/QLu/8AvqL/AOLo+23H/QLu/wDvqL/4urtFAFL7bcf9Au7/AO+ov/i6Pttx/wBAu7/76i/+Lq7RQBnzanJbwyTS6bdrHGpZjuiOABk/x1oVS1n/AJAt/wD9e0n/AKCau0AUr7/j703/AK+T/wCipKu1Svv+PvTf+vk/+ipKu0AFFFFABRRRQBS1n/kC3/8A17Sf+gmrtUtZ/wCQLf8A/XtJ/wCgmrtAFK+/4+9N/wCvk/8AoqSrtUr7/j703/r5P/oqSqmo3k0N3Okc0iFII2jRYwULlnHzHBwOB3HegDYorCN9ex6neROwVliJhidflb/WEEN64UZz7+lXtPuHknmhd5XCIjhpY9jZbcCMYHHy/rQBfooooApaz/yBb/8A69pP/QTV2qWs/wDIFv8A/r2k/wDQTV2gClff8fem/wDXyf8A0VJU8lrDKZS6ZMqCN+Tyozgf+PGoL7/j703/AK+T/wCipKu0AUxplqLqS4KFmdcFWYlR97JA9TuP5n1OZre2itlIiUjPUsxYn8TzU1FABRRRQBS1n/kC3/8A17Sf+gmrtUtZ/wCQLf8A/XtJ/wCgmrtAFK+/4+9N/wCvk/8AoqSrtUr7/j703/r5P/oqSrtABRRRQAUUUUAUtZ/5At//ANe0n/oJq7VLWf8AkC3/AP17Sf8AoJq7QBS1FZd9nLDA83kzFmVCoODG6/xEDqw70fbbj/oF3f8A31F/8XV2igCl9tuP+gXd/wDfUX/xdH224/6Bd3/31F/8XV2igCl9tuP+gXd/99Rf/F0fbbj/AKBd3/31F/8AF1dooAytQmurrT7m3j0y6DyxOilniwCQRz89atFFAH//2Q=="), c => c.charCodeAt(0));

// ---- datas, categorias e PDF ----
assert(lerData("15/10", 2026) === "2026-10-15" && lerData("15/10/25", 2026) === "2025-10-15" && lerData("19 de outubro", 2026) === "2026-10-19"
  && lerData("31/02", 2026) === null && lerData("ontem", 2026, "2026-10-16") === "2026-10-15", "date parsing");
assert(categoria("pedagio") === "Pedágio" && categoria("Alimentação") === "Alimentação" && categoria("gasolina") === "Abastecimento" && categoria("xyz") === null, "category matching");
const ij = infoJpeg(JPEG);
assert(ij && ij.largura === 60 && ij.altura === 90 && ij.cores === 3 && infoJpeg(new Uint8Array([1, 2, 3])) === null, "JPEG size: " + JSON.stringify(ij));
assert(quebrarLinhas("a b c\nd", 9, "n", 1000).length === 2, "line wrapping keeps paragraphs");
const pdf = new TextDecoder("latin1").decode(montarPdf({ destino: "Cuiabá", estado: "MT", itens: [{ n: 1, data: "2026-10-15", favorecido: "Posto", despesa: "Abastecimento", valor: 258.26 }] }, [{ bytes: JPEG, legenda: "x" }]));
assert(pdf.startsWith("%PDF-1.4") && pdf.trimEnd().endsWith("%%EOF") && /\/Count 2\b/.test(pdf) && pdf.includes("/DCTDecode"), "PDF has report page + photo page");
const xref = Number(pdf.match(/startxref\n(\d+)/)[1]);
assert(pdf.slice(xref, xref + 4) === "xref", "PDF xref offset is right");

// ---- planilha do financeiro ----
assert(limpar(" ConectCar - Tag (Pedágio): nº 1!  ") === "ConectCar Tag Pedágio n 1", "forbidden characters removed: " + limpar(" ConectCar - Tag (Pedágio): nº 1!  "));
const relP = { destino: "Cuiabá", estado: "MT", quem: "Pr. Elias", saida: "2026-10-15", retorno: "2026-10-19", dataRelatorio: "2026-11-23",
  assinatura: { nome: "Pr. Elias Torres Rosa", cargo: "Diretor de Missões Sul, Sudeste e Centro Oeste" },
  itens: [{ n: 2, data: "2026-10-16", doc: "92487", cnpj: "93209765054047", favorecido: "WMS Supermercados do Brasil Ltda", obs: "Para dinâmica", despesa: "Alimentação", valor: 25.98 },
          { n: 1, data: "2026-10-15", doc: "30384.261013-0037", cnpj: "", favorecido: "Aeropark Estacionamento", despesa: "Estacionamento", valor: 110.95 },
          { n: 3, data: "2026-10-19", doc: "QOX2H61", cnpj: "", favorecido: "ConectCar", despesa: "Pedágio", valor: 56.08 }] };
let lp = linhasPlanilha(relP);
assert(lp.length === 3 && lp[0].competencia === "2026-10-15" && lp[0].valor === -110.95
  && lp[0].descricao === "DESPESA COM ESTACIONAMENTO, RELATÓRIO DE VIAGEM PR ELIAS TORRES VIAGEM A CUIABÁ"
  && lp[1].descricao === "DESPESA COM LANCHES E REFEIÇÕES NFe 92487, RELATÓRIO DE VIAGEM PR ELIAS TORRES VIAGEM A CUIABÁ"
  && lp[2].descricao === "DESPESA COM PEDÁGIOS, RELATÓRIO DE VIAGEM PR ELIAS TORRES VIAGEM A CUIABÁ"
  && lp.every(l => l.categoria === "VIAGENS E ESTADIAS DE DIRETORES" && l.centroCusto === "MINISTÉRIO DE MISSÕES" && l.vencimento === l.competencia && l.pagamento === l.competencia)
  && lp[1].fornecedor === "WMS SUPERMERCADOS DO BRASIL LTDA" && lp[1].documento === "93209765054047" && lp[1].observacoes === "Para dinâmica", "spreadsheet rows follow the statement: " + JSON.stringify(lp));
const sup = linhasPlanilha({ ...relP, assinatura: { nome: "Pastor José Roberto Dirane", cargo: "Supervisor Regional" } })[0];
assert(sup.categoria === "VIAGENS E ESTADIAS DE SUPERVISORES" && sup.descricao.endsWith("RELATÓRIO DE VIAGEM PASTOR JOSÉ ROBERTO VIAGEM A CUIABÁ"), "supervisor category and short name: " + JSON.stringify(sup));
const aj = linhasPlanilha({ ...relP, categoriaFin: "VIAGENS E ESTADIAS DE SUPERVISORES", centroCusto: "MISSÕES INTERNACIONAL" },
  { financeiro: { nome_extrato: "PR ELIAS", categorias: { Pedágio: "PEDÁGIOS" } } });
assert(aj[0].categoria === "VIAGENS E ESTADIAS DE SUPERVISORES" && aj[2].categoria === "PEDÁGIOS" && aj[0].centroCusto === "MISSÕES INTERNACIONAL"
  && aj[0].descricao.includes("PR ELIAS VIAGEM"), "panel and config overrides: " + JSON.stringify(aj[0]));
assert(lp.every(l => l.competencia === l.vencimento && l.vencimento === l.pagamento) && lp[1].pagamento === "2026-10-16", "the three date columns are the receipt date");
const xb = montarXls(lp);
assert(xb.length % 512 === 0 && xb.length >= 512 * 10 && [0xd0, 0xcf, 0x11, 0xe0].every((b, i) => xb[i] === b), "xls is an OLE2 file");
const ascii = new TextDecoder("utf-16le").decode(xb) + new TextDecoder("utf-16le").decode(xb.slice(1));
assert(ascii.includes("Data de Competência") && ascii.includes("CNPJ/CPF Cliente/Fornecedor") && ascii.includes("Orientações") && ascii.includes("Workbook"), "xls has the template headers and both sheets");

// ---- leitura: cidade da nota e cabeçalho automático ----
const vl = validar({ lancamentos: [{ data: "2026-10-16", documento: "1", cnpj: "", chave_acesso: "", favorecido: "X", despesa: "Alimentação", valor: 5, cidade: " Cuiabá ", uf: "mt" }], problema: "" });
assert(vl.lancamentos[0].cidade === "Cuiabá" && vl.lancamentos[0].uf === "MT", "reader keeps the receipt city and state");
const va = preencherPelasNotas({ destino: "", estado: "", saida: "2026-10-14", retorno: "", itens: [{ data: "2026-10-16", cidade: "Cuiabá", uf: "MT" }, { data: "2026-10-18", cidade: "Cuiabá", uf: "MT" }, { data: "2026-10-15", cidade: "Guarulhos", uf: "SP" }] });
assert(va.destino === "Cuiabá" && va.estado === "MT" && va.saida === "2026-10-14" && va.retorno === "2026-10-18", "header filled from receipts without touching typed fields");

// ---- webhook da Green API ----
const wh = (messageData, id = Math.random().toString(36), chat = "5565999990000@c.us") =>
  ({ typeWebhook: "incomingMessageReceived", idMessage: id, senderData: { chatId: chat, senderName: "Elias Torres" }, messageData });
const foto = (url, caption = "") => wh({ typeMessage: "imageMessage", fileMessageData: { downloadUrl: url, caption, mimeType: "image/jpeg", fileName: "a.jpg" } });
const txt = t => wh({ typeMessage: "textMessage", textMessageData: { textMessage: t } });
let lw = lerWebhook(foto("https://x/1.jpg", "obs para dinâmica"));
assert(lw.arquivo?.url === "https://x/1.jpg" && lw.arquivo.mime === "image/jpeg" && lw.texto === "obs para dinâmica", "reads image webhook with caption");
lw = lerWebhook(wh({ typeMessage: "documentMessage", fileMessageData: { downloadUrl: "https://x/v.pdf", mimeType: "application/pdf", fileName: "voucher.pdf" } }));
assert(lw.arquivo?.mime === "application/pdf" && lw.texto === null, "reads PDF document webhook");
assert(lerWebhook(txt("oi")).arquivo === null && lerWebhook({ ...txt("x"), senderData: { chatId: "1@g.us" } }) === null, "text webhook / ignores groups");

// ---- leitor (Claude simulado) ----
let pedido;
const clienteFalso = resposta => ({ messages: { create: async p => { pedido = p; return resposta; } } });
let r = await lerComprovante(clienteFalso({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ lancamentos: [{ data: "2026-10-16", documento: "92487", favorecido: "WMS Supermercados do Brasil Ltda", despesa: "Alimentação", valor: 25.98 }], problema: "" }) }] }),
  { arquivo: { mime: "image/jpeg", base64: "AAAA" }, texto: "", viagem: { destino: "Cuiabá", saida: "2026-10-15", retorno: "2026-10-19" }, hoje: "2026-10-20" });
assert(r.lancamentos[0].doc === "92487" && r.lancamentos[0].valor === 25.98 && r.problema === "", "reader parses structured output");
assert(pedido.model === "claude-haiku-5-5" && !("fallbacks" in pedido) && pedido.output_config.format.type === "json_schema" && pedido.messages[0].content[0].type === "image"
  && pedido.messages[0].content[1].text.includes("2026-10-15"), "reader sends image + trip context");
await lerComprovante(clienteFalso({ stop_reason: "end_turn", content: [{ type: "text", text: '{"lancamentos":[],"problema":"ilegível"}' }] }), { arquivo: { mime: "application/pdf", base64: "AAAA" } });
assert(pedido.messages[0].content[0].type === "document", "PDF goes as a document block");
r = await lerComprovante(clienteFalso({ stop_reason: "refusal", content: [] }), { texto: "x" });
assert(r.lancamentos.length === 0 && r.problema, "refusal becomes a friendly problem");
r = validar({ lancamentos: [{ data: "15/10", documento: "1", favorecido: "X", despesa: "Lanche", valor: -1 }, { data: "2026-10-15", documento: "", favorecido: "Y", despesa: "Lanche", valor: "10.5" }] });
assert(r.lancamentos.length === 1 && r.lancamentos[0].despesa === "Outros" && r.lancamentos[0].valor === 10.5, "validation drops bad values and unknown categories");
r = validar({ lancamentos: [
  { data: "2026-10-15", documento: "143135", cnpj: "46539282000126", chave_acesso: "3526 1048 5392 8200 0126 6500 1000 1431 3510 0497 2522", favorecido: "Posto", despesa: "Abastecimento", valor: 258.26 },
  { data: "2026-10-16", documento: "92487", cnpj: "93.209.765/0540-47", chave_acesso: "", favorecido: "WMS", despesa: "Alimentação", valor: 25.98 },
  { data: "2026-10-16", documento: "1", cnpj: "123", chave_acesso: "", favorecido: "X", despesa: "Outros", valor: 1 }] });
assert(r.lancamentos[0].cnpj === "48539282000126" && r.lancamentos[1].cnpj === "93209765054047" && r.lancamentos[2].cnpj === "", "CNPJ from access key wins over a smudged print; invalid CNPJ dropped");

// ---- conversa completa (simulada) ----
const VIAJANTE = { telefones: ["65 99999-0000"], nome: "Pr. Elias Torres Rosa", cargo: "Diretor de Missões Sul, Sudeste e Centro Oeste",
  visto_nome: "Pr. Joel Moreira dos Santos", visto_cargo: "Diretor Nacional de Missões" };
const LEITURAS = {
  "https://x/posto.jpg": [{ data: "2026-10-15", doc: "143135", cnpj: "11222333000181", favorecido: "Auto Posto Avenida Guará", despesa: "Abastecimento", valor: 258.26 }],
  "https://x/dois.jpg": [{ data: "2026-10-15", doc: "53400", cnpj: "11222333000181", favorecido: "Arcos Dourados Comercio de Alimentos", despesa: "Alimentação", valor: 92.8 },
                         { data: "2026-10-16", doc: "92487", cnpj: "11222333000181", favorecido: "WMS Supermercados do Brasil Ltda", despesa: "Alimentação", valor: 25.98 }],
  "https://x/voucher.pdf": [{ data: "2026-10-19", doc: "30384.261013-0037", favorecido: "Aeropark Estacionamento", despesa: "Estacionamento", valor: 110.95 }],
  "https://x/mc2.jpg": [{ data: "2026-10-19", doc: "127875", cnpj: "11222333000181", favorecido: "Arcos Dourados Comercio de Alimentos", despesa: "Alimentação", valor: 92.8 }],
  "https://x/borrado.jpg": [],
};
function cenario() {
  const dados = new Map(), enviados = [], leituras = [];
  const ctx = {
    env: { VIAJANTES: JSON.stringify([VIAJANTE]) },
    store: { get: async k => structuredClone(dados.get(k)), put: async (k, v) => void dados.set(k, structuredClone(v)), delete: async k => void dados.delete(k) },
    wa: { texto: async (tel, msg) => void enviados.push({ tel, msg }), arquivo: async (tel, url, nome, legenda) => void enviados.push({ tel, url, nome, msg: legenda }) },
    ia: { ler: async a => {
      leituras.push(a);
      if (!a.arquivo && /lanche/.test(a.texto)) return { lancamentos: [{ data: "2026-10-18", doc: "", favorecido: "Lanche", despesa: "Alimentação", valor: 10 }], problema: "" };
      if (!a.arquivo) return { lancamentos: [{ data: "2026-10-19", doc: "QOX2H61", cnpj: "11222333000181", favorecido: "ConectCar - Tag de Pedágio", despesa: "Pedágio", valor: 56.08 }], problema: "" };
      const l = LEITURAS[a.url];
      return l.length ? { lancamentos: l, problema: "" } : { lancamentos: [], problema: "A foto está borrada." };
    } },
    baixar: async url => ({ bytes: url.endsWith(".pdf") ? new TextEncoder().encode("%PDF-1.4 voucher") : JPEG, mime: url.endsWith(".pdf") ? "application/pdf" : "image/jpeg" }),
    link: async (tipo, id) => `https://w/${tipo}/${id}?t=x`,
    agora: () => Date.UTC(2026, 9, 20, 15),
  };
  // o leitor simulado precisa saber qual arquivo é: guarda a URL baixada
  const baixarOrig = ctx.baixar, lerOrig = ctx.ia.ler;
  let ultimaUrl;
  ctx.baixar = async url => { ultimaUrl = url; return baixarOrig(url); };
  ctx.ia.ler = a => lerOrig({ ...a, url: ultimaUrl });
  const ultima = () => enviados.at(-1)?.msg || "";
  const manda = (body, from = "5565999990000@c.us") => { body.senderData.chatId = from; return receberMensagem(ctx, lerWebhook(body)); };
  return { ctx, dados, enviados, leituras, ultima, manda };
}

{
  const s = cenario();
  await s.manda(txt("oi"), "5511988887777@c.us");
  assert(s.enviados.length === 0, "unknown number is ignored");

  await s.manda(txt("nova viagem"));
  assert(/destino/i.test(s.ultima()), "new trip asks destination");
  await s.manda(txt("Cuiabá MT"));
  assert(/motivo/i.test(s.ultima()), "asks reason after destination+state");
  await s.manda(txt("Ministrar no COMAE Centro Oeste"));
  assert(/Quem/.test(s.ultima()) && s.ultima().includes("Pr. Elias Torres Rosa"), "asks who, offering the traveler's name");
  await s.manda(txt("Pr. Elias Torres Rosa e Esposa"));
  await s.manda(txt("15/10"));
  await s.manda(txt("19/10"));
  assert(/Cabeçalho pronto/.test(s.ultima()) && s.ultima().includes("15/10/2026"), "header complete: " + s.ultima());

  await s.manda(foto("https://x/posto.jpg"));
  assert(/Lançado nº 1/.test(s.ultima()) && s.ultima().includes("258,26") && s.ultima().includes("Total da viagem: *R$ 258,26*"), "photo becomes entry 1");
  assert(s.leituras[0].viagem.saida === "2026-10-15", "reader receives trip period");

  await s.manda(foto("https://x/dois.jpg", "obs Para dinâmica com pastores"));
  assert(/nº 2/.test(s.ultima()) && /nº 3/.test(s.ultima()) && s.ultima().includes("377,04"), "two receipts in one photo become two entries");
  assert(s.leituras[1].texto === "", "obs caption is a note, not an instruction to the reader");
  await s.manda(txt("corrigir 2 obs"));
  await s.manda(txt("corrigir 3 obs Para dinâmica com pastores"));
  assert(s.ultima().includes("WMS Supermercados do Brasil Ltda - Para dinâmica com pastores"), "note on entry");

  await s.manda(foto("https://x/dois.jpg"));
  assert(/repetido/i.test(s.ultima()) && !/Lançado/.test(s.ultima()), "duplicate receipt is not added twice: " + s.ultima());

  await s.manda(foto("https://x/mc2.jpg"));
  assert(/Lançado nº 4/.test(s.ultima()), "same value, other receipt number is not a duplicate");

  await s.manda(foto("https://x/borrado.jpg"));
  assert(/borrada/.test(s.ultima()) && /Preencha à mão/.test(s.ultima()) && /lançar/.test(s.ultima()) && s.dados.get("viagem:5565999990000").fotoManual, "unreadable photo is kept and manual data is requested");
  await s.manda(txt("fechar"));
  assert(/preencha à mão a foto/.test(s.ultima()), "cannot close while the unreadable photo waits for manual data");
  await s.manda(txt("descartar foto"));
  assert(/descartada/.test(s.ultima()) && !s.dados.get("viagem:5565999990000").fotoManual, "unreadable photo can be discarded");
  await s.manda(foto("https://x/borrado.jpg"));

  await s.manda(wh({ typeMessage: "documentMessage", fileMessageData: { downloadUrl: "https://x/voucher.pdf", mimeType: "application/pdf", fileName: "voucher.pdf" } }));
  assert(/Lançado nº 5/.test(s.ultima()) && s.ultima().includes("110,95"), "PDF voucher is read");

  await s.manda(txt("lançar 56,08 pedágio ConectCar 19/10"));
  assert(/Lançado nº 6/.test(s.ultima()) && s.ultima().includes("Pedágio") && s.ultima().includes("636,87"), "manual entry through the reader: " + s.ultima());
  const vv = s.dados.get("viagem:5565999990000");
  assert(!vv.fotoManual && vv.itens.find(i => i.n === 6).comprovante && vv.comprovantes.some(c => c.id === vv.itens.find(i => i.n === 6).comprovante), "manual entry is linked to the unreadable photo");

  await s.manda(txt("corrigir 1 valor 258,00"));
  assert(s.ultima().includes("258,00") && s.ultima().includes("636,61"), "fix value");
  await s.manda(txt("corrigir 1 valor 258,26"));
  await s.manda(txt("corrigir 1 data 32/10"));
  assert(/Não entendi a data/.test(s.ultima()), "invalid date refused");
  await s.manda(txt("corrigir 9 valor 1"));
  assert(/Não há lançamento nº 9/.test(s.ultima()), "unknown entry number");

  await s.manda(txt("lançar 10 lanche"));
  await s.manda(txt("apagar 7"));
  assert(/Apaguei o nº 7/.test(s.ultima()) && s.ultima().includes("636,87"), "delete entry: " + s.ultima());

  await s.manda(txt("lista"));
  const lista = s.ultima();
  assert(lista.indexOf("*1.*") < lista.indexOf("*2.*") && lista.includes("Cuiabá – MT") && lista.includes("636,87"), "list sorted with total");

  await s.manda(txt("prévia"));
  const prev = s.enviados.filter(e => e.url);
  assert(prev.length === 2 && prev[0].url.startsWith("https://w/r/") && /Prévia/.test(prev[0].msg) && prev[1].url.startsWith("https://w/a/"), "preview: PDF + original PDF voucher, no spreadsheet");
  await s.manda(txt("planilha"));
  assert(/fica com o financeiro/.test(s.ultima()) && !s.enviados.some(e => e.nome?.endsWith(".xls")), "traveler never gets the spreadsheet over WhatsApp");

  await s.manda(txt("fechar"));
  assert(/resultados da viagem/i.test(s.ultima()), "closing asks for the trip results text");
  await s.manda(txt("Viagem para Cuiabá IDPB Fogo e Glória.\nNa segunda retornamos para casa."));
  const rel = s.enviados.filter(e => e.url && e.url.includes("/r/")).at(-1);
  assert(rel && /Relatório de Despesas/.test(rel.msg) && rel.msg.includes("636,87") && rel.nome === "Relatorio de Despesas de Viagem - Cuiaba - 15-10-2026.pdf", "final report sent: " + JSON.stringify(rel));
  assert(/Relatório enviado ao financeiro/.test(s.ultima()) && !s.dados.has("viagem:5565999990000"), "trip closed");

  const relId = rel.url.match(/\/r\/([a-f0-9]+)/)[1];
  const g = await gerarPdf(s.ctx.store, relId);
  const pdfTxt = new TextDecoder("latin1").decode(g.pdf);
  assert(/\/Count 5\b/.test(pdfTxt), "report PDF: 1 report page + 4 photo pages (JPEGs only, including the hand-filled one)");
  const hex = s => [...new TextEncoder().encode(s)].map(c => c.toString(16).padStart(2, "0")).join("");
  assert(pdfTxt.includes("<" + hex("636,87") + ">") && pdfTxt.includes("<" + hex("Pr. Joel Moreira dos Santos") + ">"), "PDF has total and approver");

  await s.manda(txt("relatórios"));
  assert(s.ultima().includes("Cuiabá – MT") && s.ultima().includes("636,87"), "history lists closed report");
  const xls = await gerarPlanilha(s.ctx.store, relId);
  assert(xls.nome === "Importacao financeiro - Cuiaba - 15-10-2026.xls" && xls.xls[0] === 0xd0 && xls.xls[1] === 0xcf, "closed report has an .xls (OLE2) spreadsheet");
  assert(!s.enviados.some(e => e.nome?.endsWith(".xls")), "spreadsheet is not sent to the traveler on close");
  const idx = s.dados.get("enviados");
  assert(idx.length === 1 && idx[0].relId === relId && idx[0].origem === "whatsapp" && idx[0].total === 636.87 && idx[0].semCnpj === 1 && idx[0].importado === null, "closed report goes to the admin index: " + JSON.stringify(idx));
  await s.manda(txt("reenviar 1"));
  assert(s.enviados.at(-1).url === rel.url.replace(/\?t=.*/, "?t=x"), "resend closed report (PDF only)");
}

{
  // foto sem viagem aberta: lança e pergunta o cabeçalho; cancelar descarta
  const s = cenario();
  await s.manda(foto("https://x/posto.jpg"));
  assert(s.enviados.some(e => /Lançado nº 1/.test(e.msg)) && /destino/i.test(s.ultima()), "photo before 'nova viagem' starts a trip and asks the header");
  await s.manda(txt("Rondonópolis"));
  assert(/estado/i.test(s.ultima()), "asks state when missing");
  await s.manda(txt("adiantado 500"));
  assert(s.enviados.at(-1).msg.includes("500,00") && /estado/i.test(s.ultima()), "header command mid-questions keeps asking");
  await s.manda(txt("fechar"));
  assert(/falta um dado/.test(s.ultima()), "cannot close with incomplete header");
  await s.manda(txt("cancelar viagem"));
  await s.manda(txt("sim"));
  assert(/descartado/.test(s.ultima()) && ![...s.dados.keys()].some(k => k.startsWith("arq:") || k.startsWith("viagem:")), "cancel deletes trip and photos");
}

if (failed) { console.log(`\n${failed} teste(s) falharam`); process.exit(1); }
console.log("\nTodos os testes do relatório de viagem passaram.");
