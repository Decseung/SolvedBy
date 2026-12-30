import 'dotenv/config';
import * as argon2 from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

// 누구나 아는 비밀번호로 계정을 만들기 때문에 실제 서비스에서는 실행하지 않는다.
if (process.env.NODE_ENV === 'production') {
  throw new Error('샘플 데이터는 개발 환경에서만 넣을 수 있습니다.');
}
const SAMPLE_PASSWORD = 'solvedby-sample';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

// 화면 개발용 가상 인물이다. id를 고정해 여러 번 실행해도 중복되지 않는다.
const samples = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    displayName: '샘플 지원자 A',
    jobRole: 'FRONTEND' as const,
    headline: '입력하던 글이 사라지는 문제를 해결했어요',
    skills: ['React', 'TypeScript'],
    contactEmail: 'sample-a@example.com',
    isPublished: true,
    case: {
      title: '작성 중인 글 자동 저장',
      problem: '새로고침하면 작성하던 글이 사라졌습니다.',
      decision: '입력이 멈춘 뒤 브라우저에 임시 저장하도록 했습니다.',
      result: '새로고침해도 이어서 작성할 수 있습니다.',
      myRole: '저장 로직과 복구 화면 구현',
    },
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    displayName: '샘플 지원자 B',
    jobRole: 'BACKEND' as const,
    headline: '같은 주문이 두 번 들어가는 문제를 막았어요',
    skills: ['NestJS', 'PostgreSQL', 'TypeScript'],
    contactEmail: 'sample-b@example.com',
    isPublished: true,
    case: {
      title: '중복 주문 방지',
      problem: '버튼을 빠르게 두 번 누르면 주문이 두 건 생겼습니다.',
      decision: '요청마다 고유 번호를 붙이고 DB에서 중복을 막았습니다.',
      result: '같은 요청이 반복돼도 주문은 한 건만 생깁니다.',
      myRole: '주문 API와 DB 제약 설계',
    },
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    displayName: '샘플 지원자 C (비공개)',
    jobRole: 'MOBILE' as const,
    headline: '아직 작성 중인 카드예요',
    skills: ['React Native'],
    contactEmail: 'sample-c@example.com',
    isPublished: false,
    case: {
      title: '작성 중',
      problem: '작성 중',
      decision: '작성 중',
      result: '작성 중',
      myRole: '작성 중',
    },
  },
];

const passwordHash = await argon2.hash(SAMPLE_PASSWORD);

for (const { case: problemCase, ...candidate } of samples) {
  await prisma.candidate.upsert({
    where: { id: candidate.id },
    update: {},
    create: {
      ...candidate,
      cases: { create: problemCase },
      user: {
        connectOrCreate: {
          where: { email: candidate.contactEmail },
          create: {
            email: candidate.contactEmail,
            passwordHash,
            role: 'CANDIDATE',
          },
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
