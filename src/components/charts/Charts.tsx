"use client";
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, BarChart } from "recharts";
import { MONTHS_SHORT, eur } from "@/lib/calc";

const AXIS = { fontSize: 11, fill: "#6b7280" };
const kEur = (v: number) => (Math.abs(v) >= 1000 ? `${Math.round(v / 1000)} k€` : `${Math.round(v)} €`);

export function RevenueChart({ data }: { data: { mois: number; ca: number | null; caPrec: number; marge: number | null; objectif: number }[] }) {
  const d = data.map((x) => ({ ...x, label: MONTHS_SHORT[x.mois] }));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <ComposedChart data={d} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
        <CartesianGrid vertical={false} stroke="#eef0ef" />
        <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={kEur} width={56} />
        <Tooltip formatter={(v) => eur(Number(v))} cursor={{ fill: "#f3fbf6" }} />
        <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
        <Bar isAnimationActive={false} dataKey="caPrec" name="CA HT N-1" fill="#cbd5d1" radius={[4, 4, 0, 0]} maxBarSize={18} />
        <Bar isAnimationActive={false} dataKey="ca" name="CA HT N" fill="#157a46" radius={[4, 4, 0, 0]} maxBarSize={18} />
        <Line isAnimationActive={false} dataKey="objectif" name="Objectif CA" stroke="#7e22ce" strokeWidth={2} strokeDasharray="5 4" dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function HBarChart({ data, valueKey, nameKey, height = 300, color = "#157a46" }: { data: Record<string, unknown>[]; valueKey: string; nameKey: string; height?: number; color?: string }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid horizontal={false} stroke="#eef0ef" />
        <XAxis type="number" tick={AXIS} axisLine={false} tickLine={false} tickFormatter={kEur} />
        <YAxis type="category" dataKey={nameKey} tick={AXIS} axisLine={false} tickLine={false} width={150} />
        <Tooltip formatter={(v) => eur(Number(v))} cursor={{ fill: "#f3fbf6" }} />
        <Bar isAnimationActive={false} dataKey={valueKey} fill={color} radius={[0, 4, 4, 0]} maxBarSize={16} />
      </BarChart>
    </ResponsiveContainer>
  );
}
