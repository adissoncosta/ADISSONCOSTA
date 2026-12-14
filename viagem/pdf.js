// Gera o PDF do Relatório de Despesas de Viagem no layout do modelo (A4), sem dependências.
// Página 1: o relatório. Páginas seguintes: os comprovantes em foto (JPEG), um por página.
//
// montarPdf(viagem, fotos) → Uint8Array
//   viagem: { destino, estado, motivo, quem, saida, retorno, adiantado, descricao, itens: [...],
//             assinatura: { nome, cargo }, visto: { nome, cargo }, dataRelatorio }
//   fotos:  [{ bytes: Uint8Array (JPEG), legenda }]

// ---------- fontes (Helvetica e Helvetica-Bold, larguras em 1/1000 de ponto) ----------

const LARG = {
  n: "278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584",
  b: "278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584",
};
const TAB = { n: LARG.n.split(",").map(Number), b: LARG.b.split(",").map(Number) };

// Texto → bytes WinAnsi (Latin-1 + alguns sinais); o que não existe na fonte perde o acento ou vira "?"
const WIN = { "€": 0x80, "‚": 0x82, "„": 0x84, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97 };
function winAnsi(s) {
  const out = [];
  for (const ch of String(s ?? "")) {
    const c = ch.codePointAt(0);
    if (c >= 32 && c < 127) out.push(c);
    else if (c >= 0xa0 && c <= 0xff) out.push(c);
    else if (WIN[ch]) out.push(WIN[ch]);
    else if (c === 9 || c === 10 || c === 13) out.push(32);
    else {
      const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
      const b = base.codePointAt(0);
      out.push(base && b >= 32 && b < 127 ? b : 63);
    }
  }
  return out;
}

function larguraCodigo(c, fonte) {
  const t = TAB[fonte];
  if (c >= 32 && c < 127) return t[c - 32];
  if (c >= 0xc0) {                                  // letras acentuadas: largura da letra sem acento
    const base = String.fromCharCode(c).normalize("NFD")[0].charCodeAt(0);
    if (base >= 32 && base < 127) return t[base - 32];
  }
  if (c === 0x85) return 1000;
  if (c === 0x96) return 556;
  if (c === 0x97) return 1000;
  return 556;
}
export const larguraTexto = (s, tam, fonte = "n") =>
  winAnsi(s).reduce((t, c) => t + larguraCodigo(c, fonte), 0) * tam / 1000;

// Corta o texto para caber na largura, com reticências
function caber(s, tam, fonte, max) {
  s = String(s ?? "");
  if (larguraTexto(s, tam, fonte) <= max) return s;
  while (s.length > 1 && larguraTexto(s + "…", tam, fonte) > max) s = s.slice(0, -1);
  return s.trimEnd() + "…";
}

// Quebra em linhas que cabem na largura (respeita as quebras de linha do texto)
export function quebrarLinhas(texto, tam, fonte, max) {
  const linhas = [];
  for (const par of String(texto ?? "").split(/\r?\n/)) {
    let atual = "";
    for (const palavra of par.split(/\s+/).filter(Boolean)) {
      const tentativa = atual ? atual + " " + palavra : palavra;
      if (larguraTexto(tentativa, tam, fonte) <= max) atual = tentativa;
      else { if (atual) linhas.push(atual); atual = caber(palavra, tam, fonte, max); }
    }
    linhas.push(atual);
  }
  return linhas;
}

// ---------- desenho de uma página ----------

class Pagina {
  constructor() { this.ops = []; this.imagens = []; }
  texto(x, y, s, { tam = 9, negrito = false, alinhar = "esq", max = 0 } = {}) {
    const f = negrito ? "b" : "n";
    if (max) s = caber(s, tam, f, max);
    const w = larguraTexto(s, tam, f);
    const x0 = alinhar === "dir" ? x - w : alinhar === "centro" ? x - w / 2 : x;
    const hex = winAnsi(s).map(c => c.toString(16).padStart(2, "0")).join("");
    this.ops.push(`BT /${negrito ? "F2" : "F1"} ${tam} Tf ${n(x0)} ${n(y)} Td <${hex}> Tj ET`);
  }
  linha(x1, y1, x2, y2, esp = 0.6) { this.ops.push(`${esp} w ${n(x1)} ${n(y1)} m ${n(x2)} ${n(y2)} l S`); }
  ret(x, y, w, h, esp = 0.8) { this.ops.push(`${esp} w ${n(x)} ${n(y)} ${n(w)} ${n(h)} re S`); }
  imagem(nome, x, y, w, h) { this.ops.push(`q ${n(w)} 0 0 ${n(h)} ${n(x)} ${n(y)} cm /${nome} Do Q`); }
}
const n = v => (Math.round(v * 100) / 100).toString();

