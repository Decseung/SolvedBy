# SolvedBy

신입 개발자가 이력 대신 **해결한 문제**를 카드로 올리고, 기업이 먼저 오퍼를 보내는 서비스.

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

## 진행
- [x] 1. 서버·DB 기반, 지원자 카드 목록·상세
- [x] 2. 회원가입·로그인 (지원자/기업)
- [x] 3. 내 카드 작성·수정·공개
- [x] 4. 오퍼 보내기·수락·거절, 수락 후 연락처 공개
- [x] 5. 랜딩, 카드 목록·상세 화면
- [ ] 6. 로그인, 내 카드, 오퍼 화면
