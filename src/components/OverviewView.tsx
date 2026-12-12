import { useMemo, useState } from 'react';
import { ArrowRight, BarChart3, TrendingUp, Trophy } from 'lucide-react';
import type {
  BrevetRecord,
  ClubStanding,
  DimensionBreakdownItem,
  OverviewStats,
  PeriodMode,
  RiderStanding,
} from '../types/palmares';
import { computeMultiPeriodMonthlySeries } from '../utils/analytics';
import { formatInt, formatKm, formatPct } from '../utils/format';

interface OverviewViewProps {
  stats: OverviewStats;
  topRiders: RiderStanding[];
  topClubs: ClubStanding[];
  periodMode: PeriodMode;
  allRecords: BrevetRecord[];
  availableSeasons: number[];
  availableYears: number[];
  onSelectBrevetType: (type: string) => void;
  onSelectProvince: (province: string) => void;
  onSelectChallenge: (challenge: string) => void;
  onNavigate: (tab: 'riders' | 'clubs' | 'crosstab') => void;
  onInspectRider: (rider: RiderStanding) => void;
}

const COMPARE_COLORS = [
  {
    bg: 'bg-blue-600',
    hoverBg: 'bg-blue-700',
    stroke: '#2563eb',
    text: 'text-blue-700',
    labelBg: 'bg-blue-50 border-blue-200 text-blue-900',
  },
  {
    bg: 'bg-emerald-600',
    hoverBg: 'bg-emerald-700',
    stroke: '#059669',
    text: 'text-emerald-700',
    labelBg: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  },
  {
    bg: 'bg-amber-600',
    hoverBg: 'bg-amber-700',
    stroke: '#d97706',
    text: 'text-amber-700',
    labelBg: 'bg-amber-50 border-amber-200 text-amber-900',
  },
  {
    bg: 'bg-violet-600',
    hoverBg: 'bg-violet-700',
    stroke: '#7c3aed',
    text: 'text-violet-700',
    labelBg: 'bg-violet-50 border-violet-200 text-violet-900',
  },
  {
    bg: 'bg-rose-600',
    hoverBg: 'bg-rose-700',
    stroke: '#e11d48',
    text: 'text-rose-700',
    labelBg: 'bg-rose-50 border-rose-200 text-rose-900',
  },
];

