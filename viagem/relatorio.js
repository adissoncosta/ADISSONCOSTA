// Relatório de Despesas de Viagem: o viajante manda a foto da nota (pelo site ou pelo WhatsApp), o Claude
// lê e o lançamento entra no relatório. No fim, o relatório é enviado: o viajante recebe o PDF no layout
// do modelo, com os comprovantes anexados, e ele aparece no painel do administrador, o único que baixa
// a planilha de importação do sistema financeiro.
//
// ctx = {
//   env,                                   VIAJANTES (JSON) e segredos
//   store: { get, put, delete },           armazenamento (Durable Object no Cloudflare; Map nos testes)
//   wa: { texto(tel, msg), arquivo(tel, url, nome, legenda) },
//   ia: { ler({ arquivo, texto, viagem, hoje }) → { lancamentos, problema } },
//   baixar(url) → { bytes: Uint8Array, mime },
//   link(caminho, id) → URL assinada para o Green API baixar o PDF,
//   agora() → ms
// }
import { arquivarComprovante, arquivarRelatorio } from "./drive.js";
import { valor as lerValor, telefone as lerTelefone, agoraBrasilia } from "../nfse/documentos.js";
import { CATEGORIAS } from "./leitor.js";
import { montarPdf, diaMes, dataBr, reais, ordenarItens, totais } from "./pdf.js";
import { linhasPlanilha, montarXls } from "./planilha.js";
export { reais, dataBr, diaMes, totais, ordenarItens };
import { documento as lerDocumento } from "../nfse/documentos.js";

export const MAX_ARQUIVO = 8 * 1024 * 1024;
const PEDACO = 1_000_000;                  // o Durable Object guarda até 2 MB por valor
const SIM = /^\s*(sim|s|ok|confirmo|pode|isso|👍)\s*[.!]*\s*$/i;
const NAO = /^\s*(n[aã]o|n)\s*[.!]*\s*$/i;

export const K = {
  viagem: tel => `viagem:${tel}`,
  arq: id => `arq:${id}`,
  arqParte: (id, i) => `arq:${id}:${i}`,
  historico: tel => `historico:${tel}`,
  relatorio: id => `relatorio:${id}`,
  enviados: "enviados",
  fila: "fila",                            // viajantes com fotos esperando a leitura (site)                    // índice de todos os relatórios enviados (painel do administrador)
  vistos: "vistos",
  config: "config",                         // chave do Claude e cliente Google preenchidos no painel
  viajantesPainel: "viajantes:painel",      // viajantes cadastrados no painel
};

// ---------- viajantes autorizados ----------

export function viajantes(env) {
  let lista = env.VIAJANTES;
  if (typeof lista === "string") {
    try { lista = JSON.parse(lista); } catch { throw new Error("VIAJANTES não é um JSON válido"); }
  }
  const painel = Array.isArray(env.VIAJANTES_PAINEL) ? env.VIAJANTES_PAINEL.map(v => ({ ...v, painel: true })) : [];
  return [...(Array.isArray(lista) ? lista : []), ...painel].map(v => ({
    ...v,
    telefones: (v.telefones || []).map(t => lerTelefone(t)).filter(Boolean),
  }));
}
export const viajanteDo = (env, tel) => viajantes(env).find(v => v.telefones.includes(tel)) || null;

// ---------- datas ----------