// ---------- formatação ----------

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const diaMes = iso => /^\d{4}-\d{2}-\d{2}$/.test(iso || "") ? `${iso.slice(8, 10)}/${MESES[Number(iso.slice(5, 7)) - 1]}` : "";
export const dataBr = iso => /^\d{4}-\d{2}-\d{2}$/.test(iso || "") ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "";
export const reais = v => Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const ordenarItens = itens => [...(itens || [])].sort((a, b) => (a.data || "9").localeCompare(b.data || "9") || a.n - b.n);

export function totais(v) {
  const subtotal = Math.round((v.itens || []).reduce((t, i) => t + Number(i.valor || 0), 0) * 100) / 100;
  const adiantado = Number(v.adiantado || 0);
  return { subtotal, adiantado, resultado: Math.round((adiantado - subtotal) * 100) / 100 };
}

// ---------- página do relatório ----------

const X0 = 40, X1 = 555, LARGURA = X1 - X0;
// colunas: DATA | Nº DOC. | FAVORECIDO | DESPESA | VALOR
const COL = [X0, 92, 175, 392, 470, X1];
const LINHAS_TABELA = 24, ALT_LINHA = 12.5;

function paginaRelatorio(v, itens, { continuacao = false, ultima = true } = {}) {
  const p = new Pagina();
  let y = 806;
  // título
  p.ret(X0, y - 28, LARGURA, 28, 1.2);
  p.texto((X0 + X1) / 2, y - 21, "RELATÓRIO DE DESPESAS DE VIAGEM" + (continuacao ? " (continuação)" : ""), { tam: continuacao ? 16 : 20, negrito: true, alinhar: "centro" });
  y -= 28;
  // cabeçalho
  const campo = (rot, val, x, yy, tam = 10) => {
    p.texto(x, yy, rot, { tam, negrito: true });
    p.texto(x + larguraTexto(rot + " ", tam, "b"), yy, val || "", { tam, negrito: true, max: 330 });
  };
  campo("DESTINO:", v.destino, X0 + 2, y - 11);
  campo("ESTADO:", v.estado, 430, y - 11);
  p.linha(X0, y - 14, X1, y - 14);
  campo("MOTIVO:", v.motivo, X0 + 2, y - 23, 8);
  p.linha(X0, y - 26, X1, y - 26);
  campo("QUEM:", v.quem, X0 + 2, y - 37);
  p.linha(X0, y - 40, X1, y - 40);
  p.texto(X0 + 12, y - 51, "SAÍDA:", { tam: 10, negrito: true });
  p.texto(150, y - 51, dataBr(v.saida), { tam: 10, negrito: true });
  p.texto(330, y - 51, "RETORNO:", { tam: 10, negrito: true });
  p.texto(395, y - 51, dataBr(v.retorno), { tam: 10, negrito: true });
  p.linha(X0, y, X0, y - 54, 0.8);
  p.linha(X1, y, X1, y - 54, 0.8);
  y -= 54;
  // discriminação
  p.ret(X0, y - 18, LARGURA, 18);
  p.texto((X0 + X1) / 2, y - 14, "DISCRIMINAÇÃO DAS DESPESAS", { tam: 14, negrito: true, alinhar: "centro" });
  y -= 18;
  const topoTabela = y;
  const cab = ["DATA", "Nº DOC.", "FAVORECIDO", "DESPESA", "VALOR"];
  cab.forEach((t, i) => p.texto((COL[i] + COL[i + 1]) / 2, y - 9.5, t, { tam: 9, negrito: true, alinhar: "centro" }));
  y -= ALT_LINHA;
  p.linha(X0, y, X1, y);
  for (let i = 0; i < LINHAS_TABELA; i++) {
    const it = itens[i];
    const base = y - 9;
    if (it) {
      p.texto((COL[0] + COL[1]) / 2, base, diaMes(it.data), { tam: 7.5, alinhar: "centro" });
      p.texto((COL[1] + COL[2]) / 2, base, it.doc || "", { tam: 7.5, alinhar: "centro", max: COL[2] - COL[1] - 4 });
      const fav = it.obs ? `${it.favorecido} - ${it.obs}` : it.favorecido;
      p.texto(COL[2] + 2, base, fav || "", { tam: 6.5, max: COL[3] - COL[2] - 4 });
      p.texto(COL[3] + 2, base, it.despesa || "", { tam: 6.5, negrito: true, max: COL[4] - COL[3] - 4 });
      p.texto(COL[4] + 3, base, "R$", { tam: 8 });
      p.texto(COL[5] - 3, base, reais(it.valor), { tam: 8, alinhar: "dir" });
    }
    y -= ALT_LINHA;
    p.linha(X0, y, X1, y, 0.4);
  }
  COL.forEach((x, i) => p.linha(x, topoTabela, x, y, i === 0 || i === COL.length - 1 ? 0.8 : 0.5));
  // totais
  const t = totais(v);
  const linhaTotal = (rotulo, valor, negrito, mostrar = true) => {
    p.texto(X0 + 2, y - 9.5, rotulo, { tam: 9 });
    if (mostrar) {
      p.texto(COL[4] + 3, y - 9.5, "R$", { tam: 9, negrito });
      p.texto(COL[5] - 3, y - 9.5, reais(valor), { tam: 9, negrito, alinhar: "dir" });
    }
    y -= ALT_LINHA;
    p.linha(X0, y, X1, y, 0.5);
  };
  const topoTotais = y;
  const igual = s => s + "=".repeat(Math.max(3, Math.floor((COL[4] - X0 - 10 - larguraTexto(s + ">", 9)) / larguraTexto("=", 9)))) + ">";
  if (!ultima) {
    linhaTotal(igual("SUBTOTAL DESTA PÁGINA"), itens.reduce((s, i) => s + Number(i.valor || 0), 0), true);
  } else {
    linhaTotal(igual("1-SUB-TOTAL DOS CUSTOS DA VIAGEM (PAGOS)"), t.subtotal, true);
    linhaTotal(igual("2-VALOR ADIANTADO"), t.adiantado, false, t.adiantado > 0);
    linhaTotal(igual("3-RESULTADO - TROCO OU DEVOLVER (1 MENOS 2)"), Math.abs(t.resultado), false, t.adiantado > 0);
    y -= 6;
    p.linha(X0, y, X1, y, 0.5);
    linhaTotal(igual("4- CUSTO TOTAL DA VIAGEM"), t.subtotal, true);
  }
  p.ret(X0, y, LARGURA, topoTotais - y);
  p.linha(COL[4], topoTotais, COL[4], y, 0.5);
  if (!ultima) return p;

  // resultados da viagem
  p.ret(X0, y - 15, LARGURA, 15);
  p.texto((X0 + X1) / 2, y - 11.5, "DESCREVER OS RESULTADOS DA VIAGEM", { tam: 11, negrito: true, alinhar: "centro" });
  y -= 15;
  const topoDesc = y;
  const linhas = quebrarLinhas(v.descricao || "", 9, "n", LARGURA - 12).slice(0, 14);
  linhas.forEach((l, i) => p.texto(X0 + 6, y - 12 - i * 11.5, l, { tam: 9 }));
  y = Math.min(y - 12 - linhas.length * 11.5 - 8, topoDesc - 140);
  // assinaturas
  const yAss = Math.max(y, 70);
  p.linha(X0, topoDesc, X0, yAss - 36, 0.8);
  p.linha(X1, topoDesc, X1, yAss - 36, 0.8);
  const bloco = (x, w, titulo, nome, cargo, data) => {
    p.linha(x, yAss, x + w, yAss, 0.8);
    if (titulo) p.texto(x + 2, yAss - 0 + 3, titulo, { tam: 9 });
    p.ret(x, yAss - 36, w, 36, 0.6);
    p.linha(x, yAss - 12, x + w, yAss - 12, 0.4);
    p.linha(x, yAss - 24, x + w, yAss - 24, 0.4);
    p.texto(x + 3, yAss - 9.5, nome || "", { tam: 8.5, max: w - 6 });
    p.texto(x + 3, yAss - 21.5, cargo || "", { tam: 8.5, max: w - 6 });
    p.texto(x + 3, yAss - 33.5, "DATA:" + (data ? " " + data : ""), { tam: 8.5 });
  };
  const ap = v.aprovacao?.decisao === "aprovado" ? v.aprovacao : null;
  bloco(X0, 240, ap ? "VISTOS: APROVADO PELO SITE" : "VISTOS:", ap ? ap.nome : v.visto?.nome, ap ? (ap.cargo || v.visto?.cargo) : v.visto?.cargo, ap ? dataBr(ap.data) : "");
  bloco(X1 - 255, 255, "", v.assinatura?.nome, v.assinatura?.cargo, dataBr(v.dataRelatorio));
  p.linha(X0, yAss - 36, X1, yAss - 36, 0.8);
  return p;
}

