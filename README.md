# SolvedBy

모든 직무의 신입이 이력 대신 **해본 일**을 카드로 올리고, 기업이 먼저 오퍼를 보내는 서비스. 학교, 아르바이트, 인턴, 동아리, 개인 프로젝트에서 해결했거나 해본 일이면 됩니다. 카드에는 무엇을 했고 무엇이 달라졌는지(또는 배웠는지)를 적습니다.

- `apps/api`: NestJS + Prisma + PostgreSQL
- `apps/web`: Next.js + Tailwind CSS

## 실행
Docker Desktop을 켠 뒤:

```powershell
docker compose up -d --wait
cd apps/api
npm install
copy .env.example .env   # 그다음 JWT_SECRET 채우기
npx prisma migrate dev
npm run db:generate
npm run db:seed
npm run start:dev
```

다른 터미널에서 화면을 켠다.

```powershell
cd apps/web
npm install
copy .env.example .env.local
npm run dev
```

`http://localhost:3000`에서 확인한다. 샘플 카드의 이름과 내용은 모두 가상이다. 테스트는 DB가 켜진 상태에서 `npm test`.

샘플 계정: 지원자 `sample-a@example.com`, 기업 `sample-company@example.com`. 비밀번호는 둘 다 `solvedby-sample`.

## 배포 전에
- `API_URL`은 화면을 빌드할 때도 있어야 한다. `/api`, `/auth`를 넘길 주소가 빌드할 때 정해진다.
- 앞단 프록시가 없으면 모든 방문자가 로그인·가입 횟수 제한(1분 10회)을 함께 쓴다. nginx 등에서 `X-Forwarded-For`를 새로 쓰게 하고 웹의 `TRUST_FORWARDED_FOR`와 API의 `TRUST_PROXY`를 설정한다.
- 이메일 인증, 비밀번호 찾기, 기업 확인, 오퍼 알림이 아직 없다.

## 진행
- [x] 1. 서버·DB 기반, 지원자 카드 목록·상세
- [x] 2. 회원가입·로그인 (지원자/기업)
- [x] 3. 내 카드 작성·수정·공개
- [x] 4. 오퍼 보내기·수락·거절, 수락 후 연락처 공개
- [x] 5. 랜딩, 카드 목록·상세 화면
- [x] 6. 로그인, 내 카드, 오퍼 화면
