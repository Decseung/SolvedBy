import { ValidateBy, type ValidationArguments } from 'class-validator';
import type { JobRole } from '../generated/prisma/enums.js';

/**
 * 직무마다 고를 수 있는 세부 직무 코드. DB에는 이 코드를 그대로 저장하므로 바꾸거나 지우면 안 된다.
 * 화면에 보이는 이름은 apps/web/src/lib/job-role.ts에 있고, 두 목록이 같은지는 테스트가 확인한다.
 */
export const JOB_DETAILS: Record<JobRole, readonly string[]> = {
  PLANNING: [
    'service-planner',
    'product-manager',
    'business-development',
    'strategy',
    'operations',
    'consultant',
    'game-planner',
  ],
  MARKETING: [
    'content-marketer',
    'performance-marketer',
    'brand-marketer',
    'social-marketer',
    'crm-marketer',
    'ad-planner',
    'pr',
    'merchandiser',
  ],
  DESIGN: [
    'ui-ux',
    'graphic',
    'brand',
    'motion',
    'product-design',
    'editorial',
    'fashion',
    'interior',
  ],
  DEVELOPMENT: [
    'frontend',
    'backend',
    'mobile',
    'data-analyst',
    'data-engineer',
    'ai',
    'infra',
    'security',
    'qa',
    'game',
  ],
  SALES: [
    'b2b',
    'technical',
    'overseas',
    'customer-success',
    'sales-management',
    'medical',
  ],
  SERVICE: [
    'cs',
    'store',
    'store-staff',
    'service-operation',
    'food',
    'travel',
    'beauty',
  ],
  HR_ADMIN: [
    'hr',
    'recruiter',
    'training',
    'labor',
    'general-affairs',
    'office-support',
    'legal',
  ],
  FINANCE: [
    'accounting',
    'finance',
    'tax',
    'investment',
    'insurance',
    'banking',
  ],
  LOGISTICS: [
    'logistics',
    'warehouse',
    'trade',
    'purchasing',
    'distribution',
    'transport',
  ],
  ENGINEERING: [
    'mechanical',
    'electrical',
    'automation',
    'process',
    'quality',
    'production',
    'semiconductor',
    'safety',
  ],
  CONSTRUCTION: [
    'architecture',
    'site-management',
    'civil',
    'interior-construction',
    'facility-management',
  ],
  MEDICAL: [
    'nurse',
    'therapist',
    'pharmacy',
    'clinical-trial',
    'bio-research',
    'hospital-admin',
  ],
  EDUCATION: [
    'instructor',
    'teacher',
    'childcare',
    'education-planning',
    'school-staff',
  ],
  MEDIA: [
    'producer',
    'video-editor',
    'editor',
    'writer',
    'photographer',
    'sound',
    'translation',
    'exhibition-event',
  ],
  PUBLIC: [
    'social-worker',
    'counselor',
    'public-official',
    'public-institution',
    'care',
  ],
  OTHER: [],
};

/** 같은 요청에 들어온 jobRole에 속한 세부 직무인지 검사한다. jobRole이 없으면 거절한다. */
export const IsJobDetail = () =>
  ValidateBy({
    name: 'isJobDetail',
    validator: {
      validate: (value: unknown, args: ValidationArguments) => {
        const { jobRole } = args.object as { jobRole?: unknown };
        return (
          typeof value === 'string' &&
          typeof jobRole === 'string' &&
          Object.hasOwn(JOB_DETAILS, jobRole) &&
          JOB_DETAILS[jobRole as JobRole].includes(value)
        );
      },
      defaultMessage: () => 'jobDetail must belong to jobRole',
    },
  });
