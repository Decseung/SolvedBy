import 'dotenv/config';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from 'vitest/config';

// 개발 DB 옆에 테스트 전용 DB를 둔다. 켜 둔 개발 서버가 테스트 메일을 가져가거나,
// 테스트가 개발 데이터를 건드리지 않게 한다.
const url = new URL(process.env.DATABASE_URL!);
url.pathname += '_test';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    // 비밀번호 해시는 일부러 무거워서, 컴퓨터가 바쁘면 기본값 5초를 넘기도 한다.
    testTimeout: 20_000,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    globalSetup: './test/global-setup.ts',
    // 비워서 테스트 중에는 메일이 저절로 나가거나 진짜 국세청에 묻지 않게 한다.
    env: {
      DATABASE_URL: url.toString(),
      SMTP_URL: '',
      NTS_API_KEY: '',
      UPLOAD_DIR: join(tmpdir(), 'solvedby-test-uploads'),
    },
  },
});
