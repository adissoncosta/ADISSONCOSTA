// Lê a foto (ou o PDF) de uma nota, cupom ou recibo com o Claude e devolve os lançamentos do relatório.
//
// lerComprovante(client, { arquivo: { mime, base64 } | null, texto, viagem, hoje }) →
//   { lancamentos: [{ data, doc, favorecido, despesa, valor }], problema }
// client é o cliente do SDK da Anthropic (no Worker) ou um simulado (nos testes).

import { documento } from "../nfse/documentos.js";

// Claude Haiku 5.5: o modelo mais barato do Claude; uma nota sai por bem menos de 1 centavo.
export const MODELO = "claude-haiku-5-5";

export const CATEGORIAS = ["Abastecimento", "Alimentação", "Hospedagem", "Estacionamento", "Pedágio", "Transporte", "Passagem", "Material", "Outros"];

const ESQUEMA = {
  type: "object",
  properties: {
    lancamentos: {
      type: "array",
      items: {
        type: "object",
        properties: {
          data: { type: "string" },
          documento: { type: "string" },
          cnpj: { type: "string" },
          chave_acesso: { type: "string" },
          favorecido: { type: "string" },
          despesa: { type: "string", enum: CATEGORIAS },
          valor: { type: "number" },
          cidade: { type: "string" },
          uf: { type: "string" },
        },
        required: ["data", "documento", "cnpj", "chave_acesso", "favorecido", "despesa", "valor", "cidade", "uf"],
        additionalProperties: false,
      },
    },
    problema: { type: "string" },
  },
  required: ["lancamentos", "problema"],
  additionalProperties: false,
};

const SISTEMA = `Você preenche o "Relatório de Despesas de Viagem" de um ministério a partir de comprovantes brasileiros (NFC-e, cupom fiscal, nota fiscal, recibo, voucher, extrato de tag de pedágio, comprovante de cartão).

Para cada despesa do comprovante, devolva um lançamento com:
- data: data da compra/emissão no formato AAAA-MM-DD. Se o ano não aparecer, use o ano da viagem.
- documento: o número do documento, sem zeros à esquerda. NFC-e/NF-e/cupom: o número da nota (ex.: "NFC-e nº 000143135" → "143135"). Voucher/reserva: o código da reserva como impresso (ex.: "30384.261013-0037"). Recibo sem número ou extrato de tag de pedágio: a placa do veículo, se houver; senão, deixe vazio.
- cnpj: o CNPJ (ou CPF) de quem emitiu o comprovante, só os números (ex.: "CNPJ: 93.209.765/0540-47" → "93209765054047"). Em extrato de tag de pedágio, o CNPJ da empresa da tag. Se não aparecer, deixe vazio. Nunca use o CPF do cliente/consumidor.
- chave_acesso: os 44 dígitos da chave de acesso da NFC-e/NF-e, só os números; vazio se não houver ou não der para ler inteira.
- favorecido: quem recebeu o pagamento, pela razão social do emitente, sem "LTDA"/"S.A." no fim quando isso não fizer falta, em maiúsculas e minúsculas normais (ex.: "ARCOS DOURADOS COMERCIO DE ALIMENTOS SA" → "Arcos Dourados Comercio de Alimentos"; "AUTO POSTO AVENIDA GUARA" → "Auto Posto Avenida Guará"). Quando o comprovante é de um serviço conhecido pelo nome comercial (estacionamento, tag de pedágio), use o nome comercial e o tipo (ex.: "Aeropark Estacionamento", "ConectCar - Tag de Pedágio").
- despesa: a categoria. Combustível → Abastecimento; restaurante, lanchonete, padaria, mercado com comida → Alimentação; hotel/pousada → Hospedagem; Uber/99/táxi/ônibus/metrô/aluguel de carro → Transporte; passagem aérea ou rodoviária → Passagem; papelaria/materiais → Material.
- valor: o valor total efetivamente pago, em reais (número com ponto decimal, ex.: 258.26). Nunca some impostos aproximados (Lei 12.741) ao valor.
- cidade e uf: a cidade e a sigla do estado do endereço de quem emitiu o comprovante, com acentos e maiúsculas normais (ex.: "CUIABA - MT" → cidade "Cuiabá", uf "MT"). Em extrato de tag de pedágio, a cidade da última passagem, se aparecer. Vazio se não aparecer.

Regras:
- Um comprovante normalmente é UM lançamento. Se a imagem tiver vários comprovantes diferentes (ex.: dois cupons lado a lado), devolva um lançamento para cada.
- Extrato de pedágio ou de tag com várias passagens: UM lançamento com o total do período, com a data da última passagem que ainda caia dentro da viagem.
- Se a mensagem do viajante disser algo sobre a despesa (categoria, valor, data), siga o que ele disse.
- Se não for um comprovante de despesa, estiver ilegível, ou faltar o valor, devolva a lista vazia e diga em "problema", em poucas palavras e em português, o que impediu a leitura (ex.: "a foto está tremida", "o valor está cortado", "não parece um comprovante"). Não dê instruções: o sistema pede ao viajante que preencha à mão. Caso contrário, "problema" é "".
- Se conseguir ler o valor mas não a data ou quem recebeu, lance assim mesmo e deixe vazio o que não leu: o viajante completa à mão.
- Não invente dados: o que não estiver no comprovante fica vazio (exceto o ano da data).`;

