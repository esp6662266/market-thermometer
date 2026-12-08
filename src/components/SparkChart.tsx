import { useEffect, useRef, useState } from "react";
import {
  ColorType,
  CrosshairMode,
  LineStyle,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import type { TimePoint } from "../types/indicators";
import { formatHoverTime } from "../utils/format";

interface SparkChartProps {
  points: TimePoint[];
  color: string;
  axisFormatter: (val: number) => string;
  isHourly?: boolean;
}

export function SparkChart({
  points,
  color,
  axisFormatter,
  isHourly = false,
}: SparkChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    timeLabel: string;
    valueLabel: string;
  } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height: 176,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#64748b",
        fontSize: 10.5,
        fontFamily:
          "Pretendard Variable, Pretendard, -apple-system, BlinkMacSystemFont, sans-serif",
        attributionLogo: false,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: {
          color: "rgba(148, 163, 184, 0.08)",
          style: LineStyle.Solid,
        },
      },
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: {
          top: 0.12,
          bottom: 0.1,
        },
      },
      timeScale: {
        borderVisible: false,
        timeVisible: isHourly,
        secondsVisible: false,
        fixLeftEdge: true,
        fixRightEdge: true,
      },
      crosshair: {
        mode: CrosshairMode.Magnet,
        vertLine: {
          color: "rgba(148, 163, 184, 0.28)",
          style: LineStyle.Dashed,
          labelVisible: false,
        },
        horzLine: {
          color: "rgba(148, 163, 184, 0.22)",
          style: LineStyle.Dashed,
          labelVisible: false,
        },
      },
      handleScroll: false,
      handleScale: false,
      localization: {
        priceFormatter: axisFormatter,
      },
    });

    const lineSeries = chart.addLineSeries({
      color,
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: true,
      crosshairMarkerRadius: 3.5,
      crosshairMarkerBorderColor: "#0f131b",
      crosshairMarkerBackgroundColor: color,
    });

    chartRef.current = chart;
    seriesRef.current = lineSeries;

    chart.subscribeCrosshairMove((param) => {
      if (!param.time || !param.seriesData) {
        setHoverInfo(null);
        return;
      }
      const dataPoint = param.seriesData.get(lineSeries);
      if (dataPoint && "value" in dataPoint && typeof dataPoint.value === "number") {
        setHoverInfo({
          timeLabel: formatHoverTime(Number(param.time), isHourly),
          valueLabel: axisFormatter(dataPoint.value),
        });
      } else {
        setHoverInfo(null);
      }
    });

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          chart.applyOptions({ width: Math.floor(entry.contentRect.width) });
        }
      }
    });
    resizeObserver.observe(el);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, [color, axisFormatter, isHourly]);

  useEffect(() => {
    const series = seriesRef.current;
    const chart = chartRef.current;
    if (!series || !chart) return;

    const formatted = points.map((p) => ({
      time: p.time as UTCTimestamp,
      value: p.value,
    }));

    series.setData(formatted);
    chart.timeScale().fitContent();
  }, [points]);

  return (
    <div className="chart-shell">
      {hoverInfo && (
        <div className="chart-hover-pill">
          <span className="chart-hover-time">{hoverInfo.timeLabel}</span>
          <span className="chart-hover-val" style={{ color }}>
            {hoverInfo.valueLabel}
          </span>
        </div>
      )}
      <div ref={containerRef} className="chart-canvas" />
    </div>
  );
}
