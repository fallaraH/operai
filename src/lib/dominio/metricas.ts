// Indicadores financeiros do Painel e agrupamentos do Histórico.

import { DIA_MS, JANELA_DIAS, inicioDoDia, inicioJanela } from "./estoque";
import type { Negocio, Transacao, Unidade } from "./tipos";

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/**
 * "Mês" do Painel: os últimos 30 dias, sempre. No mês do calendário, no dia 6
 * o mês teria 6 dias e sairia menor que a semana; com a janela móvel, mês ≥ semana.
 */
export const JANELA_MES_DIAS = 30;

const inicioJanelaMes = (agora: number) => inicioDoDia(agora) - (JANELA_MES_DIAS - 1) * DIA_MS;

/**
 * Dias da janela de 30 dias sem histórico de vendas (anteriores à primeira venda):
 * nos negócios de demonstração, as vendas desses dias são estimadas pela média
 * diária. Despesas mensais (aluguel, salário...) são registros reais, não estimados.
 */
function diasSemHistorico(negocio: Negocio, agora: number): number {
  const vendas = negocio.transacoes.filter((t) => t.tipo === "venda");
  if (!vendas.length) return 0;
  const primeiro = inicioDoDia(Math.min(...vendas.map((t) => t.timestamp)));
  const diasComHistorico = Math.round((inicioDoDia(agora) - primeiro) / DIA_MS) + 1;
  return Math.max(0, JANELA_MES_DIAS - diasComHistorico);
}

/** Venda no fiado ainda não paga: o valor está "a receber", fora do caixa. */
export const fiadoPendente = (t: Transacao): boolean => t.tipo === "venda" && t.fiado?.status === "pendente";

/**
 * Quando a transação mexe no dinheiro: na hora, exceto o fiado, que entra no
 * pagamento (`null` enquanto pendente).
 */
export function dataNoCaixa(t: Transacao): number | null {
  if (!t.fiado) return t.timestamp;
  return t.fiado.status === "pago" ? t.fiado.pagoEm ?? t.timestamp : null;
}

export function lucroDaTransacao(t: Transacao): number {
  if (fiadoPendente(t)) return 0;
  if (t.tipo === "venda") return t.valor - (t.custoEstimado ?? 0);
  if (t.tipo === "despesa" || t.tipo === "perda") return -t.valor;
  // Compra vira estoque; o custo entra no lucro quando o item é vendido.
  return 0;
}

export interface ResumoMes {
  faturamento: number;
  lucro: number;
}

/** Faturamento e lucro dos últimos 30 dias (vendas − custo do que foi vendido − despesas e perdas). */
export function resumoMes(negocio: Negocio, agora: number): ResumoMes {
  const inicio = inicioJanelaMes(agora);
  let faturamento = 0;
  let lucro = 0;
  for (const t of negocio.transacoes) {
    const quando = dataNoCaixa(t);
    if (quando === null || quando < inicio || quando > agora) continue;
    if (t.tipo === "venda") faturamento += t.valor;
    lucro += lucroDaTransacao(t);
  }
  const estimados = diasSemHistorico(negocio, agora);
  if (negocio.mediaDiariaAnterior && estimados > 0) {
    faturamento += negocio.mediaDiariaAnterior.faturamento * estimados;
    lucro += negocio.mediaDiariaAnterior.lucro * estimados;
  }
  return { faturamento, lucro };
}

export interface SaldoSemana {
  /** Vendas dos últimos 7 dias. */
  entradas: number;
  /** Custo do que foi vendido + despesas, prejuízos e perdas dos últimos 7 dias. */
  saidas: number;
  /** entradas − saídas: o lucro da semana, base da Meta Semanal (pode ficar negativo). */
  liquido: number;
}

/**
 * Saldo líquido dos últimos 7 dias pelo mesmo critério do "Lucro estimado do mês":
 * vendas − custo dos produtos vendidos − despesas e perdas. Compra de estoque não
 * entra (o custo sai quando o item é vendido); fiado só conta quando pago.
 */
