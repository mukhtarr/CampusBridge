import fs from 'node:fs';
import path from 'node:path';
import type {
  InternshipRecord,
  MouRecord,
  MouStatus,
  StudentApplication,
  UserProfile,
} from '../src/types/campus.ts';
import { buildInitialInternships, buildInitialMous } from './seed.ts';

export interface StoredUser extends UserProfile {
  passwordHash: string;
}

export interface CampusDatabase {
  directorClaimed: boolean;
  users: StoredUser[];
  mous: MouRecord[];
  internships: InternshipRecord[];
  applications: StudentApplication[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'campus-db.json');

let writeQueue: Promise<void> = Promise.resolve();

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadDatabase(): CampusDatabase {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    const initial: CampusDatabase = {
      directorClaimed: false,
      users: [],
      mous: buildInitialMous(),
      internships: buildInitialInternships(),
      applications: [],
    };
    saveDatabaseSync(initial);
    return initial;
  }
  const raw = fs.readFileSync(DB_FILE, 'utf8');
  const parsed = JSON.parse(raw) as CampusDatabase;
  return {
    directorClaimed: Boolean(parsed.directorClaimed),
    users: Array.isArray(parsed.users) ? parsed.users : [],
    mous: Array.isArray(parsed.mous) ? parsed.mous : [],
    internships: Array.isArray(parsed.internships) ? parsed.internships : [],
    applications: Array.isArray(parsed.applications) ? parsed.applications : [],
  };
}

function saveDatabaseSync(db: CampusDatabase): void {
  ensureDataDir();
  const tempFile = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tempFile, DB_FILE);
}

export function withDatabaseMutation<T>(mutator: (db: CampusDatabase) => T): Promise<T> {
  const run = writeQueue.then(() => {
    const db = loadDatabase();
    const result = mutator(db);
    saveDatabaseSync(db);
    return result;
  });
  writeQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export function computeMouHealth(mou: MouRecord): MouRecord {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = new Date(`${mou.endDate}T00:00:00`);
  const diffMs = end.getTime() - today.getTime();
  const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  let computedHealth: MouRecord['computedHealth'] = 'Active';
  let effectiveStatus: MouStatus = mou.status;

  if (!Number.isNaN(daysRemaining)) {
    if (daysRemaining < 0) {
      computedHealth = 'Expired';
      if (effectiveStatus === 'Active' || effectiveStatus === 'Expiring Soon') {
        effectiveStatus = 'Expired';
      }
    } else if (daysRemaining <= 30) {
      computedHealth = 'Critical';
      if (effectiveStatus === 'Active') {
        effectiveStatus = 'Expiring Soon';
      }
    } else if (daysRemaining <= 90) {
      computedHealth = 'Expiring Soon';
      if (effectiveStatus === 'Active') {
        effectiveStatus = 'Expiring Soon';
      }
    }
  }

  return {
    ...mou,
    status: effectiveStatus,
    daysRemaining: Number.isNaN(daysRemaining) ? undefined : daysRemaining,
    computedHealth,
  };
}

export function toPublicUser(user: StoredUser): UserProfile {
  const { passwordHash: _removed, ...profile } = user;
  return profile;
}
