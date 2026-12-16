// Site do Relatório de Despesas de Viagem.
//
//   Viajante (pastor): /v/{link pessoal}. Preenche o cabeçalho, fotografa as notas (o Claude lê e lança),
//     corrige, vê a prévia e clica em "Enviar relatório". Baixa só o PDF dos relatórios dele.
//   Administrador: /admin, com a senha ADMIN_SENHA. Vê todos os relatórios enviados, ajusta CNPJ, categoria
//     e centro de custo, baixa a planilha de importação do sistema financeiro (.xls) e marca como importado.
//     Só o administrador baixa a planilha.
//
// atenderSite(ctx, req) → Response | null (null = rota que não é do site)
// ctx = { env, store, ia: { ler }, agora() }   (o mesmo de relatorio.js, sem o WhatsApp)

import { assinar, iguais } from "./cripto.js";
import {
  K, viajantes, novaViagem, lancar, corrigir, salvarArquivo, apagarArquivo, lerArquivo, novoId, base64, dadosPdf,
  pdfDe, gerarPdf, gerarPlanilha, guardarRelatorio, registrarEnviado, nomeArquivo, UFS, ORDEM, semAcento, foraDoPeriodo, MAX_ARQUIVO, totais, ordenarItens,
  preencherPelasNotas, faltando, incompletos,
} from "./relatorio.js";
import { CATEGORIAS } from "./leitor.js";
import { arquivarComprovante, arquivarRelatorio, concluirConexao, desconectar, driveConfigurado, situacaoDrive, urlConectar } from "./drive.js";
import { linhasPlanilha, categoriaPadrao, CATEGORIAS_FIN, CENTRO_CUSTO } from "./planilha.js";
import { cpfValido, digitos, agoraBrasilia, valor as lerValor, documento as lerDocumento, telefone as lerTelefone } from "../nfse/documentos.js";
import { GRUPOS, DIRETORIAS } from "./quadro.js";
import { PAGINA_VIAJANTE, PAGINA_ADMIN, PAGINA_ENTRAR, JS_VIAJANTE, JS_ADMIN, JS_ENTRAR, CSS } from "./paginas.js";

const COOKIE = "painel";
const SESSAO_MS = 12 * 3600e3;
const MAX_TENTATIVAS = 5, JANELA_TENTATIVAS_MS = 15 * 60e3;

const segredo = env => env.SITE_SEGREDO || env.WEBHOOK_TOKEN || "";

// ---------- respostas ----------

