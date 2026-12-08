import { useCallback, useEffect, useState } from "react";
import { Gauge, RefreshCw, Waves } from "lucide-react";
import { IndicatorCard } from "./components/IndicatorCard";
import type { DashboardPayload, IndicatorSeries } from "./types/indicators";
import {
  formatBpDelta,
  formatPointDelta,
  formatTrillionDelta,
  formatWonDelta,
} from "./utils/format";
import { createSeedDashboard } from "../netlify/functions/lib/seedData";

function getRatingBadgeStyle(rating?: string) {
  switch (rating) {
    case "극단적 공포":
      return { color: "#f87171", borderColor: "rgba(248,113,113,0.45)" };
    case "공포":
      return { color: "#fbbf24", borderColor: "rgba(251,191,36,0.45)" };
    case "중립":
      return { color: "#94a3b8", borderColor: "rgba(148,163,184,0.4)" };
    case "탐욕":
      return { color: "#4ade80", borderColor: "rgba(74,222,128,0.45)" };
    case "극단적 탐욕":
      return { color: "#22c55e", borderColor: "rgba(34,197,94,0.55)" };
    default:
      return { color: "#fbbf24", borderColor: "rgba(251,191,36,0.45)" };
  }
}

function deltaToneClass(val: number): string {
  if (val > 0) return "delta-up";
  if (val < 0) return "delta-down";
  return "delta-flat";
}

function formatDollarDelta(change: number, changePercent: number, decimals = 2): string {
  const sign = change >= 0 ? "+" : "-";
  const pctSign = changePercent >= 0 ? "+" : "";
  return `${sign}$${Math.abs(change).toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} (${pctSign}${changePercent.toFixed(2)}%)`;
}