const MESES = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
const iso = (a, m, d) => {
  const dt = new Date(Date.UTC(a, m - 1, d));
  return dt.getUTCFullYear() === a && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? dt.toISOString().slice(0, 10) : null;
};
// "15/10", "15/10/2026", "15.10.26", "15 de outubro", "hoje", "ontem" → "2026-10-15" ou null
export function lerData(texto, anoPadrao, hojeIso) {
  const t = String(texto ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
  if (hojeIso && /^hoje\b/.test(t)) return hojeIso;
  if (hojeIso && /^ontem\b/.test(t)) return new Date(Date.parse(hojeIso) - 864e5).toISOString().slice(0, 10);
  let m = t.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = t.match(/\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b/);
  if (m) return iso(m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : anoPadrao, +m[2], +m[1]);
  m = t.match(/\b(\d{1,2})\s*(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\.?(?:\s*(?:de\s+)?(\d{4}))?/);
  if (m) return iso(m[3] ? +m[3] : anoPadrao, MESES[m[2]], +m[1]);
  return null;
}

export const semAcento = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
export function categoria(texto) {
  const t = semAcento(texto);
  if (!t) return null;
  const sin = { combustivel: "Abastecimento", gasolina: "Abastecimento", posto: "Abastecimento", refeicao: "Alimentação", comida: "Alimentação",
    lanche: "Alimentação", hotel: "Hospedagem", uber: "Transporte", taxi: "Transporte", onibus: "Transporte", aereo: "Passagem" };
  for (const [k, v] of Object.entries(sin)) if (t.startsWith(k)) return v;
  return CATEGORIAS.find(c => semAcento(c).startsWith(t) || t.startsWith(semAcento(c))) || null;
}

// ---------- textos ----------

export const AJUDA = nome => [
  `Olá${nome ? ", " + nome.split(" ")[0] : ""}! Eu monto o *Relatório de Despesas de Viagem*.`,
  "",
  "📸 *Mande a foto da nota ou do recibo* (ou o PDF). Eu leio e lanço no relatório.",
  "Para acrescentar uma observação, escreva na legenda: _obs para dinâmica com pastores_",
  "",
  "*nova viagem* – começa um relatório (pergunto destino, motivo, datas)",
  "*lançar 56,08 pedágio ConectCar 19/10* – lançamento sem foto (ou para a foto que eu não consegui ler)",
  "*lista* – lançamentos e total",
  "*corrigir 3 valor 25,90* – também _data_, _doc_, _favorecido_, _despesa_, _obs_",
  "*apagar 3* – tira o lançamento nº 3",
  "*destino Cuiabá MT*, *motivo …*, *quem …*, *saída 15/10*, *retorno 19/10*, *adiantado 500*",
  "*resultados …* – o texto de \"Descrever os resultados da viagem\"",
  "*prévia* – manda o PDF como está agora",
  "*fechar* – envia o relatório ao financeiro e manda o PDF para você",
  "*relatórios* – relatórios já fechados (_reenviar 2_ manda de novo)",
  "*cancelar viagem* – descarta o relatório em andamento",
].join("\n");

const PERGUNTAS = {
  destino: "Qual o *destino*? Cidade e estado, ex.: _Cuiabá MT_",
  estado: "Qual o *estado* (sigla)? Ex.: _MT_",
  motivo: "Qual o *motivo* da viagem? Ex.: _Ministrar no COMAE Centro Oeste_",
  quem: v => `*Quem* viajou? Responda *1* para "${v}" ou escreva, ex.: _Pr. Elias Torres Rosa e Esposa_`,
  saida: "Data de *saída*? Ex.: _15/10_",
  retorno: "Data de *retorno*? Ex.: _19/10_",
};
export const ORDEM = ["destino", "estado", "motivo", "quem", "saida", "retorno"];

function linhaItem(i) {
  return `*${i.n}.* ${diaMes(i.data) || "sem data"} · ${i.despesa} · R$ ${reais(i.valor)}\n    ${i.favorecido || "?"}${i.obs ? " - " + i.obs : ""}${i.doc ? " · doc " + i.doc : ""}`;
}
function resumoTotal(v) {
  const t = totais(v);
  return `Total da viagem: *R$ ${reais(t.subtotal)}* (${v.itens.length} ${v.itens.length === 1 ? "lançamento" : "lançamentos"})`;
}
function listar(v) {
  if (!v.itens.length) return "Ainda não há lançamentos. Mande a foto de uma nota ou recibo.";
  return [`*${v.destino || "Viagem"}${v.estado ? " – " + v.estado : ""}*${v.saida ? ` (${dataBr(v.saida)} a ${dataBr(v.retorno) || "?"})` : ""}`, "",
    ...ordenarItens(v.itens).map(linhaItem), "", resumoTotal(v),
    v.adiantado ? `Adiantado: R$ ${reais(v.adiantado)} · ${totais(v).resultado >= 0 ? "Devolver" : "A receber"}: R$ ${reais(Math.abs(totais(v).resultado))}` : ""].filter(x => x !== "").join("\n");
}

// ---------- armazenamento ----------

export async function salvarArquivo(store, id, bytes, mime, nome) {
  const partes = Math.ceil(bytes.length / PEDACO) || 1;
  for (let i = 0; i < partes; i++) await store.put(K.arqParte(id, i), bytes.slice(i * PEDACO, (i + 1) * PEDACO));
  await store.put(K.arq(id), { partes, mime, nome, tamanho: bytes.length });
}
export async function lerArquivo(store, id) {
  const meta = await store.get(K.arq(id));
  if (!meta) return null;
  const out = new Uint8Array(meta.tamanho);
  let o = 0;
  for (let i = 0; i < meta.partes; i++) {
    const p = await store.get(K.arqParte(id, i));
    out.set(p, o); o += p.length;
  }
  return { ...meta, bytes: out };
}
export async function apagarArquivo(store, id) {
  const meta = await store.get(K.arq(id));
  if (!meta) return;
  for (let i = 0; i < meta.partes; i++) await store.delete(K.arqParte(id, i));
  await store.delete(K.arq(id));
}

export const novoId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 16);
export const base64 = bytes => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

export function novaViagem(viajante, agora) {
  return { id: novoId(), destino: "", estado: "", motivo: "", quem: "", saida: "", retorno: "", adiantado: 0, descricao: "",
    itens: [], proximo: 1, comprovantes: [], pendentes: [], falhas: [], avisos: [], auto: {}, etapa: null, criado: agora, atualizado: agora };
}

// ---------- mensagens recebidas ----------

export async function receberMensagem(ctx, msg) {
  const { store, env } = ctx;
  if (!msg?.telefone) return;
  if (msg.id) {
    const vistos = (await store.get(K.vistos)) || [];
    if (vistos.includes(msg.id)) return;            // webhook repetido
    vistos.push(msg.id);
    await store.put(K.vistos, vistos.slice(-300));
  }
  const viajante = viajanteDo(env, msg.telefone);
  if (!viajante) return;                            // número não autorizado: não responde
  const tel = msg.telefone;
  const responder = t => ctx.wa.texto(tel, t);
  const hoje = agoraBrasilia(ctx.agora()).data;
  let v = await store.get(K.viagem(tel));
  const salvar = async () => { v.atualizado = ctx.agora(); await store.put(K.viagem(tel), v); };

  // ---- foto ou PDF de comprovante ----
  if (msg.arquivo) {
    if (!v) v = novaViagem(viajante, ctx.agora());
    if (!ORDEM.includes(v.etapa)) v.etapa = null;
    await receberComprovante(ctx, v, msg, viajante, hoje);
    if (!v.etapa) v.etapa = ORDEM.find(c => !v[c]) || null;
    await salvar();
    if (v.etapa) await responder(pergunta(v, viajante));
    return;
  }
  if (msg.texto == null) return responder("Mande a foto da nota ou do recibo, ou *ajuda* para ver os comandos.");
  const texto = msg.texto.trim();
  let m;

  if (/^(ajuda|menu|oi|ol[aá]|bom dia|boa tarde|boa noite|\?)$/i.test(texto)) return responder(AJUDA(msg.nome || viajante.nome));

  if (/^(relat[oó]rios|hist[oó]rico|viagens)$/i.test(texto)) return responder(await listarHistorico(ctx, tel));
  if ((m = texto.match(/^reenviar\s+(\d+)$/i))) return reenviar(ctx, tel, Number(m[1]));

  if (/^(nova viagem|novo relat[oó]rio|come[çc]ar)\b/i.test(texto)) {
    if (v && v.itens.length) return responder(`Há um relatório em andamento (${v.destino || "sem destino"}, ${v.itens.length} lançamentos). Mande *fechar* para finalizar ou *cancelar viagem* para descartar.`);
    v = novaViagem(viajante, ctx.agora());
    v.etapa = "destino";
    await salvar();
    return responder("🧳 Novo relatório de viagem.\n" + PERGUNTAS.destino);
  }

  if (!v) {
    if (/^(lista|lan[çc]amentos|resumo|fechar|finalizar|pr[eé]via)$/i.test(texto)) return responder("Não há relatório em andamento. Mande *nova viagem* ou já a foto da primeira nota.");
    if (!/^lan[çc]ar\b/i.test(texto)) return responder(AJUDA(msg.nome || viajante.nome));
    v = novaViagem(viajante, ctx.agora());
  }

  // ---- respostas a perguntas pendentes ----
  if (v.etapa === "cancelar") {
    v.etapa = null;
    if (SIM.test(texto)) {
      for (const c of [...v.comprovantes, ...(v.fotoManual ? [v.fotoManual] : [])]) await apagarArquivo(store, c.id);
      await store.delete(K.viagem(tel));
      return responder("Relatório descartado. Mande *nova viagem* quando quiser.");
    }
    await salvar();
    if (NAO.test(texto)) return responder("Ok, o relatório continua.");
  }
  if (v.etapa === "resultados") {
    v.etapa = null;
    const comando = /^(lista|lan[çc]amentos|pr[eé]via|cancelar\s+(a\s+)?viagem|ajuda)$/i.test(texto) || /^(corrigir|alterar|apagar|excluir|lan[çc]ar)\b/i.test(texto);
    if (!comando) {
      if (!/^(pular|sem descri[çc][aã]o|n[aã]o)$/i.test(texto)) v.descricao = texto;
      await salvar();
      return fechar(ctx, tel, v, viajante, hoje);
    }
  }

  // ---- comandos ----
  if (/^(lista|lan[çc]amentos|resumo|total)$/i.test(texto)) return responder(listar(v));
  if (/^cancelar\s+(a\s+)?viagem$/i.test(texto) || /^descartar$/i.test(texto)) {
    v.etapa = "cancelar"; await salvar();
    return responder(`Descartar o relatório${v.destino ? " de " + v.destino : ""} com ${v.itens.length} lançamentos? Responda *SIM* para descartar.`);
  }
  if ((m = texto.match(/^(?:apagar|excluir|remover|tirar)\s+(?:o\s+)?(?:lan[çc]amento\s+)?(?:n[ºo°.]*\s*)?(\d+)$/i))) {
    const i = v.itens.findIndex(x => x.n === Number(m[1]));
    if (i < 0) return responder(`Não há lançamento nº ${m[1]}. Mande *lista* para ver os números.`);
    const [tirado] = v.itens.splice(i, 1);
    await salvar();
    return responder(`🗑️ Apaguei o nº ${tirado.n} (${tirado.favorecido}, R$ ${reais(tirado.valor)}).\n${resumoTotal(v)}`);
  }
  if ((m = texto.match(/^(?:corrigir|alterar|mudar|editar)\s+(?:o\s+)?(?:n[ºo°.]*\s*)?(\d+)\s+(\S+)\s*(.*)$/i))) {
    const it = v.itens.find(x => x.n === Number(m[1]));
    if (!it) return responder(`Não há lançamento nº ${m[1]}. Mande *lista* para ver os números.`);
    const erro = corrigir(it, m[2], m[3].trim(), v, hoje);
    if (erro) return responder(erro);
    await salvar();
    return responder(`✏️ Corrigido:\n${linhaItem(it)}\n\n${resumoTotal(v)}`);
  }
  if (/^(descartar|apagar|cancelar)\s+(a\s+)?foto$/i.test(texto)) {
    if (!v.fotoManual) return responder("Não há foto esperando preenchimento.");
    await apagarArquivo(ctx.store, v.fotoManual.id);
    delete v.fotoManual; await salvar();
    return responder("🗑️ Foto descartada.");
  }
  if ((m = texto.match(/^lan[çc]ar\s+(.+)$/is))) {
    const r = await ctx.ia.ler({ arquivo: null, texto: m[1], viagem: v, hoje });
    if (!r.lancamentos.length) return responder(r.problema || "Não entendi. Exemplo: _lançar 56,08 pedágio ConectCar 19/10_");
    const foto = v.fotoManual;
    const linhas = r.lancamentos.map(l => adicionar(v, l, foto?.id || null, foto?.obs || null));
    if (foto && v.itens.some(i => i.comprovante === foto.id)) {
      v.comprovantes.push({ id: foto.id, mime: foto.mime });
      delete v.fotoManual;
      await arquivarComprovante(ctx, { viajante, viagem: v, arqId: foto.id, mime: foto.mime, itens: v.itens.filter(i => i.comprovante === foto.id) })
        .catch(e => console.error("drive:", e.message));
    }
    if (!v.etapa) v.etapa = ORDEM.find(c => !v[c]) || null;
    await salvar();
    await responder(linhas.join("\n\n") + "\n\n" + resumoTotal(v));
    if (v.etapa) await responder(pergunta(v, viajante));
    return;
  }
  if (/^(planilha|xls|excel|planilha do financeiro)$/i.test(texto))
    return responder("A planilha de importação fica com o financeiro: ela é gerada quando você envia o relatório com *fechar*.");
  const cab = editarCabecalho(v, texto, hoje, viajante);
  if (cab) {
    if (cab.erro) return responder(cab.erro);
    if (ORDEM.includes(v.etapa)) v.etapa = ORDEM.find(c => !v[c]) || null;
    await salvar();
    return responder(cab.ok + (v.etapa ? "\n\n" + pergunta(v, viajante) : ""));
  }
  if (/^(pr[eé]via|ver relat[oó]rio|relat[oó]rio|pdf)$/i.test(texto)) return enviarPdf(ctx, tel, v, viajante, hoje, true);
  if (/^(fechar|finalizar|encerrar|concluir|terminar)(\s+(a\s+)?(viagem|relat[oó]rio))?$/i.test(texto)) {
    const falta = ORDEM.find(c => !v[c]);
    if (falta) { v.etapa = falta; await salvar(); return responder("Antes de fechar, falta um dado do cabeçalho.\n" + pergunta(v, viajante)); }
    if (!v.itens.length) return responder("O relatório ainda não tem lançamentos. Mande a foto de uma nota ou recibo.");
    if (v.fotoManual) return responder("Antes de fechar, preencha à mão a foto que não consegui ler: _lançar 25,98 alimentação WMS Supermercados 16/10_ (ou *descartar foto*).");
    const inc = incompletos(v);
    if (inc.length) return responder("✍️ Antes de fechar, preencha à mão o que não consegui ler: " + inc.join(", ") + ".\nEx.: _corrigir " + v.itens.find(i => faltando(i).length).n + " data 15/10_ ou _corrigir … favorecido Nome da loja_");
    if (!v.descricao) {
      v.etapa = "resultados"; await salvar();
      return responder("Para fechar, escreva o texto de *Descrever os resultados da viagem* (o que foi feito em cada dia, forma de pagamento, como fazer o reembolso).\nOu responda *pular* para deixar em branco.");
    }
    return fechar(ctx, tel, v, viajante, hoje);
  }

  // ---- resposta à pergunta do cabeçalho ----
  if (v.etapa && ORDEM.includes(v.etapa)) {
    const erro = responderEtapa(v, v.etapa, texto, hoje, viajante);
    if (erro) return responder(erro);
    v.etapa = ORDEM.find(c => !v[c]) || null;
    await salvar();
    if (v.etapa) return responder(pergunta(v, viajante));
    return responder(`✅ Cabeçalho pronto: *${v.destino} – ${v.estado}*, ${dataBr(v.saida)} a ${dataBr(v.retorno)}.\n${v.itens.length ? resumoTotal(v) + "\n" : ""}📸 Agora mande as fotos das notas e recibos. No fim, mande *fechar*.`);
  }
  return responder(AJUDA(msg.nome || viajante.nome));
}

function pergunta(v, viajante) {
  const p = PERGUNTAS[v.etapa];
  return typeof p === "function" ? p(viajante.quem || viajante.nome) : p;
}

export function responderEtapa(v, campo, texto, hoje, viajante) {
  const ano = Number((v.saida || hoje).slice(0, 4));
  switch (campo) {
    case "destino": {
      const m = texto.match(/^(.+?)[\s,/–-]+([A-Za-z]{2})\.?$/);
      if (m && UFS.includes(m[2].toUpperCase())) { v.destino = m[1].trim(); v.estado = m[2].toUpperCase(); return null; }
      if (texto.length < 2) return "Mande a cidade e o estado, ex.: _Cuiabá MT_";
      v.destino = texto;
      return null;
    }
    case "estado": {
      const uf = texto.trim().toUpperCase().replace(/\.$/, "");
      if (!UFS.includes(uf)) return "Use a sigla do estado, ex.: _MT_";
      v.estado = uf; return null;
    }
    case "motivo": if (texto.length < 3) return "Descreva o motivo em poucas palavras."; v.motivo = texto; return null;
    case "quem": v.quem = texto === "1" ? (viajante.quem || viajante.nome) : texto; return null;
    case "saida": case "retorno": {
      const d = lerData(texto, ano, hoje);
      if (!d) return "Não entendi a data. Exemplo: _15/10_ ou _15/10/2026_";
      if (campo === "retorno" && v.saida && d < v.saida) return `O retorno não pode ser antes da saída (${dataBr(v.saida)}).`;
      v[campo] = d; return null;
    }
  }
  return null;
}

export const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

// "destino Cuiabá MT", "motivo …", "saída 15/10", "adiantado 500", "resultados …" → { ok } | { erro } | null
function editarCabecalho(v, texto, hoje, viajante) {
  const m = texto.match(/^(destino|motivo|quem|sa[ií]da|retorno|volta|adiantado|adiantamento|estado|resultados?|descri[çc][aã]o)\s*:?\s+(.+)$/is);
  if (!m) return null;
  const campo = semAcento(m[1]).replace(/^volta$/, "retorno").replace(/^adiantamento$/, "adiantado").replace(/^resultado$/, "resultados").replace(/^descricao$/, "resultados");
  const val = m[2].trim();
  if (campo === "adiantado") {
    const n = /^(zero|nada|0)$/i.test(val) ? 0 : lerValor(val);
    if (n == null) return { erro: "Não entendi o valor. Exemplo: _adiantado 500_" };
    v.adiantado = n; return { ok: `Valor adiantado: R$ ${reais(n)}.` };
  }
  if (campo === "resultados") { v.descricao = val; return { ok: "Texto dos resultados da viagem salvo." }; }
  const erro = responderEtapa(v, campo, val, hoje, viajante);
  if (erro) return { erro };
  const rot = { estado: `Estado: ${v.estado}.`, destino: `Destino: ${v.destino}${v.estado ? " – " + v.estado : ""}.`, motivo: `Motivo: ${v.motivo}.`, quem: `Quem: ${v.quem}.`, saida: `Saída: ${dataBr(v.saida)}.`, retorno: `Retorno: ${dataBr(v.retorno)}.` };
  return { ok: rot[campo] };
}

export function corrigir(it, campo, val, v, hoje) {
  const c = semAcento(campo);
  if (!val && c !== "obs") return "Diga o novo valor. Exemplo: _corrigir 3 valor 25,90_";
  if (c === "valor") { const n = lerValor(val); if (!n) return "Não entendi o valor. Exemplo: _corrigir 3 valor 25,90_"; it.valor = n; return null; }
  if (c === "data") { const d = lerData(val, Number((it.data || v.saida || hoje).slice(0, 4)), hoje); if (!d) return "Não entendi a data. Exemplo: _corrigir 3 data 16/10_"; it.data = d; return null; }
  if (/^(doc|documento|numero|n|nf|nota)$/.test(c)) { it.doc = val; return null; }
  if (/^(cnpj|cpf)$/.test(c)) {
    if (/^(nao|n|sem|nenhum|apagar)$/.test(semAcento(val))) { it.cnpj = ""; return null; }
    const d = lerDocumento(val);
    if (!d) return "Esse CNPJ/CPF não é válido. Confira os números.";
    it.cnpj = d.numero; return null;
  }
  if (/^(favorecido|nome|empresa|fornecedor|loja)$/.test(c)) { it.favorecido = val; return null; }
  if (/^(despesa|categoria|tipo)$/.test(c)) { const k = categoria(val); if (!k) return `Use uma destas: ${CATEGORIAS.join(", ")}.`; it.despesa = k; return null; }
  if (/^(obs|observacao)$/.test(c)) { it.obs = val; return null; }
  return "O que corrigir? Use _valor_, _data_, _doc_, _favorecido_, _despesa_ ou _obs_. Ex.: _corrigir 3 valor 25,90_";
}

// Acrescenta um lançamento lido → { item, repetido, avisos: ["sem_data" | "fora_periodo"] }
// O que a leitura não trouxe e o viajante precisa preencher à mão
export const faltando = it => [!it.data && "data", !it.favorecido && "favorecido"].filter(Boolean);
const NOMES_FALTA = { data: "a data", favorecido: "quem recebeu (favorecido)" };
export const textoFalta = campos => campos.map(c => NOMES_FALTA[c]).join(" e ");
// Lançamentos incompletos, para travar o envio: "nº 3 (a data)"
export const incompletos = v => v.itens.filter(i => faltando(i).length).map(i => `nº ${i.n} (${textoFalta(faltando(i))})`);

export function lancar(v, l, comprovanteId, obs) {
  const rep = v.itens.find(x => Math.abs(x.valor - l.valor) < 0.005 && ((l.doc && x.doc === l.doc) || (l.data && x.data === l.data && semAcento(x.favorecido) === semAcento(l.favorecido))));
  if (rep) return { repetido: rep, lido: l, avisos: [] };
  const it = { n: v.proximo++, data: l.data || "", doc: l.doc || "", cnpj: l.cnpj || "", favorecido: l.favorecido || "", despesa: l.despesa || "Outros", valor: l.valor, obs: obs || "", comprovante: comprovanteId };
  if (l.cidade) { it.cidade = l.cidade; it.uf = l.uf || ""; }
  v.itens.push(it);
  const avisos = [];
  if (!it.data) avisos.push("sem_data");
  else if (foraDoPeriodo(v, it.data)) avisos.push("fora_periodo");
  if (!it.favorecido) avisos.push("sem_favorecido");
  return { item: it, avisos };
}
// Cabeçalho tirado das notas: saída e retorno pelas datas, destino pela cidade que mais aparece.
// Só preenche o que está vazio ou que já tinha sido preenchido assim (v.auto); o que o viajante digita fica.
export function preencherPelasNotas(v) {
  v.auto ||= {};
  const datas = v.itens.map(i => i.data).filter(Boolean).sort();
  const pode = c => !v[c] || v.auto[c];
  if (datas.length) {
    if (pode("saida")) { v.saida = datas[0]; v.auto.saida = true; }
    if (pode("retorno")) { v.retorno = datas[datas.length - 1]; v.auto.retorno = true; }
  }
  const cidades = new Map();
  for (const i of v.itens) if (i.cidade) {
    const k = semAcento(i.cidade) + "|" + i.uf;
    const c = cidades.get(k) || { cidade: i.cidade, uf: i.uf, n: 0, primeira: i.data || "9" };
    c.n++; if ((i.data || "9") < c.primeira) c.primeira = i.data;
    cidades.set(k, c);
  }
  // empate: fica a que não aparece logo no começo da viagem (normalmente a cidade de onde ele saiu)
  const melhor = [...cidades.values()].sort((a, b) => b.n - a.n || b.primeira.localeCompare(a.primeira))[0];
  if (melhor && pode("destino") && (pode("estado") || v.estado === melhor.uf)) {
    v.destino = melhor.cidade; v.auto.destino = true;
    if (melhor.uf && UFS.includes(melhor.uf)) { v.estado = melhor.uf; v.auto.estado = true; }
  }
  return v;
}

export const foraDoPeriodo = (v, data) => !!(data && v.saida && v.retorno && (data < somaDias(v.saida, -2) || data > somaDias(v.retorno, 2)));

// Texto do WhatsApp para um lançamento
function adicionar(v, l, comprovanteId, obs) {
  const r = lancar(v, l, comprovanteId, obs);
  if (r.repetido) { const rep = r.repetido; return `⚠️ Parece repetido: já está lançado como nº ${rep.n} (${rep.favorecido}, R$ ${reais(rep.valor)}). Não lancei de novo. Se for outra despesa, mande _lançar ${reais(l.valor)} ${l.despesa.toLowerCase()} ${l.favorecido}_.`; }
  const it = r.item;
  const avisos = r.avisos.map(a => a === "sem_data" ? `✍️ Não consegui ler a data. Preencha à mão: _corrigir ${it.n} data 15/10_`
    : a === "sem_favorecido" ? `✍️ Não consegui ler quem recebeu. Preencha à mão: _corrigir ${it.n} favorecido Nome da loja_`
    : `⚠️ A data ${dataBr(it.data)} está fora do período da viagem. Se estiver errada: _corrigir ${it.n} data 16/10_.`);
  return `✅ *Lançado nº ${it.n}*\n${diaMes(it.data) || "sem data"} · ${it.doc ? "Doc " + it.doc : "sem nº de documento"}\n${it.favorecido}${it.obs ? " - " + it.obs : ""}\n${it.despesa} · *R$ ${reais(it.valor)}*` + (avisos.length ? "\n" + avisos.join("\n") : "");
}
const somaDias = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);

