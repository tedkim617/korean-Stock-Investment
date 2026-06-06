# Korean Financial Terminal

미국주식 투자자를 위한 한국어 기반 고밀도 금융 터미널 MVP입니다. 기본 실행은 실제 주문을 차단한 Paper Trading 전용 구조이며, 데이터가 없을 때는 가짜 숫자 대신 상태값을 표시합니다.

## 빠른 실행

```bash
node server/server.js
# 브라우저에서 http://localhost:8080 접속
```

Node.js 18 이상이면 `npm install` 없이 실행됩니다.

## Docker 실행

```bash
cp .env.example .env
docker compose up --build
```

## 포함 기능

- 미국 주식/ETF/지수용 공개 시세 조회 구조
- SEC EDGAR 최근 공시 조회
- DART Open API 연결 슬롯
- 뉴스 API 연결 슬롯 및 한국어 규칙 기반 요약/감성
- Gemini API 서버사이드 연결 슬롯 및 키 없을 때 로컬 규칙 기반 요약
- 캔들 차트, 거래량 확장 구조, MA20/MA60 표시
- 포트폴리오 저장, 관심종목, 사용자 설정 저장
- 좌/중/우 패널 폭 조절, 박스 리사이즈, 레이아웃 저장 API
- Paper Trading 전용 주문 엔드포인트

## 실제 데이터와 상태 표시 정책

화면과 API 응답은 `freshness` 필드로 상태를 구분합니다.

- `실제 데이터`: 제공자 API에서 실제 응답을 받은 데이터
- `지연 데이터`: 무료 공개 데이터 또는 지연 가능성이 있는 데이터
- `API 필요`: API 키가 없어 조회하지 않은 데이터
- `데이터 없음`: 해당 심볼 또는 항목의 데이터가 없는 경우
- `API 제한/네트워크 오류`: 호출 실패, 제한, 타임아웃 등

가짜 숫자를 실제 데이터처럼 표시하지 않습니다. 차트 히스토리는 MVP 데모용 시각화 보조 로직이므로 운영에서는 Polygon, Twelve Data, Tiingo, FMP, Alpha Vantage, Alpaca Market Data 등 실제 OHLCV API로 교체해야 합니다.

## 필요한 API 키 목록

`.env` 파일에 설정합니다.

- `GEMINI_API_KEY`: 한국어 AI 요약/분석. Google AI Studio에서 발급.
- `FINNHUB_API_KEY`: 미국 주식 뉴스.
- `DART_API_KEY`: 한국 DART 공시.
- `ALPHAVANTAGE_API_KEY` 또는 `FMP_API_KEY`: 실적, 재무, 지표 확장용.
- `ALPACA_API_KEY`, `ALPACA_API_SECRET`: Paper Trading 및 브로커 연동.
- `API_KEY_ENCRYPTION_SECRET`: 사용자별 API 키 암호화용 비밀키.
- `SESSION_SECRET`: 세션 보호용 비밀키.

## 데이터 제공자별 설명

- SEC EDGAR: 미국 상장사 제출 공시와 XBRL 기업 데이터를 제공하는 공식 API를 사용할 수 있습니다.
- DART Open API: 한국 금융감독원 전자공시 원문 및 공시 목록을 XML/JSON 형태로 활용할 수 있습니다.
- Alpaca: Paper Trading과 Trading API 연결에 적합합니다.
- Finnhub/FMP/Alpha Vantage/Polygon/Tiingo: 뉴스, 재무, 실적, OHLCV, 옵션, ETF 구성 종목, 경제 데이터 확장 후보입니다.
- 한국 주식: 한국투자증권 Open API, KRX 데이터, 네이버/공공 데이터 등을 별도 정책에 맞게 연결해야 합니다.

## Gemini API 설정

1. Google AI Studio에서 API 키를 발급합니다.
2. `.env`에 `GEMINI_API_KEY=...`를 설정합니다.
3. 운영에서는 API 호출을 반드시 서버에서만 수행하고, 클라이언트 JS에 키를 노출하지 않습니다.
4. 사용량 제한, 사용자별 쿼터, 비용 알림, 프롬프트 로깅 최소화 정책을 추가하세요.

## 브로커 API 연동 설계

기본 원칙은 “모의거래와 실제거래의 완전 분리”입니다.

- 기본 모드: Paper Trading only
- 실제 주문: `ENABLE_LIVE_TRADING=true`와 별도 브로커 확인 절차가 모두 충족될 때만 활성화
- UI: 주문 패널에 `PAPER` 또는 `LIVE` 뱃지를 강제 표시
- API: `/api/order`는 기본적으로 실제 주문을 보내지 않음
- 확장 위치: `server/server.js`의 `/api/order` 분기를 별도 `broker/` 모듈로 분리 권장

연동 후보:

- Alpaca: Paper Trading, 미국 주식/옵션/크립토 API
- Interactive Brokers: 고급 투자자용 TWS/Gateway 연동
- 한국투자증권 Open API: 한국 주식 및 일부 해외주식 주문/잔고 조회

## 로그인/보안 설계

현재 MVP는 로컬 JSON 저장 기반입니다. 운영 서버에서는 다음 구조로 교체해야 합니다.

- DB: PostgreSQL 또는 MySQL
- 비밀번호: Argon2id 또는 bcrypt
- 세션: Redis 기반 서버 세션 또는 보안 JWT
- HTTPS: Nginx/Caddy/Cloudflare TLS 적용
- API 키: 서버 DB에 암호화 저장, 복호화 키는 환경변수/KMS에서 관리
- 클라이언트 노출 금지: 모든 외부 API 키는 서버에서만 사용
- 로그: API 키, 주문 파라미터, 개인정보 마스킹
- 권한: 사용자별 포트폴리오/설정/키 접근 분리

## 레이아웃 커스터마이징

- 좌측/우측 패널 폭: 경계선을 드래그하여 조절
- 박스 크기: 박스 우하단 핸들로 조절
- 사용자 설정: 로그인 후 `/api/settings`에 저장
- 운영 확장: GridStack.js, React Grid Layout, GoldenLayout 같은 전문 레이아웃 엔진 도입 권장

## 운영 서버 배포

1. 도메인 준비
2. 서버에 Docker 설치
3. `.env` 작성
4. `docker compose up -d --build`
5. Nginx/Caddy로 HTTPS 리버스 프록시 구성
6. 방화벽에서 80/443만 공개
7. 로그/백업/키 회전 정책 적용

예시 Nginx:

```nginx
server {
  listen 443 ssl http2;
  server_name terminal.example.com;
  ssl_certificate /etc/letsencrypt/live/terminal.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/terminal.example.com/privkey.pem;
  location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}
```

## 제한 사항

이 ZIP은 “실행 가능한 MVP/프로토타입”입니다. Bloomberg/FactSet 수준의 완성형 터미널이 아니라, 데이터 상태 정책·로그인·포트폴리오·차트·공시·뉴스·AI·브로커 분리 구조를 검증하기 위한 출발점입니다.
