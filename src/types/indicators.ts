export type IndicatorId =
  | "marginLoan"
  | "investorDeposit"
  | "unsettled"
  | "futuresDeposit"
  | "fearGreed"
  | "vix"
  | "dram"
  | "hanRiver";

export type DataSourceMode = "live" | "cached" | "fallback";

export type RangeKey = "24h" | "7d" | "30d" | "1m" | "3m" | "1y" | "3y" | "5y" | "all";

export interface TimePoint {
  /** Unix timestamp in seconds (UTC) for lightweight-charts compatibility */
  time: number;
  /** Numeric value in canonical unit */
  value: number;
}

export interface IndicatorSeries {
  id: IndicatorId;
  latestValue: number;
  previousValue: number;
  change: number;
  changePercent: number;
  /** Human-readable observation timestamp/date label */
  asOfLabel: string;
  /** Data freshness mode */
  source: DataSourceMode;
  sourceDetail: string;
  /** Optional sentiment label (for Fear & Greed) */
  rating?: string;
  /** Time-sorted ascending series */
  points: TimePoint[];
}

export interface DramSeriesMap {
  defaultVariant: string;
  variants: Record<string, IndicatorSeries>;
}

export interface HanRiverSeriesMap {
  defaultStation: string;
  stations: Record<string, IndicatorSeries>;
}

export interface DashboardPayload {
  updatedAt: string;
  updatedAtKst: string;
  indicators: {
    marginLoan: IndicatorSeries;
    investorDeposit: IndicatorSeries;
    unsettled: IndicatorSeries;
    futuresDeposit: IndicatorSeries;
    fearGreed: IndicatorSeries;
    vix: IndicatorSeries;
  };
  dram: DramSeriesMap;
  hanRiver: HanRiverSeriesMap;
}
