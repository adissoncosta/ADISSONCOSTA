// Planilha de importação para o sistema financeiro, no formato do modelo "PLANILHA MODELO - SIM 2026.xls":
// aba "Dados" com uma linha por lançamento e aba "Orientações". Gera um .xls (Excel 97-2003, BIFF8)
// sem dependências, com os mesmos formatos de célula do modelo (datas dd/mm/yyyy, valor #,##0.00, texto @).
//
// linhasPlanilha(relatorio, viajante) → [{ competencia, vencimento, pagamento, valor, categoria, descricao,
//                                         fornecedor, documento, centroCusto, observacoes }]
// montarXls(linhas) → Uint8Array

import { ordenarItens } from "./pdf.js";
import { documento } from "../nfse/documentos.js";

export const CABECALHO = ["Data de Competência", "Data de Vencimento", "Data de Pagamento", "Valor", "Categoria", "Descrição",
  "Cliente/Fornecedor", "CNPJ/CPF Cliente/Fornecedor", "Centro de Custo", "Observações"];
const LARGURAS = [13.84, 13.84, 10.99, 12.41, 30.84, 30.84, 30.84, 25.2, 15.27, 24.84];
export const ORIENTACOES = [
  "Orientações de preenchimento da planilha:",
  "* A data de pagamento precisa ser igual ou inferior a data de hoje, caso a mesma seja superior ao dia de hoje o lançamento será importado com o status: \"Em Aberto\".",
  "* Não utilizar caracteres especiais, como por exemplo: ' \" ! @ #  %  ¨  &  *  (  )  ª  º  §  + _  - ? ° [ { } ] : ;",
  "* Cole as informações planilha utilizando a função \"Colar Especial > Colar Valores\" para não perder a formatação padrão das células;",
  "* Verificar se não ficou espaços entre os dados informados, principalmente quando as informações são coladas;",
  "* As células não podem conter fórmulas;",
];

