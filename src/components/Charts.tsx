import React, { useState } from 'react';
import type { DepartmentBreakdownPoint, HistoricalTrendPoint } from '../types/campus';

interface HistoricalTrendChartProps {
  data: HistoricalTrendPoint[];
}

export const HistoricalTrendChart: React.FC<HistoricalTrendChartProps> = ({ data }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-xs text-slate-500">
        No historical records available for this scope yet.
      </div>
    );
  }

  const width = 700;
  const height = 270;
  const padLeft = 42;
  const padRight = 42;
  const padTop = 26;
  const padBottom = 40;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const maxBeneficiaries = Math.max(10, ...data.map((d) => d.beneficiaries));
  const maxMous = Math.max(4, ...data.map((d) => d.mouCount));

  const xForIndex = (i: number) =>
    data.length === 1 ? padLeft + chartW / 2 : padLeft + (i / (data.length - 1)) * chartW;
  const yForBen = (v: number) => padTop + chartH - (v / maxBeneficiaries) * chartH;
  const yForMou = (v: number) => padTop + chartH - (v / maxMous) * chartH;

  const benPoints = data.map((d, i) => `${xForIndex(i)},${yForBen(d.beneficiaries)}`).join(' ');
  const areaPath =
    data.length > 0
      ? `M ${xForIndex(0)},${padTop + chartH} L ${data
          .map((d, i) => `${xForIndex(i)},${yForBen(d.beneficiaries)}`)
          .join(' L ')} L ${xForIndex(data.length - 1)},${padTop + chartH} Z`
      : '';

  const activeIdx = hoveredIdx !== null ? hoveredIdx : data.length - 1;
  const activePoint = data[activeIdx];
  const prevPoint = activeIdx > 0 ? data[activeIdx - 1] : null;
  const benDeltaPct =
    prevPoint && prevPoint.beneficiaries > 0
      ? Math.round(
          ((activePoint.beneficiaries - prevPoint.beneficiaries) / prevPoint.beneficiaries) * 100
        )
      : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-0.5 bg-blue-700 inline-block" />
            <span>Internship Beneficiaries</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 bg-emerald-500/75 inline-block rounded-xs" />
            <span>MoUs Signed (Bars)</span>
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono-num text-slate-700 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1">
          <span className="font-semibold text-slate-900">{activePoint.academicYear}</span>
          <span className="text-slate-300">|</span>
          <span>{activePoint.beneficiaries} interns</span>
          <span className="text-slate-300">·</span>
          <span>{activePoint.mouCount} MoUs</span>
          {benDeltaPct !== null && (
            <>
              <span className="text-slate-300">·</span>
              <span className={benDeltaPct >= 0 ? 'text-emerald-700' : 'text-red-700'}>
                {benDeltaPct >= 0 ? `+${benDeltaPct}%` : `${benDeltaPct}%`} YoY
              </span>
            </>
          )}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[460px] h-auto select-none"
          role="img"
          aria-label="Historical MoU and internship growth combo chart"
        >
          <defs>
            <linearGradient id="benAreaGradV2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1d4ed8" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padTop + chartH * (1 - t);
            const leftVal = Math.round(maxBeneficiaries * t);
            const rightVal = Math.round(maxMous * t);
            return (
              <g key={t}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono-num"
                >
                  {leftVal}
                </text>
                <text
                  x={width - padRight + 8}
                  y={y + 3}
                  textAnchor="start"
                  className="fill-emerald-600 text-[10px] font-mono-num"
                >
                  {rightVal}
                </text>
              </g>
            );
          })}

          {/* MoU Volume Bars */}
          {data.map((d, i) => {
            const cx = xForIndex(i);
            const barW = Math.min(26, Math.max(12, chartW / Math.max(data.length * 3, 6)));
            const barTop = yForMou(d.mouCount);
            const barH = padTop + chartH - barTop;
            const isActive = activeIdx === i;
            return (
              <rect
                key={`bar-${d.academicYear}`}
                x={cx - barW / 2}
                y={barTop}
                width={barW}
                height={Math.max(0, barH)}
                rx={2}
                fill={isActive ? '#059669' : '#10b981'}
                fillOpacity={isActive ? 0.35 : 0.2}
              />
            );
          })}

          {areaPath && <path d={areaPath} fill="url(#benAreaGradV2)" />}

          <polyline
            fill="none"
            stroke="#1d4ed8"
            strokeWidth="2.4"
            strokeLinejoin="round"
            points={benPoints}
          />

          {data.map((d, i) => {
            const cx = xForIndex(i);
            const cyBen = yForBen(d.beneficiaries);
            const isActive = activeIdx === i;
            return (
              <g
                key={d.academicYear}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={cx - 28}
                  y={padTop}
                  width={56}
                  height={chartH + 30}
                  fill="transparent"
                />
                {isActive && (
                  <line
                    x1={cx}
                    y1={padTop}
                    x2={cx}
                    y2={padTop + chartH}
                    stroke="#94a3b8"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cyBen}
                  r={isActive ? 5.5 : 3.5}
                  fill="#1d4ed8"
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <text
                  x={cx}
                  y={height - 12}
                  textAnchor="middle"
                  className={`text-[10.5px] font-mono-num ${
                    isActive ? 'fill-slate-900 font-semibold' : 'fill-slate-500'
                  }`}
                >
                  {d.academicYear}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

interface MouHealthItem {
  label: string;
  count: number;
  colorClass: string;
  textClass: string;
  filterValue: string;
}

interface MouHealthBreakdownProps {
  active: number;
  expiringSoon: number;
  critical: number;
  expired: number;
  pendingApproval: number;
  onSelectStatus?: (status: string) => void;
}

export const MouHealthBreakdown: React.FC<MouHealthBreakdownProps> = ({
  active,
  expiringSoon,
  critical,
  expired,
  pendingApproval,
  onSelectStatus,
}) => {
  const total = Math.max(1, active + expiringSoon + critical + expired);
  const items: MouHealthItem[] = [
    {
      label: 'Healthy (> 90 Days)',
      count: active,
      colorClass: 'bg-emerald-600',
      textClass: 'text-emerald-700',
      filterValue: 'Active',
    },
    {
      label: 'Upcoming Renewal (31–90d)',
      count: expiringSoon,
      colorClass: 'bg-amber-500',
      textClass: 'text-amber-700',
      filterValue: 'Expiring Soon',
    },
    {
      label: 'Critical Renewal (<= 30d)',
      count: critical,
      colorClass: 'bg-orange-600',
      textClass: 'text-orange-700',
      filterValue: 'Expiring Soon',
    },
    {
      label: 'Expired Agreements',
      count: expired,
      colorClass: 'bg-red-600',
      textClass: 'text-red-700',
      filterValue: 'Expired',
    },
  ];

  const activePct = Math.round(((active + expiringSoon + critical) / total) * 100);

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Portfolio Validity Rate</p>
          <p className="font-mono-num text-2xl font-bold text-slate-900 mt-0.5">{activePct}%</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-slate-500">Approval Queue</p>
          <p className="font-mono-num text-sm font-semibold text-blue-700 mt-0.5">
            {pendingApproval} awaiting sign-off
          </p>
        </div>
      </div>

      {/* Segmented proportion bar */}
      <div className="h-3 w-full bg-slate-100 rounded-xs overflow-hidden flex gap-0.5">
        {items.map((item) => {
          const pct = (item.count / total) * 100;
          if (item.count === 0) return null;
          return (
            <div
              key={item.label}
              className={`${item.colorClass} h-full transition-all duration-300`}
              style={{ width: `${pct}%` }}
              title={`${item.label}: ${item.count}`}
            />
          );
        })}
      </div>

      {/* Breakdown rows */}
      <div className="divide-y divide-slate-100 border-t border-slate-100">
        {items.map((item) => {
          const pct = Math.round((item.count / total) * 100);
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => onSelectStatus?.(item.filterValue)}
              className="w-full py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-slate-50 px-1 rounded transition-colors cursor-pointer text-left"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${item.colorClass}`} />
                <span className="text-slate-700 truncate">{item.label}</span>
              </span>
              <span className="font-mono-num shrink-0 flex items-center gap-3">
                <span className="text-slate-400">{pct}%</span>
                <span className={`font-semibold w-7 text-right ${item.textClass}`}>
                  {item.count}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface DepartmentDistributionProps {
  data: DepartmentBreakdownPoint[];
  selectedDepartment?: string;
  onSelectDepartment?: (department: string) => void;
}

export const DepartmentDistributionChart: React.FC<DepartmentDistributionProps> = ({
  data,
  selectedDepartment,
  onSelectDepartment,
}) => {
  const [sortBy, setSortBy] = useState<'beneficiaries' | 'mous'>('beneficiaries');

  if (data.length === 0) {
    return (
      <div className="h-48 flex items-center justify-center text-xs text-slate-500">
        No department data available.
      </div>
    );
  }

  const sorted = [...data].sort((a, b) =>
    sortBy === 'beneficiaries' ? b.beneficiaries - a.beneficiaries : b.mouCount - a.mouCount
  );
  const maxBeneficiaries = Math.max(1, ...sorted.map((d) => d.beneficiaries));
  const maxMous = Math.max(1, ...sorted.map((d) => d.mouCount));

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-500">
          {onSelectDepartment ? 'Click a department to filter dashboard' : 'Department performance'}
        </span>
        <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
          <button
            type="button"
            onClick={() => setSortBy('beneficiaries')}
            className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
              sortBy === 'beneficiaries'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            By Interns
          </button>
          <button
            type="button"
            onClick={() => setSortBy('mous')}
            className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
              sortBy === 'mous'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            By MoUs
          </button>
        </div>
      </div>

      <div className="space-y-2.5">
        {sorted.map((item) => {
          const benPct = Math.round((item.beneficiaries / maxBeneficiaries) * 100);
          const mouPct = Math.round((item.mouCount / maxMous) * 100);
          const isSelected = selectedDepartment === item.department;
          return (
            <button
              key={item.department}
              type="button"
              onClick={() =>
                onSelectDepartment?.(isSelected ? 'ALL' : item.department)
              }
              className={`w-full text-left p-2 -mx-2 rounded-md transition-colors space-y-1.5 cursor-pointer ${
                isSelected ? 'bg-blue-50/80 ring-1 ring-blue-200' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-xs font-medium text-slate-800 truncate">
                  {item.department}
                </span>
                <span className="text-xs font-mono-num text-slate-600 whitespace-nowrap shrink-0">
                  {item.mouCount} MoUs · {item.beneficiaries} interns
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div
                  className="h-2 bg-slate-100 rounded-xs overflow-hidden"
                  title={`${item.mouCount} MoUs`}
                >
                  <div
                    className="h-full bg-emerald-600 transition-all duration-300"
                    style={{ width: `${Math.max(item.mouCount > 0 ? 6 : 0, mouPct)}%` }}
                  />
                </div>
                <div
                  className="h-2 bg-slate-100 rounded-xs overflow-hidden"
                  title={`${item.beneficiaries} Beneficiaries`}
                >
                  <div
                    className="h-full bg-blue-700 transition-all duration-300"
                    style={{ width: `${Math.max(item.beneficiaries > 0 ? 6 : 0, benPct)}%` }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="pt-2 border-t border-slate-100 flex items-center gap-6 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-emerald-600 inline-block rounded-xs" />
          <span>MoUs (Left)</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-blue-700 inline-block rounded-xs" />
          <span>Internship Beneficiaries (Right)</span>
        </span>
      </div>
    </div>
  );
};

interface TopPartnerItem {
  companyName: string;
  department: string;
  beneficiaries: number;
  cohorts: number;
}

export const TopPartnersChart: React.FC<{ partners: TopPartnerItem[] }> = ({ partners }) => {
  if (partners.length === 0) {
    return (
      <div className="h-48 flex items-center justify-center text-xs text-slate-500">
        No partner beneficiary records in this selection yet.
      </div>
    );
  }

  const maxBen = Math.max(1, ...partners.map((p) => p.beneficiaries));

  return (
    <div className="space-y-3">
      {partners.map((partner, idx) => {
        const pct = Math.round((partner.beneficiaries / maxBen) * 100);
        return (
          <div key={partner.companyName} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <div className="min-w-0 flex items-baseline gap-2">
                <span className="font-mono-num text-[11px] text-slate-400 w-5 shrink-0">
                  0{idx + 1}.
                </span>
                <span className="text-xs font-medium text-slate-900 truncate">
                  {partner.companyName}
                </span>
              </div>
              <span className="font-mono-num text-xs font-semibold text-slate-800 whitespace-nowrap shrink-0">
                {partner.beneficiaries} interns
              </span>
            </div>
            <div className="flex items-center gap-3 pl-7">
              <div className="flex-1 h-1.5 bg-slate-100 rounded-xs overflow-hidden">
                <div
                  className="h-full bg-slate-800 transition-all duration-300"
                  style={{ width: `${Math.max(8, pct)}%` }}
                />
              </div>
              <span className="text-[11px] text-slate-500 truncate max-w-[140px]">
                {partner.department}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
};
