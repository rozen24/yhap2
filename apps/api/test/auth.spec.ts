import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { PASSWORD, client, createApp, geo, uniquePhone } from './helpers';

describe('authentication', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  beforeAll(async () => ({ app, prisma } = await createApp()));
  afterAll(() => app.close());

  const body = async (phone: string, extra: object = {}) => ({
    fullName: 'Nusrat Jahan', phone, password: PASSWORD, sex: 'FEMALE', dateOfBirth: '2009-04-02', ...(await geo(prisma)), acceptTerms: true, ...extra,
  });

  it('registers, verifies by OTP, and signs the learner in', async () => {
    const c = client(app);
    const phone = uniquePhone();
    const reg = await c.post('/auth/register', await body(phone)).expect(201);
    expect(reg.body).toMatchObject({ status: 'OTP_SENT', expiresInSeconds: 300 });
    expect(reg.body.devOtp).toMatch(/^\d{6}$/);

    const early = await c.post('/auth/login', { identifier: phone, password: PASSWORD }).expect(403);
    expect(early.body.code).toBe('PHONE_NOT_VERIFIED');

    const wrong = await c.post('/auth/verify-phone', { phone, code: reg.body.devOtp === '000000' ? '111111' : '000000' }).expect(400);
    expect(wrong.body.code).toBe('OTP_INVALID');

    const ok = await c.post('/auth/verify-phone', { phone, code: reg.body.devOtp }).expect(200);
    expect(ok.body.user).toMatchObject({ fullName: 'Nusrat Jahan', status: 'ACTIVE', ageGroup: '15-19' });
    expect((ok.headers['set-cookie'] as unknown as string[]).join(';')).toMatch(/yhap_at=.*HttpOnly/i);

    const me = await c.get('/auth/me').expect(200);
    expect(me.body.roles).toEqual([{ key: 'LEARNER', scopeType: 'GLOBAL', scopeGeoId: null }]);
    expect(me.body.permissions).toEqual([]);
    await c.post('/auth/verify-phone', { phone, code: reg.body.devOtp }).expect(400); // a code works once
  });

  it('validates input and refuses duplicates', async () => {
    const c = client(app);
    const weak = await c.post('/auth/register', await body(uniquePhone(), { password: 'short' })).expect(400);
    expect(JSON.stringify(weak.body.message)).toMatch(/8 to 72 characters/);
    expect((await c.post('/auth/register', await body('12345')).expect(400)).body.code).toBe('INVALID_PHONE');
    expect((await c.post('/auth/register', await body(uniquePhone(), { dateOfBirth: '2030-01-01' })).expect(400)).body.code).toBe('INVALID_DOB');
    const loc = await geo(prisma, 'Sylhet');
    const other = await geo(prisma, 'Dhaka');
    expect((await c.post('/auth/register', await body(uniquePhone(), { divisionId: loc.divisionId, districtId: other.districtId })).expect(400)).body.code).toBe('INVALID_LOCATION');
    await c.post('/auth/register', await body(uniquePhone(), { acceptTerms: false })).expect(400);

    const phone = uniquePhone();
    const reg = await c.post('/auth/register', await body(phone)).expect(201);
    await c.post('/auth/verify-phone', { phone, code: reg.body.devOtp }).expect(200);
    expect((await c.post('/auth/register', await body(phone)).expect(409)).body.code).toBe('PHONE_TAKEN');
  });

  it('limits how often codes can be requested', async () => {
    const c = client(app);
    const phone = uniquePhone();
    await c.post('/auth/register', await body(phone)).expect(201);
    const again = await c.post('/auth/resend-otp', { phone }).expect(429);
    expect(again.body.code).toBe('OTP_COOLDOWN');
  });

  it('protects cookie sessions from cross-site writes', async () => {
    const c = client(app);
    const phone = uniquePhone();
    const reg = await c.post('/auth/register', await body(phone)).expect(201);
    await c.post('/auth/verify-phone', { phone, code: reg.body.devOtp }).expect(200);
    const noOrigin = await c.agent.patch('/api/v1/auth/me').send({ institution: 'School' }).expect(403);
    expect(noOrigin.body.code).toBe('CSRF_ORIGIN');
    const evil = await c.agent.patch('/api/v1/auth/me').set('Origin', 'https://evil.example').send({ institution: 'School' }).expect(403);
    expect(evil.body.code).toBe('CSRF_ORIGIN');
    const ok = await c.patch('/auth/me', { institution: 'School' }).expect(200);
    expect(ok.body.institution).toBe('School');
  });

  it('rotates refresh tokens and shuts a session down when an old one is replayed', async () => {
    const c = client(app);
    const phone = uniquePhone();
    const reg = await c.post('/auth/register', await body(phone)).expect(201);
    const ver = await c.post('/auth/verify-phone', { phone, code: reg.body.devOtp }).expect(200);
    const first = (ver.headers['set-cookie'] as unknown as string[]).find((x) => x.startsWith('yhap_rt='))!.split(';')[0].slice(8);

    await c.post('/auth/refresh', {}).expect(200); // rotates; the cookie jar now holds a newer token
    await prisma.refreshToken.updateMany({ where: { revokedAt: { not: null } }, data: { revokedAt: new Date(Date.now() - 120_000) } });
    const replay = await request(app.getHttpServer()).post('/api/v1/auth/refresh').send({ refreshToken: first }).expect(401);
    expect(replay.body.code).toBe('REFRESH_REUSED');
    await c.post('/auth/refresh', {}).expect(401); // the whole family is revoked
    await c.post('/auth/logout', {}).expect(200);
    await c.get('/auth/me').expect(401);
  });

  it('resets a forgotten password with an SMS code and signs out other devices', async () => {
    const c = client(app);
    const phone = uniquePhone();
    const reg = await c.post('/auth/register', await body(phone)).expect(201);
    await c.post('/auth/verify-phone', { phone, code: reg.body.devOtp }).expect(200);

    const unknown = await c.post('/auth/forgot-password', { identifier: '01700999888' }).expect(200);
    expect(unknown.body.status).toBe('OTP_SENT');
    expect(unknown.body.devOtp).toBeUndefined(); // same answer, nothing sent

    const forgot = await c.post('/auth/forgot-password', { identifier: phone }).expect(200);
    await c.post('/auth/reset-password', { identifier: phone, code: '000000', newPassword: 'NewPass123' }).expect(400);
    await c.post('/auth/reset-password', { identifier: phone, code: forgot.body.devOtp, newPassword: 'NewPass123' }).expect(200);
    await client(app).post('/auth/login', { identifier: phone, password: PASSWORD }).expect(401);
    await client(app).post('/auth/login', { identifier: phone, password: 'NewPass123' }).expect(200);
    await c.post('/auth/refresh', {}).expect(401); // old sessions were revoked
  });

  it('lets a signed-in learner update their details and change their password', async () => {
    const c = client(app);
    const phone = uniquePhone();
    const reg = await c.post('/auth/register', await body(phone)).expect(201);
    await c.post('/auth/verify-phone', { phone, code: reg.body.devOtp }).expect(200);
    const sylhet = await geo(prisma, 'Sylhet');

    const updated = await c.patch('/auth/me', { fullName: 'Updated Name', sex: 'MALE', divisionId: sylhet.divisionId, districtId: sylhet.districtId }).expect(200);
    expect(updated.body).toMatchObject({ fullName: 'Updated Name', sex: 'MALE' });
    expect(updated.body.division.nameEn).toBe('Sylhet');
    expect((await c.patch('/auth/me', { divisionId: sylhet.divisionId }).expect(400)).body.code).toBe('INVALID_LOCATION'); // division and district travel together

    expect((await c.post('/auth/change-password', { currentPassword: 'not-it', newPassword: 'NewPass123' }).expect(400)).body.code).toBe('INVALID_CREDENTIALS');
    await c.post('/auth/change-password', { currentPassword: PASSWORD, newPassword: 'weak' }).expect(400);
    await c.post('/auth/change-password', { currentPassword: PASSWORD, newPassword: 'NewPass123' }).expect(200);
    await client(app).post('/auth/login', { identifier: phone, password: PASSWORD }).expect(401);
    await client(app).post('/auth/login', { identifier: phone, password: 'NewPass123' }).expect(200);
    await c.get('/auth/me').expect(200); // the session that changed the password stays signed in
  });

  it('gives mobile apps tokens in the body and accepts them as Bearer without the Origin check', async () => {
    const phone = uniquePhone();
    const c = client(app);
    const reg = await c.post('/auth/register', await body(phone)).expect(201);
    await c.post('/auth/verify-phone', { phone, code: reg.body.devOtp }).expect(200);
    const login = await request(app.getHttpServer()).post('/api/v1/auth/login').set('x-client-type', 'mobile').send({ identifier: phone, password: PASSWORD }).expect(200);
    expect(login.body.accessToken).toBeTruthy();
    expect(login.headers['set-cookie']).toBeUndefined();
    const patch = await request(app.getHttpServer()).patch('/api/v1/auth/me').set('Authorization', `Bearer ${login.body.accessToken}`).send({ institution: 'App School' }).expect(200);
    expect(patch.body.institution).toBe('App School');
  });
});
