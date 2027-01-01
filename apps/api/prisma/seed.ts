import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import * as argon2 from 'argon2';
import { parseCaseBody } from '../src/common/case-body.js';
import { toSkillKeys } from '../src/common/skill-keys.js';
import { type Prisma, PrismaClient } from '../src/generated/prisma/client.js';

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
    jobRole: 'PLANNING' as const,
    jobDetail: 'operations',
    headline: '동아리 첫 전시를 열었어요',
    skills: ['일정 관리', '노션', '설문 설계'],
    isPublished: true,
    case: {
      title: '동아리 첫 전시 준비',
      problem:
        '사진 동아리에서 처음으로 전시를 열기로 했는데, 해 본 사람이 없어 할 일이 정리되지 않았습니다.',
      decision:
        '날짜부터 정하면 빠뜨리는 일이 생길 것 같아 장소, 작품, 홍보로 나눠 담당과 마감을 적었습니다. 인화는 늦어질 수 있어 가장 먼저 시작했습니다.',
      result:
        '예정한 날에 전시를 열었습니다. 홍보는 더 일찍 시작해야 한다는 것을 배웠습니다.',
      myRole: '전체 일정과 장소 섭외를 맡았습니다.',
    },
  },
  {
    key: 'b',
    displayName: '지호',
    jobRole: 'DESIGN' as const,
    jobDetail: 'editorial',
    headline: '헷갈리던 메뉴판을 한눈에 보이게 했어요',
    skills: ['피그마', '일러스트레이터'],
    isPublished: true,
    case: {
      title: '카페 메뉴판 다시 만들기',
      problem:
        '아르바이트하던 카페에서 손님들이 따뜻한 음료와 차가운 음료의 가격을 자주 다시 물었습니다.',
      decision:
        '글씨만 키우면 칸이 더 빽빽해질 것 같았습니다. 손님이 고르는 순서대로 종류를 묶고 가격 위치를 한 줄로 맞췄습니다.',
      result: '주문대에서 가격을 다시 묻는 일이 눈에 띄게 줄었습니다.',
      myRole:
        '시안과 인쇄 파일을 만들었습니다. 메뉴 구성과 가격은 사장님이 정했습니다.',
    },
  },
  {
    key: 'c',
    displayName: '현우',
    jobRole: 'HR_ADMIN' as const,
    jobDetail: 'general-affairs',
    headline: '동아리 총무로 회비를 관리해 봤어요',
    skills: ['엑셀', '문서 작성'],
    isPublished: false,
    case: {
      title: '한 학기 회비 관리',
      problem: '총무를 처음 맡았고 이전 기록은 메모로만 남아 있었습니다.',
      decision:
        '기억에 의존하면 잔액이 어긋날 것 같아, 돈을 받거나 쓴 날 바로 적는 표를 만들고 영수증을 함께 모았습니다.',
      result:
        '학기 말에 사용 내역을 부원에게 보여줄 수 있었습니다. 현금은 따로 확인해야 한다는 것을 배웠습니다.',
      myRole: '회비 기록과 정산을 맡았습니다.',
    },
  },
  {
    key: 'd',
    displayName: '서윤',
    jobRole: 'MARKETING' as const,
    jobDetail: 'social-marketer',
    headline: '학과 행사 SNS 계정을 운영해 봤어요',
    skills: ['인스타그램', '캔바', '글쓰기'],
    isPublished: true,
    case: {
      title: '학과 행사 알리기',
      problem:
        '학과 행사 계정을 맡았는데 게시물을 올려도 같은 질문이 댓글에 반복됐습니다.',
      decision:
        '게시물을 더 자주 올리기보다 질문을 모았습니다. 장소와 시간을 찾기 어렵다는 것을 보고 첫 장에 날짜, 장소, 신청 방법을 넣었습니다.',
      result:
        '같은 질문이 줄었습니다. 꾸미기 전에 필요한 정보가 먼저 보여야 한다는 것을 배웠습니다.',
      myRole: '게시물 기획과 문구를 맡았습니다. 사진은 학과 친구가 찍었습니다.',
    },
  },
  {
    key: 'e',
    displayName: '도윤',
    jobRole: 'SALES' as const,
    jobDetail: 'sales-management',
    headline: '축제 부스에서 직접 팔아 봤어요',
    skills: ['고객 응대', '상품 설명', '엑셀'],
    isPublished: true,
    case: {
      title: '축제 부스 판매',
      problem:
        '동아리에서 만든 엽서를 축제에서 팔았는데, 구경만 하고 지나가는 사람이 많았습니다.',
      decision:
        '가격을 낮추기 전에 무엇을 보고 멈추는지 지켜봤습니다. 직접 써 본 예시를 앞에 놓고, 누구에게 줄 것인지 먼저 물었습니다.',
      result:
        '멈춰 서서 고르는 사람이 늘었습니다. 설명보다 먼저 듣는 것이 낫다는 것을 배웠습니다.',
      myRole: '진열과 손님 응대, 판매 기록을 맡았습니다.',
    },
  },
  {
    key: 'f',
    displayName: '하은',
    jobRole: 'SERVICE' as const,
    jobDetail: 'cs',
    headline: '반복되던 환불 문의를 줄였어요',
    skills: ['고객 응대', '엑셀', '문서 작성'],
    isPublished: true,
    case: {
      title: '환불 안내 문구 고치기',
      problem:
        '인턴으로 일한 곳에서 환불이 언제 되는지 묻는 문의가 계속 들어왔습니다.',
      decision:
        '답을 빨리 보내는 것만으로는 문의가 줄지 않았습니다. 문의를 모아 보니 결제 수단마다 걸리는 날이 다른 것을 몰라서였고, 신청 완료 화면에 그 내용을 넣자고 제안했습니다.',
      result: '같은 내용을 다시 묻는 문의가 줄었습니다.',
      myRole:
        '문의 분류와 안내 문구 초안을 맡았습니다. 화면 반영은 담당 팀이 했습니다.',
    },
  },
  {
    key: 'g',
    displayName: '유진',
    jobRole: 'LOGISTICS' as const,
    jobDetail: 'warehouse',
    headline: '자꾸 틀리던 택배 포장을 바로잡았어요',
    skills: ['재고 확인', '엑셀', '검수'],
    isPublished: true,
    case: {
      title: '출고 전 상품 확인',
      problem:
        '물류센터에서 아르바이트할 때 색상만 다른 상품이 바뀌어 나가는 일이 있었습니다.',
      decision:
        '더 천천히 보자고 하는 것만으로는 부족해 보였습니다. 비슷한 상품이 바로 옆 칸에 있는 것이 원인이라고 보고, 칸을 떨어뜨리고 색 이름표를 붙이자고 제안했습니다.',
      result: '같은 상품이 바뀌어 다시 들어오는 일이 줄었습니다.',
      myRole:
        '실수 기록 정리와 이름표 붙이기를 맡았습니다. 칸 배치는 담당자가 정했습니다.',
    },
  },
  {
    key: 'h',
    displayName: '시우',
    jobRole: 'EDUCATION' as const,
    jobDetail: 'instructor',
    headline: '중학생 수학 멘토링을 해 봤어요',
    skills: ['수업 준비', '설명하기', '한글'],
    isPublished: true,
    case: {
      title: '주 1회 수학 멘토링',
      problem:
        '멘토링에서 만난 학생이 계산은 맞는데 긴 문제가 나오면 손을 대지 못했습니다.',
      decision:
        '문제를 더 풀리기 전에 소리 내어 읽게 해 보니 무엇을 묻는지에서 막혔습니다. 묻는 것에 밑줄을 긋고 아는 것을 먼저 적게 했습니다.',
      result:
        '긴 문제도 스스로 식을 세워 보기 시작했습니다. 설명하기 전에 어디서 막히는지 봐야 한다는 것을 배웠습니다.',
      myRole: '수업 방식을 정하고 연습지를 만들었습니다.',
    },
  },
  {
    key: 'i',
    displayName: '예린',
    jobRole: 'DEVELOPMENT' as const,
    jobDetail: 'backend',
    headline: '두 번 들어가던 신청을 한 번으로 막았어요',
    skills: ['TypeScript', 'NestJS', 'PostgreSQL'],
    isPublished: true,
    case: {
      title: '스터디 중복 신청 방지',
      problem:
        '개인 프로젝트에서 신청 버튼을 빠르게 두 번 누르면 신청이 두 건 생겼습니다.',
      decision:
        '버튼을 잠그는 것만으로는 다시 보낸 요청을 못 막아서, 한 사람이 같은 스터디에 한 번만 저장되도록 DB에도 제약을 걸었습니다.',
      result: '같은 요청이 반복돼도 신청은 한 건만 남습니다.',
      myRole: '신청 화면과 API를 모두 만들었습니다.',
    },
  },
];

