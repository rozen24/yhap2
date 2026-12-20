'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useCourse } from '@/lib/course';
import { useLang } from '@/lib/i18n';

/** Sends the learner to where they left off: the first module's overview for a newcomer, otherwise their last lesson. */
export default function LearnHome() {
  const { outline, overview } = useCourse();
  const router = useRouter();
  const { t } = useLang();
  useEffect(() => {
    if (!outline || !overview) return;
    const first = outline.modules[0];
    const e = overview.enrollment;
    if (!first) return;
    if (!e || (e.completedLessons === 0 && !e.lastLessonId)) router.replace(`/learn/module/${first.id}`);
    else if (e.status === 'COMPLETED') router.replace('/learn/assessment');
    else if (e.status === 'PASSED' || e.status === 'CERTIFIED' || e.status === 'EXPIRED') router.replace('/learn/certificates');
    else {
      const target = e.lastLessonId ?? overview.nextLessonId;
      router.replace(target ? `/learn/lesson/${target}` : `/learn/module/${first.id}`);
    }
  }, [outline, overview, router]);
  return <div className="lx-page"><p>{t('আপনার কোর্স খোলা হচ্ছে…', 'Opening your course…')}</p></div>;
}
