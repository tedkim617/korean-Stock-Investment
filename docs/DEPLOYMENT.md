# 배포 문서

## 로컬

```bash
node server/server.js
```

## Docker

```bash
cp .env.example .env
docker compose up --build -d
```

## 운영 체크리스트

- HTTPS 적용
- `SESSION_SECRET`, `API_KEY_ENCRYPTION_SECRET` 교체
- DB를 JSON에서 PostgreSQL로 이전
- API 키 서버사이드 보관
- 실제 주문 기능은 별도 승인 플로우와 2단계 확인 적용
- 로그에서 개인정보와 API 키 마스킹
- 백업/복구 정책 수립
