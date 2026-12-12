"use client";

import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { brNum, brPct } from "@/lib/format";

/** Formato do valor; funções não atravessam a fronteira servidor → cliente, então vai o nome. */
export type Fmt = "nota" | "pct" | "int";
export type BarDatum = { name: string; value: number | null; color?: string };

const FMT: Record<Fmt, (n: number) => string> = { nota: brNum, pct: brPct, int: String };
const DOMAIN: Record<Fmt, [number, number | "auto"]> = { nota: [0, 10], pct: [0, 100], int: [0, "auto"] };
const TICKS: Partial<Record<Fmt, number[]>> = { nota: [0, 2, 4, 6, 8, 10], pct: [0, 25, 50, 75, 100] };

/** Barras horizontais de uma série só (um eixo); cores pelos tokens --chart-* do tema. */
export function BarCard({ title, data, fmt }: { title: string; data: BarDatum[]; fmt: Fmt }) {
  const f = FMT[fmt];
  const config = { value: { label: title, color: "var(--chart-1)" } } satisfies ChartConfig;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {data.length ? (
          <>
            <ChartContainer config={config} className="aspect-auto w-full" style={{ height: 40 + data.length * 40 }} aria-hidden>
              <BarChart data={data} layout="vertical" margin={{ left: 0, right: 16 }}>
                <CartesianGrid horizontal={false} />
                <XAxis type="number" domain={DOMAIN[fmt]} ticks={TICKS[fmt]} allowDecimals={fmt !== "int"} tickFormatter={f} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="name" width={150} tickLine={false} axisLine={false} />
                <ChartTooltip
                  cursor={false}
                  content={
                    <ChartTooltipContent
                      hideIndicator
                      formatter={(v) => (
                        <span className="font-mono font-medium tabular-nums">{typeof v === "number" ? f(v) : "—"}</span>
                      )}
                    />
                  }
                />
                <Bar dataKey="value" radius={4} maxBarSize={24} isAnimationActive={false}>
                  {data.map((d, i) => (
                    <Cell key={i} fill={d.color ?? "var(--color-value)"} />
                  ))}
                </Bar>
              </BarChart>
            </ChartContainer>
            <ul className="sr-only">
              {data.map((d, i) => (
                <li key={i}>
                  {d.name}: {d.value === null ? "sem dados" : f(d.value)}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Sem dados ainda.</p>
        )}
      </CardContent>
    </Card>
  );
}
