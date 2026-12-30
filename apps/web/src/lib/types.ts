import type { HeroLayout } from './hero';
export interface GeoUnit { id: number; nameBn: string; nameEn: string }
export interface Me {
  id: string; fullName: string; phone: string; email: string | null; sex: 'MALE' | 'FEMALE' | 'OTHER' | null;
  dateOfBirth: string | null; age: number | null; ageGroup: string; institution: string | null; language: string; status: string;
  division: GeoUnit | null; district: GeoUnit | null; upazila: GeoUnit | null;
  roles: { key: string; scopeType: string; scopeGeoId: number | null }[]; permissions: string[]; isSuperAdmin: boolean;
}
export interface OutlineLesson { id: number; position: number; titleBn: string; titleEn: string; estimatedMinutes: number | null; interactive: boolean }
export interface OutlineModule { id: number; position: number; icon: string | null; heroImageUrl: string | null; heroImageUrlEn: string | null; heroMode: 'BACKGROUND' | 'BANNER'; heroOverlay: number; heroStatShow: boolean; heroStatBg: string; heroStatColor: string; heroStatX: number; heroStatY: number; heroTitleBn: string; heroTitleEn: string; heroDescBn: string | null; heroDescEn: string | null; heroLayout: HeroLayout | null; titleBn: string; titleEn: string; descriptionBn: string | null; descriptionEn: string | null; lessons: OutlineLesson[] }
export interface Outline {
  course: { id: number; slug: string; titleBn: string; titleEn: string; descriptionBn: string | null; descriptionEn: string | null; validityMonths: number };
  totalLessons: number; modules: OutlineModule[];
}
export interface Certificate {
  id: string; serial: string; type: 'COMPLETION' | 'FINAL'; status: 'VALID' | 'REVOKED' | 'EXPIRED'; issuedAt: string; expiresAt: string | null;
  verificationCode: string; holderName: string; courseTitleBn: string; courseTitleEn: string; scorePercent?: number | null;
}
export interface ModuleQuizState { id: number; questionCount: number; attemptsUsed: number; bestScore: number | null; passed: boolean; inProgressAttemptId: string | null }
export interface ModuleState {
  moduleId: number; position: number; lessonsTotal: number; lessonsDone: number; quiz: ModuleQuizState | null;
  /** No published quiz, or the learner passed it. */
  cleared: boolean;
  /** An earlier module's quiz is still to be passed. */
  locked: boolean; lockedByModuleId: number | null;
}
export interface Overview {
  course: { id: number; slug: string; passMarkPercent: number; validityMonths: number };
  enrollment: null | {
    id: string; status: 'ENROLLED' | 'IN_PROGRESS' | 'COMPLETED' | 'PASSED' | 'CERTIFIED' | 'EXPIRED'; completedLessons: number; lastLessonId: number | null;
    completedAt: string | null; passedAt: string | null; oathTakenAt: string | null; certifiedAt: string | null; expiresAt: string | null;
  };
  totalLessons: number; nextLessonId: number | null; lessons: Record<string, 'IN_PROGRESS' | 'COMPLETED'>; canTakeOath: boolean;
  moduleStates: ModuleState[];
  certificates: { id: string; serial: string; type: string; status: string; issuedAt: string; expiresAt: string | null }[];
}
export interface LessonData {
  id: number; moduleId: number; courseSlug: string; moduleTitleBn: string; moduleTitleEn: string; titleBn: string; titleEn: string;
  bodyBn?: string; bodyEn?: string; widgets: string[]; estimatedMinutes: number | null; prevId: number | null; nextId: number | null; progress: string | null; preview: boolean; position: number;
}
export interface FunnelCounts { registered: number | null; verified: number | null; started: number | null; completed: number | null; passed: number | null; certified: number | null }
export interface StatsRow extends FunnelCounts { key?: string; id?: number; nameBn?: string; nameEn?: string }
export interface Dashboard {
  suppressedBelow: number | null; funnel: FunnelCounts; byDivision: StatsRow[]; byDistrict: StatsRow[]; bySex: StatsRow[]; byAgeGroup: StatsRow[];
  trend: { month: string; registered: number | null; certified: number | null }[]; computedAt: string;
}
export interface PublicStats {
  totals: FunnelCounts; byDivision: { id: number; nameBn: string; nameEn: string; registered: number | null; certified: number | null }[];
  bySex: { key: string; registered: number | null }[]; byAgeGroup: { key: string; registered: number | null }[];
  trend: { month: string; registered: number | null; certified: number | null }[]; computedAt: string; suppressedBelow: number;
}
export interface Paged<T> { total: number; page: number; limit: number; items: T[] }

export interface AssessmentSummary {
  id: number; type: 'MODULE_QUIZ' | 'FINAL'; titleBn: string; titleEn: string; instructionsBn: string | null; instructionsEn: string | null;
  moduleId: number | null; lessonsDone: number | null; lessonsTotal: number | null; lockedByModuleId: number | null;
  passMarkPercent: number; timeLimitMinutes: number | null; maxAttempts: number | null; questionCount: number;
  attemptsUsed: number; bestScore: number | null; passed: boolean; inProgressAttemptId: string | null; locked: string | null;
}