const TIPOS_IMAGEM = ["image/jpeg", "image/png", "image/gif", "image/webp"];

export function blocoArquivo(arquivo) {
  if (!arquivo) return null;
  const mime = String(arquivo.mime || "").toLowerCase().split(";")[0];
  if (TIPOS_IMAGEM.includes(mime)) return { type: "image", source: { type: "base64", media_type: mime, data: arquivo.base64 } };
  if (mime === "application/pdf") return { type: "document", source: { type: "base64", media_type: "application/pdf", data: arquivo.base64 } };
  return null;
}

export async function lerComprovante(client, { arquivo = null, texto = "", viagem = {}, hoje = "" }) {
  const contexto = [
    `Viagem: ${viagem.destino || "destino ainda não informado"}${viagem.estado ? "/" + viagem.estado : ""}`,
    `Período: ${viagem.saida || "?"} a ${viagem.retorno || "?"}`,
    `Hoje: ${hoje}`,
    texto ? `Mensagem do viajante: ${texto}` : "O viajante não escreveu nada junto com o comprovante.",
    arquivo ? "Leia o comprovante acima e devolva os lançamentos." : "Não há imagem: monte o lançamento só com a mensagem do viajante.",
  ].join("\n");
  const bloco = blocoArquivo(arquivo);
  const content = bloco ? [bloco, { type: "text", text: contexto }] : [{ type: "text", text: contexto }];

  const resposta = await client.messages.create({
    model: MODELO,
    max_tokens: 16000,
    output_config: { effort: "medium", format: { type: "json_schema", schema: ESQUEMA } },
    system: SISTEMA,
    messages: [{ role: "user", content }],
  });

  if (resposta.stop_reason === "refusal") return { lancamentos: [], problema: "Não consegui ler esse comprovante. Mande outra foto ou lance à mão: _lançar 56,08 pedágio ConectCar 19/10_." };
  if (resposta.stop_reason === "max_tokens") return { lancamentos: [], problema: "A leitura ficou incompleta. Mande a foto de novo." };
  const json = resposta.content.filter(b => b.type === "text").map(b => b.text).join("");
  let dados;
  try { dados = JSON.parse(json); } catch { return { lancamentos: [], problema: "Não entendi a leitura desse comprovante. Mande a foto de novo." }; }
  return validar(dados);
}

// A chave de acesso da NFC-e/NF-e traz o CNPJ do emitente (dígitos 7 a 20). Impressoras térmicas borram
// números ("46" vira "48"): quando a chave tem 44 dígitos e o CNPJ dela é válido, ele vale mais que o impresso.
export function cnpjDaChave(chave) {
  const n = String(chave || "").replace(/\D/g, "");
  if (n.length !== 44) return null;
  return documento(n.slice(6, 20))?.numero || null;
}

// Confere cada lançamento (o Worker não confia cegamente na leitura)
export function validar(dados) {
  const lancamentos = [];
  for (const l of Array.isArray(dados?.lancamentos) ? dados.lancamentos : []) {
    const valor = Math.round(Number(l.valor) * 100) / 100;
    if (!(valor > 0)) continue;
    lancamentos.push({
      data: /^\d{4}-\d{2}-\d{2}$/.test(l.data || "") ? l.data : "",
      doc: String(l.documento || "").trim().slice(0, 40),
      cnpj: cnpjDaChave(l.chave_acesso) || documento(l.cnpj)?.numero || "",
      favorecido: String(l.favorecido || "").trim().slice(0, 120),
      despesa: CATEGORIAS.includes(l.despesa) ? l.despesa : "Outros",
      valor,
      cidade: String(l.cidade || "").trim().slice(0, 60),
      uf: /^[A-Za-z]{2}$/.test(String(l.uf || "").trim()) ? String(l.uf).trim().toUpperCase() : "",
    });
  }
  return { lancamentos, problema: lancamentos.length ? "" : String(dados?.problema || "Não encontrei nenhuma despesa nesse comprovante.") };
}