async function receberComprovante(ctx, v, msg, viajante, hoje) {
  const responder = t => ctx.wa.texto(msg.telefone, t);
  let baixado;
  try { baixado = await ctx.baixar(msg.arquivo.url); } catch (e) {
    console.error("baixar:", e.message);
    return responder("Não consegui baixar o arquivo. Mande de novo, por favor.");
  }
  const mime = String(baixado.mime || msg.arquivo.mime || "").toLowerCase().split(";")[0];
  if (!/^image\/(jpeg|png|webp|gif)$/.test(mime) && mime !== "application/pdf")
    return responder("Esse tipo de arquivo eu não leio. Mande uma *foto* (JPG) ou um *PDF* do comprovante.");
  if (baixado.bytes.length > MAX_ARQUIVO) return responder("O arquivo é grande demais (máx. 8 MB). Mande uma foto menor.");

  const legenda = (msg.texto || "").trim();
  const mo = legenda.match(/^obs\.?:?\s+(.+)$/is);
  const obs = mo ? mo[1].trim() : "";
  let r;
  try {
    r = await ctx.ia.ler({ arquivo: { mime, base64: base64(baixado.bytes) }, texto: obs ? "" : legenda, viagem: v, hoje });
  } catch (e) {
    console.error("leitura:", e.message);
    return responder("Não consegui ler o comprovante agora. Tente mandar de novo daqui a pouco.");
  }
  const id = novoId();
  await salvarArquivo(ctx.store, id, baixado.bytes, mime, msg.arquivo.nome || "");
  if (!r.lancamentos.length) {
    // não deu para ler: guarda a foto e pede os dados à mão; o próximo "lançar" fica ligado a ela
    if (v.fotoManual) await apagarArquivo(ctx.store, v.fotoManual.id);
    v.fotoManual = { id, mime, nome: msg.arquivo.nome || "", obs };
    return responder("🤔 " + (r.problema || "Não consegui ler esse comprovante.")
      + "\n\n✍️ *Preencha à mão* para eu lançar com esta foto. Mande o valor, o tipo de despesa, quem recebeu e a data, assim:\n_lançar 25,98 alimentação WMS Supermercados 16/10_"
      + "\n\nSe a foto não for de uma despesa, mande *descartar foto*.");
  }
  const linhas = r.lancamentos.map(l => adicionar(v, l, id, obs));
  if (v.itens.some(i => i.comprovante === id)) {
    v.comprovantes.push({ id, mime });
    await arquivarComprovante(ctx, { viajante, viagem: v, arqId: id, mime, itens: v.itens.filter(i => i.comprovante === id) })
      .catch(e => console.error("drive:", e.message));
  } else await apagarArquivo(ctx.store, id);
  await responder(linhas.join("\n\n") + "\n\n" + resumoTotal(v) + "\n_Algo errado? Ex.: corrigir " + (v.itens.at(-1)?.n || 1) + " valor 25,90 · apagar " + (v.itens.at(-1)?.n || 1) + "_");
}