export function saldoDaSemana(transacoes: Transacao[], agora: number): SaldoSemana {
  const inicio = inicioJanela(agora);
  let entradas = 0;
  let saidas = 0;
  for (const t of transacoes) {
    const quando = dataNoCaixa(t);
    if (quando === null || quando < inicio || quando > agora) continue;
    const lucro = lucroDaTransacao(t);
    if (t.tipo === "venda") {
      entradas += t.valor;
      saidas += t.valor - lucro;
    } else {
      saidas -= lucro;
    }
  }
  return { entradas, saidas, liquido: entradas - saidas };
}

export interface ProgressoMeta extends SaldoSemana {
  /** Saldo líquido atual (o valor exibido, mesmo negativo). */
  atual: number;
  meta: number;
  /** Percentual real; a barra trava entre 0 e 100. */
  percentual: number;
  batida: boolean;
}

export function progressoMeta(negocio: Negocio, agora: number): ProgressoMeta {
  const saldo = saldoDaSemana(negocio.transacoes, agora);
  const meta = negocio.metaSemanal;
  const percentual = meta > 0 ? (saldo.liquido / meta) * 100 : 0;
  return { ...saldo, atual: saldo.liquido, meta, percentual, batida: meta > 0 && saldo.liquido >= meta };
}

export interface PontoDiario {
  data: number;
  rotulo: string;
  entradas: number;
  saidas: number;
  hoje: boolean;
}

/** Entradas (vendas) vs. saídas (compras + despesas) dos últimos 7 dias. */
export function serieDiaria(negocio: Negocio, agora: number): PontoDiario[] {
  const hoje = inicioDoDia(agora);
  const pontos: PontoDiario[] = [];
  for (let i = JANELA_DIAS - 1; i >= 0; i--) {
    const d = new Date(hoje);
    d.setDate(d.getDate() - i);
    pontos.push({ data: d.getTime(), rotulo: i === 0 ? "Hoje" : DIAS_SEMANA[d.getDay()], entradas: 0, saidas: 0, hoje: i === 0 });
  }
  for (const t of negocio.transacoes) {
    const quando = dataNoCaixa(t);
    if (quando === null || quando > agora) continue;
    const dia = inicioDoDia(quando);
    const ponto = pontos.find((p) => p.data === dia);
    if (!ponto) continue;
    if (t.tipo === "venda") ponto.entradas += t.valor;
    else if (t.tipo !== "perda") ponto.saidas += t.valor; // perda não é saída de caixa
  }
  return pontos;
}

export interface MaiorDespesa {
  /** Categoria da despesa ("Aluguel", "Energia"...) ou "Perdas" para mercadoria perdida. */
  categoria: string;
  /** Nome exibido: a descrição do maior lançamento da categoria. */
  nome: string;
  total: number;
  lancamentos: number;
}

/**
 * Top N gastos operacionais dos últimos 30 dias, somados por categoria: despesas
 * (luz, aluguel, salário...) e perdas/prejuízos. Compra de estoque fica de fora.
 */
export function maioresDespesas(negocio: Negocio, agora: number, limite = 5): MaiorDespesa[] {
  const inicio = inicioJanelaMes(agora);
  const grupos = new Map<string, MaiorDespesa & { maior: number }>();
  for (const t of negocio.transacoes) {
    if ((t.tipo !== "despesa" && t.tipo !== "perda") || t.timestamp < inicio || t.timestamp > agora) continue;
    const categoria = t.tipo === "perda" ? "Perdas" : t.categoriaDespesa || "Outros";
    const g = grupos.get(categoria) ?? { categoria, nome: "", total: 0, lancamentos: 0, maior: -1 };
    g.total += t.valor;
    g.lancamentos += 1;
    if (t.valor > g.maior) {
      g.maior = t.valor;
      g.nome = t.tipo === "perda" ? "Perdas de mercadoria" : t.descricao;
    }
    grupos.set(categoria, g);
  }
  return [...grupos.values()]
    .filter((g) => g.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, limite)
    .map(({ categoria, nome, total, lancamentos }) => ({ categoria, nome, total, lancamentos }));
}

