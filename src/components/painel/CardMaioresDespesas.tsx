"use client";

import {
  Building, Calculator, Car, Droplets, Flame, Gavel, Landmark, Megaphone, Mic, Package, PackageX, Percent, Receipt,
  ShieldAlert, SprayCan, TrendingDown, Truck, Users, Wifi, Wrench, Zap, type LucideIcon,
} from "lucide-react";
import type { MaiorDespesa } from "@/lib/dominio/metricas";
import { moeda } from "@/lib/formatar";
import { CARTAO, TituloSecao } from "../ui/Cartao";
import { useAposMontar } from "../ui/useAposMontar";

/** Ícone de cada categoria de despesa (as mesmas do interpretador). */
const ICONE: Record<string, LucideIcon> = {
  Pessoal: Users,
  Aluguel: Building,
  Energia: Zap,
  Água: Droplets,
  Internet: Wifi,
  Manutenção: Wrench,
  Gás: Flame,
  Embalagens: Package,
  Marketing: Megaphone,
  Frete: Truck,
  Impostos: Landmark,
  Contador: Calculator,
  Limpeza: SprayCan,
  Transporte: Car,
  Taxas: Percent,
  Sinistros: ShieldAlert,
  Multas: Gavel,
  Prejuízos: TrendingDown,
  Perdas: PackageX,
};

/** Despesas operacionais e perdas dos últimos 30 dias, por categoria, da maior para a menor. */
export function CardMaioresDespesas({ itens }: { itens: MaiorDespesa[] }) {
  const montado = useAposMontar();
  const maior = Math.max(...itens.map((i) => i.total), 0);

  return (
    <section className={`${CARTAO} p-4`}>
      <TituloSecao Icone={TrendingDown} titulo="Maiores despesas" subtitulo="Top 5 do mês" />

      {itens.length === 0 ? (
        <div className="mt-4 flex flex-col items-center rounded-lg bg-zinc-50 px-4 py-6 text-center">
          <span className="grid size-9 place-items-center rounded-full border border-rose-500/20 bg-rose-500/10 text-rose-600">
            <Mic className="size-4" aria-hidden />
          </span>
          <p className="mt-2 text-sm font-medium text-zinc-700">Nenhuma despesa registrada ainda</p>
          <p className="mt-0.5 text-xs text-zinc-500">Diga, por exemplo: “Paguei 180 reais de internet”.</p>
        </div>
      ) : (
        <ol className="mt-3 space-y-3">
          {itens.map((item, i) => {
            const Icone = ICONE[item.categoria] ?? Receipt;
            const largura = maior > 0 ? Math.max(4, (item.total / maior) * 100) : 0;
            return (
              <li key={item.categoria}>
                <div className="flex items-center gap-2 text-sm">
                  <span className="num w-4 shrink-0 text-xs text-zinc-400">{i + 1}</span>
                  <span className="grid size-7 shrink-0 place-items-center rounded-md border border-rose-500/20 bg-rose-500/10 text-rose-600">
                    <Icone className="size-3.5" strokeWidth={1.75} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium text-zinc-800" title={item.nome}>
                    {item.nome}
                  </span>
                  <span className="num shrink-0 text-zinc-900 tabular-nums">{moeda(item.total)}</span>
                </div>
                <div className="mt-1.5 ml-[3.25rem] flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r from-rose-500 to-red-400 transition-[width] duration-700 ease-out ${i === 0 ? "" : "opacity-70"}`}
                      style={{ width: montado ? `${largura}%` : "0%", transitionDelay: `${i * 70}ms` }}
                    />
                  </div>
                  <span className="w-20 shrink-0 text-right text-[11px] text-zinc-500">
                    {item.lancamentos} {item.lancamentos === 1 ? "lançamento" : "lançamentos"}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