// ---------- PDF ----------

export function dadosPdf(v, viajante, hoje) {
  return { ...v, quem: v.quem || viajante.quem || viajante.nome, dataRelatorio: v.dataRelatorio || hoje,
    assinatura: { nome: viajante.nome, cargo: viajante.cargo || "" },
    visto: { nome: viajante.visto_nome || "", cargo: viajante.visto_cargo || "" } };
}

// PDF de um relatório guardado (fechado ou prévia) — usado pela rota GET do Worker
export async function gerarPdf(store, relId) {
  const rel = await store.get(K.relatorio(relId));
  return rel ? pdfDe(store, rel) : null;
}
export async function pdfDe(store, rel) {
  const fotos = [];
  for (const c of rel.comprovantes) {
    if (c.mime !== "image/jpeg") continue;
    const a = await lerArquivo(store, c.id);
    if (!a) continue;
    const itens = ordenarItens(rel.itens).filter(i => i.comprovante === c.id);
    if (!itens.length) continue;
    fotos.push({ bytes: a.bytes, data: itens[0].data,
      legenda: itens.map(i => `Lançamento nº ${i.n} · ${diaMes(i.data)} · ${i.favorecido} · ${i.despesa} · R$ ${reais(i.valor)}`).join("   |   ") });
  }
  fotos.sort((a, b) => (a.data || "9").localeCompare(b.data || "9"));
  return { pdf: montarPdf(rel, fotos), nome: nomeArquivo(rel) };
}