export interface MaisVendido {
  chave: string;
  nome: string;
  quantidade: number;
  unidade: Unidade;
  faturamento: number;
}

/** Top N itens por quantidade vendida nos últimos 7 dias. */
export function maisVendidos(negocio: Negocio, agora: number, limite = 5): MaisVendido[] {
  const inicio = inicioJanela(agora);
  const mapa = new Map<string, MaisVendido>();
  for (const t of negocio.transacoes) {
    if (t.tipo !== "venda" || t.timestamp < inicio || t.timestamp > agora) continue;
    const somaLinhas = t.itens.reduce((s, l) => s + l.quantidade * (l.valorUnitario ?? 0), 0);
    for (const l of t.itens) {
      const chave = l.itemId ?? l.nome.toLowerCase();
      const atual = mapa.get(chave) ?? { chave, nome: l.nome, quantidade: 0, unidade: l.unidade, faturamento: 0 };
      atual.quantidade += l.quantidade;
      // Sem preço por linha, rateia o total da venda pela quantidade.
      atual.faturamento +=
        somaLinhas > 0
          ? (l.quantidade * (l.valorUnitario ?? 0) * t.valor) / somaLinhas
          : t.valor / t.itens.length;
      mapa.set(chave, atual);
    }
  }
  return [...mapa.values()].sort((a, b) => b.quantidade - a.quantidade).slice(0, limite);
}

export interface GrupoDia {
  data: number;
  rotulo: string;
  transacoes: Transacao[];
  entradas: number;
  saidas: number;
  /** Fiado vendido no dia e ainda não pago. */
  aReceber: number;
}

export function rotuloDia(data: number, agora: number): string {
  const diff = Math.round((inicioDoDia(agora) - inicioDoDia(data)) / DIA_MS);
  if (diff === 0) return "Hoje";
  if (diff === 1) return "Ontem";
  const d = new Date(data);
  const diaMes = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const semana = d.toLocaleDateString("pt-BR", { weekday: "long" });
  return `${semana.charAt(0).toUpperCase()}${semana.slice(1)}, ${diaMes}`;
}

/** Transações agrupadas por dia, do mais recente para o mais antigo. */
export function agruparPorDia(negocio: Negocio, agora: number): GrupoDia[] {
  const grupos = new Map<number, GrupoDia>();
  const ordenadas = [...negocio.transacoes].filter((t) => t.timestamp <= agora).sort((a, b) => b.timestamp - a.timestamp);
  for (const t of ordenadas) {
    const dia = inicioDoDia(t.timestamp);
    let g = grupos.get(dia);
    if (!g) {
      g = { data: dia, rotulo: rotuloDia(dia, agora), transacoes: [], entradas: 0, saidas: 0, aReceber: 0 };
      grupos.set(dia, g);
    }
    g.transacoes.push(t);
    if (fiadoPendente(t)) g.aReceber += t.valor;
    else if (t.tipo === "venda") g.entradas += t.valor;
    else if (t.tipo !== "perda") g.saidas += t.valor;
  }
  return [...grupos.values()];
}

export interface ResumoFiados {
  total: number;
  pendentes: Transacao[];
}

/** Fiados a receber, do vencimento mais próximo ao mais distante (= venda mais antiga primeiro). */
export function fiadosAReceber(negocio: Negocio): ResumoFiados {
  const pendentes = negocio.transacoes.filter(fiadoPendente).sort((a, b) => a.timestamp - b.timestamp);
  return { total: pendentes.reduce((s, t) => s + t.valor, 0), pendentes };
}
