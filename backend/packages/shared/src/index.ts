// ============================================================================
// Topnet Solutions Academy — Shared Package Barrel Export
// ============================================================================

// Route schema keys used by @fastify/swagger (summary, tags, security...)
import './fastify-schema';

// Core infrastructure
export * from './types';
export * from './db';
export * from './redis';
export * from './kafka';

// Validation
export * from './utils/validation';

// Pagination
export * from './utils/pagination';

// Audit
export * from './utils/audit';

// Email (Postmark)
export * from './utils/email';

// Crypto (payment provider secret encryption)
export * from './utils/crypto';

// Lesson content access and quiz scoring
export * from './utils/lesson-access';

// Fastify plugins (register with fastify.register())
export { default as authPlugin } from './plugins/auth';
export { default as tenantScopePlugin } from './plugins/tenant-scope';
export { default as metricsPlugin } from './plugins/metrics';
export type { TenantFilterResult } from './plugins/tenant-scope';
export { default as rateLimitPlugin } from './plugins/rate-limit';
export { default as requestLoggerPlugin } from './plugins/request-logger';
export { default as swaggerPlugin } from './plugins/swagger';
export type { SwaggerPluginOptions } from './plugins/swagger';

// CORS configuration
export { getCorsConfig } from './plugins/cors-production';

// OpenAPI schemas (re-export with rename to avoid MultiLangText clash with types)
export {
  UuidParam,
  UuidParamNamed,
  PaginationQuery,
  MultiLangText as MultiLangTextSchema,
  SuccessResponse,
  CreatedResponse,
  PaginatedResponse,
  NoContentResponse,
  NotFoundResponse,
  ValidationErrorResponse,
  UnauthorizedResponse,
  CourseObject,
  ModuleObject,
  LessonObject,
  UserObject,
  EnrollmentObject,
  ProgressObject,
  NotificationObject,
  ForumPostObject,
  StudyGroupObject,
  AssessmentObject,
  AttemptObject,
  CertificationObject,
  QuestionObject,
  LiveSessionObject,
  RecordingObject,
  AttendanceObject,
  BearerSecurity,
} from './openapi-schemas';