const SEGURANCA = {
  "Referrer-Policy": "no-referrer",                 // o link do viajante é secreto: nunca vai em Referer
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Cache-Control": "no-store",
};
const json = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...SEGURANCA, ...extra } });
const erro = (msg, status = 400) => json({ erro: msg }, status);
const html = corpo => new Response(corpo, { headers: { "Content-Type": "text/html; charset=utf-8", ...SEGURANCA,
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" } });
const estatico = (corpo, tipo) => new Response(corpo, { headers: { "Content-Type": tipo, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache" } });
const arquivo = (bytes, tipo, nome) => new Response(bytes, { headers: { ...SEGURANCA, "Content-Type": tipo,
  "Content-Disposition": `${tipo.startsWith("image/") ? "inline" : "attachment"}; filename="${String(nome).replace(/[^\w .()-]/g, "_")}"` } });

// ---------- viajante: link pessoal ----------

// Cadastrados no painel: o link não muda se o telefone for trocado
export const chaveViajante = vj => vj.painel ? "id:" + vj.id : (vj.telefones || []).map(t => lerTelefone(t)).find(Boolean) || "id:" + String(vj.id || vj.nome);

export async function linkViajante(env, vj) {
  return (await assinar(segredo(env), `viajante:${chaveViajante(vj)}:${vj.versao_link || 1}`)).slice(0, 24);
}
async function viajanteDoLink(env, token) {
  if (!/^[a-f0-9]{24}$/.test(token || "")) return null;
  for (const vj of viajantes(env)) if (await iguais(segredo(env), await linkViajante(env, vj), token)) return vj;
  return null;
}

// O que o navegador do viajante vê da viagem (sem o CNPJ e o que é do financeiro)
function vistaViagem(v) {
  if (!v) return null;
  return {
    destino: v.destino, estado: v.estado, motivo: v.motivo, quem: v.quem, saida: v.saida, retorno: v.retorno,
    adiantado: v.adiantado || 0, descricao: v.descricao || "",
    itens: [...v.itens].sort((a, b) => (a.data || "9").localeCompare(b.data || "9") || a.n - b.n).map(i => ({
      n: i.n, data: i.data, doc: i.doc, favorecido: i.favorecido, despesa: i.despesa, valor: i.valor, obs: i.obs || "",
      comprovante: i.comprovante || null, foraDoPeriodo: foraDoPeriodo(v, i.data), faltando: faltando(i),
    })),
    total: totais(v).subtotal,
    falta: ORDEM.filter(c => !v[c]),
    auto: Object.keys(v.auto || {}).filter(k => v.auto[k]),
    pendentes: (v.pendentes || []).map(p => ({ id: p.id, nome: p.nome || "", enviado: p.enviado })),
    falhas: (v.falhas || []).map(f => ({ id: f.id, nome: f.nome || "", problema: f.problema })),
    avisos: v.avisos || [],
  };
}

// ---------- leitura das fotos em segundo plano ----------
// A foto é guardada e entra na fila na hora; o Durable Object lê (alarme) e lança sozinho, mesmo que o
// viajante feche o site. Entre a leitura e o lançamento a viagem é lida de novo, porque o viajante pode
// ter mexido nela enquanto o Claude lia.
const TENTATIVAS = 3;
// Última leitura (para o painel e o /status mostrarem por que as notas não estão sendo lidas)
export const K_LEITURA = "leitura:situacao";
async function registrarLeitura(store, agora, e) {
  const antes = (await store.get(K_LEITURA)) || {};
  if (!e) { if (antes.falha || !antes.ok || agora - antes.ok > 60e3) await store.put(K_LEITURA, { ok: agora }); return; }
  const corpo = e.error?.error || e.error || {};
  await store.put(K_LEITURA, { ...antes, falha: { em: agora, codigo: e.status || null, tipo: corpo.type || (e.status ? "" : "sem_chave_ou_rede"),
    mensagem: String(corpo.message || e.message || "").replace(/sk-ant-[\w-]+/g, "sk-ant-…").slice(0, 300) } });
}
export async function situacaoLeitura(store) {
  const l = (await store.get(K_LEITURA)) || {};
  return { ultima_leitura_ok: l.ok ? new Date(l.ok).toISOString() : null,
    ultima_falha: l.falha ? { em: new Date(l.falha.em).toISOString(), codigo: l.falha.codigo, tipo: l.falha.tipo, mensagem: l.falha.mensagem } : null };
}

async function enfileirar(ctx, chave) {
  const fila = (await ctx.store.get(K.fila)) || [];
  if (!fila.includes(chave)) { fila.push(chave); await ctx.store.put(K.fila, fila); }
  await ctx.agendar?.(0);
}

export async function processarFila(ctx, limite = 25) {
  const { store } = ctx;
  const hoje = agoraBrasilia(ctx.agora()).data;
  let lidos = 0, tentarDepois = false;
  for (const chave of [...((await store.get(K.fila)) || [])]) {
    while (lidos < limite) {
      const v0 = await store.get(K.viagem(chave));
      const p = (v0?.pendentes || []).find(x => !x.espera || x.espera <= ctx.agora());
      if (!p) { if ((v0?.pendentes || []).length) tentarDepois = true; break; }
      lidos++;
      const a = await lerArquivo(store, p.id);
      let lido = null, falha = "";
      if (!a) falha = "A foto se perdeu no envio. Mande de novo.";
      else {
        try { lido = await ctx.ia.ler({ arquivo: { mime: a.mime, base64: base64(a.bytes) }, texto: "", viagem: v0, hoje }); await registrarLeitura(store, ctx.agora(), null); }
        catch (e) { console.error("leitura:", e.message); falha = "erro"; await registrarLeitura(store, ctx.agora(), e); }
      }
      const v = await store.get(K.viagem(chave));
      const pos = (v?.pendentes || []).findIndex(x => x.id === p.id);
      if (pos < 0) { if (!v || !v.comprovantes.some(c => c.id === p.id)) await apagarArquivo(store, p.id); continue; }  // descartada enquanto lia
      const pend = v.pendentes[pos];
      let arquivar = null;
      if (falha === "erro" && !ctx.env?.ANTHROPIC_API_KEY) {
        // sem a chave do Claude não adianta tentar de novo
        v.pendentes.splice(pos, 1);
        v.falhas.push({ id: p.id, nome: p.nome, mime: a?.mime || "", obs: p.obs || "", problema: "A leitura automática das notas ainda não foi ligada pelo financeiro." });
      } else if (falha === "erro") {
        pend.tentativas = (pend.tentativas || 0) + 1;
        if (pend.tentativas < TENTATIVAS) { pend.espera = ctx.agora() + 60e3 * pend.tentativas; tentarDepois = true; }
        else { v.pendentes.splice(pos, 1); v.falhas.push({ id: p.id, nome: p.nome, mime: a?.mime || "", obs: p.obs || "", problema: "Não consegui ler esta foto agora." }); }
      } else {
        v.pendentes.splice(pos, 1);
        if (falha || !lido.lancamentos.length) v.falhas.push({ id: p.id, nome: p.nome, mime: a?.mime || "", obs: p.obs || "", problema: falha || lido.problema || "Não consegui ler esta nota." });
        else {
          const res = lido.lancamentos.map(l => lancar(v, l, p.id, p.obs));
          if (res.some(x => x.item)) { v.comprovantes.push({ id: p.id, mime: a.mime }); preencherPelasNotas(v); arquivar = res.filter(x => x.item).map(x => x.item); }
          else { v.avisos.push(`A foto ${p.nome || ""} parece repetida (já está no nº ${res.map(x => x.repetido.n).join(", ")}). Não lancei de novo.`.replace(/\s+/g, " ")); await apagarArquivo(store, p.id); }
        }
      }
      v.atualizado = ctx.agora();
      await store.put(K.viagem(chave), v);
      // cópia da foto no Google Drive do administrador (lida ou não; repetida não)
      const vj = arquivar && viajantes(ctx.env).find(x => chaveViajante(x) === chave);
      if (vj) await arquivarComprovante(ctx, { viajante: vj, viagem: v, arqId: p.id, mime: a.mime, itens: arquivar, original: p.nome })
        .catch(e => console.error("drive:", e.message));
    }
    if (lidos >= limite) { tentarDepois = true; break; }
  }
  // tira da fila quem não tem mais nada para ler
  const fila = (await store.get(K.fila)) || [], resta = [];
  for (const chave of fila) if (((await store.get(K.viagem(chave)))?.pendentes || []).length) resta.push(chave);
  await store.put(K.fila, resta);
  if (tentarDepois || resta.length) await ctx.agendar?.(lidos >= limite ? 0 : 30e3);
  return lidos;
}

async function rotaViajante(ctx, req, token, resto) {
  const vj = await viajanteDoLink(ctx.env, token);
  if (!vj) return erro("Link inválido. Peça um novo link ao financeiro.", 404);
  const chave = chaveViajante(vj);
  const { store } = ctx;
  const hoje = agoraBrasilia(ctx.agora()).data;
  let v = await store.get(K.viagem(chave));
  if (v) { v.pendentes ||= []; v.falhas ||= []; v.avisos ||= []; }
  const salvar = async () => { v.atualizado = ctx.agora(); await store.put(K.viagem(chave), v); };
  const garantir = () => { if (!v) v = novaViagem(vj, ctx.agora()); };
  const m = req.method;
  let r;

  if (m === "GET" && resto === "estado") {
    const hist = (await store.get(K.historico(chave))) || [];
    const indice = new Map(((await store.get(K.enviados)) || []).map(e => [e.relId, e]));
    return json({
      viajante: { nome: vj.nome, quem: vj.quem || vj.nome, aprovador: !!vj.aprovador }, viagem: vistaViagem(v), hoje,
      enviados: hist.slice().reverse().map(h => ({ relId: h.relId, destino: h.destino, estado: h.estado, saida: h.saida, retorno: h.retorno, total: h.total, enviado: h.fechado,
        aprovacao: resumoAprovacao(indice.get(h.relId)?.aprovacao) })),
      categorias: CATEGORIAS, ufs: UFS,
    });
  }
  if (m === "GET" && (r = resto.match(/^comprovante\/([a-f0-9]{16})$/))) {
    const dono = [...(v?.comprovantes || []), ...(v?.pendentes || []), ...(v?.falhas || [])].some(c => c.id === r[1]);
    if (!dono) return erro("Não encontrado.", 404);
    const a = await lerArquivo(store, r[1]);
    return a ? arquivo(a.bytes, a.mime, a.nome || "comprovante") : erro("Não encontrado.", 404);
  }
  if (m === "GET" && resto === "previa.pdf") {
    if (!v || !v.itens.length) return erro("O relatório ainda não tem lançamentos.");
    const p = await pdfDe(store, dadosPdf(v, vj, hoje));
    return arquivo(p.pdf, "application/pdf", "Previa - " + p.nome);
  }
  if (m === "GET" && (r = resto.match(/^r\/([a-f0-9]{16})\.pdf$/))) {
    const hist = (await store.get(K.historico(chave))) || [];
    if (!hist.some(h => h.relId === r[1])) return erro("Não encontrado.", 404);
    const p = await gerarPdf(store, r[1]);
    return p ? arquivo(p.pdf, "application/pdf", p.nome) : erro("Não encontrado.", 404);
  }
  // ---- aprovador (ex.: Diretor Nacional): vê os relatórios enviados por todos ----
  if (resto === "aprovacoes" || resto.startsWith("aprovacoes/")) {
    if (!vj.aprovador) return erro("Não encontrado.", 404);
    if (m === "GET" && resto === "aprovacoes") {
      const lista = ((await store.get(K.enviados)) || []).slice().reverse();
      return json({ relatorios: lista.map(e => ({ relId: e.relId, nome: e.nome, quem: e.quem, destino: e.destino, estado: e.estado, saida: e.saida, retorno: e.retorno,
        total: e.total, itens: e.itens, enviado: e.enviado, aprovacao: resumoAprovacao(e.aprovacao) })) });
    }
    if (m === "GET" && (r = resto.match(/^aprovacoes\/([a-f0-9]{16})\.pdf$/))) {
      const p = await gerarPdf(store, r[1]);
      return p ? arquivo(p.pdf, "application/pdf", p.nome) : erro("Não encontrado.", 404);
    }
  }
  if (m === "GET") return erro("Não encontrado.", 404);

  // alterações: exigem o cabeçalho do próprio site (um formulário de outro site não consegue mandá-lo)
  if (req.headers.get("X-Relatorio") !== "1") return erro("Pedido recusado.", 403);

  if (m === "POST" && (r = resto.match(/^aprovacoes\/([a-f0-9]{16})$/))) {
    if (!vj.aprovador) return erro("Não encontrado.", 404);
    const c = await req.json().catch(() => ({}));
    if (!["aprovado", "reprovado"].includes(c.decisao)) return erro("Escolha aprovar ou não aprovar.");
    const obs = String(c.obs || "").trim().slice(0, 500);
    if (c.decisao === "reprovado" && obs.length < 3) return erro("Escreva o motivo para não aprovar (ele aparece para o financeiro e para o pastor).");
    const rel = await store.get(K.relatorio(r[1]));
    if (!rel) return erro("Relatório não encontrado.", 404);
    const ap = { decisao: c.decisao, nome: vj.nome, cargo: vj.cargo || "", em: ctx.agora(), data: hoje, obs };
    rel.aprovacao = ap;
    await store.put(K.relatorio(r[1]), rel);
    await atualizarIndice(store, r[1], { aprovacao: ap });
    // cópia do PDF aprovado no Google Drive (se estiver conectado)
    if (ap.decisao === "aprovado") await arquivarRelatorio(ctx, rel, nomeArquivo(rel).replace(/\.pdf$/, " - aprovado.pdf")).catch(e => console.error("drive:", e.message));
    return json({ ok: true, aprovacao: resumoAprovacao(ap) });
  }

  if (m === "PUT" && resto === "cabecalho") {
    const c = await req.json().catch(() => null);
    if (!c) return erro("Dados inválidos.");
    garantir();
    const texto = k => String(c[k] ?? "").trim().slice(0, 300);
    if ("destino" in c) v.destino = texto("destino");
    if ("estado" in c) { const uf = texto("estado").toUpperCase(); if (uf && !UFS.includes(uf)) return erro("Estado inválido."); v.estado = uf; }
    if ("motivo" in c) v.motivo = texto("motivo");
    if ("quem" in c) v.quem = texto("quem");
    for (const k of ["saida", "retorno"]) if (k in c) {
      const d = texto(k);
      if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) return erro("Data inválida.");
      v[k] = d;
    }
    if (v.saida && v.retorno && v.retorno < v.saida) return erro("O retorno não pode ser antes da saída.");
    if (v.auto) for (const k of ["destino", "estado", "saida", "retorno"]) if (k in c) v.auto[k] = false;
    if ("adiantado" in c) { const a = String(c.adiantado ?? "").trim(); v.adiantado = a === "" || a === "0" ? 0 : (lerValor(a) ?? v.adiantado); }
    if ("descricao" in c) v.descricao = String(c.descricao ?? "").slice(0, 3000);
    await salvar();
    return json({ viagem: vistaViagem(v) });
  }

  if (m === "POST" && resto === "comprovante") {
    const mime = (req.headers.get("Content-Type") || "").toLowerCase().split(";")[0];
    if (!/^image\/(jpeg|png|webp|gif)$/.test(mime) && mime !== "application/pdf") return erro("Mande uma foto (JPG ou PNG) ou um PDF do comprovante.");
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (!bytes.length) return erro("Arquivo vazio.");
    if (bytes.length > MAX_ARQUIVO) return erro("Arquivo grande demais (máx. 8 MB).");
    const url = new URL(req.url);
    const obs = (url.searchParams.get("obs") || "").trim().slice(0, 200);
    const nome = (url.searchParams.get("nome") || "").slice(0, 100);
    garantir();
    const id = novoId();
    await salvarArquivo(store, id, bytes, mime, nome);
    v.pendentes.push({ id, mime, obs, nome, enviado: ctx.agora() });
    await salvar();
    await enfileirar(ctx, chave);
    return json({ recebido: id, viagem: vistaViagem(v) }, 202);
  }

  if ((r = resto.match(/^falha\/([a-f0-9]{16})(\/tentar|\/preencher)?$/))) {
    const i = (v?.falhas || []).findIndex(f => f.id === r[1]);
    if (i < 0) return erro("Não encontrado.", 404);
    // a leitura falhou: o viajante preenche à mão e o lançamento fica ligado à foto
    if (m === "POST" && r[2] === "/preencher") {
      const c = await req.json().catch(() => ({}));
      const val = lerValor(c.valor);
      const dados = { data: /^\d{4}-\d{2}-\d{2}$/.test(c.data || "") ? c.data : "", valor: val, despesa: String(c.despesa || ""),
        favorecido: String(c.favorecido || "").trim().slice(0, 120), doc: String(c.doc || "").trim().slice(0, 40), cnpj: "" };
      const falta = [!dados.valor && "valor", !CATEGORIAS.includes(dados.despesa) && "tipo de despesa", !dados.favorecido && "quem recebeu", !dados.data && "data"].filter(Boolean);
      if (falta.length) return erro("Preencha: " + falta.join(", ") + ".");
      const f = v.falhas[i];
      const x = lancar(v, dados, f.id, String(c.obs ?? f.obs ?? "").slice(0, 200));
      if (x.repetido) return erro(`Parece repetido: já está lançado como nº ${x.repetido.n}.`);
      v.falhas.splice(i, 1);
      const mime = f.mime || (await lerArquivo(store, f.id))?.mime || "image/jpeg";
      v.comprovantes.push({ id: f.id, mime });
      preencherPelasNotas(v);
      await salvar();
      await arquivarComprovante(ctx, { viajante: vj, viagem: v, arqId: f.id, mime, itens: [x.item] }).catch(e => console.error("drive:", e.message));
      return json({ lancados: [{ n: x.item.n, avisos: x.avisos }], viagem: vistaViagem(v) });
    }
    const [f] = v.falhas.splice(i, 1);
    if (m === "POST" && r[2]) { v.pendentes.push({ id: f.id, nome: f.nome, obs: "", enviado: ctx.agora() }); await salvar(); await enfileirar(ctx, chave); }
    else if (m === "DELETE" && !r[2]) { await apagarArquivo(store, f.id); await salvar(); }
    else return erro("Não encontrado.", 404);
    return json({ viagem: vistaViagem(v) });
  }

  if (m === "POST" && resto === "avisos/lidos") {
    if (v) { v.avisos = []; await salvar(); }
    return json({ viagem: vistaViagem(v) });
  }

  if (m === "POST" && resto === "lancar") {
    const c = await req.json().catch(() => ({}));
    garantir();
    // lançamento digitado: com valor e despesa preenchidos não precisa do Claude
    const val = lerValor(c.valor);
    if (val && c.despesa && CATEGORIAS.includes(c.despesa)) {
      const x = lancar(v, { data: /^\d{4}-\d{2}-\d{2}$/.test(c.data || "") ? c.data : "", doc: String(c.doc || "").slice(0, 40), cnpj: "",
        favorecido: String(c.favorecido || "").trim().slice(0, 120), despesa: c.despesa, valor: val }, null, String(c.obs || "").slice(0, 200));
      preencherPelasNotas(v);
      await salvar();
      return json({ lancados: x.item ? [{ n: x.item.n, avisos: x.avisos }] : [], repetidos: x.repetido ? [x.repetido.n] : [], viagem: vistaViagem(v) });
    }
    return erro("Preencha pelo menos o valor e a despesa.");
  }

  if ((r = resto.match(/^item\/(\d+)$/))) {
    if (!v) return erro("Não há relatório em andamento.", 404);
    const i = v.itens.findIndex(x => x.n === Number(r[1]));
    if (i < 0) return erro("Lançamento não encontrado.", 404);
    if (m === "DELETE") { v.itens.splice(i, 1); preencherPelasNotas(v); await salvar(); return json({ viagem: vistaViagem(v) }); }
    if (m === "PATCH") {
      const c = await req.json().catch(() => ({}));
      for (const [campo, val] of Object.entries(c)) {
        if (!["valor", "data", "doc", "favorecido", "despesa", "obs"].includes(campo)) continue;
        let txt = String(val ?? "").trim();
        if (campo === "doc" || campo === "favorecido" || campo === "obs") { v.itens[i][campo] = txt.slice(0, campo === "favorecido" ? 120 : 200); continue; }
        const e = corrigir(v.itens[i], campo, txt, v, hoje);
        if (e) return erro(e.replace(/_/g, "").replace(/Ex(emplo)?\.?:.*$/, "").trim());
      }
      preencherPelasNotas(v);
      await salvar();
      return json({ viagem: vistaViagem(v) });
    }
  }

  if (m === "POST" && resto === "enviar") {
    if (v?.pendentes?.length) return erro(`Aguarde: ainda estou lendo ${v.pendentes.length === 1 ? "1 foto" : v.pendentes.length + " fotos"}.`);
    if (v?.falhas?.length) return erro(`${v.falhas.length === 1 ? "Uma foto não pôde ser lida" : v.falhas.length + " fotos não puderam ser lidas"}: tente de novo, lance à mão ou descarte antes de enviar.`);
    if (!v || !v.itens.length) return erro("O relatório ainda não tem lançamentos.");
    const inc = incompletos(v);
    if (inc.length) return erro("Preencha à mão o que não consegui ler: " + inc.join(", ") + ".");
    const falta = ORDEM.filter(c => !v[c]);
    if (falta.length) return erro("Preencha o cabeçalho: " + falta.map(f => ({ destino: "destino", estado: "estado", motivo: "motivo", quem: "quem", saida: "saída", retorno: "retorno" })[f]).join(", ") + ".");
    v.dataRelatorio = hoje;
    const rel = await guardarRelatorio(ctx, chave, v, vj, hoje, false);
    await registrarEnviado(ctx, rel, "site");
    await store.delete(K.viagem(chave));
    return json({ ok: true, relId: rel.relId, nome: nomeArquivo(rel) });
  }

  if (m === "POST" && resto === "descartar") {
    if (v) { for (const c of [...v.comprovantes, ...(v.pendentes || []), ...(v.falhas || [])]) await apagarArquivo(store, c.id); await store.delete(K.viagem(chave)); }
    return json({ ok: true });
  }
  return erro("Não encontrado.", 404);
}

// ---------- administrador ----------

const lerCookie = (req, nome) => (req.headers.get("Cookie") || "").split(/;\s*/).map(c => c.split("=")).find(([k]) => k === nome)?.[1] || "";

async function sessaoValida(ctx, req) {
  const c = lerCookie(req, COOKIE);
  const [exp, sig] = c.split(".");
  if (!exp || !sig || Number(exp) < ctx.agora()) return false;
  return iguais(segredo(ctx.env), sig, await assinar(segredo(ctx.env), "admin:" + exp));
}

async function entrar(ctx, req) {
  if (!ctx.env.ADMIN_SENHA || !segredo(ctx.env)) return erro("O painel ainda não foi configurado (ADMIN_SENHA).", 503);
  const t = (await ctx.store.get("tentativas")) || { n: 0, desde: 0 };
  if (ctx.agora() - t.desde > JANELA_TENTATIVAS_MS) { t.n = 0; t.desde = ctx.agora(); }
  if (t.n >= MAX_TENTATIVAS) return erro("Muitas tentativas. Espere 15 minutos.", 429);
  const { senha } = await req.json().catch(() => ({}));
  if (!(await iguais(segredo(ctx.env), senha, ctx.env.ADMIN_SENHA))) {
    t.n++; await ctx.store.put("tentativas", t);
    return erro("Senha incorreta.", 401);
  }
  await ctx.store.put("tentativas", { n: 0, desde: ctx.agora() });
  const exp = ctx.agora() + SESSAO_MS;
  const valor = `${exp}.${await assinar(segredo(ctx.env), "admin:" + exp)}`;
  return json({ ok: true }, 200, { "Set-Cookie": `${COOKIE}=${valor}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSAO_MS / 1000}` });
}

// ---------- entrada do pastor pelo CPF ----------
// O CPF não fica guardado: só uma assinatura dele (HMAC com o segredo do servidor) e os 2 últimos dígitos.
export const assinaturaCpf = (env, cpf) => assinar(segredo(env), "cpf:" + digitos(cpf));
const CPF_POR_IP = 10, CPF_GERAL = 300;

async function entrarCpf(ctx, req) {
  if (req.headers.get("X-Relatorio") !== "1") return erro("Pedido recusado.", 403);
  if (!segredo(ctx.env)) return erro("O site ainda não foi configurado.", 503);
  const ip = req.headers.get("CF-Connecting-IP") || "?";
  const agora = ctx.agora();
  const lim = (await ctx.store.get("tentativas:cpf")) || { desde: agora, ips: {}, geral: 0 };
  if (agora - lim.desde > JANELA_TENTATIVAS_MS) { lim.desde = agora; lim.ips = {}; lim.geral = 0; }
  if ((lim.ips[ip] || 0) >= CPF_POR_IP || lim.geral >= CPF_GERAL) return erro("Muitas tentativas. Espere 15 minutos e tente de novo.", 429);
  const { cpf } = await req.json().catch(() => ({}));
  const errou = async msg => { lim.ips[ip] = (lim.ips[ip] || 0) + 1; lim.geral++; await ctx.store.put("tentativas:cpf", lim); return erro(msg, 401); };
  if (!cpfValido(cpf)) return errou("CPF inválido. Confira os números.");
  const assinatura = await assinaturaCpf(ctx.env, cpf);
  const vj = viajantes(ctx.env).find(v => v.cpf_assinatura === assinatura || (v.cpf && digitos(v.cpf) === digitos(cpf)));
  if (!vj) return errou("CPF não cadastrado. Fale com o financeiro do Ministério de Missões.");
  return json({ link: "/v/" + await linkViajante(ctx.env, vj), nome: vj.nome });
}

async function rotaAdmin(ctx, req, resto) {
  const m = req.method;
  if (m === "POST" && resto === "entrar") {
    if (req.headers.get("X-Relatorio") !== "1") return erro("Pedido recusado.", 403);
    return entrar(ctx, req);
  }
  // volta da autorização do Google: vem do site do Google, sem o cookie do painel; vale o "state" assinado
  if (m === "GET" && resto === "google/retorno") {
    const res = await concluirConexao(ctx, new URL(req.url).origin, new URL(req.url));
    return new Response(null, { status: 303, headers: { ...SEGURANCA, Location: "/admin?google=" + (res.ok ? "ok" : encodeURIComponent(res.erro)) } });
  }
  if (!(await sessaoValida(ctx, req))) return erro("Entre com a senha.", 401);
  if (m !== "GET" && req.headers.get("X-Relatorio") !== "1") return erro("Pedido recusado.", 403);
  const { store } = ctx;
  let r;

  if (m === "POST" && resto === "sair") return json({ ok: true }, 200, { "Set-Cookie": `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0` });

  // ---- configuração pelo painel (os segredos do GitHub/Cloudflare, se existirem, têm prioridade) ----
  if (m === "GET" && resto === "config") return json(await vistaConfig(ctx, req));
  if (m === "PUT" && resto === "config") {
    const c = await req.json().catch(() => ({}));
    const conf = (await store.get(K.config)) || {};
    const campos = { claude: "ANTHROPIC_API_KEY", googleId: "GOOGLE_CLIENT_ID", googleSegredo: "GOOGLE_CLIENT_SECRET" };
    for (const [nome, chave] of Object.entries(campos)) {
      if (!(nome in c)) continue;
      const v = String(c[nome] ?? "").trim();
      if (ctx.envBase?.[chave]) return erro("Este item já está nos segredos do GitHub e não pode ser trocado pelo painel.");
      if (!v) { delete conf[chave]; continue; }
      if (nome === "claude") {
        if (!/^sk-ant-[\w-]{20,}$/.test(v)) return erro("A chave do Claude começa com sk-ant- (copie inteira em platform.claude.com → API Keys).");
        if (ctx.testarClaude) { try { await ctx.testarClaude(v); } catch (e) { return erro("Essa chave do Claude não funcionou: " + String(e.message || e).slice(0, 160)); } }
      }
      if (nome === "googleId" && !/^[\w.-]+\.apps\.googleusercontent\.com$/.test(v)) return erro("O ID do cliente do Google termina com .apps.googleusercontent.com.");
      if (nome === "googleSegredo" && !/^[\w-]{10,100}$/.test(v)) return erro("Chave secreta do Google inválida.");
      conf[chave] = v;
    }
    await store.put(K.config, conf);
    for (const chave of Object.values(campos)) if (!ctx.envBase?.[chave]) { if (conf[chave]) ctx.env[chave] = conf[chave]; else delete ctx.env[chave]; }
    return json(await vistaConfig(ctx, req));
  }

  // ---- importar CPFs (e nomes completos) de uma lista colada: "Nome completo; CPF" por linha ----
  if (m === "POST" && resto === "viajantes/importar") {
    const c = await req.json().catch(() => ({}));
    const lista = (await store.get(K.viajantesPainel)) || [];
    const res = await importarCpfs(ctx, lista, String(c.texto || ""), !!c.nomes);
    if (typeof res === "string") return erro(res);
    await store.put(K.viajantesPainel, lista);
    ctx.env.VIAJANTES_PAINEL = lista;
    return json({ ...res, viajantes: await listaViajantes(ctx) });
  }

  // ---- viajantes cadastrados no painel ----
  if ((m === "POST" && resto === "viajante") || ((r = resto.match(/^viajante\/([a-f0-9]{16})(\/novo-link)?$/)) && ["PUT", "DELETE", "POST"].includes(m))) {
    const lista = (await store.get(K.viajantesPainel)) || [];
    const i = r ? lista.findIndex(x => x.id === r[1]) : -1;
    if (r && i < 0) return erro("Viajante não encontrado.", 404);
    if (m === "DELETE") lista.splice(i, 1);
    else if (r?.[2] === "/novo-link" && m === "POST") lista[i].versao_link = (lista[i].versao_link || 1) + 1;
    else if (m === "POST" && r) return erro("Não encontrado.", 404);
    else {
      const c = await req.json().catch(() => ({}));
      const vj = lerViajante(c, r ? lista[i] : { id: novoId() });
      if (typeof vj === "string") return erro(vj);
      const cpf = String(c.cpf ?? "").trim();
      if (cpf) {
        if (!cpfValido(cpf)) return erro("CPF inválido. Confira os números.");
        vj.cpf_assinatura = await assinaturaCpf(ctx.env, cpf);
        vj.cpf_fim = digitos(cpf).slice(-2);
        if (viajantes(ctx.env).some(o => o.id !== vj.id && (o.cpf_assinatura === vj.cpf_assinatura || (o.cpf && digitos(o.cpf) === digitos(cpf)))))
          return erro("Esse CPF já está cadastrado em outro pastor.");
      }
      if (r) lista[i] = vj; else lista.push(vj);
    }
    await store.put(K.viajantesPainel, lista);
    ctx.env.VIAJANTES_PAINEL = lista;
    return json({ viajantes: await listaViajantes(ctx) });
  }

  if (m === "GET" && resto === "google/conectar") {
    if (!driveConfigurado(ctx.env)) return erro("Falta preencher o ID do cliente e a chave secreta do Google no painel.", 503);
    return new Response(null, { status: 302, headers: { ...SEGURANCA, Location: await urlConectar(ctx, new URL(req.url).origin) } });
  }
  if (m === "POST" && resto === "google/desconectar") { await desconectar(ctx); return json({ drive: await situacaoDrive(ctx) }); }
  if (m === "GET" && resto === "relatorios") {
    const lista = ((await store.get(K.enviados)) || []).slice().reverse();
    return json({ relatorios: lista, viajantes: await listaViajantes(ctx), categorias: CATEGORIAS, grupos: Object.keys(GRUPOS), diretorias: DIRETORIAS, drive: await situacaoDrive(ctx), config: await vistaConfig(ctx, req) });
  }
  if ((r = resto.match(/^relatorio\/([a-f0-9]{16})$/))) {
    const rel = await store.get(K.relatorio(r[1]));
    if (!rel) return erro("Relatório não encontrado.", 404);
    if (m === "GET") return json({ relatorio: vistaAdmin(rel) });
    // excluir (ex.: relatório de teste): sai do painel, da lista do aprovador e da página do pastor
    if (m === "DELETE") {
      await store.put(K.enviados, ((await store.get(K.enviados)) || []).filter(e => e.relId !== rel.relId));
      if (rel.tel) {
        const hist = (await store.get(K.historico(rel.tel))) || [];
        await store.put(K.historico(rel.tel), hist.filter(h => h.relId !== rel.relId));
      }
      await store.delete(K.relatorio(rel.relId));
      return json({ ok: true });
    }
    if (m === "PATCH") {
      const c = await req.json().catch(() => ({}));
      if ("centroCusto" in c) rel.centroCusto = String(c.centroCusto || "").trim().slice(0, 80);
      if ("categoria" in c) rel.categoriaFin = String(c.categoria || "").trim().slice(0, 80);
      for (const [n, mud] of Object.entries(c.itens || {})) {
        const it = rel.itens.find(x => x.n === Number(n));
        if (!it) continue;
        if ("cnpj" in mud) {
          const t = String(mud.cnpj || "").trim();
          if (!t) it.cnpj = "";
          else { const d = lerDocumento(t); if (!d) return erro(`CNPJ/CPF inválido no lançamento nº ${n}.`); it.cnpj = d.numero; }
        }
        if ("categoria" in mud) it.categoriaFin = String(mud.categoria || "").trim().slice(0, 80);
      }
      await store.put(K.relatorio(rel.relId), rel);
      await atualizarIndice(store, rel.relId, { semCnpj: rel.itens.filter(i => !i.cnpj).length });
      return json({ relatorio: vistaAdmin(rel) });
    }
  }
  if (m === "POST" && (r = resto.match(/^relatorio\/([a-f0-9]{16})\/importado$/))) {
    const { importado } = await req.json().catch(() => ({}));
    const ok = await atualizarIndice(store, r[1], { importado: importado ? ctx.agora() : null });
    return ok ? json({ ok: true }) : erro("Relatório não encontrado.", 404);
  }
  if (m === "GET" && resto === "planilha.xls") {
    const ids = (new URL(req.url).searchParams.get("ids") || "").split(",").filter(x => /^[a-f0-9]{16}$/.test(x)).slice(0, 200);
    const p = ids.length && await gerarPlanilha(store, ids);
    return p ? arquivo(p.xls, "application/vnd.ms-excel", p.nome) : erro("Escolha pelo menos um relatório.", 404);
  }
  if (m === "GET" && (r = resto.match(/^r\/([a-f0-9]{16})\.pdf$/))) {
    const p = await gerarPdf(store, r[1]);
    return p ? arquivo(p.pdf, "application/pdf", p.nome) : erro("Não encontrado.", 404);
  }
  if (m === "GET" && (r = resto.match(/^comprovante\/([a-f0-9]{16})$/))) {
    const a = await lerArquivo(store, r[1]);
    return a ? arquivo(a.bytes, a.mime, a.nome || "comprovante") : erro("Não encontrado.", 404);
  }
  return erro("Não encontrado.", 404);
}

const TITULO_RE = /^(pr|pra|pastor|pastora|miss|ev|bp|diac|presb)\.?$/;
const LIGA = new Set(["de", "da", "do", "das", "dos", "e"]);
const palavras = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z]+/).filter(w => w && !TITULO_RE.test(w));
const nomeProprio = s => String(s).trim().toLowerCase().split(/\s+/).map((w, i) => i && LIGA.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

// Cada linha: nome e CPF (o nome é o texto antes do CPF). Liga ao pastor cujo nome cadastrado
// (sem o título) está todo contido no nome da linha. Só atualiza quando a ligação é única.
async function importarCpfs(ctx, lista, texto, nomes) {
  const linhas = texto.split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 300);
  if (!linhas.length) return "Cole a lista: uma linha por pastor, com o nome completo e o CPF.";
  const achados = new Map(), ignoradas = [], fora = [];
  for (const l of linhas) {
    const m = l.match(/(\d{3})\s*\.*\s*(\d{3})\s*\.*\s*(\d{3})\s*-?\s*(\d{2})(?!\d)/);
    if (!m || !cpfValido(m.slice(1).join(""))) { ignoradas.push(l.slice(0, 80)); continue; }
    // nome: o primeiro trecho antes de ";", tab ou "|". Linha sem separador (copiada do PDF) não troca o nome.
    const prefixo = l.slice(0, m.index), separado = /[;\t|]/.test(prefixo);
    const cpf = m.slice(1).join(""), nome = (separado ? prefixo.split(/[;\t|]/)[0] : prefixo).replace(/^[\s\d.,-]+/, "").replace(/[\s,-]+$/, "").trim();
    const ws = new Set(palavras(nome));
    const alvos = lista.filter(v => { const p = palavras(v.nome); return p.length && p.every(w => ws.has(w)); });
    if (alvos.length !== 1) { fora.push(nome || cpf.slice(-2)); continue; }
    const v = alvos[0], antes = achados.get(v.id);
    if (antes && antes.cpf !== cpf) { fora.push(nome + " (CPF diferente em duas linhas)"); achados.delete(v.id); continue; }
    achados.set(v.id, { v, cpf, nome, separado });
  }
  const usados = new Map();
  for (const { v, cpf } of achados.values()) { if (usados.has(cpf) && usados.get(cpf) !== v.id) return "O mesmo CPF aparece para dois pastores na lista."; usados.set(cpf, v.id); }
  const atualizados = [];
  for (const { v, cpf, nome, separado } of achados.values()) {
    const assinatura = await assinaturaCpf(ctx.env, cpf);
    if (viajantes(ctx.env).some(o => o.id !== v.id && o.cpf_assinatura === assinatura)) { fora.push(v.nome + " (CPF já está em outro pastor)"); continue; }
    v.cpf_assinatura = assinatura; v.cpf_fim = cpf.slice(-2);
    const antigo = v.nome;
    if (nomes && separado && nome && palavras(nome).length > palavras(antigo).length && palavras(nome).length <= 8) {
      const titulo = (antigo.match(/^(Pra?\.|Pastora?|Miss\.|Ev\.|Bp\.)\s+/) || ["Pr. "])[0];
      v.nome = titulo + nomeProprio(nome);
      if (v.quem === antigo) v.quem = v.nome;
      for (const o of lista) if (o.visto_nome === antigo) o.visto_nome = v.nome;
    }
    atualizados.push(v.nome);
  }
  return { atualizados, fora, ignoradas };
}

// Grupo do viajante → categoria do plano de contas (e pasta no Google Drive)
const grupoDoViajante = vj => {
  const cat = categoriaPadrao({ financeiro: vj.financeiro || {}, assinatura: { cargo: vj.cargo || "" } });
  return Object.keys(GRUPOS).find(g => GRUPOS[g] === cat) || (/DIRETOR/.test(cat) ? "Diretores" : "Supervisores");
};

function lerViajante(c, antes) {
  const t = (k, n = 120) => String(c[k] ?? antes[k] ?? "").trim().slice(0, n);
  const nome = t("nome");
  if (nome.length < 3) return "Escreva o nome do pastor, como deve sair na assinatura (ex.: Pr. Elias Torres Rosa).";
  const grupo = String(c.grupo || grupoDoViajante(antes) || "");
  if (!GRUPOS[grupo]) return "Escolha o grupo: " + Object.keys(GRUPOS).join(", ") + ".";
  const diretoria = String(c.diretoria ?? antes.diretoria ?? "");
  if (diretoria && !DIRETORIAS.includes(diretoria)) return "Diretoria inválida.";
  let telefones = antes.telefones || [];
  if ("telefone" in c) {
    const tx = String(c.telefone || "").trim();
    if (!tx) telefones = [];
    else { const tel = lerTelefone(tx); if (!tel) return "Telefone inválido. Use DDD + número, ex.: 65 99999-0000."; telefones = [tel]; }
  }
  return { id: antes.id, versao_link: antes.versao_link || 1, nome, cpf_assinatura: antes.cpf_assinatura, cpf_fim: antes.cpf_fim, cargo: t("cargo"), quem: t("quem", 200), visto_nome: t("visto_nome"), visto_cargo: t("visto_cargo"),
    diretoria, telefones, aprovador: "aprovador" in c ? !!c.aprovador : !!antes.aprovador, financeiro: { ...(antes.financeiro || {}), categoria: GRUPOS[grupo] } };
}

async function listaViajantes(ctx) {
  const vjs = [];
  for (const vj of viajantes(ctx.env)) vjs.push({
    nome: vj.nome, link: "/v/" + await linkViajante(ctx.env, vj), origem: vj.painel ? "painel" : "github",
    ...(vj.painel ? { id: vj.id, cargo: vj.cargo || "", quem: vj.quem || "", visto_nome: vj.visto_nome || "", visto_cargo: vj.visto_cargo || "", telefone: vj.telefones[0] || "" } : {}),
    grupo: grupoDoViajante(vj), diretoria: vj.diretoria || "",
    cpf: vj.cpf_fim || (vj.cpf ? digitos(vj.cpf).slice(-2) : ""), aprovador: !!vj.aprovador,
  });
  // por diretoria (diretor primeiro); quem não tem diretoria fica no fim
  const ordem = v => (v.diretoria ? DIRETORIAS.indexOf(v.diretoria) : 99) * 10 + (/Diretor/.test(v.grupo) ? 0 : 1);
  return vjs.map((v, i) => [v, i]).sort((a, b) => ordem(a[0]) - ordem(b[0]) || a[1] - b[1]).map(([v]) => v);
}

// O que o painel mostra da configuração (nunca o valor das chaves)
async function vistaConfig(ctx, req) {
  const conf = (await ctx.store.get(K.config)) || {};
  const origem = k => ctx.envBase?.[k] ? "github" : conf[k] ? "painel" : null;
  const claude = ctx.env.ANTHROPIC_API_KEY || "";
  return {
    claude: { origem: origem("ANTHROPIC_API_KEY"), final: claude ? "…" + claude.slice(-4) : "" },
    google: { origem: origem("GOOGLE_CLIENT_ID"), clienteId: ctx.env.GOOGLE_CLIENT_ID || "", segredo: !!ctx.env.GOOGLE_CLIENT_SECRET,
      redirecionamento: new URL(req.url).origin + "/api/admin/google/retorno", origemJs: new URL(req.url).origin },
    viajantes: viajantes(ctx.env).length,
    leitura: await situacaoLeitura(ctx.store),
  };
}

function vistaAdmin(rel) {
  const fin = rel.financeiro || {};
  const linhas = linhasPlanilha(rel, { financeiro: fin });
  const porN = new Map(ordenarItens(rel.itens).map((i, k) => [i.n, linhas[k]]));
  return {
    relId: rel.relId, aprovacao: resumoAprovacao(rel.aprovacao), nome: rel.assinatura?.nome, quem: rel.quem, destino: rel.destino, estado: rel.estado, motivo: rel.motivo,
    saida: rel.saida, retorno: rel.retorno, adiantado: rel.adiantado || 0, total: totais(rel).subtotal, descricao: rel.descricao,
    centroCusto: rel.centroCusto || "", centroCustoPadrao: fin.centro_custo || CENTRO_CUSTO,
    categoria: rel.categoriaFin || "", categoriaPadrao: categoriaPadrao(rel), categorias: CATEGORIAS_FIN,
    itens: [...rel.itens].sort((a, b) => (a.data || "9").localeCompare(b.data || "9") || a.n - b.n).map(i => ({
      n: i.n, data: i.data, doc: i.doc, cnpj: i.cnpj || "", favorecido: i.favorecido, despesa: i.despesa, valor: i.valor, obs: i.obs || "",
      categoria: porN.get(i.n)?.categoria || "", descricao: porN.get(i.n)?.descricao || "", comprovante: i.comprovante || null,
    })),
  };
}

// o que aparece da aprovação (para o pastor, o aprovador e o financeiro)
const resumoAprovacao = a => a ? { decisao: a.decisao, nome: a.nome, data: a.data, obs: a.obs || "" } : null;

async function atualizarIndice(store, relId, mud) {
  const lista = (await store.get(K.enviados)) || [];
  const e = lista.find(x => x.relId === relId);
  if (!e) return false;
  Object.assign(e, mud);
  await store.put(K.enviados, lista);
  return true;
}

// ---------- roteamento ----------

export async function atenderSite(ctx, req) {
  const url = new URL(req.url);
  const p = url.pathname;
  let r;
  if (req.method === "GET" && p === "/estilo.css") return estatico(CSS, "text/css; charset=utf-8");
  if (req.method === "GET" && p === "/viajante.js") return estatico(JS_VIAJANTE, "text/javascript; charset=utf-8");
  if (req.method === "GET" && p === "/admin.js") return estatico(JS_ADMIN, "text/javascript; charset=utf-8");
  if (req.method === "GET" && (p === "/admin" || p === "/admin/")) return html(PAGINA_ADMIN);
  if (req.method === "GET" && (p === "/" || p === "/entrar")) return html(PAGINA_ENTRAR);
  if (req.method === "GET" && p === "/entrar.js") return estatico(JS_ENTRAR, "text/javascript; charset=utf-8");
  if (req.method === "POST" && p === "/api/entrar") return entrarCpf(ctx, req);
  if (req.method === "GET" && /^\/v\/[a-f0-9]{24}$/.test(p)) return html(PAGINA_VIAJANTE);
  if ((r = p.match(/^\/api\/v\/([a-f0-9]{24})\/(.+)$/))) return rotaViajante(ctx, req, r[1], r[2]);
  if ((r = p.match(/^\/api\/admin\/(.+)$/))) return rotaAdmin(ctx, req, r[1]);
  return null;
}
