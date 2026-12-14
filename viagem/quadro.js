// Quadro atual de diretores e supervisores do Ministério de Missões.
// Na primeira vez que o sistema abre, eles são cadastrados no painel (cartão "Pastores"),
// onde dá para completar o WhatsApp, corrigir nomes e gerar os links. Depois disso,
// mudanças são feitas pelo painel; este arquivo não é lido de novo.
import { K, novoId } from "./relatorio.js";

export const DIRETORIAS = ["Internacional", "Sul, Sudeste e Centro-Oeste", "Norte e Nordeste"];

const NACIONAL = { visto_nome: "Pr. Joel Moreira dos Santos", visto_cargo: "Diretor Nacional de Missões" };
const DIR = {
  "Internacional": { nome: "Pr. João Nunes", cargo: "Diretor Internacional de Missões", grupo: "Diretor Internacional" },
  "Sul, Sudeste e Centro-Oeste": { nome: "Pr. Elias Torres Rosa", cargo: "Diretor de Missões Sul, Sudeste e Centro Oeste", grupo: "Diretores" },
  "Norte e Nordeste": { nome: "Pr. Helionildo Moura", cargo: "Diretor de Missões Norte e Nordeste", grupo: "Diretores" },
};
const SUP = [
  ["Internacional", "Pr. Janderson Souza", "Internacional"],
  ["Sul, Sudeste e Centro-Oeste", "Pr. José Roberto Dirane", "Região Oeste"],
  ["Sul, Sudeste e Centro-Oeste", "Pr. João Carlos", "Região Sudeste"],
  ["Sul, Sudeste e Centro-Oeste", "Pr. Michael Lopes", "Região Sul"],
  ["Norte e Nordeste", "Pr. Silvano", "Região Nordeste 01"],
  ["Norte e Nordeste", "Pr. Hudson Fernandes", "Região Nordeste 02"],
  ["Norte e Nordeste", "Pr. Francisco José", "Região Nordeste 03"],
];

// grupo → categoria do plano de contas (mesma tabela do painel)
export const GRUPOS = {
  "Diretores": "VIAGENS E ESTADIAS DE DIRETORES",
  "Diretor Internacional": "VIAGENS ESTADIAS DO DIRETOR INTERNACIONAL",
  "Supervisores": "VIAGENS E ESTADIAS DE SUPERVISORES",
  "Missionários": "VIAGENS E ESTADIAS DE MISSIONÁRIOS",
};

export function quadroAtual(gerarId = novoId) {
  const pessoa = (diretoria, nome, cargo, grupo, visto) => ({
    id: gerarId(), versao_link: 1, nome, cargo, quem: nome, diretoria, telefones: [],
    ...visto, financeiro: { categoria: GRUPOS[grupo] },
  });
  const lista = [];
  for (const d of DIRETORIAS) {
    const dir = DIR[d];
    lista.push(pessoa(d, dir.nome, dir.cargo, dir.grupo, NACIONAL));
    for (const [dd, nome, regiao] of SUP) if (dd === d)
      lista.push(pessoa(d, nome, "Supervisor de Missões – " + regiao, "Supervisores", { visto_nome: dir.nome, visto_cargo: dir.cargo }));
  }
  return lista;
}

// Cadastra o quadro só se o painel nunca teve pastores (não mexe em quem já foi cadastrado ou removido)
export async function iniciarQuadro(store) {
  if ((await store.get(K.viajantesPainel)) !== undefined) return false;
  await store.put(K.viajantesPainel, quadroAtual());
  return true;
}
