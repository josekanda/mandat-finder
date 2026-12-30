"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { useRouter } from "next/navigation";

export type PeriodeBar = { param: string; label: string; color: string; count: number };
export type StatutBar = { statut: string; label: string; count: number };

type Props = {
  periodeData: PeriodeBar[];
  statutData: StatutBar[];
};

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ value: number }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-[#272727] bg-[#1C1C1C] px-3 py-2 text-xs shadow-sm">
      <p className="font-medium text-[#F0F0F0]">{label}</p>
      <p className="text-[#999]">{payload[0].value} propriété{payload[0].value > 1 ? "s" : ""}</p>
    </div>
  );
}

// Les deux graphiques et les KPI du tableau de bord partagent désormais les mêmes
// comptages agrégés côté serveur (voir dashboard/page.tsx) : plus de bucketing
// client-side sur un échantillon arbitraire de 500 lignes (P0-2 de l'audit).
export default function DashboardCharts({ periodeData, statutData }: Props) {
  const router = useRouter();

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <div className="rounded-2xl border border-[#272727] bg-[#141414] p-5 shadow-sm">
        <h2 className="text-base font-semibold text-[#F0F0F0]">Année de construction</h2>
        <p className="mt-1 text-sm text-[#777]">
          Propriétés par période · <span className="text-[#555]">cliquer pour filtrer</span>
        </p>
        <div className="mt-4 h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={periodeData}
              barCategoryGap="30%"
              style={{ cursor: "pointer" }}
            >
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#777" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12, fill: "#777" }} axisLine={false} tickLine={false} width={30} />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: "#1C1C1C" }} />
              <Bar
                dataKey="count"
                radius={[4, 4, 0, 0]}
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                onClick={(data: any) => {
                  if (!data.param) return;
                  router.push(`/prospects?periode=${encodeURIComponent(data.param)}`);
                }}
              >
                {periodeData.map((entry) => (
                  <Cell key={entry.label} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-[#272727] bg-[#141414] p-5 shadow-sm">
        <h2 className="text-base font-semibold text-[#F0F0F0]">État du pipeline</h2>
        <p className="mt-1 text-sm text-[#777]">
          Propriétés par étape · <span className="text-[#555]">cliquer pour filtrer</span>
        </p>
        <div className="mt-4 h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={statutData}
              barCategoryGap="30%"
              style={{ cursor: "pointer" }}
            >
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#777" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12, fill: "#777" }} axisLine={false} tickLine={false} width={30} />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: "#1C1C1C" }} />
              <Bar
                dataKey="count"
                radius={[4, 4, 0, 0]}
                fill="#C9A84C"
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                onClick={(data: any) =>
                  router.push(`/prospects?statut=${encodeURIComponent(data.statut)}`)
                }
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