// ---------- páginas dos comprovantes ----------

// Largura, altura e cores de um JPEG (lê o marcador SOF); não é JPEG → null
export function infoJpeg(b) {
  if (!b || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
    const len = (b[i + 2] << 8) | b[i + 3];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
      return { altura: (b[i + 5] << 8) | b[i + 6], largura: (b[i + 7] << 8) | b[i + 8], cores: b[i + 9] };
    i += 2 + len;
  }
  return null;
}

function paginaFoto(foto, nomeImg, info, num, totalFotos) {
  const p = new Pagina();
  p.texto(X0, 812, `Comprovante ${num} de ${totalFotos}`, { tam: 10, negrito: true });
  if (foto.legenda) p.texto(X0, 798, foto.legenda, { tam: 9, max: LARGURA });
  const caixaW = LARGURA, caixaH = 760;
  const esc = Math.min(caixaW / info.largura, caixaH / info.altura);
  const w = info.largura * esc, h = info.altura * esc;
  p.imagem(nomeImg, X0 + (caixaW - w) / 2, 790 - h, w, h);
  p.imagens.push(nomeImg);
  return p;
}

// ---------- montagem do arquivo ----------

const enc = new TextEncoder();

export function montarPdf(viagem, fotos = []) {
  const itens = ordenarItens(viagem.itens);
  const paginas = [];
  // tabela: 24 linhas por página; páginas de continuação se houver mais lançamentos
  const blocos = [];
  for (let i = 0; i < Math.max(itens.length, 1); i += LINHAS_TABELA) blocos.push(itens.slice(i, i + LINHAS_TABELA));
  blocos.forEach((b, i) => paginas.push(paginaRelatorio(viagem, b, { continuacao: i > 0, ultima: i === blocos.length - 1 })));
  // comprovantes
  const imgs = [];
  const validas = fotos.map(f => ({ f, info: infoJpeg(f.bytes) })).filter(x => x.info && x.info.cores !== 4);
  validas.forEach(({ f, info }, i) => {
    const nome = "Im" + (i + 1);
    imgs.push({ nome, bytes: f.bytes, info });
    paginas.push(paginaFoto(f, nome, info, i + 1, validas.length));
  });

  // objetos: 1 catálogo, 2 páginas, 3 F1, 4 F2, depois imagens, depois (conteúdo, página) de cada página
  const objs = [];
  const add = partes => { objs.push(partes); return objs.length; };
  add(null); add(null);
  add([enc.encode("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")]);
  add([enc.encode("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>")]);
  const idImg = {};
  for (const im of imgs) {
    const cs = im.info.cores === 1 ? "/DeviceGray" : "/DeviceRGB";
    idImg[im.nome] = add([
      enc.encode(`<< /Type /XObject /Subtype /Image /Width ${im.info.largura} /Height ${im.info.altura} /ColorSpace ${cs} /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.length} >>\nstream\n`),
      im.bytes, enc.encode("\nendstream"),
    ]);
  }
  const kids = [];
  for (const p of paginas) {
    const conteudo = enc.encode("0 0 0 RG 0 0 0 rg\n" + p.ops.join("\n"));
    const c = add([enc.encode(`<< /Length ${conteudo.length} >>\nstream\n`), conteudo, enc.encode("\nendstream")]);
    const xo = p.imagens.length ? ` /XObject << ${p.imagens.map(nm => `/${nm} ${idImg[nm]} 0 R`).join(" ")} >>` : "";
    kids.push(add([enc.encode(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xo} >> /Contents ${c} 0 R >>`)]));
  }
  objs[0] = [enc.encode("<< /Type /Catalog /Pages 2 0 R >>")];
  objs[1] = [enc.encode(`<< /Type /Pages /Kids [${kids.map(k => k + " 0 R").join(" ")}] /Count ${kids.length} >>`)];

  const saida = [enc.encode("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")];
  let pos = saida[0].length;
  const offsets = [];
  objs.forEach((partes, i) => {
    offsets.push(pos);
    const bloco = [enc.encode(`${i + 1} 0 obj\n`), ...partes, enc.encode("\nendobj\n")];
    for (const b of bloco) { saida.push(b); pos += b.length; }
  });
  const xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("")
    + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
  saida.push(enc.encode(xref));
  const total = saida.reduce((t, b) => t + b.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const b of saida) { out.set(b, o); o += b.length; }
  return out;
}
