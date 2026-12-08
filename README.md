# 시장 온도계 (Market Thermometer)

증시 심리와 자금 흐름, DRAM 현물가격, 한강 수온까지 **8개 지표**를 한눈에 보여주는 Netlify 올인원 대시보드입니다.

## 아키텍처
- **프론트엔드**: Vite + React + TypeScript + TradingView `lightweight-charts`
- **API 서버리스 함수**: `netlify/functions/indicators.mts` (`/api/indicators`), `netlify/functions/health.mts` (`/api/health`)
- **정기 수집 스케줄러**: `netlify/functions/collect-hourly.mts` (매시 05분 UTC 크론 실행)
- **스토리지/캐시**: `@netlify/blobs` (`market-thermometer` 스토어)

## 포함된 8개 지표 & 데이터 소스
1. **빚투 (신용융자잔고)** — 공공데이터포털 금융위원회 증권시장 자금동향 (`DATA_GO_KR_API_KEY`)
2. **투자자예탁금** — 공공데이터포털 금융위원회 증권시장 자금동향 (`DATA_GO_KR_API_KEY`)
3. **미수금 (위탁매매 미수금)** — 공공데이터포털 금융위원회 증권시장 자금동향 (`DATA_GO_KR_API_KEY`)
4. **선물예수금 (장내파생상품 거래예수금)** — 공공데이터포털 금융위원회 증권시장 자금동향 (`DATA_GO_KR_API_KEY`)
5. **미국 공포·탐욕** — CNN Fear & Greed Index (API 키 불필요, 실시간 자동 수집)
6. **VIX 지수** — Yahoo Finance `^VIX` (기본, API 키 불필요) 또는 FRED `VIXCLS` (`FRED_API_KEY`)
7. **DRAM 가격** — `DDR5 32GB`, `DDR5 16GB`, `DDR4 16GB`, `DDR4 8GB` 선택 지원 (커스텀 피드 `DRAM_DATA_URL` 설정 가능)
8. **한강물 온도** — 서울시 열린데이터광장 `WPOSInformationTime` (`SEOUL_OPEN_API_KEY`) 또는 공개 한강 수온 API 폴백, `중랑천/노량진/선유/탄천/안양천` 지점 선택

> API 키가 아직 설정되지 않은 지표는 자동으로 내장 샘플 시계열로 표시되며, 카드 우측 하단에 `실시간` / `샘플` 상태로 구분됩니다.

## 로컬 실행
```bash
npm install
# 프론트엔드만 빠르게 확인
npm run dev

# Netlify Functions + Blobs 포함 전체 로컬 실행
npx netlify-cli dev
```

## Netlify 배포 및 환경변수 설정
1. 이 폴더를 Git 저장소에 올린 뒤 Netlify에서 사이트를 연결하거나 `npx netlify-cli deploy --prod`로 배포합니다.
2. Netlify 대시보드 → **Site configuration → Environment variables**에서 아래 키를 **Functions** 스코프로 추가하고 재배포합니다. (`.env.example` 참고)
   - `DATA_GO_KR_API_KEY`
   - `SEOUL_OPEN_API_KEY`
   - `FRED_API_KEY` (선택)
   - `DRAM_DATA_URL` (선택)
