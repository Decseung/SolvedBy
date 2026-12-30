import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import * as argon2 from 'argon2';
import { toSkillKeys } from '../src/common/skill-keys.js';
import { PrismaClient } from '../src/generated/prisma/client.js';

// 누구나 아는 비밀번호로 계정을 만들기 때문에 실제 서비스에서는 실행하지 않는다.
if (process.env.NODE_ENV === 'production') {
  throw new Error('샘플 데이터는 개발 환경에서만 넣을 수 있습니다.');
}
const SAMPLE_PASSWORD = 'solvedby-sample';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

// 화면 개발용 가상 인물이다. key로 id와 이메일을 고정해 여러 번 실행해도 중복되지 않는다.
const samples = [
  {
    key: 'a',
    displayName: '민서',
    jobRole: 'FRONTEND' as const,
    headline: '새로고침하면 사라지던 글을 지켰어요',
    skills: ['React', 'TypeScript'],
    isPublished: true,
    case: {
      title: '작성 중인 글 자동 저장',
      problem:
        '긴 글을 쓰다가 새로고침하면 내용이 모두 사라졌습니다. 다시 쓰지 않고 나가는 사람도 있었습니다.',
      decision:
        '서버에 저장하면 완성되지 않은 글이 쌓여서, 입력이 멈춘 뒤 브라우저에 임시로 저장하도록 했습니다.',
      result: '새로고침해도 쓰던 곳부터 이어서 쓸 수 있습니다.',
      myRole:
        '임시 저장과 복구 안내 화면을 만들었습니다. 글 등록 API는 팀원이 만들었습니다.',
    },
  },
  {
    key: 'b',
    displayName: '지호',
    jobRole: 'BACKEND' as const,
    headline: '두 번 들어가던 주문을 한 번으로 만들었어요',
    skills: ['NestJS', 'PostgreSQL', 'TypeScript'],
    isPublished: true,
    case: {
      title: '중복 주문 방지',
      problem: '결제 버튼을 빠르게 두 번 누르면 주문이 두 건 생겼습니다.',
      decision:
        '버튼을 막는 것만으로는 느린 통신에서 다시 보내는 요청을 못 막아서, 요청마다 고유 번호를 붙이고 DB에서 중복을 막았습니다.',
      result: '같은 요청이 반복돼도 주문은 한 건만 생깁니다.',
      myRole: '주문 API와 DB 제약을 맡았습니다.',
    },
  },
  {
    key: 'c',
    displayName: '작성 중',
    jobRole: 'MOBILE' as const,
    headline: '아직 작성 중인 카드예요',
    skills: ['React Native'],
    isPublished: false,
    case: {
      title: '작성 중',
      problem: '작성 중',
      decision: '작성 중',
      result: '작성 중',
      myRole: '작성 중',
    },
  },
  {
    key: 'd',
    displayName: '서윤',
    jobRole: 'MOBILE' as const,
    headline: '키보드에 가려지던 입력 칸을 올렸어요',
    skills: ['React Native', 'Expo'],
    isPublished: true,
    case: {
      title: '채팅 입력 칸 위치',
      problem:
        '일부 안드로이드 기기에서 키보드가 올라오면 채팅 입력 칸이 가려졌습니다.',
      decision:
        '기기마다 여백을 정해 두는 대신, 키보드 높이를 받아 입력 칸이 함께 움직이게 했습니다.',
      result: '키보드 높이가 달라도 입력 칸이 항상 바로 위에 보입니다.',
      myRole: '채팅 화면 전체를 혼자 만들었습니다.',
    },
  },
  {
    key: 'e',
    displayName: '도윤',
    jobRole: 'BACKEND' as const,
    headline: '목록을 열 때마다 백 번 부르던 조회를 줄였어요',
    skills: ['Java', 'Spring', 'MySQL'],
    isPublished: true,
    case: {
      title: '게시글 목록 조회',
      problem:
        '게시글 50개를 보여줄 때 작성자를 한 명씩 따로 조회해 쿼리가 101번 나갔습니다.',
      decision:
        '캐시를 먼저 붙이면 원인이 가려질 것 같아, 필요한 작성자를 한 번에 가져오도록 바꿨습니다.',
      result: '목록 한 번에 나가는 쿼리가 101번에서 2번으로 줄었습니다.',
      myRole: '쿼리 기록을 보고 원인을 찾아 조회 코드를 고쳤습니다.',
    },
  },
  {
    key: 'f',
    displayName: '하은',
    jobRole: 'DATA' as const,
    headline: '날짜가 하루씩 밀리던 통계를 바로잡았어요',
    skills: ['Python', 'SQL', 'Airflow'],
    isPublished: true,
    case: {
      title: '일별 집계 기준 시간',
      problem: '새벽 주문이 전날 매출로 잡혀 일별 통계가 실제와 달랐습니다.',
      decision:
        '집계가 끝난 숫자를 고치지 않고, 원본 시간을 한국 시간으로 바꾼 뒤 날짜를 나누도록 순서를 바꿨습니다.',
      result: '일별 합계가 주문 원장과 일치합니다.',
      myRole: '원인 분석과 집계 쿼리 수정을 맡았습니다.',
    },
  },
  {
    key: 'g',
    displayName: '유진',
    jobRole: 'FRONTEND' as const,
    headline: '키보드만으로 끝까지 예약할 수 있게 했어요',
    skills: ['Vue', 'JavaScript'],
    isPublished: true,
    case: {
      title: '예약 달력 접근성',
      problem:
        '날짜 선택 달력을 마우스로만 쓸 수 있어 키보드 사용자는 예약을 끝낼 수 없었습니다.',
      decision:
        '달력을 새로 바꾸기보다 방향키 이동과 현재 위치 안내를 기존 달력에 더했습니다.',
      result: '마우스 없이 날짜 선택부터 예약 완료까지 할 수 있습니다.',
      myRole: '달력 컴포넌트 수정과 화면 낭독기 확인을 맡았습니다.',
    },
  },
  {
    key: 'h',
    displayName: '시우',
    jobRole: 'FULLSTACK' as const,
    headline: '올리다 끊긴 파일을 이어서 받게 했어요',
    skills: ['Next.js', 'Node.js', 'AWS'],
    isPublished: true,
    case: {
      title: '큰 파일 이어 올리기',
      problem:
        '큰 영상을 올리다 인터넷이 끊기면 처음부터 다시 올려야 했습니다.',
      decision:
        '파일을 조각으로 나눠 보내고, 다시 연결되면 서버에 없는 조각만 보내도록 했습니다.',
      result: '연결이 끊겨도 남은 부분부터 이어서 올립니다.',
      myRole: '화면과 업로드 API를 모두 맡았습니다.',
    },
  },
  {
    key: 'i',
    displayName: '예린',
    jobRole: 'BACKEND' as const,
    headline: '한 자리에 두 명이 앉던 예매를 막았어요',
    skills: ['Kotlin', 'Spring', 'Redis'],
    isPublished: true,
    case: {
      title: '좌석 동시 예매',
      problem: '두 사람이 같은 좌석을 동시에 누르면 둘 다 예매에 성공했습니다.',
      decision:
        '서버가 여러 대라 메모리 잠금으로는 부족해서, 좌석마다 짧은 잠금을 걸고 DB에서 한 번 더 확인했습니다.',
      result:
        '동시에 눌러도 한 명만 예매되고 다른 사람은 바로 안내를 받습니다.',
      myRole: '예매 API와 동시 요청 테스트를 만들었습니다.',
    },
  },
];

const passwordHash = await argon2.hash(SAMPLE_PASSWORD);

for (const { key, case: problemCase, ...card } of samples) {
  const number = key.charCodeAt(0) - 'a'.charCodeAt(0) + 1;
  const id = `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
  const contactEmail = `sample-${key}@example.com`;
  const data = { ...card, contactEmail, skillKeys: toSkillKeys(card.skills) };
  await prisma.candidate.upsert({
    where: { id },
    update: { ...data, cases: { deleteMany: {}, create: problemCase } },
    create: {
      ...data,
      id,
      cases: { create: problemCase },
      user: {
        connectOrCreate: {
          where: { email: contactEmail },
          create: { email: contactEmail, passwordHash, role: 'CANDIDATE' },
        },
      },
    },
  });
}

await prisma.user.upsert({
  where: { email: 'sample-company@example.com' },
  update: {},
  create: {
    email: 'sample-company@example.com',
    passwordHash,
    role: 'COMPANY',
    company: { create: { name: '샘플 회사' } },
  },
});
await prisma.$disconnect();
console.log(`샘플 지원자 ${samples.length}명과 샘플 기업 준비 완료`);
