// Cloudflare Worker do Relatório de Despesas de Viagem (site + WhatsApp).
//   GET  /v/{link}        → site do viajante (link pessoal; envia o relatório)
//   GET  /admin           → painel do financeiro (senha ADMIN_SENHA; único que baixa a planilha .xls)
//   /api/v/…, /api/admin/… → APIs do site (veja site.js)
//   POST /whatsapp        → webhook da Green API (mensagens, fotos e PDFs recebidos)
//   GET  /r/{id}.pdf?t=…  → PDF do relatório (link assinado que o Green API baixa para mandar no WhatsApp)
//   GET  /a/{id}?t=…      → comprovante original (PDF) que vai junto com o relatório
//   GET  /                → situação do serviço
// O webhook exige o segredo WEBHOOK_TOKEN no cabeçalho Authorization (Bearer) ou em ?token=.
import { DurableObject } from "cloudflare:workers";
import Anthropic from "@anthropic-ai/sdk";
import { receberMensagem, gerarPdf, lerArquivo, K } from "./relatorio.js";
import { iniciarQuadro, atualizarQuadro } from "./quadro.js";
import { atenderSite, processarFila, situacaoLeitura } from "./site.js";
import { processarDrive } from "./drive.js";
import { assinar } from "./cripto.js";
import { lerComprovante } from "./leitor.js";
import * as wa from "./whatsapp.js";

export { assinar };

async function baixar(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`download ${r.status}`);
  return { bytes: new Uint8Array(await r.arrayBuffer()), mime: r.headers.get("Content-Type") || "" };
}

export class Relatorios extends DurableObject {
  // Configuração = segredos do Cloudflare (GitHub) + o que o administrador preencheu no painel.
  // Os segredos do Cloudflare têm prioridade; os viajantes das duas origens são somados.
  async ctxRelatorio(base) {
    // primeira vez: cadastra o quadro atual de diretores e supervisores no painel
    if (!this.quadroOk) { await iniciarQuadro(this.ctx.storage); await atualizarQuadro(this.ctx.storage); this.quadroOk = true; }
    const painel = (await this.ctx.storage.get(K.config)) || {};
    const base_ = Object.fromEntries(Object.entries(this.env).filter(([, v]) => v !== undefined && v !== ""));
    const env = { ...painel, ...base_, VIAJANTES_PAINEL: (await this.ctx.storage.get(K.viajantesPainel)) || [] };
    let client = null;
    const claude = () => {
      if (!env.ANTHROPIC_API_KEY) throw new Error("Falta a chave do Claude: configure no painel do financeiro.");
      return client ||= new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
    };
    return {
      env,
      envBase: this.env,
      // confere uma chave do Claude antes de guardar (lista um modelo, não gasta nada)
      testarClaude: async chave => { await new Anthropic({ apiKey: chave, maxRetries: 0 }).models.list({ limit: 1 }); },
      store: {
        get: k => this.ctx.storage.get(k),
        put: (k, v) => this.ctx.storage.put(k, v),
        delete: k => this.ctx.storage.delete(k),
      },
      wa: {
        texto: (tel, msg) => wa.enviarTexto(env, tel, msg),
        arquivo: (tel, url, nome, legenda) => wa.enviarArquivo(env, tel, url, nome, legenda),
      },
      ia: { ler: args => lerComprovante(claude(), args) },
      baixar,
      link: async (tipo, id) => `${base}/${tipo}/${id}${tipo === "r" ? ".pdf" : ""}?t=${await assinar(env.WEBHOOK_TOKEN, tipo + ":" + id)}`,
      agora: () => Date.now(),
      agendar: async ms => {
        const quando = Date.now() + (ms || 0), atual = await this.ctx.storage.getAlarm();
        if (!atual || atual > quando) await this.ctx.storage.setAlarm(quando);
      },
    };
  }
  // lê as fotos que o site enfileirou e faz os lançamentos
  async alarm() {
    const ctx = await this.ctxRelatorio("");
    await processarFila(ctx);
    await processarDrive(ctx, { gerarPdf: id => gerarPdf(this.ctx.storage, id), lerArquivo: id => lerArquivo(this.ctx.storage, id) });
  }
  async mensagem(msg, base) { return receberMensagem(await this.ctxRelatorio(base), msg); }
  // site do viajante e painel do financeiro
  async fetch(req) {
    const r = await atenderSite(await this.ctxRelatorio(new URL(req.url).origin), req);
    return r || new Response("Não encontrado", { status: 404 });
  }
  // situação da leitura das notas, sem a mensagem (o /status é público; a mensagem completa fica no painel)
  async leitura() {
    const env = { ...((await this.ctx.storage.get(K.config)) || {}), ...this.env };
    const l = await situacaoLeitura(this.ctx.storage);
    return { chave_do_claude: !!env.ANTHROPIC_API_KEY, ultima_leitura_ok: l.ultima_leitura_ok,
      ultima_falha: l.ultima_falha && { em: l.ultima_falha.em, codigo: l.ultima_falha.codigo, tipo: l.ultima_falha.tipo } };
  }
  async pdf(id) {
    const r = await gerarPdf(this.ctx.storage, id);
    return r && { bytes: r.pdf, nome: r.nome };
  }
  async comprovante(id) {
    const a = await lerArquivo(this.ctx.storage, id);
    return a && { bytes: a.bytes, mime: a.mime };
  }
}

