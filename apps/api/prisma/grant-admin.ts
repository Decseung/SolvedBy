import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { normalizeEmail } from '../src/common/email.js';
import { PrismaClient } from '../src/generated/prisma/client.js';

// 운영자를 정하거나 뺀다: npm run admin:grant -- <이메일> [--remove]
const [email, option] = process.argv.slice(2);
if (!email || (option && option !== '--remove')) {
  throw new Error('사용법: npm run admin:grant -- <이메일> [--remove]');
}
const isAdmin = option !== '--remove';
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
const { count } = await prisma.user.updateMany({
  where: { email: normalizeEmail(email) },
  data: { isAdmin },
});
const verified = await prisma.verifiedEmail.count({
  where: { user: { email: normalizeEmail(email) } },
});
await prisma.$disconnect();
if (count === 0) throw new Error('이 이메일로 가입한 회원이 없습니다.');
console.log(isAdmin ? '운영자로 정했습니다.' : '운영자에서 뺐습니다.');
if (isAdmin && verified === 0) {
  console.log('알림 메일을 받으려면 내 계정에서 이메일을 인증해 주세요.');
}
