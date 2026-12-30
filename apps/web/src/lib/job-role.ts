export const JOB_ROLES = {
  FRONTEND: "프론트엔드",
  BACKEND: "백엔드",
  FULLSTACK: "풀스택",
  MOBILE: "모바일",
  DATA: "데이터",
} as const;

export type JobRole = keyof typeof JOB_ROLES;

export const isJobRole = (value: unknown): value is JobRole =>
  typeof value === "string" && Object.hasOwn(JOB_ROLES, value);
