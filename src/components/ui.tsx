import clsx from "clsx";
import { OP_KINDS, STATUS_LABEL, type OpStatus } from "@/lib/calc";

export function PageTitle({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="inline-block rounded-xl rounded-br-3xl bg-pharma-800 px-4 py-2 text-xl font-bold text-white shadow">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm text-gray-500">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export function Kpi({ label, value, sub, tone = "default", icon }: { label: string; value: string; sub?: React.ReactNode; tone?: "default" | "up" | "down"; icon?: React.ReactNode }) {
  return (
    <div className="card p-4">
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-gray-500">{icon}{label}</div>
      <div className="mt-1 text-2xl font-bold text-gray-900 tabular-nums">{value}</div>
      {sub && <div className={clsx("mt-1 text-xs", tone === "up" ? "text-pharma-600" : tone === "down" ? "text-red-600" : "text-gray-500")}>{sub}</div>}
    </div>
  );
}

export function KindBadge({ kind, label }: { kind: string; label?: string }) {
  const k = OP_KINDS[kind] ?? OP_KINDS.tg;
  return <span className="chip min-w-[52px] justify-center" style={{ background: k.bg, color: k.color }}>{label ?? k.label}</span>;
}

export function StatusBadge({ status }: { status: OpStatus }) {
  const cls = status === "en_cours" ? "bg-pharma-100 text-pharma-700" : status === "a_venir" ? "bg-sky-100 text-sky-700" : "bg-gray-100 text-gray-600";
  return <span className={clsx("chip", cls)}>{STATUS_LABEL[status]}</span>;
}

export function Progress({ value, tone = "green" }: { value: number; tone?: "green" | "purple" | "amber" }) {
  const c = tone === "purple" ? "bg-tg" : tone === "amber" ? "bg-amber-400" : "bg-pharma-500";
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
      <div className={clsx("h-full rounded-full", c)} style={{ width: `${Math.max(0, Math.min(100, value * 100))}%` }} />
    </div>
  );
}

export function Placeholder({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="card p-6">
      <h2 className="card-title">{title} <span className="chip bg-amber-100 text-amber-700">Prochaine étape</span></h2>
      <p className="mt-2 text-sm text-gray-600">Ce module n&apos;est pas dans le MVP. Il s&apos;appuiera sur les données déjà en base :</p>
      <ul className="mt-2 list-inside list-disc text-sm text-gray-600">{items.map((i) => <li key={i}>{i}</li>)}</ul>
    </div>
  );
}
