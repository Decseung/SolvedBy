import { JOB_DETAILS } from '../src/common/job-details.js';
import { JobRole } from '../src/generated/prisma/enums.js';

// 화면과 API는 따로 빌드돼서 목록을 하나로 합치지 않았다. 대신 어긋나면 여기서 실패한다.
it('화면의 직무와 세부 직무 코드가 API와 같다', async () => {
  const file = new URL('../../web/src/lib/job-role.ts', import.meta.url).href;
  const web = (await import(/* @vite-ignore */ file)) as {
    JOB_ROLES: Record<string, string>;
    JOB_DETAILS: Record<string, Record<string, string>>;
  };
  expect(Object.keys(web.JOB_ROLES)).toEqual(Object.values(JobRole));
  const webCodes = Object.entries(web.JOB_DETAILS).map(([role, details]) => [
    role,
    Object.keys(details),
  ]);
  expect(Object.fromEntries(webCodes)).toEqual(JOB_DETAILS);
});
