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

  const width = 680;
  const height = 250;
  const padLeft = 44;
  const padRight = 44;
  const padTop = 24;
  const padBottom = 38;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const maxBeneficiaries = Math.max(10, ...data.map((d) => d.beneficiaries));
  const maxMous = Math.max(4, ...data.map((d) => d.mouCount));

  const xForIndex = (i: number) =>
    data.length === 1 ? padLeft + chartW / 2 : padLeft + (i / (data.length - 1)) * chartW;
  const yForBen = (v: number) => padTop + chartH - (v / maxBeneficiaries) * chartH;
  const yForMou = (v: number) => padTop + chartH - (v / maxMous) * chartH;

  const benPoints = data.map((d, i) => `${xForIndex(i)},${yForBen(d.beneficiaries)}`).join(' ');
  const mouPoints = data.map((d, i) => `${xForIndex(i)},${yForMou(d.mouCount)}`).join(' ');
  const areaPath =
    data.length > 0
      ? `M ${xForIndex(0)},${padTop + chartH} L ${data
          .map((d, i) => `${xForIndex(i)},${yForBen(d.beneficiaries)}`)
          .join(' L ')} L ${xForIndex(data.length - 1)},${padTop + chartH} Z`
      : '';

  const hovered = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-0.5 bg-blue-700 inline-block" />
            <span>Internship Beneficiaries</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-0.5 bg-emerald-600 inline-block" />
            <span>MoUs Signed</span>
          </span>
        </div>
        {hovered ? (
          <div className="text-xs font-mono-num text-slate-700">
            {hovered.academicYear} · {hovered.beneficiaries} students · {hovered.mouCount} MoUs
          </div>
        ) : (
          <div className="text-xs text-slate-400">Hover year point to inspect</div>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[460px] h-auto select-none"
          role="img"
          aria-label="Historical MoU and internship growth trend"
        >
          <defs>
            <linearGradient id="benAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1d4ed8" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padTop + chartH * (1 - t);
            const val = Math.round(maxBeneficiaries * t);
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
                  {val}
                </text>
              </g>
            );
          })}

          {areaPath && <path d={areaPath} fill="url(#benAreaGrad)" />}

          <polyline
            fill="none"
            stroke="#1d4ed8"
            strokeWidth="2.2"
            strokeLinejoin="round"
            points={benPoints}
          />

          <polyline
            fill="none"
            stroke="#059669"
            strokeWidth="2"
            strokeDasharray="4 3"
            strokeLinejoin="round"
            points={mouPoints}
          />

          {data.map((d, i) => {
            const cx = xForIndex(i);
            const cyBen = yForBen(d.beneficiaries);
            const cyMou = yForMou(d.mouCount);
            const isHovered = hoveredIdx === i;
            return (
              <g
                key={d.academicYear}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={cx - 24}
                  y={padTop}
                  width={48}
                  height={chartH + 28}
                  fill="transparent"
                />
                {isHovered && (
                  <line
                    x1={cx}
                    y1={padTop}
                    x2={cx}
                    y2={padTop + chartH}
                    stroke="#94a3b8"
                    strokeWidth="1"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cyBen}
                  r={isHovered ? 5 : 3.5}
                  fill="#1d4ed8"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
                <circle
                  cx={cx}
                  cy={cyMou}
                  r={isHovered ? 4.5 : 3}
                  fill="#059669"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
                <text
                  x={cx}
                  y={height - 12}
                  textAnchor="middle"
                  className={`text-[10.5px] font-mono-num ${
                    isHovered ? 'fill-slate-900 font-semibold' : 'fill-slate-500'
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

interface DepartmentDistributionProps {
  data: DepartmentBreakdownPoint[];
}

export const DepartmentDistributionChart: React.FC<DepartmentDistributionProps> = ({ data }) => {
  const maxBeneficiaries = Math.max(1, ...data.map((d) => d.beneficiaries));
  const maxMous = Math.max(1, ...data.map((d) => d.mouCount));

  if (data.length === 0) {
    return (
      <div className="h-48 flex items-center justify-center text-xs text-slate-500">
        No department data available.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {data.map((item) => {
        const benPct = Math.round((item.beneficiaries / maxBeneficiaries) * 100);
        const mouPct = Math.round((item.mouCount / maxMous) * 100);
        return (
          <div key={item.department} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <div className="min-w-0">
                <span className="text-xs font-medium text-slate-800 truncate block">
                  {item.department}
                </span>
              </div>
              <div className="text-xs font-mono-num text-slate-600 whitespace-nowrap shrink-0">
                {item.mouCount} MoUs · {item.beneficiaries} interns
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="h-2 bg-slate-100 rounded-xs overflow-hidden" title={`${item.mouCount} MoUs`}>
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
          </div>
        );
      })}
      <div className="pt-2 border-t border-slate-100 flex items-center gap-6 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-emerald-600 inline-block rounded-xs" />
          <span>MoUs (Left bar)</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-blue-700 inline-block rounded-xs" />
          <span>Internship Beneficiaries (Right bar)</span>
        </span>
      </div>
    </div>
  );
};
