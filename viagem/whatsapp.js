// WhatsApp pela Green API: lê mensagens de texto, fotos e documentos (PDF) e envia texto e arquivos.
// O envio é o mesmo do emissor de NFS-e.
export { enviarTexto, enviarArquivo } from "../nfse/whatsapp.js";

// Webhook "incomingMessageReceived" → { id, telefone, nome, texto, arquivo: { url, mime, nome } | null } ou null
export function lerWebhook(corpo) {
  if (corpo?.typeWebhook !== "incomingMessageReceived") return null;
  const chat = corpo.senderData?.chatId || "";
  if (!chat.endsWith("@c.us")) return null;           // ignora grupos e canais
  const m = corpo.messageData || {};
  const f = m.fileMessageData;
  const arquivo = (m.typeMessage === "imageMessage" || m.typeMessage === "documentMessage") && f?.downloadUrl
    ? { url: f.downloadUrl, mime: f.mimeType || (m.typeMessage === "imageMessage" ? "image/jpeg" : ""), nome: f.fileName || "" }
    : null;
  const texto = m.textMessageData?.textMessage ?? m.extendedTextMessageData?.text ?? f?.caption ?? null;
  return {
    id: corpo.idMessage,
    telefone: chat.replace("@c.us", ""),
    nome: corpo.senderData?.senderName || "",
    texto: texto == null ? null : String(texto),
    tipo: m.typeMessage,
    arquivo,
  };
}