export const nomeArquivo = rel => `Relatorio de Despesas de Viagem - ${rel.destino || "viagem"} - ${dataBr(rel.saida).replace(/\//g, "-") || "sem data"}.pdf`
  .normalize("NFD").replace(/[̀-ͯ]/g, "");

export async function guardarRelatorio(ctx, tel, v, viajante, hoje, previa) {
  const relId = novoId();
  const rel = { ...dadosPdf(v, viajante, hoje), tel, relId, previa: !!previa, etapa: null, financeiro: viajante.financeiro || {} };
  delete rel.proximo;
  await ctx.store.put(K.relatorio(relId), rel);
  return rel;
}

export const nomePlanilha = rel => nomeArquivo(rel).replace(/^Relatorio de Despesas de Viagem/, "Importacao financeiro").replace(/\.pdf$/, ".xls");

// Planilha de importação do sistema financeiro (uma linha por lançamento), já guardada em K.relatorio
// Só o painel do administrador chama isto. Vários relatórios → uma planilha só, na ordem dada.
export async function gerarPlanilha(store, relIds) {
  const ids = Array.isArray(relIds) ? relIds : [relIds];
  const rels = [];
  for (const id of ids) { const r = await store.get(K.relatorio(id)); if (r) rels.push(r); }
  if (!rels.length) return null;
  const linhas = rels.flatMap(rel => linhasPlanilha(rel, { financeiro: rel.financeiro }));
  const nome = rels.length === 1 ? nomePlanilha(rels[0]) : `Importacao financeiro - ${rels.length} relatorios.xls`;
  return { xls: montarXls(linhas), nome, rels };
}

