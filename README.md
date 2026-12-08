# 시장 온도계 (Market Thermometer)

**API 키 없이 12개 지표 전부를 실시간 수집**하는 Netlify 올인원 금융·심리 대시보드입니다.

## 아키텍처
- **프론트엔드**: Vite + React + TypeScript + TradingView `lightweight-charts` (4×3 반응형 그리드)
- **API 서버리스 함수**: `netlify/functions/indicators.mts` (`/api/indicators`), `netlify/functions/health.mts` (`/api/health`)
- **정기 수집 스케줄러**: `netlify/functions/collect-hourly.mts` (매시 05분 UTC 크론 실행)
- **스토리지/캐시**: `@netlify/blobs` (`market-thermometer` 스토어)

## 12개 실시간 지표 (전부 무키 자동 연동)
1. **빚투 (신용융자잔고)** — 네이버 금융 증시자금동향 JSON (3년+ 일별)
2. **투자자예탁금** — 네이버 금융 증시자금동향 JSON (3년+ 일별)
3. **원/달러 환율 (USD/KRW)** — Frankfurter ECB 기준 환율 API (5년 일별, FRED 폴백)
4. **미국 10년물 국채금리 (US 10Y)** — FRED 공식 공개 CSV `DGS10` (5년+ 일별)
5. **미국 공포·탐욕** — CNN Fear & Greed Index (5년 일별)
6. **VIX 지수** — CBOE 공식 일별 VIX CSV `VIX_History.csv` (5년+ 일별)
7. **미국 증시 (S&P 500 / 나스닥)** — FRED 공식 공개 CSV `SP500` · `NASDAQCOM` (5년+ 일별)
8. **필라델피아 반도체 (SOX)** — 네이버 해외증시 `.SOX` JSON (1.5년 일별)
9. **WTI 국제유가** — FRED 공식 공개 CSV `DCOILWTICO` (5년+ 일별)
10. **비트코인 (BTC/USD · BTC/KRW)** — Kraken 공개 일봉 + Upbit 공개 일봉
11. **DRAM 가격** — DRAMeXchange 실시간 현물가격 테이블 (`DDR5 32GB`, `DDR5 16GB`, `DDR4 16GB`, `DDR5 16Gb`)
12. **한강물 온도** — 한강 수온 공개 API (`중랑천`, `노량진`, `선유`, `탄천`, `안양천` 5개 지점)

## 로컬 실행 & 배포
```bash
npm install
npx netlify-cli dev
npx netlify-cli deploy --prod
```
