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
copy .env.example .env   # 그다음 JWT_SECRET 채우기 (소셜 로그인은 아래 참고)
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

`http://localhost:3000`에서 확인한다. 샘플 카드의 이름과 내용은 모두 가상이다. 테스트는 DB가 켜진 상태에서 `npm test`. 개발 DB 옆에 테스트 전용 DB(`solvedby_test`)를 만들어 쓴다.

샘플 계정: 지원자 `sample-a@example.com`, 기업 `sample-company@example.com`. 비밀번호는 둘 다 `solvedby-sample`.

## 회사 소개와 근무 조건
기업은 **내 회사** 화면에 회사 소개를 적어야 오퍼를 보낼 수 있다. 오퍼에는 고용 형태, 근무지, 급여를 꼭 적고, 지원자는 받은 오퍼에서 조건과 회사 소개를 함께 본다. 급여는 DB에 원 단위로 저장한다. 회사 소개를 고치면 이미 보낸 오퍼에도 바뀐 내용이 보이고, 근무 조건은 보낸 뒤에 바꿀 수 없다.

## 알림 메일
오퍼가 왔을 때와 답할 기한이 3일 남았을 때는 지원자에게, 수락하거나 거절했을 때는 기업에 메일을 보낸다. 개발할 때는 실제로 보내지 않고 가짜 우체통(Mailpit)에 모은다. `docker compose up -d --wait`로 함께 켜지고, **http://localhost:8025** 에서 볼 수 있다.

이미 쓰던 `apps/api/.env`가 있으면 `.env.example`의 `SMTP_URL`과 `MAIL_FROM`을 옮겨 적는다. `SMTP_URL`을 비우면 메일을 보내지 않고 DB의 `OfferMail` 표에 쌓아 두며, 나중에 채우면 그때까지 쌓인 메일을 보낸다.

보내지 못하면 간격을 늘려 가며 다섯 번까지 시도하고, 그래도 안 되면 `OfferMail`에 `FAILED`로 남긴다.

## 이메일 인증
알림 메일은 본인 것으로 확인된 주소로만 보낸다. 가입과 카드 작성은 인증 없이 할 수 있고, 지원자는 **카드를 공개할 때**, 기업은 **오퍼를 보낼 때** 인증이 필요하다.

- 메일로 받은 6자리 번호를 화면에 적는다. 번호는 10분 동안 쓸 수 있고 5번 틀리면 새로 받아야 한다. 1분에 한 번, 하루에 10번까지 받을 수 있다.
- 구글·카카오·깃허브가 확인해 준 이메일은 번호를 묻지 않는다. 카카오처럼 이메일을 주지 않았거나 카드에 다른 이메일을 적었으면 인증해야 한다.
- 개발할 때 번호는 **http://localhost:8025** 에서 본다. `SMTP_URL`이 비어 있으면 번호를 받을 수 없어서 카드 공개와 오퍼 보내기를 할 수 없다. 샘플 계정은 이미 인증돼 있다.

## 비밀번호 찾기
로그인 화면의 **비밀번호를 잊었어요**에서 이메일을 적으면 재설정 링크를 보낸다. 링크는 30분 동안 한 번만 쓸 수 있고, 비밀번호를 바꾸면 모든 기기에서 로그아웃된다. 이미 받은 출입증(access token)은 길게는 15분까지 남을 수 있다.

가입하지 않은 이메일을 적어도 화면은 똑같이 답한다. 비밀번호가 없는 소셜 계정에는 링크 대신 어느 계정으로 로그인하면 되는지 알려준다. 메일을 보내지 못한 기록은 서버 로그에만 남는다.

## 내 계정
`/me/account`에서 비밀번호를 바꾸고, 소셜 계정을 연결하거나 끊고, 로그아웃과 탈퇴를 한다.

- 비밀번호를 바꾸면 지금 쓰는 기기만 남고 다른 기기는 로그아웃된다.
- 이메일로 가입한 사람도 소셜 계정을 연결하면 그 계정으로 로그인할 수 있다. 자동으로 합치지 않고, 로그인한 본인이 직접 연결해야 한다. 하나 남은 로그인 방법은 끊을 수 없다.
- 탈퇴하면 카드나 회사 소개, 주고받은 오퍼까지 DB에서 바로 지워진다. 되돌릴 수 없다.

## 소셜 로그인 켜기
설정하지 않아도 서버는 켜지고 이메일 로그인은 그대로 된다. 쓰고 싶은 곳만 골라 설정하면 된다. 각 사이트에서 앱을 만들어 **아이디와 비밀 키** 두 값을 받고, **콜백 주소**(로그인이 끝나고 돌아올 주소)를 등록한다. 콜백 주소는 한 글자도 다르면 안 된다. 내 컴퓨터에서 쓸 주소는 `https`가 아니라 `http`이고, 끝에 `/`를 붙이지 않는다.

> **비밀 키는 `apps/api/.env`에만 적는다.** 이 파일은 git에 올라가지 않는다. `.env.example`, 코드, PR, 이슈, 채팅에는 적지 않는다. 실수로 올렸다면 글을 지우는 것으로는 부족하다. 각 사이트에서 키를 새로 만들고 옛 키를 없앤다.

