import { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import * as argon2 from 'argon2';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { PrismaService } from '../src/prisma/prisma.service';

export const ORIGIN = 'http://localhost:3000';
export const PASSWORD = 'Passw0rd!x';

export async function createApp() {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = mod.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return { app: app as INestApplication, prisma: app.get(PrismaService) };
}

/** A browser-like client: keeps cookies and sends the Origin header the API requires for writes. */
export function client(app: INestApplication) {
  const agent = request.agent(app.getHttpServer());
  const write = (m: 'post' | 'patch' | 'put' | 'delete') => (url: string, body?: object) => {
    const r = agent[m](`/api/v1${url}`).set('Origin', ORIGIN);
    return body ? r.send(body) : r;
  };
  return { agent, get: (url: string) => agent.get(`/api/v1${url}`), post: write('post'), patch: write('patch'), put: write('put'), del: write('delete') };
}
export type Client = ReturnType<typeof client>;

let counter = 0;
// Every spec file gets its own block of numbers because they share one database.
const fileBlock = () => {
  const f = (expect.getState().testPath ?? '').split(/[\\/]/).pop() ?? ''; // the file name only: the folder may contain words like "home"
  return f.includes('auth') ? 1 : f.includes('lms-flow') ? 2 : f.includes('home') ? 4 : f.includes('identity') ? 5 : 3;
};
export const uniquePhone = () => `017${fileBlock()}${String(1_000_000 + ++counter).slice(-7)}`; // 11 digits

export async function geo(prisma: PrismaService, division = 'Dhaka', district?: string) {
  const d = await prisma.geoUnit.findFirstOrThrow({ where: { level: 'DIVISION', nameEn: division } });
  const dis = await prisma.geoUnit.findFirstOrThrow({ where: { level: 'DISTRICT', parentId: d.id, ...(district ? { nameEn: district } : {}) } });
  return { divisionId: d.id, districtId: dis.id };
}

export async function registerLearner(
  app: INestApplication, prisma: PrismaService,
  o: { division?: string; sex?: 'MALE' | 'FEMALE' | 'OTHER'; dateOfBirth?: string; name?: string } = {},
) {
  const c = client(app);
  const phone = uniquePhone();
  const loc = await geo(prisma, o.division);
  const reg = await c.post('/auth/register', {
    fullName: o.name ?? 'Test Learner', phone, password: PASSWORD, sex: o.sex ?? 'FEMALE', dateOfBirth: o.dateOfBirth ?? '2008-03-01', ...loc, acceptTerms: true,
  });
  if (reg.status !== 201) throw new Error(`register failed: ${reg.status} ${JSON.stringify(reg.body)}`);
  const ver = await c.post('/auth/verify-phone', { phone, code: reg.body.devOtp }).expect(200);
  return { c, phone, user: ver.body.user as { id: string; fullName: string } };
}

export async function staff(
  app: INestApplication, prisma: PrismaService, roleKey: string,
  scope?: { scopeType: 'DIVISION' | 'DISTRICT'; scopeGeoId: number },
) {
  const phone = uniquePhone();
  const role = await prisma.role.findUniqueOrThrow({ where: { key: roleKey } });
  const user = await prisma.user.create({
    data: {
      phone: `+880${phone.slice(1)}`, fullName: `${roleKey} person`, status: 'ACTIVE', phoneVerifiedAt: new Date(),
      passwordHash: await argon2.hash(PASSWORD),
      roles: { create: { roleId: role.id, scopeType: scope?.scopeType ?? 'GLOBAL', scopeGeoId: scope?.scopeGeoId ?? null, scopeKey: scope ? `${scope.scopeType}:${scope.scopeGeoId}` : 'GLOBAL' } },
    },
  });
  const c = client(app);
  await c.post('/auth/login', { identifier: phone, password: PASSWORD }).expect(200);
  return { c, user };
}
