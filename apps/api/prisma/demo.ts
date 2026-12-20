import { randomUUID } from 'node:crypto';
import * as argon2 from 'argon2';
import { Db } from './client';
import { ensureCourse } from './course-defaults';

export const DEMO_EMAIL_DOMAIN = '@demo.local';
export const DEMO_PASSWORD = 'Demo12345';

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FEMALE = ['Nusrat', 'Tania', 'Sumaiya', 'Farhana', 'Mim', 'Rima', 'Jannat', 'Sadia', 'Puja', 'Anika', 'Shirin', 'Lamia', 'Tasnim', 'Maisha', 'Riya'];
const MALE = ['Rakib', 'Imran', 'Sabbir', 'Tanvir', 'Mehedi', 'Arif', 'Nayeem', 'Rafi', 'Sourav', 'Hasan', 'Fahim', 'Shuvo', 'Tamim', 'Jahid', 'Rony'];
const FAMILY = ['Ahmed', 'Hossain', 'Rahman', 'Islam', 'Khan', 'Akter', 'Begum', 'Chowdhury', 'Das', 'Sarker', 'Mia', 'Uddin', 'Roy', 'Karim', 'Sultana'];
const DIVISION_WEIGHTS: Record<string, number> = { Dhaka: 28, Chattogram: 22, Rajshahi: 13, Khulna: 12, Rangpur: 9, Mymensingh: 6, Barishal: 5, Sylhet: 5 };
const AGE_BANDS: Array<[number, number, number]> = [[10, 14, 20], [15, 19, 45], [20, 24, 33], [25, 30, 2]];

const pickWeighted = <T,>(items: Array<[T, number]>, r: number): T => {
  const total = items.reduce((n, [, w]) => n + w, 0);
  let x = r * total;
  for (const [v, w] of items) if ((x -= w) < 0) return v;
  return items[items.length - 1][0];
};