// Guarda o relatório enviado no índice do painel do administrador
export async function registrarEnviado(ctx, rel, origem) {
  const lista = (await ctx.store.get(K.enviados)) || [];
  lista.push({ relId: rel.relId, tel: rel.tel, nome: rel.assinatura?.nome || "", quem: rel.quem, destino: rel.destino, estado: rel.estado,
    saida: rel.saida, retorno: rel.retorno, total: totais(rel).subtotal, itens: rel.itens.length, semCnpj: rel.itens.filter(i => !i.cnpj).length,
    enviado: ctx.agora(), origem, importado: null });
  await ctx.store.put(K.enviados, lista.slice(-2000));
  const hist = (await ctx.store.get(K.historico(rel.tel))) || [];
  hist.push({ relId: rel.relId, destino: rel.destino, estado: rel.estado, saida: rel.saida, retorno: rel.retorno, total: totais(rel).subtotal, fechado: rel.dataRelatorio });
  await ctx.store.put(K.historico(rel.tel), hist.slice(-50));
  // cópia no Google Drive do administrador (se estiver conectado)
  await arquivarRelatorio(ctx, rel, nomeArquivo(rel)).catch(e => console.error("drive:", e.message));
  // aviso opcional ao administrador pelo WhatsApp
  const adm = lerTelefone(ctx.env.ADMIN_WHATSAPP || "");
  if (adm && ctx.wa) await ctx.wa.texto(adm, `🧾 Novo relatório de viagem enviado por ${rel.assinatura?.nome || rel.quem}: ${rel.destino}${rel.estado ? " – " + rel.estado : ""}, ${rel.itens.length} lançamentos, R$ ${reais(totais(rel).subtotal)}.\nA planilha está no painel do administrador.`).catch(e => console.error("aviso admin:", e.message));
}

