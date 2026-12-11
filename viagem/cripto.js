// Assinaturas HMAC-SHA256 (Web Crypto, igual no Worker e no Node) para links e para o cookie do administrador.

const enc = new TextEncoder();

export async function assinar(segredo, texto) {
  const chave = await crypto.subtle.importKey("raw", enc.encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", chave, enc.encode(texto)));
  return [...sig.slice(0, 16)].map(b => b.toString(16).padStart(2, "0")).join("");
}

// Compara dois textos sem vazar pelo tempo onde eles diferem
export async function iguais(segredo, a, b) {
  const [x, y] = await Promise.all([assinar(segredo, "cmp:" + String(a ?? "")), assinar(segredo, "cmp:" + String(b ?? ""))]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}
