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
import { receberMensagem, gerarPdf, lerArquivo, viajantes } from "./relatorio.js";
import { atenderSite, processarFila } from "./site.js";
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
  ctxRelatorio(base) {
    const env = this.env;
    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
    return {
      env,
      store: {
        get: k => this.ctx.storage.get(k),
        put: (k, v) => this.ctx.storage.put(k, v),
        delete: k => this.ctx.storage.delete(k),
      },
      wa: {
        texto: (tel, msg) => wa.enviarTexto(env, tel, msg),
        arquivo: (tel, url, nome, legenda) => wa.enviarArquivo(env, tel, url, nome, legenda),
      },
      ia: { ler: args => lerComprovante(client, args) },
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
    const ctx = this.ctxRelatorio("");
    await processarFila(ctx);
    await processarDrive(ctx, { gerarPdf: id => gerarPdf(this.ctx.storage, id), lerArquivo: id => lerArquivo(this.ctx.storage, id) });
  }
  mensagem(msg, base) { return receberMensagem(this.ctxRelatorio(base), msg); }
  // site do viajante e painel do financeiro
  async fetch(req) {
    const r = await atenderSite(this.ctxRelatorio(new URL(req.url).origin), req);
    return r || new Response("Não encontrado", { status: 404 });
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
    if (req.method === "GET" && url.pathname === "/") {
      const faltam = ["ANTHROPIC_API_KEY", "WEBHOOK_TOKEN", "ADMIN_SENHA", "VIAJANTES"].filter(k => !env[k]);
      let qtd = 0;
      try { qtd = viajantes(env).length; } catch { faltam.push("VIAJANTES válido"); }
      return json({ servico: "Relatório de Despesas de Viagem", viajantes: qtd, whatsapp: !!(env.GREENAPI_INSTANCE && env.GREENAPI_TOKEN), faltam });
    }
    if (/^\/(v\/|admin\/?$|api\/(v|admin)\/|estilo\.css$|viajante\.js$|admin\.js$)/.test(url.pathname)) return relatorios(env).fetch(req);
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