/** 가상 주소라 인증번호를 받을 수 없어서 이미 인증한 것으로 넣는다. */
const verify = (userId: string, email: string) =>
  prisma.verifiedEmail.upsert({
    where: { userId_email: { userId, email } },
    update: {},
    create: { userId, email },
  });

const passwordHash = await argon2.hash(SAMPLE_PASSWORD);

/** 샘플 경험을 에디터로 쓴 글과 같은 모양으로 바꾼다. */
function toCase({
  title,
  problem,
  decision,
  result,
  myRole,
}: (typeof samples)[number]['case']) {
  const node = (type: string, text: string) => ({
    type,
    content: [{ type: 'text', text }],
  });
  const sections = [
    ['상황', problem],
    ['한 일', decision],
    ['결과', result],
    ['맡은 부분', myRole],
  ];
  const { content, excerpt } = parseCaseBody({
    type: 'doc',
    content: sections.flatMap(([heading, text]) => [
      node('heading', heading),
      node('paragraph', text),
    ]),
  });
  return {
    title,
    excerpt,
    body: { type: 'doc', content } as unknown as Prisma.InputJsonObject,
  };
}

for (const { key, case: sample, ...card } of samples) {
  const problemCase = toCase(sample);
  const number = key.charCodeAt(0) - 'a'.charCodeAt(0) + 1;
  const id = `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
  const contactEmail = `sample-${key}@example.com`;
  const data = { ...card, contactEmail, skillKeys: toSkillKeys(card.skills) };
  const { userId } = await prisma.candidate.upsert({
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
  await verify(userId, contactEmail);
}

const sampleCompany = {
  name: '샘플 회사',
  intro:
    '동네 가게가 예약과 단골을 쉽게 관리하도록 돕는 서비스를 만들어요. 열두 명이 함께 일해요.',
  location: '서울 성동구',
  website: 'https://example.com',
};
const company = await prisma.user.upsert({
  where: { email: 'sample-company@example.com' },
  update: { company: { update: sampleCompany } },
  create: {
    email: 'sample-company@example.com',
    passwordHash,
    role: 'COMPANY',
    company: { create: sampleCompany },
  },
});
await verify(company.id, 'sample-company@example.com');
const sampleVerification = {
  businessNumber: '0000000000',
  officialName: '샘플 회사',
  workEmail: 'sample-company@example.com',
  isTaxChecked: false,
  status: 'APPROVED' as const,
};
await prisma.company.update({
  where: { userId: company.id },
  data: {
    verification: {
      upsert: { update: sampleVerification, create: sampleVerification },
    },
  },
});

const admin = await prisma.user.upsert({
  where: { email: 'sample-admin@example.com' },
  update: { isAdmin: true },
  create: {
    email: 'sample-admin@example.com',
    passwordHash,
    role: 'CANDIDATE',
    isAdmin: true,
  },
});
await verify(admin.id, 'sample-admin@example.com');
await prisma.$disconnect();
console.log(
  `샘플 지원자 ${samples.length}명, 샘플 기업, 샘플 운영자 준비 완료`,
);