async function enviarPdf(ctx, tel, v, viajante, hoje, previa) {
  if (!v.itens.length && previa) return ctx.wa.texto(tel, "O relatório ainda não tem lançamentos. Mande a foto de uma nota ou recibo.");
  const rel = await guardarRelatorio(ctx, tel, v, viajante, hoje, previa);
  const relId = rel.relId;
  const t = totais(rel);
  const legenda = `${previa ? "👀 Prévia do relatório" : "📄 Relatório de Despesas de Viagem"}: ${rel.destino}${rel.estado ? " – " + rel.estado : ""}\n${rel.itens.length} lançamentos · Total R$ ${reais(t.subtotal)}`
    + (rel.adiantado ? `\nAdiantado R$ ${reais(rel.adiantado)} · ${t.resultado >= 0 ? "devolver" : "a receber"} R$ ${reais(Math.abs(t.resultado))}` : "");
  await ctx.wa.arquivo(tel, await ctx.link("r", relId), nomeArquivo(rel), legenda);
  // comprovantes em PDF não entram dentro do relatório: vão junto, como arquivos separados
  for (const c of rel.comprovantes.filter(c => c.mime !== "image/jpeg")) {
    const its = rel.itens.filter(i => i.comprovante === c.id);
    if (!its.length) continue;
    const ext = c.mime === "application/pdf" ? "pdf" : c.mime.split("/")[1];
    await ctx.wa.arquivo(tel, await ctx.link("a", c.id), `Comprovante ${its.map(i => i.n).join("-")}.${ext}`, `Comprovante do lançamento ${its.map(i => "nº " + i.n).join(", ")}`);
  }
  return rel;
}