export function App() {
  const [data, setData] = useState<DashboardPayload>(() => createSeedDashboard());
  const [usIndexKey, setUsIndexKey] = useState<string>("S&P 500");
  const [btcCurrency, setBtcCurrency] = useState<string>("BTC/USD");
  const [dramVariant, setDramVariant] = useState<string>("DDR5 32GB");
  const [hanStation, setHanStation] = useState<string>("중랑천");
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [apiConnected, setApiConnected] = useState<boolean>(false);

  const fetchDashboard = useCallback(async (forceRefresh = false) => {
    try {
      if (forceRefresh) setRefreshing(true);
      const res = await fetch(
        forceRefresh ? "/api/indicators?refresh=1" : "/api/indicators"
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as DashboardPayload;
      setData(json);
      setApiConnected(true);
    } catch {
      setApiConnected(false);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchDashboard(false);
  }, [fetchDashboard]);

  const usIndexOptions = Object.keys(data.usIndex.indices);
  const activeUsIndex: IndicatorSeries =
    data.usIndex.indices[usIndexKey] ??
    data.usIndex.indices[data.usIndex.defaultIndex];

  const btcOptions = Object.keys(data.btc.currencies);
  const activeBtc: IndicatorSeries =
    data.btc.currencies[btcCurrency] ??
    data.btc.currencies[data.btc.defaultCurrency];
  const isBtcKrw = btcCurrency === "BTC/KRW";

  const dramOptions = Object.keys(data.dram.variants);
  const activeDram: IndicatorSeries =
    data.dram.variants[dramVariant] ??
    data.dram.variants[data.dram.defaultVariant];

  const stationOptions = Object.keys(data.hanRiver.stations);
  const activeHanRiver: IndicatorSeries =
    data.hanRiver.stations[hanStation] ??
    data.hanRiver.stations[data.hanRiver.defaultStation];

  const liveCount = [
    data.indicators.marginLoan,
    data.indicators.investorDeposit,
    data.indicators.usdKrw,
    data.indicators.us10y,
    data.indicators.fearGreed,
    data.indicators.vix,
    activeUsIndex,
    data.indicators.sox,
    data.indicators.wti,
    activeBtc,
    activeDram,
    activeHanRiver,
  ].filter((s) => s.source === "live").length;

  return (
    <div className="page-root">
      <header className="top-bar">
        <div className="top-bar-left">
          <h1 className="brand-title">시장 온도계</h1>
          <p className="brand-sub">
            12개 실시간 지표 · 국내 자금 · 환율·금리 · 미국 증시·반도체 · 유가·BTC·DRAM·한강수온
          </p>
        </div>

        <div className="top-bar-right">
          <span className="status-chip" title="실시간 API 연결된 지표 수">
            실시간 {liveCount}/12
          </span>
          <button
            type="button"
            className="refresh-btn"
            onClick={() => void fetchDashboard(true)}
            disabled={refreshing}
            aria-label="지표 새로고침"
          >
            <RefreshCw size={14} className={refreshing ? "spin" : ""} />
            <span>{refreshing ? "갱신 중" : "새로고침"}</span>
          </button>
        </div>
      </header>

      <main className="main-content">
        <section className="section-head">
          <h2 className="section-title">시장 온도계</h2>
          <p className="section-desc">
            증시 심리와 자금 흐름, 글로벌 지수·원자재·반도체와 한강 수온을 한눈에
          </p>
        </section>

        <section
          className={`cards-grid ${loading ? "is-loading" : ""}`}
          aria-label="시장 지표 카드 12종"
        >
          {/* 1. 빚투 (신용융자잔고) */}
          <IndicatorCard
            title="빚투"
            subtitle="신용융자잔고"
            series={data.indicators.marginLoan}
            accentColor="#22c55e"
            ranges={["1m", "3m", "1y", "3y", "all"]}
            defaultRange="3y"
            axisFormatter={(v) => `${v.toFixed(2)}조원`}
            renderHeroValue={(s) => (
              <span className="hero-num">
                {s.latestValue.toFixed(2)}
                <span className="hero-unit">조원</span>
              </span>
            )}
            renderDelta={(s) => (
              <span className="delta-line">
                <span className={deltaToneClass(s.change)}>
                  {formatTrillionDelta(s.change, s.changePercent)}
                </span>
                <span className="delta-suffix">전 관측일 대비</span>
              </span>
            )}
          />

          {/* 2. 투자자예탁금 */}
          <IndicatorCard
            title="투자자예탁금"
            subtitle="고객예탁금"
            series={data.indicators.investorDeposit}
            accentColor="#8b5cf6"
            ranges={["1m", "3m", "1y", "3y", "all"]}
            defaultRange="3y"
            axisFormatter={(v) => `${v.toFixed(2)}조원`}
            renderHeroValue={(s) => (
              <span className="hero-num">
                {s.latestValue.toFixed(2)}
                <span className="hero-unit">조원</span>
              </span>
            )}
            renderDelta={(s) => (
              <span className="delta-line">
                <span className={deltaToneClass(s.change)}>
                  {formatTrillionDelta(s.change, s.changePercent)}
                </span>
                <span className="delta-suffix">전 관측일 대비</span>
              </span>
            )}
          />

          {/* 3. 원/달러 환율 */}
          <IndicatorCard
            title="원/달러 환율"
            subtitle="USD/KRW"
            series={data.indicators.usdKrw}
            accentColor="#f59e0b"
            ranges={["1m", "3m", "1y", "3y", "5y"]}
            defaultRange="1y"
            axisFormatter={(v) =>
              `${v.toLocaleString("en-US", { maximumFractionDigits: 1 })}원`
            }
            renderHeroValue={(s) => (
              <span className="hero-num">
                {s.latestValue.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
                <span className="hero-unit-sm"> 원</span>
              </span>
            )}
            renderDelta={(s) => (
              <span className="delta-line">
                <span className={deltaToneClass(s.change)}>
                  {formatWonDelta(s.change, s.changePercent)}
                </span>
                <span className="delta-suffix">전 거래일 대비</span>
              </span>
            )}
          />

          {/* 4. 미국 10년물 국채금리 */}
          <IndicatorCard
            title="미국 10년물 국채금리"
            subtitle="US 10Y Yield"
            series={data.indicators.us10y}
            accentColor="#38bdf8"
            ranges={["1m", "3m", "1y", "3y", "5y"]}
            defaultRange="1y"
            axisFormatter={(v) => `${v.toFixed(2)}%`}
            renderHeroValue={(s) => (
              <span className="hero-num">
                {s.latestValue.toFixed(2)}
                <span className="hero-unit-sm"> %</span>
              </span>
            )}
            renderDelta={(s) => (
              <span className="delta-line">
                <span className={deltaToneClass(s.change)}>
                  {formatBpDelta(s.change)}
                </span>
                <span className="delta-suffix">전 거래일 대비</span>
              </span>
            )}
          />

          {/* 5. 미국 공포·탐욕 */}
          <IndicatorCard
            title="미국 공포·탐욕"
            subtitle="미국 증시"
            icon={<Gauge size={15} color="#f59e0b" />}
            series={data.indicators.fearGreed}
            accentColor="#f59e0b"
            ranges={["1m", "3m", "1y", "3y", "5y", "all"]}
            defaultRange="1y"
            axisFormatter={(v) => v.toFixed(1)}
            renderHeroValue={(s) => (
              <span className="hero-inline">
                <span className="hero-num">{s.latestValue.toFixed(1)}</span>
                <span className="hero-denom">/ 100</span>
                {s.rating && (
                  <span
                    className="rating-badge"
                    style={getRatingBadgeStyle(s.rating)}
                  >
                    {s.rating}
                  </span>
                )}
              </span>
            )}
            renderDelta={(s) => (
              <span className="delta-line">
                <span className={deltaToneClass(s.change)}>
                  {s.change > 0 ? "+" : ""}
                  {s.change.toFixed(1)}pt
                </span>
              </span>
            )}
          />

          {/* 6. VIX 지수 */}
          <IndicatorCard
            title="VIX 지수"
            series={data.indicators.vix}
            accentColor="#c084fc"
            ranges={["1m", "3m", "1y", "3y", "5y"]}
            defaultRange="1y"
            axisFormatter={(v) => v.toFixed(2)}
            renderHeroValue={(s) => (
              <span className="hero-num">
                {s.latestValue.toFixed(2)}
                <span className="hero-unit-sm"> pt</span>
              </span>
            )}
            renderDelta={(s) => (
              <span className="delta-line">
                <span className={deltaToneClass(s.change)}>
                  {formatPointDelta(s.change, s.changePercent)}
                </span>
                <span className="delta-suffix">전 거래일 대비</span>
              </span>
            )}
          />

          {/* 7. 미국 증시 (S&P 500 / 나스닥) */}
          <IndicatorCard
            title="미국 증시"
            series={activeUsIndex}
            accentColor="#4ade80"
            ranges={["1m", "3m", "1y", "3y", "5y"]}
            defaultRange="1y"
            selector={{
              value: usIndexKey,
              options: usIndexOptions,
              onChange: setUsIndexKey,
            }}
            axisFormatter={(v) =>
              v.toLocaleString("en-US", { maximumFractionDigits: 0 })
            }
            renderHeroValue={(s) => (
              <span className="hero-num">
                {s.latestValue.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            )}
            renderDelta={(s) => (
              <span className="delta-line">
                <span className={deltaToneClass(s.change)}>
                  {formatPointDelta(s.change, s.changePercent)}
                </span>
                <span className="delta-suffix">전 거래일 대비</span>
              </span>
            )}
          />

          {/* 8. 필라델피아 반도체 (SOX) */}
          <IndicatorCard
            title="필라델피아 반도체"
            subtitle="SOX"
            series={data.indicators.sox}
            accentColor="#2dd4bf"
            ranges={["1m", "3m", "1y", "all"]}
            defaultRange="1y"
            axisFormatter={(v) =>
              v.toLocaleString("en-US", { maximumFractionDigits: 0 })
            }
            renderHeroValue={(s) => (
              <span className="hero-num">
                {s.latestValue.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            )}
            renderDelta={(s) => (
              <span className="delta-line">
                <span className={deltaToneClass(s.change)}>
                  {formatPointDelta(s.change, s.changePercent)}
                </span>
                <span className="delta-suffix">전 거래일 대비</span>
              </span>
            )}
          />

          {/* 9. WTI 국제유가 */}
          <IndicatorCard
            title="WTI 국제유가"
            subtitle="원유 현물"
            series={data.indicators.wti}
            accentColor="#fb923c"
            ranges={["1m", "3m", "1y", "3y", "5y"]}
            defaultRange="1y"
            axisFormatter={(v) => `$${v.toFixed(1)}`}
            renderHeroValue={(s) => (
              <span className="hero-num">
                ${s.latestValue.toFixed(2)}
                <span className="hero-unit-sm"> /배럴</span>
              </span>
            )}
            renderDelta={(s) => (
              <span className="delta-line">
                <span className={deltaToneClass(s.change)}>
                  {formatDollarDelta(s.change, s.changePercent, 2)}
                </span>
                <span className="delta-suffix">전 거래일 대비</span>
              </span>
            )}
          />

          {/* 10. 비트코인 (BTC/USD · BTC/KRW) */}
          <IndicatorCard
            title="비트코인"
            series={activeBtc}
            accentColor="#facc15"
            ranges={["1m", "3m", "1y", "all"]}
            defaultRange="1y"
            selector={{
              value: btcCurrency,
              options: btcOptions,
              onChange: setBtcCurrency,
            }}
            axisFormatter={(v) =>
              isBtcKrw
                ? `${(v / 10000).toFixed(0)}만`
                : `$${(v / 1000).toFixed(1)}k`
            }
            renderHeroValue={(s) =>
              isBtcKrw ? (
                <span className="hero-num">
                  {(s.latestValue / 10000).toLocaleString("ko-KR", {
                    maximumFractionDigits: 0,
                  })}
                  <span className="hero-unit">만원</span>
                </span>
              ) : (
                <span className="hero-num">
                  $
                  {s.latestValue.toLocaleString("en-US", {
                    maximumFractionDigits: 0,
                  })}
                </span>
              )
            }
            renderDelta={(s) => (
              <span className="delta-line">
                <span className={deltaToneClass(s.change)}>
                  {isBtcKrw
                    ? `${s.change >= 0 ? "+" : "-"}${Math.round(
                        Math.abs(s.change) / 10000
                      ).toLocaleString("ko-KR")}만원 (${
                        s.changePercent >= 0 ? "+" : ""
                      }${s.changePercent.toFixed(2)}%)`
                    : formatDollarDelta(s.change, s.changePercent, 0)}
                </span>
                <span className="delta-suffix">전일 대비</span>
              </span>
            )}
          />

          {/* 11. DRAM 가격 */}
          <IndicatorCard
            title="DRAM 가격"
            series={activeDram}
            accentColor="#38bdf8"
            ranges={["1m", "3m", "1y", "all"]}
            defaultRange="1y"
            selector={{
              value: dramVariant,
              options: dramOptions,
              onChange: setDramVariant,
            }}
            axisFormatter={(v) =>
              `$${v.toLocaleString("en-US", {
                minimumFractionDigits: 3,
                maximumFractionDigits: 3,
              })}`
            }
            renderHeroValue={(s) => (
              <span className="hero-num">
                $
                {s.latestValue.toLocaleString("en-US", {
                  minimumFractionDigits: 3,
                  maximumFractionDigits: 3,
                })}
                <span className="hero-unit-sm"> /모듈</span>
              </span>
            )}
            renderDelta={(s) => (
              <span className="delta-line">
                <span className={deltaToneClass(s.changePercent)}>
                  {s.changePercent > 0 ? "+" : ""}
                  {s.changePercent.toFixed(2)}%
                </span>
              </span>
            )}
          />

          {/* 12. 한강물 온도 */}
          <IndicatorCard
            title="한강물 온도"
            icon={<Waves size={15} color="#38bdf8" />}
            series={activeHanRiver}
            accentColor="#38bdf8"
            ranges={["24h", "7d", "30d"]}
            defaultRange="30d"
            isHourly
            selector={{
              value: hanStation,
              options: stationOptions,
              onChange: setHanStation,
            }}
            axisFormatter={(v) => `${v.toFixed(1)}°C`}
            renderHeroValue={(s) => (
              <span className="hero-num">
                {s.latestValue.toFixed(1)}
                <span className="hero-unit-sm"> °C</span>
              </span>
            )}
          />
        </section>
      </main>

      <footer className="page-footer">
        <span>{data.updatedAtKst}</span>
        {!apiConnected && (
          <span className="footer-note">
            로컬 미리보기 모드 · Netlify 배포 또는 netlify dev 실행 시 실시간 API/Blobs가 연동됩니다
          </span>
        )}
      </footer>
    </div>
  );
}