function BreakdownCard({
  title,
  subtitle,
  items,
  barClass,
  lineColor,
  onSelect,
  onNavigateCrosstab,
}: {
  title: string;
  subtitle: string;
  items: DimensionBreakdownItem[];
  barClass: string;
  lineColor: string;
  onSelect: (label: string) => void;
  onNavigateCrosstab: () => void;
}) {
  const [viewMode, setViewMode] = useState<'bar' | 'line'>('bar');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxKm = useMemo(() => Math.max(1, ...items.map((it) => it.km)), [items]);

  // SVG layout for line mode
  const svgW = 360;
  const svgH = 160;
  const padL = 42;
  const padR = 14;
  const padT = 16;
  const padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const linePoints = useMemo(() => {
    if (items.length === 0) return [];
    return items.map((it, i) => {
      const x =
        items.length === 1 ? padL + plotW / 2 : padL + (i / (items.length - 1)) * plotW;
      const y = padT + plotH - (it.km / maxKm) * plotH;
      return { x, y, item: it, idx: i };
    });
  }, [items, maxKm, plotW, plotH]);

  const hoveredItem = hoveredIdx !== null ? items[hoveredIdx] ?? null : null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('bar')}
              title="Afficher en barres"
              aria-label="Afficher en barres"
              className={`rounded p-1 transition-colors ${
                viewMode === 'bar'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('line')}
              title="Afficher en lignes"
              aria-label="Afficher en lignes"
              className={`rounded p-1 transition-colors ${
                viewMode === 'line'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={onNavigateCrosstab}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
          >
            Croiser
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {viewMode === 'bar' ? (
        <div className="mt-4 space-y-3.5">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => onSelect(item.label)}
              className="group block w-full text-left"
            >
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span
                  className="truncate font-medium text-slate-800 group-hover:text-blue-700"
                  title={item.label}
                >
                  {item.label}
                </span>
                <span className="shrink-0 font-mono text-xs font-medium text-slate-800 tabular-nums whitespace-nowrap">
                  {formatInt(item.uniqueRandos)} {item.uniqueRandos > 1 ? 'randos' : 'rando'}
                </span>
              </div>
              <div className="mt-0.5 flex items-baseline justify-between gap-3 font-mono text-xs text-slate-500 tabular-nums">
                <span>
                  {formatInt(item.count)} {item.count > 1 ? 'participations' : 'participation'}
                </span>
                <span className="shrink-0 whitespace-nowrap">{formatKm(item.km)} km</span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  style={{ width: `${Math.max(2, item.shareKmPct)}%` }}
                  className={`h-full rounded-full transition-all duration-150 ${barClass}`}
                />
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {hoveredItem && (
            <div className="rounded-md bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 tabular-nums">
              <span className="font-semibold text-slate-900">{hoveredItem.label}</span> :{' '}
              {formatKm(hoveredItem.km)} km · {formatInt(hoveredItem.count)} part. ·{' '}
              {formatInt(hoveredItem.uniqueRandos)} randos
            </div>
          )}

          {linePoints.length > 0 && (
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-44 overflow-visible">
              {[0, 0.5, 1].map((t) => {
                const y = padT + plotH - t * plotH;
                const tickVal = Math.round(maxKm * t);
                return (
                  <g key={t}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray={t === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={padL - 6}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-400 font-mono text-[9px]"
                    >
                      {formatInt(tickVal)}
                    </text>
                  </g>
                );
              })}

              {linePoints.length > 1 && (
                <polyline
                  fill="none"
                  stroke={lineColor}
                  strokeWidth={2.25}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={linePoints.map((p) => `${p.x},${p.y}`).join(' ')}
                />
              )}

              {linePoints.map((pt) => {
                const isHover = hoveredIdx === pt.idx;
                const shortLabel =
                  pt.item.label.length > 8 ? pt.item.label.slice(0, 7) + '…' : pt.item.label;
                return (
                  <g
                    key={pt.item.label}
                    onMouseEnter={() => setHoveredIdx(pt.idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onClick={() => onSelect(pt.item.label)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHover ? 5.5 : 3.5}
                      fill={lineColor}
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    />
                    <text
                      x={pt.x}
                      y={svgH - 8}
                      textAnchor="middle"
                      className="fill-slate-500 text-[9px]"
                    >
                      {shortLabel}
                    </text>
                    <title>
                      {`${pt.item.label} : ${formatKm(pt.item.km)} km (${formatInt(pt.item.count)} part.)`}
                    </title>
                  </g>
                );
              })}
            </svg>
          )}

          <div className="divide-y divide-slate-100 border-t border-slate-100 pt-1">
            {items.map((item, idx) => (
              <button
                key={item.label}
                type="button"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => onSelect(item.label)}
                className="flex w-full items-center justify-between gap-2 py-1.5 text-left text-xs hover:text-blue-700"
              >
                <span className="truncate font-medium text-slate-800">{item.label}</span>
                <span className="shrink-0 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                  {formatInt(item.count)} part. · {formatKm(item.km)} km
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function OverviewView({
  stats,
  topRiders,
  topClubs,
  periodMode,
  allRecords,
  availableSeasons,
  availableYears,
  onSelectBrevetType,
  onSelectProvince,
  onSelectChallenge,
  onNavigate,
  onInspectRider,
}: OverviewViewProps) {
  const [chartMetric, setChartMetric] = useState<'km' | 'count' | 'elevation'>('km');
  const [chartType, setChartType] = useState<'bar' | 'line'>('bar');
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);
  const [compareBy, setCompareBy] = useState<'season' | 'year'>('season');
  const [comparePeriods, setComparePeriods] = useState<number[]>([]);

  const effectiveCompareMode: 'season' | 'year' =
    periodMode === 'year'
      ? 'year'
      : periodMode === 'season'
        ? 'season'
        : compareBy === 'year' && availableYears.length > 0
          ? 'year'
          : 'season';

  // Always order comparison options from oldest (left) to most recent (right)
  const comparisonOptions = useMemo(() => {
    const raw = effectiveCompareMode === 'year' ? availableYears : availableSeasons;
    return [...raw].sort((a, b) => a - b);
  }, [effectiveCompareMode, availableYears, availableSeasons]);

  // Selected comparison periods (up to 5), ordered oldest (left) -> newest (right)
  const activeComparePeriods = useMemo(
    () =>
      comparePeriods
        .filter((p) => comparisonOptions.includes(p))
        .slice(0, 5)
        .sort((a, b) => a - b),
    [comparePeriods, comparisonOptions],
  );

  const multiData = useMemo(() => {
    if (activeComparePeriods.length < 2 || allRecords.length === 0) return null;
    return computeMultiPeriodMonthlySeries(allRecords, activeComparePeriods, effectiveCompareMode);
  }, [allRecords, activeComparePeriods, effectiveCompareMode]);

  const maxChartValue = useMemo(() => {
    if (multiData) {
      let m = 1;
      for (const p of Object.keys(multiData.series)) {
        const pts = multiData.series[Number(p)] ?? [];
        for (const pt of pts) {
          const val = chartMetric === 'km' ? pt.km : chartMetric === 'count' ? pt.count : pt.elevation;
          if (val > m) m = val;
        }
      }
      return m;
    }
    return Math.max(
      1,
      ...stats.monthlySeries.map((m) =>
        chartMetric === 'km' ? m.km : chartMetric === 'count' ? m.count : m.elevation,
      ),
    );
  }, [multiData, stats.monthlySeries, chartMetric]);

  const activePoint =
    hoveredMonth !== null && !multiData
      ? stats.monthlySeries.find((m) => m.monthIndex === hoveredMonth) ?? null
      : null;

  const totalGender = stats.genderCounts.H + stats.genderCounts.F + stats.genderCounts.Autre;

  const formatPeriodShort = (p: number) =>
    effectiveCompareMode === 'year' ? String(p) : `${p - 1}–${p}`;

  // SVG geometry for Monthly Line Chart
  const svgW = 760;
  const svgH = 220;
  const padL = 56;
  const padR = 18;
  const padT = 18;
  const padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const monthX = (idx: number, count: number) =>
    count <= 1 ? padL + plotW / 2 : padL + (idx / (count - 1)) * plotW;

  const valueY = (val: number) => padT + plotH - (val / maxChartValue) * plotH;

  return (
    <div className="space-y-8">
      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Distance cumulée (Col I)</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatKm(stats.totalKm)} <span className="text-sm font-normal text-slate-500">km</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Moy. {formatInt(stats.avgKmPerParticipation)} km / participation
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Dénivelé D+ total (Col J)</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatInt(stats.totalElevation)}{' '}
            <span className="text-sm font-normal text-slate-500">m D+</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Moy. {formatInt(stats.avgElevationPerParticipation)} m / rando (hors D+ = 0)
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Cyclistes distincts (Col R/S)</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatInt(stats.uniqueRiders)}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums">
            <span className="text-emerald-700 font-medium">{formatInt(stats.affiliatedRiders)} affiliés</span>
            <span aria-hidden="true">·</span>
            <span>{formatInt(stats.nonAffiliatedRiders)} non affiliés</span>
            {stats.unknownRiders > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-slate-400">{formatInt(stats.unknownRiders)} n.p.</span>
              </>
            )}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Randos, Clubs & Challenges</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatInt(stats.totalUniqueRandos)}{' '}
            <span className="text-sm font-normal text-slate-500">randos</span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums">
            <span>{formatInt(stats.totalParticipations)} participations</span>
            <span aria-hidden="true">·</span>
            <span>{formatInt(stats.uniqueClubs)} clubs</span>
            <span aria-hidden="true">·</span>
            <span>{stats.distinctChallenges} challenges</span>
          </div>
        </div>
      </section>

      {/* Monthly Season Curve with up to 5-period comparison & Bar/Line switcher */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Activité mensuelle ({effectiveCompareMode === 'year' ? 'Janvier – Décembre' : 'Saison FFBC · Nov – Oct'})
              {multiData && ' — Comparaison'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {multiData
                ? hoveredMonth !== null
                  ? `${multiData.months.find((m) => m.monthIndex === hoveredMonth)?.label ?? ''} : ` +
                    activeComparePeriods
                      .map((p) => {
                        const pt = multiData.series[p]?.find((m) => m.monthIndex === hoveredMonth);
                        const val = pt
                          ? chartMetric === 'km'
                            ? pt.km
                            : chartMetric === 'count'
                              ? pt.count
                              : pt.elevation
                          : 0;
                        const unit = chartMetric === 'km' ? ' km' : chartMetric === 'elevation' ? ' m D+' : ' part.';
                        return `${formatPeriodShort(p)} : ${chartMetric === 'km' ? formatKm(val) : formatInt(val)}${unit}`;
                      })
                      .join(' · ')
                  : `Comparaison simultanée de ${activeComparePeriods.length} ${effectiveCompareMode === 'year' ? 'années' : 'saisons'} (survolez un mois pour le détail)`
                : activePoint
                  ? `${activePoint.label} : ${formatKm(activePoint.km)} km · ${formatInt(activePoint.elevation)} m D+ · ${formatInt(activePoint.uniqueRandos)} randos · ${formatInt(activePoint.count)} participations · ${formatInt(activePoint.uniqueRiders)} cyclistes`
                  : 'Survolez un mois pour consulter le détail de la période'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Bar / Line Toggle */}
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setChartType('bar')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  chartType === 'bar'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Barres
              </button>
              <button
                type="button"
                onClick={() => setChartType('line')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  chartType === 'line'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <TrendingUp className="h-3.5 w-3.5" />
                Lignes
              </button>
            </div>

            {/* Metric Toggle */}
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'km', label: 'Kilomètres' },
                  { id: 'elevation', label: 'Dénivelé D+' },
                  { id: 'count', label: 'Participations' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setChartMetric(opt.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    chartMetric === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Chart Area: Bar vs Line */}
        {chartType === 'line' ? (
          <div className="mt-6">
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-56 overflow-visible">
              {/* Horizontal Gridlines & Y-Axis Ticks */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padT + plotH - t * plotH;
                const tickVal = Math.round(maxChartValue * t);
                return (
                  <g key={t}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray={t === 0 ? undefined : '4 4'}
                    />
                    <text
                      x={padL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-slate-400 font-mono text-[10px]"
                    >
                      {formatInt(tickVal)}
                    </text>
                  </g>
                );
              })}

              {multiData ? (
                <>
                  {/* Vertical hover guide */}
                  {hoveredMonth !== null &&
                    (() => {
                      const mIdx = multiData.months.findIndex((m) => m.monthIndex === hoveredMonth);
                      if (mIdx < 0) return null;
                      const x = monthX(mIdx, multiData.months.length);
                      return (
                        <line
                          x1={x}
                          y1={padT}
                          x2={x}
                          y2={padT + plotH}
                          stroke="#cbd5e1"
                          strokeDasharray="3 3"
                        />
                      );
                    })()}

                  {/* Lines for each period (oldest -> newest) */}
                  {activeComparePeriods.map((p, pIdx) => {
                    const color = COMPARE_COLORS[pIdx % COMPARE_COLORS.length];
                    const pts = multiData.months.map((m, idx) => {
                      const pt = multiData.series[p]?.find((s) => s.monthIndex === m.monthIndex);
                      const val = pt
                        ? chartMetric === 'km'
                          ? pt.km
                          : chartMetric === 'count'
                            ? pt.count
                            : pt.elevation
                        : 0;
                      return {
                        x: monthX(idx, multiData.months.length),
                        y: valueY(val),
                        val,
                        monthIndex: m.monthIndex,
                        label: m.label,
                      };
                    });

                    return (
                      <g key={p}>
                        <polyline
                          fill="none"
                          stroke={color.stroke}
                          strokeWidth={2.5}
                          strokeLinejoin="round"
                          strokeLinecap="round"
                          points={pts.map((pt) => `${pt.x},${pt.y}`).join(' ')}
                        />
                        {pts.map((pt) => (
                          <circle
                            key={pt.monthIndex}
                            cx={pt.x}
                            cy={pt.y}
                            r={hoveredMonth === pt.monthIndex ? 5.5 : 3.5}
                            fill={color.stroke}
                            stroke="#ffffff"
                            strokeWidth={1.5}
                          />
                        ))}
                      </g>
                    );
                  })}

                  {/* X-axis Labels & Hover Bands */}
                  {multiData.months.map((m, idx) => {
                    const x = monthX(idx, multiData.months.length);
                    const bandW = plotW / multiData.months.length;
                    return (
                      <g key={m.monthIndex}>
                        <text
                          x={x}
                          y={svgH - 8}
                          textAnchor="middle"
                          className={`text-[11px] font-medium ${
                            hoveredMonth === m.monthIndex ? 'fill-slate-900 font-semibold' : 'fill-slate-500'
                          }`}
                        >
                          {m.label}
                        </text>
                        <rect
                          x={x - bandW / 2}
                          y={padT}
                          width={bandW}
                          height={plotH + padB}
                          fill="transparent"
                          onMouseEnter={() => setHoveredMonth(m.monthIndex)}
                          onMouseLeave={() => setHoveredMonth(null)}
                        />
                      </g>
                    );
                  })}
                </>
              ) : (
                <>
                  {hoveredMonth !== null &&
                    (() => {
                      const mIdx = stats.monthlySeries.findIndex((m) => m.monthIndex === hoveredMonth);
                      if (mIdx < 0) return null;
                      const x = monthX(mIdx, stats.monthlySeries.length);
                      return (
                        <line
                          x1={x}
                          y1={padT}
                          x2={x}
                          y2={padT + plotH}
                          stroke="#cbd5e1"
                          strokeDasharray="3 3"
                        />
                      );
                    })()}

                  {(() => {
                    const pts = stats.monthlySeries.map((point, idx) => {
                      const val =
                        chartMetric === 'km'
                          ? point.km
                          : chartMetric === 'count'
                            ? point.count
                            : point.elevation;
                      return {
                        x: monthX(idx, stats.monthlySeries.length),
                        y: valueY(val),
                        val,
                        point,
                      };
                    });
                    const baselineY = padT + plotH;
                    const areaPoints =
                      pts.length > 0
                        ? `${pts[0].x},${baselineY} ${pts.map((p) => `${p.x},${p.y}`).join(' ')} ${pts[pts.length - 1].x},${baselineY}`
                        : '';

                    return (
                      <>
                        {areaPoints && (
                          <polygon fill="rgba(29, 78, 216, 0.08)" points={areaPoints} />
                        )}
                        <polyline
                          fill="none"
                          stroke="#1d4ed8"
                          strokeWidth={2.5}
                          strokeLinejoin="round"
                          strokeLinecap="round"
                          points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
                        />
                        {pts.map(({ x, y, val, point }) => {
                          const isHovered = hoveredMonth === point.monthIndex;
                          const bandW = plotW / pts.length;
                          return (
                            <g key={point.monthIndex}>
                              <circle
                                cx={x}
                                cy={y}
                                r={isHovered ? 5.5 : 3.5}
                                fill="#1d4ed8"
                                stroke="#ffffff"
                                strokeWidth={1.5}
                              />
                              {(val > 0 && (isHovered || pts.length <= 12)) && (
                                <text
                                  x={x}
                                  y={Math.max(12, y - 9)}
                                  textAnchor="middle"
                                  className={`font-mono text-[10px] ${
                                    isHovered ? 'fill-blue-800 font-semibold' : 'fill-slate-500'
                                  }`}
                                >
                                  {chartMetric === 'km' ? formatKm(val) : formatInt(val)}
                                </text>
                              )}
                              <text
                                x={x}
                                y={svgH - 8}
                                textAnchor="middle"
                                className={`text-[11px] font-medium ${
                                  isHovered ? 'fill-slate-900 font-semibold' : 'fill-slate-500'
                                }`}
                              >
                                {point.label}
                              </text>
                              <rect
                                x={x - bandW / 2}
                                y={padT}
                                width={bandW}
                                height={plotH + padB}
                                fill="transparent"
                                onMouseEnter={() => setHoveredMonth(point.monthIndex)}
                                onMouseLeave={() => setHoveredMonth(null)}
                              />
                            </g>
                          );
                        })}
                      </>
                    );
                  })()}
                </>
              )}
            </svg>
          </div>
        ) : multiData ? (
          <div className="mt-6 grid grid-cols-12 items-end gap-1 sm:gap-2 h-52">
            {multiData.months.map((month) => {
              const isMonthHovered = hoveredMonth === month.monthIndex;
              return (
                <div
                  key={month.monthIndex}
                  onMouseEnter={() => setHoveredMonth(month.monthIndex)}
                  onMouseLeave={() => setHoveredMonth(null)}
                  className={`flex h-full flex-col items-center justify-end gap-1 rounded px-0.5 transition-colors ${
                    isMonthHovered ? 'bg-slate-50' : ''
                  }`}
                >
                  <div className="flex w-full flex-1 items-end justify-center gap-0.5">
                    {activeComparePeriods.map((p, pIdx) => {
                      const pt = multiData.series[p]?.find((m) => m.monthIndex === month.monthIndex);
                      const val = pt
                        ? chartMetric === 'km'
                          ? pt.km
                          : chartMetric === 'count'
                            ? pt.count
                            : pt.elevation
                        : 0;
                      const pct = val > 0 ? Math.max(4, Math.round((val / maxChartValue) * 100)) : 0;
                      const color = COMPARE_COLORS[pIdx % COMPARE_COLORS.length];
                      const periodLabelStr = formatPeriodShort(p);

                      return (
                        <div
                          key={p}
                          title={`${periodLabelStr} (${month.label}) : ${chartMetric === 'km' ? formatKm(val) + ' km' : formatInt(val)}`}
                          className="flex h-full flex-1 flex-col items-center justify-end"
                        >
                          <div className="flex w-full flex-1 items-end">
                            <div
                              style={{ height: `${pct}%` }}
                              className={`w-full rounded-t transition-all duration-150 ${
                                val === 0 ? 'bg-slate-100 h-1' : isMonthHovered ? color.hoverBg : color.bg
                              }`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="text-[11px] font-medium text-slate-600">{month.label}</div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-12 items-end gap-2 sm:gap-3 h-48">
            {stats.monthlySeries.map((point) => {
              const val =
                chartMetric === 'km'
                  ? point.km
                  : chartMetric === 'count'
                    ? point.count
                    : point.elevation;
              const pct = val > 0 ? Math.max(4, Math.round((val / maxChartValue) * 100)) : 0;
              const isHovered = hoveredMonth === point.monthIndex;

              return (
                <div
                  key={point.monthIndex}
                  onMouseEnter={() => setHoveredMonth(point.monthIndex)}
                  onMouseLeave={() => setHoveredMonth(null)}
                  className="flex h-full flex-col items-center justify-end gap-1.5"
                >
                  <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                    {val > 0 ? (chartMetric === 'km' ? formatKm(val) : formatInt(val)) : ''}
                  </div>
                  <div className="flex w-full flex-1 items-end">
                    <div
                      style={{ height: `${pct}%` }}
                      className={`w-full rounded-t transition-colors duration-150 ${
                        val === 0
                          ? 'bg-slate-100 h-1'
                          : isHovered
                            ? 'bg-blue-800'
                            : 'bg-blue-700/85'
                      }`}
                    />
                  </div>
                  <div className="text-xs font-medium text-slate-600">{point.label}</div>
                </div>
              );
            })}
          </div>
        )}

        {/* Multi-period Comparison Checkboxes (oldest left -> newest right, up to 5) */}
        <div className="mt-6 border-t border-slate-200 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-semibold text-slate-800">
                Comparer jusqu’à 5 {effectiveCompareMode === 'year' ? 'années civiles' : 'saisons sportives'} :
              </span>

              {(periodMode === 'all' || periodMode === 'custom') && availableYears.length > 0 && availableSeasons.length > 0 && (
                <div className="inline-flex rounded-md bg-slate-100 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setCompareBy('season');
                      setComparePeriods([]);
                    }}
                    className={`rounded px-2 py-0.5 font-medium transition-colors ${
                      effectiveCompareMode === 'season'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Saisons FFBC
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCompareBy('year');
                      setComparePeriods([]);
                    }}
                    className={`rounded px-2 py-0.5 font-medium transition-colors ${
                      effectiveCompareMode === 'year'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Années
                  </button>
                </div>
              )}
            </div>

            {activeComparePeriods.length > 0 && (
              <button
                type="button"
                onClick={() => setComparePeriods([])}
                className="text-xs font-medium text-blue-700 hover:underline"
              >
                Désactiver la comparaison
              </button>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            {comparisonOptions.length === 0 ? (
              <span className="text-xs text-slate-500">Aucune période détectée dans les fichiers chargés.</span>
            ) : (
              comparisonOptions.map((p) => {
                const checked = activeComparePeriods.includes(p);
                const sortedIdx = activeComparePeriods.indexOf(p);
                const colorInfo = sortedIdx >= 0 ? COMPARE_COLORS[sortedIdx % COMPARE_COLORS.length] : null;
                const label = effectiveCompareMode === 'year' ? `Année ${p}` : `Saison ${p - 1}–${p}`;
                const disabled = !checked && activeComparePeriods.length >= 5;

                return (
                  <label
                    key={p}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      checked && colorInfo
                        ? `${colorInfo.labelBg} font-semibold cursor-pointer`
                        : disabled
                          ? 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
                          : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100 cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={(e) => {
                        if (e.target.checked) {
                          if (activeComparePeriods.length >= 5) return;
                          setComparePeriods([...activeComparePeriods, p]);
                        } else {
                          setComparePeriods(activeComparePeriods.filter((y) => y !== p));
                        }
                      }}
                      className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                    />
                    <span>{label}</span>
                    {checked && colorInfo && (
                      <span className={`inline-block h-2.5 w-2.5 rounded-full ${colorInfo.bg}`} />
                    )}
                  </label>
                );
              })
            )}
          </div>
          {activeComparePeriods.length === 1 && (
            <p className="mt-2 text-xs text-amber-700 font-medium">
              Cochez une deuxième période pour lancer la comparaison graphique (max. 5).
            </p>
          )}
          {comparisonOptions.length === 1 && (
            <p className="mt-2 text-xs text-slate-500">
              Une seule période est actuellement chargée. Utilisez « Ajouter fichier » pour comparer plusieurs années.
            </p>
          )}
        </div>
      </section>

      {/* 3-Column Breakdown: Col H (Type de rando), Col F (Provinces), Col K (Challenges) */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <BreakdownCard
          title="Par type de rando (Col H)"
          subtitle={`${stats.distinctBrevetTypes} types · clics pour filtrer`}
          items={stats.byBrevetType}
          barClass="bg-blue-700 group-hover:bg-blue-800"
          lineColor="#1d4ed8"
          onSelect={onSelectBrevetType}
          onNavigateCrosstab={() => onNavigate('crosstab')}
        />

        <BreakdownCard
          title="Par province (Col F)"
          subtitle={`${stats.distinctProvinces} provinces · clics pour filtrer`}
          items={stats.byProvince}
          barClass="bg-slate-700 group-hover:bg-blue-700"
          lineColor="#334155"
          onSelect={onSelectProvince}
          onNavigateCrosstab={() => onNavigate('crosstab')}
        />

        <BreakdownCard
          title="Par challenge (Col K)"
          subtitle={`${stats.distinctChallenges} challenges · clics pour filtrer`}
          items={stats.byChallenge}
          barClass="bg-emerald-700 group-hover:bg-emerald-800"
          lineColor="#047857"
          onSelect={onSelectChallenge}
          onNavigateCrosstab={() => onNavigate('crosstab')}
        />
      </section>

      {/* Top 5 Cyclists & Top 5 Clubs + Demographic Summary */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Top 5 Riders */}
        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="text-base font-semibold text-slate-900">Top 5 Cyclistes</h2>
            <button
              type="button"
              onClick={() => onNavigate('riders')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              Palmarès complet
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-3 divide-y divide-slate-100">
            {topRiders.slice(0, 5).map((r, i) => (
              <button
                key={r.riderKey}
                type="button"
                onClick={() => onInspectRider(r)}
                className="flex w-full items-center justify-between gap-3 py-2.5 text-left hover:bg-slate-50"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`w-5 shrink-0 font-mono text-xs font-semibold tabular-nums ${
                      i < 3 ? 'text-amber-700' : 'text-slate-400'
                    }`}
                  >
                    {i + 1}.
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-slate-900">
                      {r.fullName}
                      {r.isLaureat && (
                        <sup className="ml-1 inline-flex align-super" title="Lauréat sur la période">
                          <Trophy className="h-3 w-3 text-amber-600" aria-label="Lauréat" />
                        </sup>
                      )}
                    </div>
                    <div className="truncate text-xs text-slate-500">{r.club}</div>
                  </div>
                </div>
                <div className="shrink-0 text-right font-mono text-xs tabular-nums">
                  <div className="font-semibold text-slate-900">{formatKm(r.totalKm)} km</div>
                  <div className="text-slate-500">{formatInt(r.totalElevation)} m D+</div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Top 5 Clubs */}
        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="text-base font-semibold text-slate-900">Top 5 Clubs (Col U)</h2>
            <button
              type="button"
              onClick={() => onNavigate('clubs')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              Tous les clubs
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-3 divide-y divide-slate-100">
            {topClubs.slice(0, 5).map((c, i) => (
              <div key={c.club} className="flex items-center justify-between gap-3 py-2.5">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`w-5 shrink-0 font-mono text-xs font-semibold tabular-nums ${
                      i < 3 ? 'text-amber-700' : 'text-slate-400'
                    }`}
                  >
                    {i + 1}.
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-slate-900">{c.club}</div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {c.memberCount} membres · {c.participations} participations
                    </div>
                  </div>
                </div>
                <div className="shrink-0 text-right font-mono text-xs tabular-nums">
                  <div className="font-semibold text-slate-900">{formatKm(c.totalKm)} km</div>
                  <div className="text-slate-500">{formatInt(c.totalElevation)} m D+</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Affiliation & Gender Breakdown */}
        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <div className="border-b border-slate-200 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Affiliation & Sexe (Col P / Q)
            </h2>
          </div>
          <div className="mt-4 space-y-5">
            <div>
              <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-600">
                <span>Statut FFBC (participations)</span>
                <span className="tabular-nums">{formatInt(stats.totalParticipations)} total</span>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-emerald-700 font-medium">Affiliés FFBC</span>
                  <span className="font-mono text-xs text-slate-800 tabular-nums">
                    {formatInt(stats.affiliatedParticipations)} (
                    {stats.totalParticipations > 0
                      ? formatPct((stats.affiliatedParticipations / stats.totalParticipations) * 100)
                      : '0 %'}
                    )
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-700">Non affiliés</span>
                  <span className="font-mono text-xs text-slate-800 tabular-nums">
                    {formatInt(stats.nonAffiliatedParticipations)} (
                    {stats.totalParticipations > 0
                      ? formatPct((stats.nonAffiliatedParticipations / stats.totalParticipations) * 100)
                      : '0 %'}
                    )
                  </span>
                </div>
                {stats.unknownAffiliationParticipations > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Non précisé</span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {formatInt(stats.unknownAffiliationParticipations)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-slate-200 pt-4">
              <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-600">
                <span>Répartition par sexe (Col Q)</span>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-800">Femmes (F)</span>
                  <span className="font-mono text-xs text-slate-800 tabular-nums">
                    {formatInt(stats.genderCounts.F)} (
                    {totalGender > 0 ? formatPct((stats.genderCounts.F / totalGender) * 100) : '0 %'})
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-800">Hommes (H)</span>
                  <span className="font-mono text-xs text-slate-800 tabular-nums">
                    {formatInt(stats.genderCounts.H)} (
                    {totalGender > 0 ? formatPct((stats.genderCounts.H / totalGender) * 100) : '0 %'})
                  </span>
                </div>
                {stats.genderCounts.Autre > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">N/A</span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {formatInt(stats.genderCounts.Autre)} (
                      {totalGender > 0 ? formatPct((stats.genderCounts.Autre / totalGender) * 100) : '0 %'})
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
