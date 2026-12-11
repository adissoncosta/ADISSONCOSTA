// Cloudflare Worker do Relatório de Despesas de Viagem pelo WhatsApp.
//   POST /whatsapp        → webhook da Green API (mensagens, fotos e PDFs recebidos)
//   GET  /r/{id}.pdf?t=…  → PDF do relatório (link assinado que o Green API baixa para mandar no WhatsApp)
//   GET  /p/{id}.xls?t=…  → planilha de importação do sistema financeiro (.xls)
//   GET  /a/{id}?t=…      → comprovante original (PDF) que vai junto com o relatório
//   GET  /                → situação do serviço
// O webhook exige o segredo WEBHOOK_TOKEN no cabeçalho Authorization (Bearer) ou em ?token=.
import { DurableObject } from "cloudflare:workers";
import Anthropic from "@anthropic-ai/sdk";
import { receberMensagem, gerarPdf, gerarPlanilha, lerArquivo, viajantes } from "./relatorio.js";
import { lerComprovante } from "./leitor.js";
import * as wa from "./whatsapp.js";

// Assinatura HMAC dos links de download (o PDF tem dados pessoais: sem a assinatura, não abre)
export async function assinar(segredo, texto) {
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", chave, new TextEncoder().encode(texto)));
  return [...sig.slice(0, 16)].map(b => b.toString(16).padStart(2, "0")).join("");
}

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
      link: async (tipo, id) => `${base}/${tipo}/${id}${tipo === "r" ? ".pdf" : tipo === "p" ? ".xls" : ""}?t=${await assinar(env.WEBHOOK_TOKEN, tipo + ":" + id)}`,
      agora: () => Date.now(),
    };
  }
  mensagem(msg, base) { return receberMensagem(this.ctxRelatorio(base), msg); }
  async pdf(id) {
    const r = await gerarPdf(this.ctx.storage, id);
    return r && { bytes: r.pdf, nome: r.nome };
  }
  async planilha(id) {
    const r = await gerarPlanilha(this.ctx.storage, id);
    return r && { bytes: r.xls, nome: r.nome, mime: "application/vnd.ms-excel" };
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
      const faltam = ["ANTHROPIC_API_KEY", "GREENAPI_INSTANCE", "GREENAPI_TOKEN", "WEBHOOK_TOKEN", "VIAJANTES"].filter(k => !env[k]);
      let qtd = 0;
      try { qtd = viajantes(env).length; } catch { faltam.push("VIAJANTES válido"); }
      return json({ servico: "Relatório de Despesas de Viagem pelo WhatsApp", viajantes: qtd, faltam });
    }
    const arq = url.pathname.match(/^\/(r|a|p)\/([a-f0-9]{16})(?:\.pdf|\.xls)?$/);
    if (req.method === "GET" && arq) {
      const [, tipo, id] = arq;
      if (!env.WEBHOOK_TOKEN || url.searchParams.get("t") !== await assinar(env.WEBHOOK_TOKEN, tipo + ":" + id)) return json({ erro: "não autorizado" }, 401);
      const r = tipo === "r" ? await relatorios(env).pdf(id) : tipo === "p" ? await relatorios(env).planilha(id) : await relatorios(env).comprovante(id);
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
