"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Sparkles, Check, RefreshCw } from "lucide-react";
import { proposeMonth, applyProposal } from "@/lib/actions";
import { MONTHS, STRATEGIES, eur } from "@/lib/calc";
import { KindBadge } from "@/components/ui";
import type { ProposalItem } from "@/lib/proposal";

export default function ProposalPanel(p: { year: number; month: number; strategy: string; tg: number; bacs: number; existing: { id: number; kind: string; title: string; element: string | null }[] }) {
  const router = useRouter();
  const [strategy, setStrategy] = useState(p.strategy);
  const [data, setData] = useState<{ refYear: number; items: ProposalItem[] } | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [pending, start] = useTransition();
  const [done, setDone] = useState<string | null>(null);
  const existingTg = p.existing.filter((e) => e.kind === "tg").length;
  const existingBac = p.existing.filter((e) => e.kind !== "tg" && e.kind !== "animation").length;
  const needTg = Math.max(0, p.tg - existingTg);
  const needBac = Math.max(0, p.bacs - existingBac);

  const load = (s = strategy) => start(async () => {
    const r = await proposeMonth(p.year, p.month, s, needTg, needBac);
    setData(r); setPicked(r.items.map((_, i) => i));
  });
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const apply = () => start(async () => {
    const r = await applyProposal(p.year, p.month, strategy, picked, needTg, needBac);
    setDone(`${r.created} opération(s) créée(s) et placée(s) sur le plan.`);
    router.refresh();
    load();
  });

  return (
    <aside className="card h-fit p-4 xl:sticky xl:top-20">
      <div className="card-title"><Sparkles className="h-4 w-4 text-tg" />Programmation de {MONTHS[p.month - 1].toLowerCase()} {p.year}</div>
      <p className="mt-1 text-xs text-gray-500">Déjà programmé : {existingTg} TG / {p.tg}, {existingBac} bac(s) / {p.bacs}.</p>
      {p.existing.length > 0 && (
        <ul className="mt-2 space-y-1">
          {p.existing.map((e) => <li key={e.id} className="flex items-center gap-2 text-sm"><KindBadge kind={e.kind} label={e.element ?? undefined} /><Link className="truncate hover:underline" href={`/operations/${e.id}`}>{e.title}</Link></li>)}
        </ul>
      )}
      <div className="mt-3 grid grid-cols-3 gap-1">
        {Object.entries(STRATEGIES).map(([k, s]) => (
          <button key={k} onClick={() => { setStrategy(k); load(k); }} className={`rounded-lg px-2 py-1.5 text-xs font-semibold ${strategy === k ? "bg-pharma-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>{s.label}</button>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between">
        <span className="text-sm font-semibold">Proposition basée sur les ventes {data ? `de ${MONTHS[p.month - 1].toLowerCase()} ${data.refYear}` : ""}</span>
        <button className="text-gray-500 hover:text-pharma-700" onClick={() => load()} title="Recalculer"><RefreshCw className={`h-4 w-4 ${pending ? "animate-spin" : ""}`} /></button>
      </div>
      {needTg + needBac === 0 && <p className="mt-2 rounded bg-pharma-50 p-2 text-sm text-pharma-700">Le mois est complet selon votre plan.</p>}
      {data && data.items.length === 0 && needTg + needBac > 0 && <p className="mt-2 text-sm text-gray-500">Pas assez de données de ventes pour proposer des opérations.</p>}
      <ul className="mt-2 space-y-2">
        {data?.items.map((it, i) => (
          <li key={i} className={`rounded-lg border p-2 ${picked.includes(i) ? "border-pharma-300 bg-pharma-50/50" : "border-gray-200"}`}>
            <label className="flex cursor-pointer items-start gap-2">
              <input type="checkbox" className="mt-1 accent-pharma-600" checked={picked.includes(i)} onChange={(e) => setPicked(e.target.checked ? [...picked, i] : picked.filter((x) => x !== i))} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5"><KindBadge kind={it.kind} label={it.element_label ?? undefined} /><span className="truncate text-sm font-semibold">{it.title}</span>{it.discount_pct > 0 && <span className="chip bg-red-50 text-red-600">-{it.discount_pct} %</span>}</div>
                <div className="mt-1 text-xs text-gray-600">{it.products.map((x) => x.name).join(" · ")}</div>
                <div className="mt-1 text-xs text-gray-500">{it.reason}</div>
                <div className="mt-1 text-xs"><b>{eur(it.estRevenue)}</b> CA prév. · <b className="text-pharma-700">{eur(it.estMargin)}</b> marge prév.{!it.plan_element_id && <span className="text-amber-700"> · aucun emplacement libre</span>}</div>
              </div>
            </label>
          </li>
        ))}
      </ul>
      {data && data.items.length > 0 && (
        <button className="btn-primary mt-3 w-full" disabled={pending || picked.length === 0} onClick={apply}><Check className="h-4 w-4" />Créer les {picked.length} opération(s)</button>
      )}
      {done && <p className="mt-2 rounded bg-pharma-50 p-2 text-sm text-pharma-700">{done} <Link className="underline" href={`/plan?m=${p.year}-${String(p.month).padStart(2, "0")}`}>Voir le plan</Link></p>}
      <p className="mt-3 text-[11px] leading-snug text-gray-400">Règles : score marque × univers sur les ventes du même mois et du suivant (saisonnalité), un univers par TG, marques déjà en opération exclues. Bacs : surstocks à plus de 4 mois de couverture et petits prix à forte rotation.</p>
    </aside>
  );
}