// Tira os caracteres proibidos pelas orientações do modelo e os espaços sobrando
export const limpar = s => String(s ?? "").replace(/['"!@#%¨&*()ªº§+_\-?°[\]{}:;–—]/g, " ").replace(/\s+/g, " ").trim();

// Padrões do extrato do sistema financeiro (lançamentos de "RELATÓRIO DE VIAGEM" já importados)
export const CENTRO_CUSTO = "MINISTÉRIO DE MISSÕES";
export const CATEGORIAS_FIN = ["VIAGENS E ESTADIAS DE DIRETORES", "VIAGENS E ESTADIAS DE SUPERVISORES",
  "VIAGENS ESTADIAS DO DIRETOR INTERNACIONAL", "VIAGENS E ESTADIAS DE MISSIONÁRIOS"];
// Tipo de despesa do relatório → como o extrato descreve
export const DESCRICAO_DESPESA = {
  Abastecimento: "DESPESA COM COMBUSTÍVEIS", Alimentação: "DESPESA COM LANCHES E REFEIÇÕES", Hospedagem: "DESPESA COM HOSPEDAGEM",
  Estacionamento: "DESPESA COM ESTACIONAMENTO", Pedágio: "DESPESA COM PEDÁGIOS", Transporte: "DESPESA COM LOCOMOÇÃO",
  Passagem: "DESPESA COM PASSAGENS", Material: "DESPESA COM MATERIAIS", Outros: "DESPESAS DIVERSAS",
};

// Categoria do plano de contas: a configurada para o viajante, senão pelo cargo (diretor ou supervisor)
export function categoriaPadrao(rel) {
  const fin = rel.financeiro || {};
  if (fin.categoria) return fin.categoria;
  const cargo = semAcentoMaiusc(rel.assinatura?.cargo || "");
  if (/DIRETOR INTERNACIONAL/.test(cargo)) return CATEGORIAS_FIN[2];
  return /DIRETOR/.test(cargo) ? CATEGORIAS_FIN[0] : CATEGORIAS_FIN[1];
}
const semAcentoMaiusc = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();

// "Pr. Elias Torres Rosa" → "PR ELIAS TORRES", como no extrato
const TITULOS = new Set(["PR", "PRA", "PASTOR", "PASTORA", "MISS", "MISSIONARIO", "MISSIONARIA", "EV", "EVANGELISTA", "BP", "BISPO", "DIAC", "PRESB", "APOSTOLO"]);
const LIGACOES = new Set(["DA", "DE", "DO", "DAS", "DOS", "E"]);
export function nomeExtrato(rel) {
  const fin = rel.financeiro || {};
  if (fin.nome_extrato) return limpar(fin.nome_extrato).toUpperCase();
  const partes = limpar(String(rel.assinatura?.nome || rel.quem || "").replace(/\./g, " ")).toUpperCase().split(" ").filter(Boolean);
  const titulo = partes.length && TITULOS.has(semAcentoMaiusc(partes[0])) ? partes.shift() : "PR";
  return [titulo, ...partes.filter(p => !LIGACOES.has(p)).slice(0, 2)].join(" ");
}

// Data de vencimento e de pagamento do relatório: a definida no painel, senão o dia em que foi enviado
export const dataPagamento = rel => rel.dataPagamento || rel.dataRelatorio || "";

export function linhasPlanilha(rel, viajante = {}) {
  const fin = viajante.financeiro || rel.financeiro || {};
  rel = { ...rel, financeiro: fin };
  const quem = nomeExtrato(rel), destino = limpar(rel.destino || "").toUpperCase();
  const categoria = rel.categoriaFin || categoriaPadrao(rel);
  return ordenarItens(rel.itens).map(it => {
    const pag = fin.pagamento === "vazio" ? "" : fin.pagamento === "despesa" ? it.data : dataPagamento(rel) || it.data;
    const doc = documento(it.cnpj || "");
    const nf = it.doc && /^\d+$/.test(it.doc) && it.despesa !== "Pedágio" ? ` NFe ${it.doc}` : "";
    return {
      competencia: it.data,
      vencimento: pag,
      pagamento: pag,
      valor: -Math.abs(Number(it.valor)),
      categoria: limpar(it.categoriaFin || (fin.categorias || {})[it.despesa] || categoria),
      descricao: limpar(`${DESCRICAO_DESPESA[it.despesa] || "DESPESA COM " + it.despesa.toUpperCase()}${nf}, RELATÓRIO DE VIAGEM ${quem}${destino ? " VIAGEM A " + destino : ""}`),
      fornecedor: limpar(it.favorecido).toUpperCase(),
      documento: doc ? doc.numero : "",
      centroCusto: limpar(rel.centroCusto || fin.centro_custo || CENTRO_CUSTO),
      observacoes: limpar(it.obs || ""),
    };
  });
}

// ---------- BIFF8 ----------

class Buf {
  constructor() { this.b = []; }
  u8(v) { this.b.push(v & 0xff); return this; }
  u16(v) { return this.u8(v).u8(v >> 8); }
  u32(v) { return this.u16(v & 0xffff).u16(v >>> 16); }
  f64(v) { const d = new DataView(new ArrayBuffer(8)); d.setFloat64(0, v, true); for (let i = 0; i < 8; i++) this.u8(d.getUint8(i)); return this; }
  bytes(a) { for (const x of a) this.u8(x); return this; }
  // XLUnicodeString (cch de 2 bytes) ou ShortXLUnicodeString (cch de 1 byte), sempre em UTF-16
  str(s, curta = false) {
    const t = String(s);
    curta ? this.u8(t.length) : this.u16(t.length);
    this.u8(1);
    for (let i = 0; i < t.length; i++) this.u16(t.charCodeAt(i));
    return this;
  }
}
const reg = (tipo, corpo) => new Buf().u16(tipo).u16(corpo.b.length).bytes(corpo.b).b;
const anexar = (destino, origem) => { for (const x of origem) destino.push(x); };

const XF_PADRAO = 15, XF_DATA = 16, XF_VALOR = 17, XF_TEXTO = 18, XF_CAB_DATA = 19, XF_CAB_VALOR = 20, XF_CAB_TEXTO = 21;

function xf(fonte, formato, estilo, cabecalho = false) {
  const b = new Buf().u16(fonte).u16(formato).u16(estilo ? 0xfff5 : 0x0001)
    .u8(0x20).u8(0).u8(0).u8(estilo ? 0 : 0xfc);
  if (cabecalho) {
    // bordas finas e preenchimento cinza claro (índice 22 da paleta padrão)
    b.u32(0x1 | 0x1 << 4 | 0x1 << 8 | 0x1 << 12 | 8 << 16 | 8 << 23).u32(8 | 8 << 7 | 1 << 26).u16(22 | 64 << 7);
  } else b.u32(0).u32(0).u16(64 | 65 << 7);
  return reg(0x00e0, b);
}

const serial = iso => (Date.parse(iso + "T00:00:00Z") - Date.UTC(1899, 11, 30)) / 864e5;

function globais(abas) {
  const r = [];
  anexar(r, reg(0x0809, new Buf().u16(0x0600).u16(0x0005).u16(0x0dbb).u16(0x07cc).u32(0).u32(0x6)));  // BOF
  anexar(r, reg(0x0042, new Buf().u16(1200)));                                                           // CODEPAGE
  anexar(r, reg(0x003d, new Buf().u16(0).u16(0).u16(0x3a98).u16(0x2328).u16(0x38).u16(0).u16(0).u16(1).u16(0x258))); // WINDOW1
  anexar(r, reg(0x0022, new Buf().u16(0)));                                                              // DATEMODE 1900
  for (let i = 0; i < 6; i++)                                                                            // FONT (o 4 é pulado)
    anexar(r, reg(0x0031, new Buf().u16(220).u16(0).u16(0x7fff).u16(i === 5 ? 700 : 400).u16(0).u8(0).u8(2).u8(0).u8(0).str("Calibri", true)));
  anexar(r, reg(0x041e, new Buf().u16(164).str("dd/mm/yyyy")));                                          // FORMAT
  for (let i = 0; i < 15; i++) anexar(r, xf(0, 0, true));                                               // XF de estilo
  anexar(r, xf(0, 0, false));                                                                            // 15 padrão
  anexar(r, xf(0, 164, false));                                                                          // 16 data
  anexar(r, xf(0, 4, false));                                                                            // 17 #,##0.00
  anexar(r, xf(0, 49, false));                                                                           // 18 @
  [xf(0, 164, false, true), xf(0, 4, false, true), xf(0, 49, false, true)].forEach(x => anexar(r, x));             // 19-21 cabeçalho
  anexar(r, reg(0x0293, new Buf().u16(0x8000).u8(0).u8(0xff)));                                          // STYLE Normal
  const posBoundsheet = [];
  for (const a of abas) {
    posBoundsheet.push(r.length + 4);
    anexar(r, reg(0x0085, new Buf().u32(0).u8(0).u8(0).str(a.nome, true)));                             // BOUNDSHEET
  }
  anexar(r, reg(0x000a, new Buf()));                                                                     // EOF
  return { bytes: r, posBoundsheet };
}

function aba(celulas, larguras, nLinhas, nCols, selecionada) {
  const r = [];
  anexar(r, reg(0x0809, new Buf().u16(0x0600).u16(0x0010).u16(0x0dbb).u16(0x07cc).u32(0).u32(0x6)));
  anexar(r, reg(0x0200, new Buf().u32(0).u32(nLinhas).u16(0).u16(nCols).u16(0)));                       // DIMENSIONS
  larguras.forEach((w, c) => anexar(r, reg(0x007d, new Buf().u16(c).u16(c).u16(Math.round(w * 256)).u16(XF_PADRAO).u16(0).u16(0))));
  for (const { l, c, xf: x, v } of celulas) {
    if (typeof v === "number") anexar(r, reg(0x0203, new Buf().u16(l).u16(c).u16(x).f64(v)));          // NUMBER
    else anexar(r, reg(0x0204, new Buf().u16(l).u16(c).u16(x).str(String(v).slice(0, 255))));         // LABEL
  }
  anexar(r, reg(0x023e, new Buf().u16(selecionada ? 0x06b6 : 0x00b6).u16(0).u16(0).u16(64).u16(0).u16(0).u16(0).u16(0).u16(0))); // WINDOW2
  anexar(r, reg(0x000a, new Buf()));
  return r;
}

export function montarXls(linhas) {
  const dados = CABECALHO.map((v, c) => ({ l: 0, c, v, xf: c < 3 ? XF_CAB_DATA : c === 3 ? XF_CAB_VALOR : XF_CAB_TEXTO }));
  linhas.forEach((ln, i) => {
    const l = i + 1;
    const vals = [ln.competencia, ln.vencimento, ln.pagamento, ln.valor, ln.categoria, ln.descricao, ln.fornecedor, ln.documento, ln.centroCusto, ln.observacoes];
    vals.forEach((v, c) => {
      if (v === "" || v == null) return;
      if (c < 3) dados.push({ l, c, v: serial(v), xf: XF_DATA });
      else if (c === 3) dados.push({ l, c, v: Number(v), xf: XF_VALOR });
      else dados.push({ l, c, v: String(v), xf: XF_TEXTO });
    });
  });
  const orient = ORIENTACOES.map((v, l) => ({ l, c: 0, v, xf: XF_PADRAO }));
  const abas = [
    { nome: "Dados", corpo: aba(dados, LARGURAS, linhas.length + 1, 10, true) },
    { nome: "Orientações", corpo: aba(orient, [120], ORIENTACOES.length, 1, false) },
  ];
  const g = globais(abas);
  const stream = [];
  anexar(stream, g.bytes);
  abas.forEach((a, i) => {
    const pos = stream.length;
    const p = g.posBoundsheet[i];
    stream[p] = pos & 0xff; stream[p + 1] = (pos >> 8) & 0xff; stream[p + 2] = (pos >> 16) & 0xff; stream[p + 3] = (pos >>> 24) & 0xff;
    anexar(stream, a.corpo);
  });
  return cfb(Uint8Array.from(stream));
}

// ---------- contêiner OLE2 (Compound File) com o fluxo "Workbook" ----------

function cfb(wb) {
  const SET = 512, FIM = 0xfffffffe, LIVRE = 0xffffffff, FATSECT = 0xfffffffd, NADA = 0xffffffff;
  const tam = Math.max(wb.length, 4096);                    // < 4096 iria para o mini-fluxo: completa com zeros
  const nWb = Math.ceil(tam / SET);
  let nFat = 1;
  while (nWb + 1 + nFat > nFat * 128) nFat++;
  if (nFat > 109) throw new Error("planilha grande demais");
  const dirSec = nWb, fatIni = nWb + 1, total = nWb + 1 + nFat;
  const out = new Uint8Array(SET * (1 + total));
  const dv = new DataView(out.buffer);
  // cabeçalho
  [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1].forEach((b, i) => { out[i] = b; });
  dv.setUint16(24, 0x003e, true); dv.setUint16(26, 0x0003, true); dv.setUint16(28, 0xfffe, true);
  dv.setUint16(30, 9, true); dv.setUint16(32, 6, true);
  dv.setUint32(44, nFat, true); dv.setUint32(48, dirSec, true); dv.setUint32(56, 4096, true);
  dv.setUint32(60, FIM, true); dv.setUint32(64, 0, true); dv.setUint32(68, FIM, true); dv.setUint32(72, 0, true);
  for (let i = 0; i < 109; i++) dv.setUint32(76 + i * 4, i < nFat ? fatIni + i : LIVRE, true);
  // fluxo Workbook
  out.set(wb, SET);
  // diretório: raiz + Workbook + 2 vazias
  const ent = (i, nome, tipo, filho, inicio, tamanho) => {
    const o = SET * (1 + dirSec) + i * 128;
    for (let k = 0; k < nome.length; k++) dv.setUint16(o + k * 2, nome.charCodeAt(k), true);
    dv.setUint16(o + 64, nome ? (nome.length + 1) * 2 : 0, true);
    out[o + 66] = tipo; out[o + 67] = 1;
    dv.setUint32(o + 68, NADA, true); dv.setUint32(o + 72, NADA, true); dv.setUint32(o + 76, filho, true);
    dv.setUint32(o + 116, inicio, true); dv.setUint32(o + 120, tamanho, true);
  };
  ent(0, "Root Entry", 5, 1, FIM, 0);
  ent(1, "Workbook", 2, NADA, 0, tam);
  ent(2, "", 0, NADA, 0, 0); ent(3, "", 0, NADA, 0, 0);
  // FAT
  const fat = new Uint32Array(nFat * 128).fill(LIVRE);
  for (let i = 0; i < nWb; i++) fat[i] = i === nWb - 1 ? FIM : i + 1;
  fat[dirSec] = FIM;
  for (let i = 0; i < nFat; i++) fat[fatIni + i] = FATSECT;
  fat.forEach((v, i) => dv.setUint32(SET * (1 + fatIni) + i * 4, v, true));
  return out;
}
