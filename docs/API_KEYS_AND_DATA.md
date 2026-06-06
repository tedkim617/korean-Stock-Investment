# API 키와 데이터 출처 문서

## 공식/권장 출처

- SEC EDGAR APIs: submissions, companyfacts, companyconcept 등 공식 공개 API.
- DART Open API: 한국 금융감독원 전자공시 원문/목록 API.
- Gemini API: Google AI Studio API 키 기반 생성형 AI.
- Alpaca: Paper Trading과 Trading API.

## 권장 확장 API

| 영역 | 후보 API | 비고 |
|---|---|---|
| 미국 OHLCV | Polygon, Tiingo, Twelve Data, Alpha Vantage, FMP, Alpaca Market Data | 실시간은 대부분 유료/거래소 라이선스 필요 |
| 뉴스 | Finnhub, Benzinga, Polygon, NewsAPI | 원문/번역/감성 분석 가능 |
| 옵션 | Tradier, Polygon, Alpaca Options | 옵션 체인은 무료 한계 큼 |
| ETF | FMP, ETF.com 계열 유료 데이터, issuer CSV | 보유종목/섹터/비중 |
| 환율 | exchangerate.host, Open Exchange Rates, Alpha Vantage FX | 상용 정책 확인 필요 |
| 금리 | FRED API, Treasury API | 미국 금리/경제지표 |
| 원자재 | Nasdaq Data Link, Alpha Vantage, FMP | 지연/유료 많음 |
| 한국 주식 | 한국투자증권 Open API, KRX, DART | 실시간은 라이선스 확인 필요 |

## 가짜 데이터 금지 정책

운영 UI에서는 출처와 상태를 함께 표시해야 합니다. 개발용 mock은 `DEMO/MOCK` 워터마크와 함께만 허용합니다.
