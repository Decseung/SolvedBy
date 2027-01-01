import { execSync } from 'node:child_process';
import type { TestProject } from 'vitest/node';

/** 테스트 DB가 없으면 만들고 최신 구조로 맞춘다. */
export default function setup(project: TestProject) {
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, ...project.config.env },
    stdio: 'pipe',
  });
}
