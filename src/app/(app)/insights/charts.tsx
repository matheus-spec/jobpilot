"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AnalyticsData } from "@/lib/analytics";

const COLORS = ["#22c55e", "#38bdf8", "#f59e0b", "#a78bfa", "#f472b6", "#facc15", "#34d399", "#fb7185"];

const axisProps = { stroke: "var(--content-muted)", fontSize: 11 } as const;

function ChartFrame({ children }: { children: React.ReactElement }) {
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

export function MatchDistributionChart({ data }: { data: AnalyticsData["matchDistribution"] }) {
  return (
    <ChartFrame>
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
        <XAxis dataKey="range" {...axisProps} />
        <YAxis allowDecimals={false} {...axisProps} />
        <Tooltip contentStyle={{ background: "var(--surface-2)", border: "1px solid var(--border-subtle)", fontSize: 12 }} />
        <Bar dataKey="count" name="Vagas" fill="#22c55e" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartFrame>
  );
}

export function StatusPieChart({ data }: { data: AnalyticsData["statusDistribution"] }) {
  return (
    <ChartFrame>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={45} outerRadius={80} paddingAngle={2}>
          {data.map((entry, index) => (
            <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
          ))}
        </Pie>
        <Legend wrapperStyle={{ fontSize: 11 }} />
        <Tooltip contentStyle={{ background: "var(--surface-2)", border: "1px solid var(--border-subtle)", fontSize: 12 }} />
      </PieChart>
    </ChartFrame>
  );
}

export function ApplicationsPerMonthChart({ data }: { data: AnalyticsData["applicationsPerMonth"] }) {
  return (
    <ChartFrame>
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
        <XAxis dataKey="month" {...axisProps} />
        <YAxis allowDecimals={false} {...axisProps} />
        <Tooltip contentStyle={{ background: "var(--surface-2)", border: "1px solid var(--border-subtle)", fontSize: 12 }} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        <Bar dataKey="applications" name="Candidaturas" fill="#38bdf8" radius={[4, 4, 0, 0]} />
        <Bar dataKey="responses" name="Respostas" fill="#22c55e" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartFrame>
  );
}

export function InterviewEvolutionChart({ data }: { data: AnalyticsData["interviewEvolution"] }) {
  return (
    <ChartFrame>
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
        <XAxis dataKey="date" {...axisProps} />
        <YAxis domain={[0, 100]} {...axisProps} />
        <Tooltip contentStyle={{ background: "var(--surface-2)", border: "1px solid var(--border-subtle)", fontSize: 12 }} />
        <Line type="monotone" dataKey="score" name="Nota geral" stroke="#22c55e" strokeWidth={2} dot={{ r: 3 }} />
      </LineChart>
    </ChartFrame>
  );
}

export function JobRecencyChart({ data }: { data: AnalyticsData["jobRecency"] }) {
  return (
    <ChartFrame>
      <BarChart data={data} layout="vertical">
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" horizontal={false} />
        <XAxis type="number" allowDecimals={false} {...axisProps} />
        <YAxis type="category" dataKey="bucket" width={80} {...axisProps} />
        <Tooltip contentStyle={{ background: "var(--surface-2)", border: "1px solid var(--border-subtle)", fontSize: 12 }} />
        <Bar dataKey="count" name="Vagas" fill="#a78bfa" radius={[0, 4, 4, 0]} />
      </BarChart>
    </ChartFrame>
  );
}
