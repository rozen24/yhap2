import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { apiError } from '../common/errors';

/** Every module quiz needs this share of correct answers. It is not configurable per quiz. */
export const MODULE_QUIZ_PASS_PERCENT = 80;

export interface ModuleQuizState {
  id: number;
  questionCount: number;
  attemptsUsed: number;
  bestScore: number | null;
  passed: boolean;
  inProgressAttemptId: string | null;
}

export interface ModuleState {
  moduleId: number;
  position: number;
  lessonsTotal: number;
  lessonsDone: number;
  quiz: ModuleQuizState | null;
  /** The module has no published quiz, or the learner has passed it. */
  cleared: boolean;
  /** An earlier module's quiz has not been passed yet, so this module cannot be opened. */
  locked: boolean;
  lockedByModuleId: number | null;
}

/** Works out, per learner, which modules are open: a module opens only after the quiz of the module before it is passed. */
@Injectable()
export class ModuleAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async states(userId: string, courseId: number): Promise<ModuleState[]> {
    const modules = await this.prisma.courseModule.findMany({
      where: { courseId, status: 'PUBLISHED' },
      orderBy: { position: 'asc' },
      select: {
        id: true,
        position: true,
        lessons: { where: { publishedVersion: { not: null } }, select: { id: true } },
        assessments: {
          where: { type: 'MODULE_QUIZ', status: 'PUBLISHED' },
          orderBy: { id: 'asc' },
          take: 1,
          select: { id: true, _count: { select: { questions: true } } },
        },
      },
    });
    const lessonIds = modules.flatMap((m) => m.lessons.map((l) => l.id));
    const quizIds = modules.flatMap((m) => m.assessments.map((a) => a.id));
    const [done, attempts] = await Promise.all([
      lessonIds.length ? this.prisma.lessonProgress.findMany({ where: { userId, status: 'COMPLETED', lessonId: { in: lessonIds } }, select: { lessonId: true } }) : [],
      quizIds.length ? this.prisma.attempt.findMany({ where: { userId, assessmentId: { in: quizIds } }, select: { id: true, assessmentId: true, status: true, passed: true, scorePercent: true } }) : [],
    ]);
    const doneSet = new Set(done.map((d) => d.lessonId));

    let blocker: number | null = null; // the first module whose quiz is still to be passed
    return modules.map((m) => {
      const quiz = m.assessments[0];
      const mine = quiz ? attempts.filter((a) => a.assessmentId === quiz.id) : [];
      const finished = mine.filter((a) => a.status !== 'IN_PROGRESS');
      const passed = mine.some((a) => a.status === 'SUBMITTED' && a.passed === true);
      const state: ModuleState = {
        moduleId: m.id,
        position: m.position,
        lessonsTotal: m.lessons.length,
        lessonsDone: m.lessons.filter((l) => doneSet.has(l.id)).length,
        quiz: quiz
          ? {
              id: quiz.id,
              questionCount: quiz._count.questions,
              attemptsUsed: finished.length,
              bestScore: finished.reduce<number | null>((best, a) => (a.scorePercent != null && (best === null || a.scorePercent > best) ? a.scorePercent : best), null),
              passed,
              inProgressAttemptId: mine.find((a) => a.status === 'IN_PROGRESS')?.id ?? null,
            }
          : null,
        cleared: !quiz || passed,
        locked: blocker !== null,
        lockedByModuleId: blocker,
      };
      if (!state.cleared && blocker === null) blocker = m.id;
      return state;
    });
  }

  /** Throws unless the learner may open this module. Returns its state. */
  async assertOpen(userId: string, courseId: number, moduleId: number): Promise<ModuleState | undefined> {
    const state = (await this.states(userId, courseId)).find((s) => s.moduleId === moduleId);
    if (state?.locked) {
      throw apiError(403, 'MODULE_LOCKED', 'Pass the quiz of the previous module to unlock this one', { lockedByModuleId: state.lockedByModuleId });
    }
    return state;
  }
}