async function fechar(ctx, tel, v, viajante, hoje) {
  v.dataRelatorio = hoje;
  const rel = await enviarPdf(ctx, tel, v, viajante, hoje, false);
  await registrarEnviado(ctx, rel, "whatsapp");
  await ctx.store.delete(K.viagem(tel));
  return ctx.wa.texto(tel, "✅ Relatório enviado ao financeiro. Imprima, assine e entregue com os comprovantes originais.\nPara a próxima viagem, é só mandar a foto da primeira nota ou *nova viagem*.");
}

async function listarHistorico(ctx, tel) {
  const hist = (await ctx.store.get(K.historico(tel))) || [];
  if (!hist.length) return "Nenhum relatório fechado ainda.";
  return ["*Relatórios fechados*", ...hist.map((h, i) => `*${i + 1}.* ${h.destino}${h.estado ? " – " + h.estado : ""} · ${dataBr(h.saida)} a ${dataBr(h.retorno)} · R$ ${reais(h.total)}`), "", "_reenviar 1_ manda o PDF de novo."].join("\n");
}

async function reenviar(ctx, tel, n) {
  const hist = (await ctx.store.get(K.historico(tel))) || [];
  const h = hist[n - 1];
  if (!h) return ctx.wa.texto(tel, "Não achei esse relatório. Mande *relatórios* para ver a lista.");
  const rel = await ctx.store.get(K.relatorio(h.relId));
  await ctx.wa.arquivo(tel, await ctx.link("r", h.relId), nomeArquivo(rel || h), `📄 ${h.destino} · R$ ${reais(h.total)}`);
}
