import * as argon2 from 'argon2';
import { Db } from './client';
import { GEO } from './geo-data';
import { PERMISSIONS, ROLE_DEFS } from '../src/rbac/permissions';
import { normalizeBdPhone } from '../src/common/phone';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Permissions, roles and Bangladesh geography. Safe to run many times. */
export async function seedCore(db: Db) {
  for (const p of PERMISSIONS) {
    await db.permission.upsert({
      where: { key: p.key },
      create: { key: p.key, group: p.group, description: p.description },
      update: { group: p.group, description: p.description },
    });
  }
  const perms = new Map((await db.permission.findMany()).map((p) => [p.key, p.id]));
  for (const r of ROLE_DEFS) {
    const role = await db.role.upsert({
      where: { key: r.key },
      create: { key: r.key, name: r.name, description: r.description, isSystem: true },
      update: { name: r.name, description: r.description, isSystem: true },
    });
    // The catalogue is the source of truth for system roles.
    await db.rolePermission.deleteMany({ where: { roleId: role.id } });
    await db.rolePermission.createMany({
      data: r.permissions.map((k) => ({ roleId: role.id, permissionId: perms.get(k)! })),
      skipDuplicates: true,
    });
  }

  for (const d of GEO) {
    const division = await db.geoUnit.upsert({
      where: { key: `division:${slug(d.en)}` },
      create: { key: `division:${slug(d.en)}`, level: 'DIVISION', nameEn: d.en, nameBn: d.bn },
      update: { nameEn: d.en, nameBn: d.bn },
    });
    for (const [en, bn] of d.districts) {
      const key = `district:${slug(d.en)}/${slug(en)}`;
      await db.geoUnit.upsert({
        where: { key },
        create: { key, level: 'DISTRICT', nameEn: en, nameBn: bn, parentId: division.id },
        update: { nameEn: en, nameBn: bn, parentId: division.id },
      });
    }
  }
}

/** Creates the first Super Admin from SEED_ADMIN_* variables. Never overwrites an existing password. */
export async function ensureSuperAdmin(db: Db, env = process.env) {
  const phone = normalizeBdPhone(env.SEED_ADMIN_PHONE ?? '');
  if (!phone || !env.SEED_ADMIN_PASSWORD) {
    console.warn('SEED_ADMIN_PHONE / SEED_ADMIN_PASSWORD not set: skipping Super Admin creation');
    return null;
  }
  const role = await db.role.findUniqueOrThrow({ where: { key: 'SUPER_ADMIN' } });
  let user = await db.user.findUnique({ where: { phone } });
  if (!user) {
    user = await db.user.create({
      data: {
        phone,
        email: env.SEED_ADMIN_EMAIL?.toLowerCase() || null,
        fullName: env.SEED_ADMIN_NAME ?? 'Super Admin',
        passwordHash: await argon2.hash(env.SEED_ADMIN_PASSWORD, { type: argon2.argon2id }),
        status: 'ACTIVE',
        phoneVerifiedAt: new Date(),
      },
    });
  }
  await db.userRole.upsert({
    where: { userId_roleId_scopeKey: { userId: user.id, roleId: role.id, scopeKey: 'GLOBAL' } },
    create: { userId: user.id, roleId: role.id },
    update: {},
  });
  return user;
}

/** Homepage content that used to be typed into index.html. Never overwrites what an admin has already saved. */
export async function ensureSiteDefaults(db: Db) {
  const defaults: Record<string, unknown> = {
    helplines: {
      titleBn: 'জরুরি স্বাস্থ্য ও সহায়তা হেল্পলাইন',
      titleEn: 'Emergency Health & Support Helplines',
      introBn: 'যেকোনো প্রয়োজনে সরকারের এই জাতীয় হেল্পলাইনগুলোতে ২৪ ঘণ্টা যোগাযোগ করুন।',
      introEn: 'Reach these national government helplines anytime — available 24 hours a day.',
      items: [
        { nameBn: 'স্বাস্থ্য বাতায়ন', nameEn: 'Shasthyo Batayon', descriptionBn: 'ডাক্তারের সেবা, ২৪ ঘণ্টা', descriptionEn: "Doctor's service, 24 hours", phone: '16263' },
        { nameBn: 'সুখী পরিবার', nameEn: 'Shukhi Poribar', descriptionBn: 'পরিবার পরিকল্পনা অধিদপ্তর', descriptionEn: 'Directorate of Family Planning', phone: '16767' },
        { nameBn: 'শিশু হেল্পলাইন', nameEn: 'Child Helpline', descriptionBn: 'শিশুর সহায়তায় ফোন', descriptionEn: 'Phone support for children', phone: '1098' },
        { nameBn: 'নারী ও শিশু সহায়তা', nameEn: 'Women & Children Support', descriptionBn: 'নির্যাতন প্রতিরোধে · টোল ফ্রি', descriptionEn: 'Against violence · Toll free', phone: '109' },
      ],
    },
    // Placeholder wording: replace it with the programme's official oath from Admin → Site content.
    oath: {
      titleBn: 'যুব স্বাস্থ্য দূতের শপথ',
      titleEn: 'The Young Health Ambassador Oath',
      textBn: 'আমি যুব স্বাস্থ্য দূত হিসেবে সততা ও দায়িত্বের সঙ্গে সঠিক স্বাস্থ্যতথ্য ছড়িয়ে দেব, সবার গোপনীয়তা ও মর্যাদা রক্ষা করব, এবং প্রয়োজনে সঠিক সেবাকেন্দ্র বা হেল্পলাইনে যোগাযোগের পরামর্শ দেব।',
      textEn: 'As a Young Health Ambassador, I promise to share accurate health information with honesty and responsibility, to respect everyone\'s privacy and dignity, and to guide people to the right health service or helpline when they need help.',
    },
  };
  for (const [key, value] of Object.entries(defaults)) {
    await db.siteSetting.upsert({ where: { key }, create: { key, value: value as object }, update: {} });
  }
}
