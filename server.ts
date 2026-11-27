import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import {
  ACADEMIC_YEARS,
  ALL_DEPARTMENTS,
  CAMPUS_SCHOOLS,
  SCHOOL_DEPARTMENTS,
  getSchoolForDepartment,
  type ApplicationStatus,
  type ApprovalStage,
  type CampusSchool,
  type DashboardOverview,
  type DocumentAttachment,
  type InternshipRecord,
  type MouRecord,
  type MouStatus,
  type NotificationItem,
  type StudentApplication,
  type UserProfile,
  type UserRole,
} from './src/types/campus.ts';
import {
  canMutateDepartmentRecord,
  canViewRecord,
  extractBearerToken,
  hashPassword,
  requireRoles,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  computeMouHealth,
  loadDatabase,
  toPublicUser,
  withDatabaseMutation,
} from './server/db.ts';

const PORT = Number(process.env.PORT) || 3000;
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.doc', '.docx']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.bin';
      cb(null, `${crypto.randomUUID()}${safeExt}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new Error('Only PDF, PNG, JPG, DOC, and DOCX files up to 10MB are allowed.'));
      return;
    }
    cb(null, true);
  },
});

function cleanString(val: unknown, maxLen = 240): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function validateHttpUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function toAttachment(file: Express.Multer.File | undefined, uploadedBy: string): DocumentAttachment | null {
  if (!file) return null;
  return {
    id: crypto.randomUUID(),
    originalName: cleanString(file.originalname, 180) || 'document',
    storedName: path.basename(file.filename),
    mimeType: file.mimetype,
    size: file.size,
    uploadedAt: new Date().toISOString(),
    uploadedBy,
  };
}

function removeStoredFile(attachment?: DocumentAttachment | null): void {
  if (!attachment?.storedName) return;
  const resolved = path.resolve(UPLOAD_DIR, path.basename(attachment.storedName));
  if (resolved.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(resolved)) {
    try {
      fs.unlinkSync(resolved);
    } catch {
      // Ignore cleanup failure on missing file
    }
  }
}

function buildNotificationsForUser(
  user: UserProfile,
  mous: MouRecord[],
  applications: StudentApplication[]
): NotificationItem[] {
  const notifications: NotificationItem[] = [];
  const enrichedMous = mous.map(computeMouHealth);

  for (const mou of enrichedMous) {
    const inScope =
      user.role === 'STUDENT'
        ? false
        : canViewRecord(user, mou.school, mou.department);
    if (!inScope) continue;

    if (typeof mou.daysRemaining === 'number') {
      if (mou.daysRemaining < 0) {
        notifications.push({
          id: `notif-exp-${mou.id}`,
          type: 'EXPIRED',
          severity: 'critical',
          title: `Expired MoU: ${mou.companyName}`,
          message: `Agreement expired ${Math.abs(mou.daysRemaining)} days ago (${mou.endDate}). Initiate renewal or archive.`,
          targetType: 'mou',
          targetId: mou.id,
          school: mou.school,
          department: mou.department,
          daysRemaining: mou.daysRemaining,
          createdAt: mou.updatedAt,
        });
      } else if (mou.daysRemaining <= 30) {
        notifications.push({
          id: `notif-crit-${mou.id}`,
          type: 'EXPIRY_CRITICAL',
          severity: 'critical',
          title: `Urgent Renewal: ${mou.companyName}`,
          message: `Expires in ${mou.daysRemaining} days (${mou.endDate}). Contact SPOC ${mou.spocName}.`,
          targetType: 'mou',
          targetId: mou.id,
          school: mou.school,
          department: mou.department,
          daysRemaining: mou.daysRemaining,
          createdAt: mou.updatedAt,
        });
      } else if (mou.daysRemaining <= 90) {
        notifications.push({
          id: `notif-warn-${mou.id}`,
          type: 'EXPIRY_WARNING',
          severity: 'warning',
          title: `Upcoming Renewal: ${mou.companyName}`,
          message: `Expires in ${mou.daysRemaining} days (${mou.endDate}).`,
          targetType: 'mou',
          targetId: mou.id,
          school: mou.school,
          department: mou.department,
          daysRemaining: mou.daysRemaining,
          createdAt: mou.updatedAt,
        });
      }
    }

    if (
      (user.role === 'HOD' && mou.approvalStage === 'Pending HOD') ||
      (user.role === 'PRINCIPAL' && mou.approvalStage === 'Pending Principal') ||
      (user.role === 'DIRECTOR' &&
        (mou.approvalStage === 'Pending HOD' || mou.approvalStage === 'Pending Principal'))
    ) {
      notifications.push({
        id: `notif-appr-${mou.id}`,
        type: 'APPROVAL_NEEDED',
        severity: 'info',
        title: `Approval Required: ${mou.companyName}`,
        message: `${mou.department} submitted MoU (${mou.approvalStage}) for review.`,
        targetType: 'mou',
        targetId: mou.id,
        school: mou.school,
        department: mou.department,
        createdAt: mou.updatedAt,
      });
    }
  }

  if (user.role === 'COORDINATOR' || user.role === 'DIRECTOR') {
    for (const app of applications) {
      const inScope =
        user.role === 'DIRECTOR' ||
        (user.school === app.school && user.department === app.mouDepartment) ||
        (user.school === app.school && user.department === app.department);
      if (inScope && (app.status === 'Submitted' || app.status === 'Under Review')) {
        notifications.push({
          id: `notif-app-${app.id}`,
          type: 'APPLICATION_PENDING',
          severity: 'info',
          title: `Internship Application: ${app.studentName}`,
          message: `${app.rollNumber} applied for ${app.companyName} (${app.status}).`,
          targetType: 'application',
          targetId: app.id,
          school: app.school,
          department: app.department,
          createdAt: app.updatedAt,
        });
      }
    }
  }

  return notifications.sort((a, b) => {
    const rank = { critical: 0, warning: 1, info: 2 };
    if (rank[a.severity] !== rank[b.severity]) return rank[a.severity] - rank[b.severity];
    return b.createdAt.localeCompare(a.createdAt);
  });
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Ensure initial database file exists on startup
  loadDatabase();

  // Attach authenticated user if valid Bearer token is provided
  app.use((req: AuthenticatedRequest, _res, next) => {
    const token = extractBearerToken(req);
    if (token) {
      const payload = verifySessionToken(token);
      if (payload) {
        const db = loadDatabase();
        const found = db.users.find((u) => u.id === payload.sub);
        if (found) {
          req.authUser = toPublicUser(found);
        }
      }
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/auth/bootstrap-status', (_req, res) => {
    const db = loadDatabase();
    const envPasscodeConfigured = Boolean(process.env.DIRECTOR_PASSCODE?.trim());
    res.json({
      directorClaimed: db.directorClaimed || envPasscodeConfigured,
      envPasscodeConfigured,
      registeredDirectory: db.users.map((u) => ({
        name: u.name,
        email: u.email,
        role: u.role,
        school: u.school,
        department: u.department,
      })),
    });
  });

  app.post('/api/auth/setup-director', async (req, res) => {
    const envPasscode = process.env.DIRECTOR_PASSCODE?.trim();
    if (envPasscode) {
      res.status(403).json({
        error: 'Director authentication is managed by the configured server secret.',
      });
      return;
    }

    const name = cleanString(req.body?.name, 100);
    const email = cleanString(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!name || !email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid name and institutional email are required.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    try {
      const created = await withDatabaseMutation((db) => {
        if (db.directorClaimed || db.users.some((u) => u.role === 'DIRECTOR')) {
          throw new Error('DIRECTOR_ALREADY_CLAIMED');
        }
        if (db.users.some((u) => u.email.toLowerCase() === email)) {
          throw new Error('EMAIL_EXISTS');
        }
        const newUser = {
          id: `usr-${crypto.randomUUID()}`,
          name,
          email,
          role: 'DIRECTOR' as const,
          school: 'All Schools' as const,
          department: 'All Departments',
          verified: true,
          createdAt: new Date().toISOString(),
          passwordHash: hashPassword(password),
        };
        db.users.push(newUser);
        db.directorClaimed = true;
        return toPublicUser(newUser);
      });

      const token = signSessionToken(created.id, created.role);
      res.status(201).json({ user: created, token });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'DIRECTOR_ALREADY_CLAIMED') {
        res.status(409).json({ error: 'Campus Director account has already been claimed.' });
        return;
      }
      if (msg === 'EMAIL_EXISTS') {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }
      res.status(500).json({ error: 'Failed to initialize Director account.' });
    }
  });

  app.post('/api/auth/register', async (req, res) => {
    const name = cleanString(req.body?.name, 100);
    const email = cleanString(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = cleanString(req.body?.role, 24) as UserRole;
    const rawSchool = cleanString(req.body?.school, 80) as CampusSchool;
    const rawDept = cleanString(req.body?.department, 80);
    const rollNumber = cleanString(req.body?.rollNumber, 40);

    if (!name || !email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid name and email are required.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    const allowedSelfRoles: UserRole[] = ['STUDENT', 'COORDINATOR', 'HOD', 'PRINCIPAL'];
    if (!allowedSelfRoles.includes(role)) {
      res.status(403).json({ error: 'Invalid role selection for registration.' });
      return;
    }

    if (!CAMPUS_SCHOOLS.includes(rawSchool)) {
      res.status(400).json({ error: 'Please select a valid campus school.' });
      return;
    }

    let finalDepartment = rawDept;
    if (role === 'PRINCIPAL') {
      finalDepartment = 'All School Departments';
    } else {
      const validDepts = SCHOOL_DEPARTMENTS[rawSchool];
      if (!validDepts.includes(rawDept)) {
        res.status(400).json({ error: 'Selected department does not belong to the chosen school.' });
        return;
      }
    }

    if (role === 'STUDENT' && !rollNumber) {
      res.status(400).json({ error: 'Roll / PRN number is required for student accounts.' });
      return;
    }

    try {
      const created = await withDatabaseMutation((db) => {
        if (db.users.some((u) => u.email.toLowerCase() === email)) {
          throw new Error('EMAIL_EXISTS');
        }
        const newUser = {
          id: `usr-${crypto.randomUUID()}`,
          name,
          email,
          role,
          school: rawSchool,
          department: finalDepartment,
          rollNumber: role === 'STUDENT' ? rollNumber : undefined,
          verified: true,
          createdAt: new Date().toISOString(),
          passwordHash: hashPassword(password),
        };
        db.users.push(newUser);
        return toPublicUser(newUser);
      });

      const token = signSessionToken(created.id, created.role);
      res.status(201).json({ user: created, token });
    } catch (err) {
      if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
        res.status(409).json({ error: 'An account with this email is already registered.' });
        return;
      }
      res.status(500).json({ error: 'Registration failed.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    const email = cleanString(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const envDirectorPasscode = process.env.DIRECTOR_PASSCODE?.trim();
    const db = loadDatabase();
    const found = db.users.find((u) => u.email.toLowerCase() === email);

    if (!found && envDirectorPasscode && password === envDirectorPasscode) {
      // Allow Director login via configured env passcode on first sign-in
      const directorUser = await withDatabaseMutation((mutDb) => {
        const existingDir = mutDb.users.find((u) => u.email.toLowerCase() === email);
        if (existingDir) return toPublicUser(existingDir);
        const created = {
          id: `usr-${crypto.randomUUID()}`,
          name: 'Campus Director',
          email,
          role: 'DIRECTOR' as const,
          school: 'All Schools' as const,
          department: 'All Departments',
          verified: true,
          createdAt: new Date().toISOString(),
          passwordHash: hashPassword(password),
        };
        mutDb.users.push(created);
        mutDb.directorClaimed = true;
        return toPublicUser(created);
      });
      const token = signSessionToken(directorUser.id, directorUser.role);
      res.json({ user: directorUser, token });
      return;
    }

    if (!found) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const isDirectorEnvOverride =
      found.role === 'DIRECTOR' &&
      Boolean(envDirectorPasscode) &&
      password === envDirectorPasscode;

    if (!isDirectorEnvOverride && !verifyPassword(password, found.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const publicUser = toPublicUser(found);
    const token = signSessionToken(publicUser.id, publicUser.role);
    res.json({ user: publicUser, token });
  });

  app.get('/api/auth/me', (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Session expired or invalid.' });
      return;
    }
    res.json({ user: req.authUser });
  });

  // Director user management
  app.get('/api/users', requireRoles('DIRECTOR'), (_req, res) => {
    const db = loadDatabase();
    res.json({ users: db.users.map(toPublicUser) });
  });

  app.patch('/api/users/:id/role', requireRoles('DIRECTOR'), async (req: AuthenticatedRequest, res) => {
    const targetId = cleanString(req.params.id, 80);
    const role = cleanString(req.body?.role, 24) as UserRole;
    const school = cleanString(req.body?.school, 80) as CampusSchool | 'All Schools';
    const department = cleanString(req.body?.department, 80);

    const validRoles: UserRole[] = ['DIRECTOR', 'PRINCIPAL', 'HOD', 'COORDINATOR', 'STUDENT'];
    if (!validRoles.includes(role)) {
      res.status(400).json({ error: 'Invalid role specified.' });
      return;
    }

    try {
      const updated = await withDatabaseMutation((db) => {
        const idx = db.users.findIndex((u) => u.id === targetId);
        if (idx === -1) throw new Error('NOT_FOUND');
        const target = db.users[idx];
        target.role = role;
        if (role === 'DIRECTOR') {
          target.school = 'All Schools';
          target.department = 'All Departments';
        } else if (CAMPUS_SCHOOLS.includes(school as CampusSchool)) {
          target.school = school;
          target.department =
            role === 'PRINCIPAL'
              ? 'All School Departments'
              : SCHOOL_DEPARTMENTS[school as CampusSchool].includes(department)
                ? department
                : SCHOOL_DEPARTMENTS[school as CampusSchool][0];
        }
        return toPublicUser(target);
      });
      res.json({ user: updated });
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      res.status(500).json({ error: 'Failed to update user role.' });
    }
  });

  // Dashboard Overview (strictly scoped by role)
  app.get('/api/dashboard/overview', (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const user = req.authUser;
    const db = loadDatabase();
    const allMous = db.mous.map(computeMouHealth);

    const scopedMous =
      user.role === 'STUDENT'
        ? allMous.filter((m) => m.approvalStage === 'Approved' && m.status !== 'Expired')
        : allMous.filter((m) => canViewRecord(user, m.school, m.department));

    const scopedInternships =
      user.role === 'STUDENT'
        ? db.internships.filter((i) => i.department === user.department)
        : db.internships.filter((i) => canViewRecord(user, i.school, i.department));

    const scopedApplications =
      user.role === 'STUDENT'
        ? db.applications.filter((a) => a.studentId === user.id)
        : user.role === 'DIRECTOR'
          ? db.applications
          : user.role === 'PRINCIPAL'
            ? db.applications.filter((a) => a.school === user.school)
            : db.applications.filter(
                (a) =>
                  (a.school === user.school && a.department === user.department) ||
                  (a.school === user.school && a.mouDepartment === user.department)
              );

    const scopeLabel =
      user.role === 'DIRECTOR'
        ? 'Entire Campus (3 Schools · 9 Departments)'
        : user.role === 'PRINCIPAL'
          ? `${user.school}`
          : user.role === 'STUDENT'
            ? `${user.department} · Student Portal`
            : `${user.department} (${user.school})`;

    const activeMous = scopedMous.filter(
      (m) => m.status === 'Active' || m.status === 'Expiring Soon'
    ).length;
    const expiringSoonMous = scopedMous.filter((m) => m.status === 'Expiring Soon').length;
    const expiredMous = scopedMous.filter((m) => m.status === 'Expired').length;
    const pendingApprovals = scopedMous.filter(
      (m) => m.approvalStage === 'Pending HOD' || m.approvalStage === 'Pending Principal'
    ).length;
    const totalBeneficiaries = scopedInternships.reduce(
      (sum, rec) => sum + (Number(rec.beneficiariesCount) || 0),
      0
    );
    const partnerCompaniesCount = new Set(
      scopedMous.map((m) => m.companyName.trim().toLowerCase())
    ).size;

    const yearSet = new Set<string>(ACADEMIC_YEARS);
    for (const m of scopedMous) yearSet.add(m.academicYear);
    for (const i of scopedInternships) yearSet.add(i.academicYear);

    const sortedYears = Array.from(yearSet).sort();
    const historicalTrends = sortedYears.map((yr) => {
      const yrMous = scopedMous.filter((m) => m.academicYear === yr);
      const yrInts = scopedInternships.filter((i) => i.academicYear === yr);
      return {
        academicYear: yr,
        mouCount: yrMous.length,
        activeMouCount: yrMous.filter((m) => m.status !== 'Expired').length,
        internshipRecords: yrInts.length,
        beneficiaries: yrInts.reduce((s, r) => s + r.beneficiariesCount, 0),
      };
    });

    const visibleDepartments =
      user.role === 'DIRECTOR'
        ? ALL_DEPARTMENTS
        : user.role === 'PRINCIPAL'
          ? [...(SCHOOL_DEPARTMENTS[user.school as CampusSchool] ?? [])]
          : [user.department];

    const departmentBreakdown = visibleDepartments.map((dept) => {
      const school = getSchoolForDepartment(dept);
      const deptMous = scopedMous.filter((m) => m.department === dept);
      const deptInts = scopedInternships.filter((i) => i.department === dept);
      const deptApps = scopedApplications.filter(
        (a) => a.department === dept || a.mouDepartment === dept
      );
      return {
        department: dept,
        school,
        mouCount: deptMous.length,
        activeMous: deptMous.filter((m) => m.status === 'Active' || m.status === 'Expiring Soon').length,
        expiringSoonMous: deptMous.filter((m) => m.status === 'Expiring Soon').length,
        beneficiaries: deptInts.reduce((s, r) => s + r.beneficiariesCount, 0),
        applicationsCount: deptApps.length,
      };
    });

    const visibleSchools =
      user.role === 'DIRECTOR'
        ? [...CAMPUS_SCHOOLS]
        : [user.school as CampusSchool];

    const schoolBreakdown = visibleSchools
      .filter((s) => CAMPUS_SCHOOLS.includes(s))
      .map((school) => {
        const sMous = scopedMous.filter((m) => m.school === school);
        const sInts = scopedInternships.filter((i) => i.school === school);
        return {
          school,
          mouCount: sMous.length,
          beneficiaries: sInts.reduce((sum, r) => sum + r.beneficiariesCount, 0),
          departmentsCount: SCHOOL_DEPARTMENTS[school].length,
        };
      });

    const recentAlerts = buildNotificationsForUser(user, db.mous, db.applications).slice(0, 8);

    const payload: DashboardOverview = {
      scopeLabel,
      kpis: {
        totalMous: scopedMous.length,
        activeMous,
        expiringSoonMous,
        expiredMous,
        pendingApprovals,
        totalInternshipRecords: scopedInternships.length,
        totalBeneficiaries,
        totalApplications: scopedApplications.length,
        partnerCompaniesCount,
      },
      historicalTrends,
      departmentBreakdown,
      schoolBreakdown,
      recentAlerts,
    };

    res.json(payload);
  });

  // Notifications endpoint
  app.get('/api/notifications', (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const db = loadDatabase();
    const notifications = buildNotificationsForUser(req.authUser, db.mous, db.applications);
    res.json({ notifications });
  });

  // MoU Routes
  app.get('/api/mous', (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const user = req.authUser;
    const db = loadDatabase();
    const enriched = db.mous.map(computeMouHealth);

    const visible =
      user.role === 'STUDENT'
        ? enriched.filter((m) => m.approvalStage === 'Approved' && m.status !== 'Expired')
        : enriched.filter((m) => canViewRecord(user, m.school, m.department));

    res.json({ mous: visible.sort((a, b) => a.srNo - b.srNo) });
  });

  app.post(
    '/api/mous',
    requireRoles('COORDINATOR', 'DIRECTOR'),
    upload.single('attachment'),
    async (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const companyName = cleanString(req.body?.companyName, 160);
      const duration = cleanString(req.body?.duration, 60);
      const startDate = cleanString(req.body?.startDate, 20);
      const endDate = cleanString(req.body?.endDate, 20);
      const academicYear = cleanString(req.body?.academicYear, 20);
      const spocName = cleanString(req.body?.spocName, 120);
      const spocEmail = cleanString(req.body?.spocEmail, 120);
      const rawStatus = cleanString(req.body?.status, 30) as MouStatus;
      const rawLink = cleanString(req.body?.link, 300);
      const requestedDepartment = cleanString(req.body?.department, 80);
      const submitForApproval = String(req.body?.submitForApproval ?? 'true') === 'true';

      const targetDepartment =
        user.role === 'COORDINATOR'
          ? user.department
          : ALL_DEPARTMENTS.includes(requestedDepartment)
            ? requestedDepartment
            : '';

      if (!targetDepartment) {
        removeStoredFile(toAttachment(req.file, user.name));
        res.status(400).json({ error: 'Valid department is required.' });
        return;
      }

      const targetSchool = getSchoolForDepartment(targetDepartment);
      if (!canMutateDepartmentRecord(user, targetSchool, targetDepartment)) {
        removeStoredFile(toAttachment(req.file, user.name));
        res.status(403).json({ error: 'You can only manage MoUs for your assigned department.' });
        return;
      }

      if (!companyName || !duration || !startDate || !endDate || !academicYear || !spocName) {
        removeStoredFile(toAttachment(req.file, user.name));
        res.status(400).json({ error: 'All mandatory MoU fields must be provided.' });
        return;
      }

      const validatedLink = validateHttpUrl(rawLink);
      if (validatedLink === null) {
        removeStoredFile(toAttachment(req.file, user.name));
        res.status(400).json({ error: 'Company link must be a valid http:// or https:// URL.' });
        return;
      }

      const validStatuses: MouStatus[] = ['Active', 'Expiring Soon', 'Expired', 'Pending Renewal', 'Draft'];
      const status: MouStatus = validStatuses.includes(rawStatus) ? rawStatus : 'Active';
      const srNoInput = Number(req.body?.srNo);

      const approvalStage: ApprovalStage =
        user.role === 'DIRECTOR'
          ? 'Approved'
          : submitForApproval
            ? 'Pending HOD'
            : 'Draft';

      const attachment = toAttachment(req.file, user.name);
      const now = new Date().toISOString();

      const created = await withDatabaseMutation((db) => {
        const nextSrNo =
          Number.isInteger(srNoInput) && srNoInput > 0
            ? srNoInput
            : db.mous.reduce((max, m) => Math.max(max, m.srNo), 0) + 1;

        const record: MouRecord = {
          id: `mou-${crypto.randomUUID()}`,
          srNo: nextSrNo,
          companyName,
          duration,
          startDate,
          endDate,
          academicYear,
          spocName,
          spocEmail: spocEmail || undefined,
          status,
          link: validatedLink,
          school: targetSchool,
          department: targetDepartment,
          approvalStage,
          approvalHistory: [
            {
              stage: approvalStage,
              action: approvalStage === 'Approved' ? 'Created & Approved' : submitForApproval ? 'Submitted for HOD Approval' : 'Saved as Draft',
              actorName: user.name,
              actorRole: user.role,
              remarks: 'Initial MoU entry created.',
              timestamp: now,
            },
          ],
          attachment,
          createdBy: user.id,
          createdAt: now,
          updatedAt: now,
        };
        db.mous.push(record);
        return computeMouHealth(record);
      });

      res.status(201).json({ mou: created });
    }
  );

  app.put(
    '/api/mous/:id',
    requireRoles('COORDINATOR', 'DIRECTOR'),
    upload.single('attachment'),
    async (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const id = cleanString(req.params.id, 80);
      const companyName = cleanString(req.body?.companyName, 160);
      const duration = cleanString(req.body?.duration, 60);
      const startDate = cleanString(req.body?.startDate, 20);
      const endDate = cleanString(req.body?.endDate, 20);
      const academicYear = cleanString(req.body?.academicYear, 20);
      const spocName = cleanString(req.body?.spocName, 120);
      const spocEmail = cleanString(req.body?.spocEmail, 120);
      const rawStatus = cleanString(req.body?.status, 30) as MouStatus;
      const rawLink = cleanString(req.body?.link, 300);

      const validatedLink = validateHttpUrl(rawLink);
      if (validatedLink === null) {
        removeStoredFile(toAttachment(req.file, user.name));
        res.status(400).json({ error: 'Company link must be a valid http:// or https:// URL.' });
        return;
      }

      const newAttachment = toAttachment(req.file, user.name);

      try {
        const updated = await withDatabaseMutation((db) => {
          const idx = db.mous.findIndex((m) => m.id === id);
          if (idx === -1) throw new Error('NOT_FOUND');
          const existing = db.mous[idx];
          if (!canMutateDepartmentRecord(user, existing.school, existing.department)) {
            throw new Error('FORBIDDEN');
          }

          const srNoInput = Number(req.body?.srNo);
          const validStatuses: MouStatus[] = ['Active', 'Expiring Soon', 'Expired', 'Pending Renewal', 'Draft'];

          if (newAttachment && existing.attachment) {
            removeStoredFile(existing.attachment);
          }

          const updatedRecord: MouRecord = {
            ...existing,
            srNo: Number.isInteger(srNoInput) && srNoInput > 0 ? srNoInput : existing.srNo,
            companyName: companyName || existing.companyName,
            duration: duration || existing.duration,
            startDate: startDate || existing.startDate,
            endDate: endDate || existing.endDate,
            academicYear: academicYear || existing.academicYear,
            spocName: spocName || existing.spocName,
            spocEmail: spocEmail || existing.spocEmail,
            status: validStatuses.includes(rawStatus) ? rawStatus : existing.status,
            link: rawLink !== undefined ? validatedLink : existing.link,
            attachment: newAttachment ?? existing.attachment,
            updatedAt: new Date().toISOString(),
          };

          db.mous[idx] = updatedRecord;
          return computeMouHealth(updatedRecord);
        });

        res.json({ mou: updated });
      } catch (err) {
        removeStoredFile(newAttachment);
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'NOT_FOUND') {
          res.status(404).json({ error: 'MoU record not found.' });
          return;
        }
        if (msg === 'FORBIDDEN') {
          res.status(403).json({ error: 'You cannot edit MoUs outside your department.' });
          return;
        }
        res.status(500).json({ error: 'Failed to update MoU record.' });
      }
    }
  );

  app.post('/api/mous/:id/workflow', async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const user = req.authUser;
    const id = cleanString(req.params.id, 80);
    const action = cleanString(req.body?.action, 40); // 'submit' | 'approve' | 'reject' | 'renew'
    const remarks = cleanString(req.body?.remarks, 300) || 'Workflow action recorded.';

    try {
      const updated = await withDatabaseMutation((db) => {
        const idx = db.mous.findIndex((m) => m.id === id);
        if (idx === -1) throw new Error('NOT_FOUND');
        const mou = db.mous[idx];

        if (!canViewRecord(user, mou.school, mou.department)) {
          throw new Error('FORBIDDEN');
        }

        const now = new Date().toISOString();

        if (action === 'submit') {
          if (user.role !== 'COORDINATOR' && user.role !== 'DIRECTOR') throw new Error('FORBIDDEN');
          mou.approvalStage = 'Pending HOD';
          mou.approvalHistory.push({
            stage: 'Pending HOD',
            action: 'Submitted for Approval',
            actorName: user.name,
            actorRole: user.role,
            remarks,
            timestamp: now,
          });
        } else if (action === 'approve') {
          if (user.role === 'HOD') {
            mou.approvalStage = 'Pending Principal';
            mou.approvalHistory.push({
              stage: 'Pending Principal',
              action: 'Approved by HOD',
              actorName: user.name,
              actorRole: user.role,
              remarks,
              timestamp: now,
            });
          } else if (user.role === 'PRINCIPAL' || user.role === 'DIRECTOR') {
            mou.approvalStage = 'Approved';
            if (mou.status === 'Draft' || mou.status === 'Pending Renewal') {
              mou.status = 'Active';
            }
            mou.approvalHistory.push({
              stage: 'Approved',
              action: `Final Approval (${user.role})`,
              actorName: user.name,
              actorRole: user.role,
              remarks,
              timestamp: now,
            });
          } else {
            throw new Error('FORBIDDEN');
          }
        } else if (action === 'reject') {
          if (user.role !== 'HOD' && user.role !== 'PRINCIPAL' && user.role !== 'DIRECTOR') {
            throw new Error('FORBIDDEN');
          }
          mou.approvalStage = 'Revision Requested';
          mou.approvalHistory.push({
            stage: 'Revision Requested',
            action: 'Revision Requested',
            actorName: user.name,
            actorRole: user.role,
            remarks,
            timestamp: now,
          });
        } else if (action === 'renew') {
          if (user.role !== 'COORDINATOR' && user.role !== 'DIRECTOR') throw new Error('FORBIDDEN');
          mou.status = 'Pending Renewal';
          mou.approvalStage = user.role === 'DIRECTOR' ? 'Approved' : 'Pending HOD';
          mou.approvalHistory.push({
            stage: mou.approvalStage,
            action: 'Renewal Initiated',
            actorName: user.name,
            actorRole: user.role,
            remarks,
            timestamp: now,
          });
        } else {
          throw new Error('INVALID_ACTION');
        }

        mou.updatedAt = now;
        db.mous[idx] = mou;
        return computeMouHealth(mou);
      });

      res.json({ mou: updated });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'NOT_FOUND') {
        res.status(404).json({ error: 'MoU record not found.' });
        return;
      }
      if (msg === 'FORBIDDEN') {
        res.status(403).json({ error: 'You are not authorized for this workflow step.' });
        return;
      }
      if (msg === 'INVALID_ACTION') {
        res.status(400).json({ error: 'Invalid workflow action.' });
        return;
      }
      res.status(500).json({ error: 'Workflow update failed.' });
    }
  });

  app.delete('/api/mous/:id', requireRoles('COORDINATOR', 'DIRECTOR'), async (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const id = cleanString(req.params.id, 80);

    try {
      await withDatabaseMutation((db) => {
        const idx = db.mous.findIndex((m) => m.id === id);
        if (idx === -1) throw new Error('NOT_FOUND');
        const target = db.mous[idx];
        if (!canMutateDepartmentRecord(user, target.school, target.department)) {
          throw new Error('FORBIDDEN');
        }
        removeStoredFile(target.attachment);
        db.mous.splice(idx, 1);
      });
      res.json({ deleted: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'NOT_FOUND') {
        res.status(404).json({ error: 'MoU record not found.' });
        return;
      }
      if (msg === 'FORBIDDEN') {
        res.status(403).json({ error: 'You cannot delete MoUs outside your department.' });
        return;
      }
      res.status(500).json({ error: 'Failed to delete MoU.' });
    }
  });

  // Internship Routes
  app.get('/api/internships', (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const user = req.authUser;
    if (user.role === 'STUDENT') {
      res.status(403).json({ error: 'Department internship summary ledger is restricted to staff.' });
      return;
    }
    const db = loadDatabase();
    const visible = db.internships.filter((i) => canViewRecord(user, i.school, i.department));
    res.json({ internships: visible.sort((a, b) => a.srNo - b.srNo) });
  });

  app.post(
    '/api/internships',
    requireRoles('COORDINATOR', 'DIRECTOR'),
    upload.single('attachment'),
    async (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const academicYear = cleanString(req.body?.academicYear, 20);
      const requestedDepartment = cleanString(req.body?.department, 80);
      const companyName = cleanString(req.body?.companyName, 160);
      const mouId = cleanString(req.body?.mouId, 80);
      const beneficiariesCount = Number(req.body?.beneficiariesCount);
      const duration = cleanString(req.body?.duration, 60);

      const targetDepartment =
        user.role === 'COORDINATOR'
          ? user.department
          : ALL_DEPARTMENTS.includes(requestedDepartment)
            ? requestedDepartment
            : '';

      if (!targetDepartment) {
        removeStoredFile(toAttachment(req.file, user.name));
        res.status(400).json({ error: 'Valid department is required.' });
        return;
      }
      const targetSchool = getSchoolForDepartment(targetDepartment);
      if (!canMutateDepartmentRecord(user, targetSchool, targetDepartment)) {
        removeStoredFile(toAttachment(req.file, user.name));
        res.status(403).json({ error: 'You can only manage internships for your assigned department.' });
        return;
      }

      if (
        !academicYear ||
        !companyName ||
        !duration ||
        !Number.isFinite(beneficiariesCount) ||
        beneficiariesCount < 1
      ) {
        removeStoredFile(toAttachment(req.file, user.name));
        res.status(400).json({ error: 'All internship fields including valid beneficiary count are required.' });
        return;
      }

      const attachment = toAttachment(req.file, user.name);
      const srNoInput = Number(req.body?.srNo);
      const now = new Date().toISOString();

      const created = await withDatabaseMutation((db) => {
        const nextSrNo =
          Number.isInteger(srNoInput) && srNoInput > 0
            ? srNoInput
            : db.internships.reduce((max, r) => Math.max(max, r.srNo), 0) + 1;
        const record: InternshipRecord = {
          id: `int-${crypto.randomUUID()}`,
          srNo: nextSrNo,
          academicYear,
          school: targetSchool,
          department: targetDepartment,
          companyName,
          mouId: mouId || undefined,
          beneficiariesCount: Math.round(beneficiariesCount),
          duration,
          attachment,
          createdBy: user.id,
          createdAt: now,
          updatedAt: now,
        };
        db.internships.push(record);
        return record;
      });

      res.status(201).json({ internship: created });
    }
  );

  app.put(
    '/api/internships/:id',
    requireRoles('COORDINATOR', 'DIRECTOR'),
    upload.single('attachment'),
    async (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const id = cleanString(req.params.id, 80);
      const academicYear = cleanString(req.body?.academicYear, 20);
      const companyName = cleanString(req.body?.companyName, 160);
      const mouId = cleanString(req.body?.mouId, 80);
      const beneficiariesCount = Number(req.body?.beneficiariesCount);
      const duration = cleanString(req.body?.duration, 60);
      const newAttachment = toAttachment(req.file, user.name);

      try {
        const updated = await withDatabaseMutation((db) => {
          const idx = db.internships.findIndex((i) => i.id === id);
          if (idx === -1) throw new Error('NOT_FOUND');
          const existing = db.internships[idx];
          if (!canMutateDepartmentRecord(user, existing.school, existing.department)) {
            throw new Error('FORBIDDEN');
          }

          if (newAttachment && existing.attachment) {
            removeStoredFile(existing.attachment);
          }

          const srNoInput = Number(req.body?.srNo);
          const updatedRecord: InternshipRecord = {
            ...existing,
            srNo: Number.isInteger(srNoInput) && srNoInput > 0 ? srNoInput : existing.srNo,
            academicYear: academicYear || existing.academicYear,
            companyName: companyName || existing.companyName,
            mouId: mouId || existing.mouId,
            beneficiariesCount:
              Number.isFinite(beneficiariesCount) && beneficiariesCount >= 1
                ? Math.round(beneficiariesCount)
                : existing.beneficiariesCount,
            duration: duration || existing.duration,
            attachment: newAttachment ?? existing.attachment,
            updatedAt: new Date().toISOString(),
          };
          db.internships[idx] = updatedRecord;
          return updatedRecord;
        });

        res.json({ internship: updated });
      } catch (err) {
        removeStoredFile(newAttachment);
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'NOT_FOUND') {
          res.status(404).json({ error: 'Internship record not found.' });
          return;
        }
        if (msg === 'FORBIDDEN') {
          res.status(403).json({ error: 'You cannot edit records outside your department.' });
          return;
        }
        res.status(500).json({ error: 'Failed to update internship record.' });
      }
    }
  );

  app.delete('/api/internships/:id', requireRoles('COORDINATOR', 'DIRECTOR'), async (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const id = cleanString(req.params.id, 80);

    try {
      await withDatabaseMutation((db) => {
        const idx = db.internships.findIndex((i) => i.id === id);
        if (idx === -1) throw new Error('NOT_FOUND');
        const target = db.internships[idx];
        if (!canMutateDepartmentRecord(user, target.school, target.department)) {
          throw new Error('FORBIDDEN');
        }
        removeStoredFile(target.attachment);
        db.internships.splice(idx, 1);
      });
      res.json({ deleted: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'NOT_FOUND') {
        res.status(404).json({ error: 'Internship record not found.' });
        return;
      }
      if (msg === 'FORBIDDEN') {
        res.status(403).json({ error: 'You cannot delete records outside your department.' });
        return;
      }
      res.status(500).json({ error: 'Failed to delete internship record.' });
    }
  });

  // Student Applications Routes
  app.get('/api/applications', (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const user = req.authUser;
    const db = loadDatabase();
    let visible: StudentApplication[] = [];

    if (user.role === 'STUDENT') {
      visible = db.applications.filter((a) => a.studentId === user.id);
    } else if (user.role === 'DIRECTOR') {
      visible = db.applications;
    } else if (user.role === 'PRINCIPAL') {
      visible = db.applications.filter((a) => a.school === user.school);
    } else {
      visible = db.applications.filter(
        (a) =>
          (a.school === user.school && a.department === user.department) ||
          (a.school === user.school && a.mouDepartment === user.department)
      );
    }

    res.json({
      applications: visible.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    });
  });

  app.post(
    '/api/applications',
    requireRoles('STUDENT'),
    upload.single('resume'),
    async (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const mouId = cleanString(req.body?.mouId, 80);
      const academicYear = cleanString(req.body?.academicYear, 20) || '2026-27';
      const preferredDuration = cleanString(req.body?.preferredDuration, 60);
      const statementOfPurpose = cleanString(req.body?.statementOfPurpose, 1500);
      const resumeAttachment = toAttachment(req.file, user.name);

      if (!mouId || !preferredDuration || !statementOfPurpose) {
        removeStoredFile(resumeAttachment);
        res.status(400).json({ error: 'Please select an MoU company, duration, and statement of purpose.' });
        return;
      }

      try {
        const created = await withDatabaseMutation((db) => {
          const mou = db.mous.map(computeMouHealth).find((m) => m.id === mouId);
          if (!mou || mou.approvalStage !== 'Approved' || mou.status === 'Expired') {
            throw new Error('INVALID_MOU');
          }
          const alreadyActive = db.applications.some(
            (a) => a.studentId === user.id && a.mouId === mouId && a.status !== 'Rejected'
          );
          if (alreadyActive) {
            throw new Error('DUPLICATE_APP');
          }

          const now = new Date().toISOString();
          const appRecord: StudentApplication = {
            id: `app-${crypto.randomUUID()}`,
            studentId: user.id,
            studentName: user.name,
            studentEmail: user.email,
            rollNumber: user.rollNumber || 'N/A',
            school: user.school as CampusSchool,
            department: user.department,
            mouId: mou.id,
            companyName: mou.companyName,
            mouDepartment: mou.department,
            academicYear,
            preferredDuration,
            statementOfPurpose,
            status: 'Submitted',
            coordinatorRemarks: 'Application received. Pending coordinator review.',
            resumeAttachment,
            createdAt: now,
            updatedAt: now,
          };
          db.applications.push(appRecord);
          return appRecord;
        });

        res.status(201).json({ application: created });
      } catch (err) {
        removeStoredFile(resumeAttachment);
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'INVALID_MOU') {
          res.status(400).json({ error: 'Applications are only accepted for active, approved MoU partners.' });
          return;
        }
        if (msg === 'DUPLICATE_APP') {
          res.status(409).json({ error: 'You already have an active application for this partner company.' });
          return;
        }
        res.status(500).json({ error: 'Failed to submit internship application.' });
      }
    }
  );

  app.patch(
    '/api/applications/:id/status',
    requireRoles('COORDINATOR', 'DIRECTOR'),
    async (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const id = cleanString(req.params.id, 80);
      const status = cleanString(req.body?.status, 30) as ApplicationStatus;
      const coordinatorRemarks = cleanString(req.body?.coordinatorRemarks, 400);

      const allowedStatuses: ApplicationStatus[] = [
        'Submitted',
        'Under Review',
        'Shortlisted',
        'Approved',
        'Completed',
        'Rejected',
      ];
      if (!allowedStatuses.includes(status)) {
        res.status(400).json({ error: 'Invalid application status.' });
        return;
      }

      try {
        const updated = await withDatabaseMutation((db) => {
          const idx = db.applications.findIndex((a) => a.id === id);
          if (idx === -1) throw new Error('NOT_FOUND');
          const appRec = db.applications[idx];
          const inScope =
            user.role === 'DIRECTOR' ||
            (user.school === appRec.school && user.department === appRec.department) ||
            (user.school === appRec.school && user.department === appRec.mouDepartment);
          if (!inScope) throw new Error('FORBIDDEN');

          appRec.status = status;
          if (coordinatorRemarks) appRec.coordinatorRemarks = coordinatorRemarks;
          appRec.updatedAt = new Date().toISOString();
          db.applications[idx] = appRec;
          return appRec;
        });
        res.json({ application: updated });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'NOT_FOUND') {
          res.status(404).json({ error: 'Application not found.' });
          return;
        }
        if (msg === 'FORBIDDEN') {
          res.status(403).json({ error: 'You can only review applications within your department.' });
          return;
        }
        res.status(500).json({ error: 'Failed to update application status.' });
      }
    }
  );

  // Authenticated secure file download with strict path confinement
  app.get('/api/files/:storedName', (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const safeName = path.basename(cleanString(req.params.storedName, 160));
    if (!safeName || safeName === '.' || safeName === '..') {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    const resolved = path.resolve(UPLOAD_DIR, safeName);
    if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    if (!fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }

    const db = loadDatabase();
    const user = req.authUser;

    // Authorize file access based on owning MoU, Internship, or Student Application
    const matchingMou = db.mous.find((m) => m.attachment?.storedName === safeName);
    const matchingInt = db.internships.find((i) => i.attachment?.storedName === safeName);
    const matchingApp = db.applications.find((a) => a.resumeAttachment?.storedName === safeName);

    let authorized = false;
    if (matchingMou) {
      authorized =
        user.role === 'STUDENT'
          ? matchingMou.approvalStage === 'Approved'
          : canViewRecord(user, matchingMou.school, matchingMou.department);
    } else if (matchingInt) {
      authorized = user.role !== 'STUDENT' && canViewRecord(user, matchingInt.school, matchingInt.department);
    } else if (matchingApp) {
      authorized =
        user.role === 'DIRECTOR' ||
        (user.role === 'STUDENT' && matchingApp.studentId === user.id) ||
        (user.role === 'PRINCIPAL' && user.school === matchingApp.school) ||
        ((user.role === 'HOD' || user.role === 'COORDINATOR') &&
          user.school === matchingApp.school &&
          (user.department === matchingApp.department || user.department === matchingApp.mouDepartment));
    }

    if (!authorized) {
      res.status(403).json({ error: 'You are not authorized to access this document.' });
      return;
    }

    const originalName =
      matchingMou?.attachment?.originalName ??
      matchingInt?.attachment?.originalName ??
      matchingApp?.resumeAttachment?.originalName ??
      safeName;

    res.setHeader('Content-Disposition', `inline; filename="${originalName.replace(/"/g, '')}"`);
    res.sendFile(resolved);
  });

  // Multer & API error handler
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof multer.MulterError || err instanceof Error) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  });

  // Vite integration in development, static assets in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CampusBridge server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