### 구글
1. [Google Cloud Console](https://console.cloud.google.com/)에서 프로젝트를 만들고 **Google 인증 플랫폼**(Google Auth Platform)을 연다.
2. **브랜딩**(Branding)에 앱 이름과 이메일을 적는다. **대상**(Audience)은 외부로 고르고, 테스트 상태라면 로그인해 볼 구글 계정을 테스트 사용자에 넣는다.
3. **클라이언트**(Clients) → 클라이언트 만들기 → **웹 애플리케이션**을 고른다.
4. **승인된 리디렉션 URI**에 `http://localhost:3000/auth/oauth/google/callback`을 넣는다.
5. 클라이언트 ID는 `GOOGLE_CLIENT_ID`, 보안 비밀번호는 `GOOGLE_CLIENT_SECRET`에 적는다. 보안 비밀번호는 **만들 때 한 번만** 보인다.

### 카카오
1. [카카오디벨로퍼스](https://developers.kakao.com/console/app)에서 앱을 만든다.
2. **[카카오 로그인] → [사용 설정]**의 상태를 ON으로 바꾼다.
3. **[앱] → [플랫폼 키] → [REST API 키]**의 **리다이렉트 URI**에 `http://localhost:3000/auth/oauth/kakao/callback`을 넣는다.
4. REST API 키는 `KAKAO_CLIENT_ID`, 같은 화면의 **클라이언트 시크릿**은 `KAKAO_CLIENT_SECRET`에 적는다.
5. (선택) 이메일도 받으려면 비즈 앱으로 바꾼 뒤 **[카카오 로그인] → [동의항목]**에서 카카오계정(이메일)을 켠다. 켜지 않아도 로그인은 된다.

### 깃허브
1. 프로필 사진 → **Settings → Developer settings → OAuth apps → New OAuth App**을 누른다.
2. **Homepage URL**은 `http://localhost:3000`, **Authorization callback URL**은 `http://localhost:3000/auth/oauth/github/callback`으로 적고 등록한다.
3. Client ID는 `GITHUB_CLIENT_ID`에 적는다. **Generate a new client secret**으로 만든 값은 `GITHUB_CLIENT_SECRET`에 적는다.

`.env`를 저장했으면 API 서버를 껐다 켠다. 꺼져 있는 소셜 로그인은 서버를 켤 때 로그에 나온다.

자주 나는 오류: `redirect_uri_mismatch`나 `KOE006`은 등록한 콜백 주소가 다르다는 뜻이다. 구글은 바꾼 주소가 적용되기까지 몇 분에서 몇 시간이 걸릴 수 있다.

## 배포 전에
- 소셜 로그인: 배포용 앱을 따로 만들고 콜백 주소를 `https://<실제 주소>/auth/oauth/<google|kakao|github>/callback`으로 등록한다. API의 `WEB_ORIGIN`도 같은 주소로 바꾼다. 구글은 대상(Audience)에서 앱을 게시해야 누구나 로그인할 수 있다.
- API는 `NODE_ENV=production`으로 켠다. 그래야 로그인 쿠키가 https에서만 오간다.
- 프록시와 서버의 접속 기록에 콜백 주소의 `?code=...`가 남지 않게 한다. `/auth/oauth/`는 물음표 뒤를 빼고 기록한다.
- `API_URL`은 화면을 빌드할 때도 있어야 한다. `/api`, `/auth`를 넘길 주소가 빌드할 때 정해진다.
- 앞단 프록시가 없으면 모든 방문자가 로그인·가입 횟수 제한(1분 10회)을 함께 쓴다. nginx 등에서 `X-Forwarded-For`를 새로 쓰게 하고 웹의 `TRUST_FORWARDED_FOR`와 API의 `TRUST_PROXY`를 설정한다.
- 알림 메일: 발송 서비스에서 보내는 도메인을 인증하고 `SMTP_URL`과 `MAIL_FROM`을 바꾼다.
- 기업 확인(사업자 확인)과 신고 기능, 개인정보 처리방침이 아직 없다.

## 진행
- [x] 1. 서버·DB 기반, 지원자 카드 목록·상세
- [x] 2. 회원가입·로그인 (지원자/기업)
- [x] 3. 내 카드 작성·수정·공개
- [x] 4. 오퍼 보내기·수락·거절, 수락 후 연락처 공개
- [x] 5. 랜딩, 카드 목록·상세 화면
- [x] 6. 로그인, 내 카드, 오퍼 화면
- [x] 7. 세부 직무, 구글·카카오·깃허브 로그인, 로그인·가입 화면 새 디자인
- [x] 8. 오퍼 알림 메일
- [x] 9. 이메일 인증
- [x] 10. 비밀번호 찾기와 재설정
- [x] 11. 회사 소개, 오퍼 근무 조건
- [x] 12. 내 계정: 비밀번호 변경, 소셜 계정 연결, 탈퇴
