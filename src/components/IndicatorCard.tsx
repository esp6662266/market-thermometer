import { useCallback, useMemo, useState, type ReactNode } from "react";
import type { IndicatorSeries, RangeKey } from "../types/indicators";
import { RANGE_LABELS, sliceByRange } from "../utils/format";
import { SparkChart } from "./SparkChart";

interface IndicatorCardProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  series: IndicatorSeries;
  accentColor: string;
  ranges: RangeKey[];
  defaultRange: RangeKey;
  renderHeroValue: (series: IndicatorSeries) => ReactNode;
  renderDelta?: (series: IndicatorSeries) => ReactNode;
  axisFormatter: (val: number) => string;
  isHourly?: boolean;
  /** Optional dropdown selector (DRAM variant or Han River station) */
  selector?: {
    value: string;
    options: string[];
    onChange: (next: string) => void;
  };
}

export function IndicatorCard({
  title,
  subtitle,
  icon,
  series,
  accentColor,
  ranges,
  defaultRange,
  renderHeroValue,
  renderDelta,
  axisFormatter,
  isHourly = false,
  selector,
}: IndicatorCardProps) {
  const [selectedRange, setSelectedRange] = useState<RangeKey>(defaultRange);

  const visiblePoints = useMemo(
    () => sliceByRange(series.points, selectedRange),
    [series.points, selectedRange]
  );

  const stableFormatter = useCallback(axisFormatter, [axisFormatter]);

  return (
    <article className="indicator-card">
      <div className="card-header">
        <div className="card-title-group">
          {icon && <span className="card-icon">{icon}</span>}
          <h2 className="card-title">{title}</h2>
        </div>

        {selector ? (
          <select
            className="card-select"
            aria-label={`${title} 선택`}
            value={selector.value}
            onChange={(e) => selector.onChange(e.target.value)}
          >
            {selector.options.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        ) : (
          subtitle && <span className="card-subtitle">{subtitle}</span>
        )}
      </div>

      <div className="card-hero">{renderHeroValue(series)}</div>

      <div className="card-delta-row">
        {renderDelta ? renderDelta(series) : <span className="delta-spacer">&nbsp;</span>}
      </div>

      <div className="range-tabs" role="tablist" aria-label={`${title} 기간 선택`}>
        {ranges.map((r) => {
          const active = r === selectedRange;
          return (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={active}
              className={`range-tab ${active ? "is-active" : ""}`}
              style={
                active
                  ? {
                      color: accentColor,
                      backgroundColor: `${accentColor}1f`,
                    }
                  : undefined
              }
              onClick={() => setSelectedRange(r)}
            >
              {RANGE_LABELS[r]}
            </button>
          );
        })}
      </div>

      <SparkChart
        points={visiblePoints}
        color={accentColor}
        axisFormatter={stableFormatter}
        isHourly={isHourly}
      />

      <div className="card-footer">
        <span className="card-asof">{series.asOfLabel}</span>
        <span
          className={`source-dot ${series.source === "live" ? "is-live" : "is-fallback"}`}
          title={series.sourceDetail}
        >
          <span className="dot" />
          {series.source === "live" ? "실시간" : "샘플"}
        </span>
      </div>
    </article>
  );
}