const relatorios = env => env.RELATORIOS.get(env.RELATORIOS.idFromName("principal"));
const json = (obj, status = 200) => new Response(JSON.stringify(obj, null, 2), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });

export function autorizado(req, env) {
  if (!env.WEBHOOK_TOKEN) return false;
  const url = new URL(req.url);
  const h = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  return h === env.WEBHOOK_TOKEN || url.searchParams.get("token") === env.WEBHOOK_TOKEN;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "GET" && url.pathname === "/status") {
      // a chave do Claude, os viajantes e o Google podem estar no painel: o painel mostra o que falta
      const faltam = ["WEBHOOK_TOKEN", "ADMIN_SENHA"].filter(k => !env[k]);
      return json({ servico: "Relatório de Despesas de Viagem", painel: url.origin + "/admin", whatsapp: !!(env.GREENAPI_INSTANCE && env.GREENAPI_TOKEN), faltam,
        leitura: await relatorios(env).leitura().catch(() => null) });
    }
    if (/^\/($|entrar$|entrar\.js$|api\/entrar$|v\/|admin\/?$|api\/(v|admin)\/|estilo\.css$|viajante\.js$|admin\.js$)/.test(url.pathname)) return relatorios(env).fetch(req);
    const arq = url.pathname.match(/^\/(r|a)\/([a-f0-9]{16})(?:\.pdf)?$/);
    if (req.method === "GET" && arq) {
      const [, tipo, id] = arq;
      if (!env.WEBHOOK_TOKEN || url.searchParams.get("t") !== await assinar(env.WEBHOOK_TOKEN, tipo + ":" + id)) return json({ erro: "não autorizado" }, 401);
      const r = tipo === "r" ? await relatorios(env).pdf(id) : await relatorios(env).comprovante(id);
      if (!r) return json({ erro: "não encontrado" }, 404);
      return new Response(r.bytes, { headers: {
        "Content-Type": r.mime || "application/pdf",
        "Content-Disposition": `inline; filename="${(r.nome || "comprovante").replace(/"/g, "")}"`,
        "Cache-Control": "private, no-store",
      } });
    }
    if (req.method !== "POST") return json({ erro: "não encontrado" }, 404);
    if (!autorizado(req, env)) return json({ erro: "não autorizado" }, 401);

    // Responde 200 mesmo com erro interno (fica no log): evita que o webhook seja reenviado sem parar
    if (url.pathname === "/whatsapp") {
      const msg = wa.lerWebhook(await req.json().catch(() => null));
      if (msg) await relatorios(env).mensagem(msg, url.origin).catch(e => console.error("whatsapp:", e.message));
      return json({ ok: true });
    }
    return json({ erro: "não encontrado" }, 404);
  },
};
