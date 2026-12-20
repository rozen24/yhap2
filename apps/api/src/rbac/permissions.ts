export interface PermissionDef {
  key: string;
  group: string;
  description: string;
}

export const PERMISSIONS: PermissionDef[] = [
  { key: 'user.read', group: 'Users', description: 'View learners and their progress (limited to the role scope)' },
  { key: 'user.view_pii', group: 'Users', description: 'See phone numbers, emails and guardian contacts' },
  { key: 'identity.review', group: 'Users', description: 'Review identity documents (limited to the role scope)' },
  { key: 'user.manage', group: 'Users', description: 'Create staff accounts, suspend or reactivate users' },
  { key: 'user.export', group: 'Users', description: 'Export learner lists to CSV' },
  { key: 'role.assign', group: 'Roles', description: 'Assign the Editor, Coordinator and Analyst roles' },
  { key: 'role.manage', group: 'Roles', description: 'Assign every role, including Admin and Super Admin' },
  { key: 'content.read_draft', group: 'Content', description: 'See draft and in-review content and preview it' },
  { key: 'content.manage', group: 'Content', description: 'Create and edit courses, modules and lessons' },
  { key: 'lesson.submit', group: 'Content', description: 'Send a lesson for review' },
  { key: 'lesson.publish', group: 'Content', description: 'Publish and unpublish content' },
  { key: 'media.upload', group: 'Content', description: 'Upload images' },
  { key: 'assessment.manage', group: 'Assessments', description: 'Create and edit quizzes and the final assessment' },
  { key: 'certificate.read', group: 'Certificates', description: 'List and open every certificate' },
  { key: 'certificate.issue', group: 'Certificates', description: 'Record an in-person oath and issue the final certificate' },
  { key: 'certificate.revoke', group: 'Certificates', description: 'Revoke a certificate' },
  { key: 'report.view', group: 'Reports', description: 'See dashboards by sex, age and location (limited to the role scope)' },
  { key: 'report.export', group: 'Reports', description: 'Export aggregated reports' },
  { key: 'stats.refresh', group: 'Reports', description: 'Recompute the public dashboard numbers' },
  { key: 'site.manage', group: 'Site', description: 'Edit homepage content (helplines, partners, hero)' },
  { key: 'audit.read', group: 'System', description: 'Read the audit log' },
];

const ALL = PERMISSIONS.map((p) => p.key);

export interface RoleDef {
  key: string;
  name: string;
  description: string;
  permissions: string[];
  /** Roles that can be limited to a division / district / upazila. */
  scopable: boolean;
}

export const ROLE_DEFS: RoleDef[] = [
  {
    key: 'SUPER_ADMIN',
    name: 'Super Admin',
    description: 'Everything, including roles and the audit log',
    permissions: ALL,
    scopable: false,
  },
  {
    key: 'ADMIN',
    name: 'Admin',
    description: 'Users, content, quizzes, certificates and reports',
    permissions: ALL.filter((k) => k !== 'role.manage'),
    scopable: false,
  },
  {
    key: 'EDITOR',
    name: 'Editor',
    description: 'Writes modules, lessons and quizzes; publishing needs an Admin',
    permissions: ['content.read_draft', 'content.manage', 'lesson.submit', 'media.upload', 'assessment.manage'],
    scopable: false,
  },
  {
    key: 'COORDINATOR',
    name: 'Regional coordinator',
    description: 'Sees learners and reports for their own division, district or upazila',
    permissions: ['user.read', 'user.view_pii', 'report.view', 'identity.review'],
    scopable: true,
  },
  {
    key: 'ANALYST',
    name: 'Analyst',
    description: 'Dashboards and exports of aggregated data, no personal details',
    permissions: ['report.view', 'report.export'],
    scopable: true,
  },
  {
    key: 'LEARNER',
    name: 'Learner',
    description: 'Young Health Ambassador taking the course',
    permissions: [],
    scopable: false,
  },
];

/** Roles only a Super Admin may hand out. */
export const PRIVILEGED_ROLES = ['SUPER_ADMIN', 'ADMIN'];