/** Fake learners spread across divisions, sexes, ages and course stages so the dashboards have something to show. */
export async function seedDemo(db: Db, count = 600) {
  const r = rng(20261006);
  const course = await ensureCourse(db);
  const learner = await db.role.findUniqueOrThrow({ where: { key: 'LEARNER' } });
  const divisions = await db.geoUnit.findMany({ where: { level: 'DIVISION' } });
  const districts = await db.geoUnit.findMany({ where: { level: 'DISTRICT' } });
  const passwordHash = await argon2.hash(DEMO_PASSWORD, { type: argon2.argon2id });
  const now = Date.now();
  const DAY = 86_400_000;
  const year = new Date().getUTCFullYear();

  const counter = await db.counter.findUnique({ where: { key: `cert:${year}` } });
  let serial = counter?.value ?? 0;

  const users: any[] = [], roles: any[] = [], enrollments: any[] = [], events: any[] = [], certs: any[] = [];
  const startIndex = (await db.user.count({ where: { email: { endsWith: DEMO_EMAIL_DOMAIN } } })) + 1;

  for (let i = 0; i < count; i++) {
    const n = startIndex + i;
    const sex = pickWeighted<'FEMALE' | 'MALE' | 'OTHER'>([['FEMALE', 62], ['MALE', 37], ['OTHER', 1]], r());
    const first = sex === 'MALE' ? MALE[Math.floor(r() * MALE.length)] : FEMALE[Math.floor(r() * FEMALE.length)];
    const divisionName = pickWeighted(Object.entries(DIVISION_WEIGHTS), r());
    const division = divisions.find((d) => d.nameEn === divisionName)!;
    const inDivision = districts.filter((d) => d.parentId === division.id);
    const district = inDivision[Math.floor(r() * inDivision.length)];
    const [lo, hi] = pickWeighted<[number, number]>(AGE_BANDS.map(([a, b, w]) => [[a, b], w]), r());
    const age = lo + Math.floor(r() * (hi - lo + 1));
    const dob = new Date(now - (age * 365.25 + r() * 364) * DAY);
    // Newer months are busier than older ones.
    const createdAt = new Date(now - Math.pow(r(), 1.6) * 330 * DAY);

    const id = randomUUID();
    const verified = r() > 0.04;
    users.push({
      id, phone: `+8801999${String(100000 + n).slice(-6)}`, email: `demo${n}${DEMO_EMAIL_DOMAIN}`, passwordHash, fullName: `${first} ${FAMILY[Math.floor(r() * FAMILY.length)]}`,
      sex, dateOfBirth: new Date(dob.toISOString().slice(0, 10)), divisionId: division.id, districtId: district.id, language: 'bn',
      status: verified ? 'ACTIVE' : 'PENDING', phoneVerifiedAt: verified ? new Date(createdAt.getTime() + 60_000) : null,
      consentAcceptedAt: createdAt, lastLoginAt: verified ? new Date(createdAt.getTime() + r() * 20 * DAY) : null, createdAt,
    });
    roles.push({ userId: id, roleId: learner.id });
    if (!verified || r() > 0.9) continue;

    // How far along the journey this learner got.
    const enrolledAt = new Date(createdAt.getTime() + 120_000);
    const e: any = { id: randomUUID(), userId: id, courseId: course.id, status: 'ENROLLED', completedLessons: 0, enrolledAt, updatedAt: enrolledAt };
    const log = (from: string | null, to: string, at: Date) => events.push({ enrollmentId: e.id, userId: id, fromStatus: from, toStatus: to, createdAt: at });
    log(null, 'ENROLLED', enrolledAt);
    let at = enrolledAt;
    const step = (maxDays: number) => (at = new Date(Math.min(now, at.getTime() + (0.2 + r()) * maxDays * DAY)));

    if (r() < 0.85) {
      e.status = 'IN_PROGRESS'; e.startedAt = step(3); e.completedLessons = 1 + Math.floor(r() * 120); log('ENROLLED', 'IN_PROGRESS', e.startedAt);
      if (r() < 0.6) {
        e.status = 'COMPLETED'; e.completedAt = step(40); e.completedLessons = 130; log('IN_PROGRESS', 'COMPLETED', e.completedAt);
        if (r() < 0.8) {
          e.status = 'PASSED'; e.passedAt = step(7); log('COMPLETED', 'PASSED', e.passedAt);
          const score = 60 + Math.floor(r() * 40);
          const snap = { holderName: users[users.length - 1].fullName, courseTitleBn: course.titleBn, courseTitleEn: course.titleEn, scorePercent: score };
          certs.push({ id: randomUUID(), serial: `YHAP-${year}-${String(++serial).padStart(6, '0')}`, verificationCode: randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase(), type: 'COMPLETION', status: 'VALID', userId: id, enrollmentId: e.id, issuedAt: e.passedAt, snapshot: snap });
          if (r() < 0.75) {
            e.status = 'CERTIFIED'; e.oathTakenAt = step(10); e.oathMethod = r() < 0.7 ? 'ONLINE' : 'IN_PERSON'; e.certifiedAt = e.oathTakenAt;
            e.expiresAt = new Date(e.certifiedAt.getTime() + course.validityMonths * 30.44 * DAY); log('PASSED', 'CERTIFIED', e.certifiedAt);
            certs.push({ id: randomUUID(), serial: `YHAP-${year}-${String(++serial).padStart(6, '0')}`, verificationCode: randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase(), type: 'FINAL', status: 'VALID', userId: id, enrollmentId: e.id, issuedAt: e.certifiedAt, expiresAt: e.expiresAt, snapshot: snap });
          }
        }
      }
    }
    e.updatedAt = at;
    enrollments.push(e);
  }

  const chunk = <T,>(a: T[], n = 500) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
  for (const c of chunk(users)) await db.user.createMany({ data: c });
  for (const c of chunk(roles)) await db.userRole.createMany({ data: c });
  for (const c of chunk(enrollments)) await db.enrollment.createMany({ data: c });
  for (const c of chunk(events)) await db.enrollmentEvent.createMany({ data: c });
  for (const c of chunk(certs)) await db.certificate.createMany({ data: c });
  if (serial > (counter?.value ?? 0)) await db.counter.upsert({ where: { key: `cert:${year}` }, create: { key: `cert:${year}`, value: serial }, update: { value: serial } });
  await db.statsSnapshot.deleteMany({ where: { key: 'public' } });
  return { users: users.length, enrollments: enrollments.length, certificates: certs.length };
}

export async function clearDemo(db: Db) {
  const demo = { email: { endsWith: DEMO_EMAIL_DOMAIN } };
  const certs = await db.certificate.deleteMany({ where: { user: demo } });
  const users = await db.user.deleteMany({ where: demo });
  await db.statsSnapshot.deleteMany({ where: { key: 'public' } });
  return { users: users.count, certificates: certs.count };
}
