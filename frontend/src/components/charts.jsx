/**
 * Chart building blocks (Recharts) following the data-viz rules:
 * thin marks, rounded data-ends, recessive grid/axes, hover tooltips,
 * categorical hues in fixed order, a single hue for magnitude.
 */
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'

export const SERIES = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)',
  'var(--series-5)', 'var(--series-6)', 'var(--series-7)']

const axisProps = { tick: { fill: 'var(--chart-axis)', fontSize: 12 }, axisLine: false, tickLine: false }

function ChartTooltip({ active, payload, label, unit = '' }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-md text-xs">
      {label !== undefined && <p className="font-medium text-slate-800 mb-1">{label}</p>}
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-slate-600">
          <span className="inline-block h-2 w-2 rounded-sm" style={{ background: p.color || p.payload?.fill }} />
          {p.name}: <span className="font-semibold text-slate-900 tabular-nums">{p.value}{unit}</span>
        </p>
      ))}
    </div>
  )
}

/** Single-series vertical bars (magnitude → one hue). */
export function SimpleBarChart({ data, xKey, yKey, name, height = 260, unit = '', color = 'var(--series-1)' }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barCategoryGap="25%">
        <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
        <XAxis dataKey={xKey} {...axisProps} interval={0} tickFormatter={(v) => (String(v).length > 14 ? `${String(v).slice(0, 13)}…` : v)} />
        <YAxis {...axisProps} allowDecimals={false} />
        <Tooltip content={<ChartTooltip unit={unit} />} cursor={{ fill: 'rgba(148,163,184,0.12)' }} />
        <Bar dataKey={yKey} name={name} fill={color} radius={[4, 4, 0, 0]} maxBarSize={44} />
      </BarChart>
    </ResponsiveContainer>
  )
}

/** Horizontal bars for ranked categorical lists (skills etc.). */
export function HorizontalBarChart({ data, labelKey, valueKey, name, height, color = 'var(--series-1)' }) {
  const h = height || Math.max(160, data.length * 30 + 20)
  return (
    <ResponsiveContainer width="100%" height={h}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }} barCategoryGap="22%">
        <CartesianGrid horizontal={false} stroke="var(--chart-grid)" />
        <XAxis type="number" {...axisProps} allowDecimals={false} />
        <YAxis type="category" dataKey={labelKey} {...axisProps} width={110} />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(148,163,184,0.12)' }} />
        <Bar dataKey={valueKey} name={name} fill={color} radius={[0, 4, 4, 0]} maxBarSize={18} />
      </BarChart>
    </ResponsiveContainer>
  )
}

/** Stacked bars: categorical identity, fixed hue order, legend + 2px surface gaps. */
export function StackedBarChart({ data, xKey, series, height = 300 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barCategoryGap="25%">
        <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
        <XAxis dataKey={xKey} {...axisProps} interval={0} tickFormatter={(v) => (String(v).length > 14 ? `${String(v).slice(0, 13)}…` : v)} />
        <YAxis {...axisProps} allowDecimals={false} />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(148,163,184,0.12)' }} />
        {series.length > 1 && <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12, color: '#52514e' }} />}
        {series.map((s, i) => (
          <Bar key={s} dataKey={s} name={s} stackId="a" fill={SERIES[i % SERIES.length]} stroke="#fff" strokeWidth={2}
            maxBarSize={44} radius={i === series.length - 1 ? [4, 4, 0, 0] : 0} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}

/** Change over time – single series area with 2px line. */
export function TimelineChart({ data, xKey, yKey, name, height = 240 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
        <defs>
          <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--series-1)" stopOpacity={0.18} />
            <stop offset="100%" stopColor="var(--series-1)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
        <XAxis dataKey={xKey} {...axisProps} minTickGap={24} tickFormatter={(d) => d.slice(5)} />
        <YAxis {...axisProps} allowDecimals={false} />
        <Tooltip content={<ChartTooltip />} cursor={{ stroke: '#94a3b8', strokeDasharray: '3 3' }} />
        <Area type="monotone" dataKey={yKey} name={name} stroke="var(--series-1)" strokeWidth={2} fill="url(#areaFill)"
          activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

/** Funnel as ordered horizontal bars of one hue with direct value labels. */
export function FunnelBars({ data }) {
  const max = Math.max(1, ...data.map((d) => d.count))
  return (
    <div className="space-y-2.5">
      {data.map((d) => (
        <div key={d.stage} className="group" title={`${d.stage}: ${d.count}`}>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-600">{d.stage}</span>
            <span className="font-semibold text-slate-900 tabular-nums">{d.count}</span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-100">
            <div className="h-2.5 rounded-full transition-all group-hover:opacity-80"
              style={{ width: `${(d.count / max) * 100}%`, background: 'var(--series-1)' }} />
          </div>
        </div>
      ))}
    </div>
  )
}

export { Cell }
