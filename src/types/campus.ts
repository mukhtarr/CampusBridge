export const CAMPUS_SCHOOLS = [
  'School of Engineering and Technology',
  'School of Pharmacy',
  'School of Architecture',
] as const;

export type CampusSchool = (typeof CAMPUS_SCHOOLS)[number];

export const SCHOOL_DEPARTMENTS: Record<CampusSchool, readonly string[]> = {
  'School of Engineering and Technology': [
    'Computer Engineering',
    'Computer Science Engineering (AIML)',
    'Computer Science Engineering (DS)',
    'Civil Engineering',
    'Electrical and Computer Engineering',
    'Electronics and Computer Science Engineering',
    'Mechanical Engineering',
  ],
  'School of Pharmacy': ['Pharmacy'],
  'School of Architecture': ['Architecture'],
} as const;

export const ALL_DEPARTMENTS: string[] = [
  ...SCHOOL_DEPARTMENTS['School of Engineering and Technology'],
  ...SCHOOL_DEPARTMENTS['School of Pharmacy'],
  ...SCHOOL_DEPARTMENTS['School of Architecture'],
];

export function getSchoolForDepartment(department: string): CampusSchool {
  for (const school of CAMPUS_SCHOOLS) {
    if (SCHOOL_DEPARTMENTS[school].includes(department)) {
      return school;
    }
  }
  return 'School of Engineering and Technology';
}

export const ACADEMIC_YEARS = [
  '2021-22',
  '2022-23',
  '2023-24',
  '2024-25',
  '2025-26',
  '2026-27',
  '2027-28',
] as const;

export type UserRole = 'DIRECTOR' | 'PRINCIPAL' | 'HOD' | 'COORDINATOR' | 'STUDENT';

export const ROLE_LABELS: Record<UserRole, string> = {
  DIRECTOR: 'Director',
  PRINCIPAL: 'Principal',
  HOD: 'Head of Department',
  COORDINATOR: 'Department Coordinator',
  STUDENT: 'Student',
};

export type MouStatus = 'Active' | 'Expiring Soon' | 'Expired' | 'Pending Renewal' | 'Draft';

export type ApprovalStage =
  | 'Draft'
  | 'Pending HOD'
  | 'Pending Principal'
  | 'Approved'
  | 'Revision Requested';

export type ApplicationStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Shortlisted'
  | 'Approved'
  | 'Completed'
  | 'Rejected';

export interface DocumentAttachment {
  id: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
  uploadedBy: string;
}

export interface ApprovalLogEntry {
  stage: ApprovalStage;
  action: string;
  actorName: string;
  actorRole: UserRole;
  remarks: string;
  timestamp: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  school: CampusSchool | 'All Schools';
  department: string;
  rollNumber?: string;
  verified: boolean;
  createdAt: string;
}

export interface MouRecord {
  id: string;
  srNo: number;
  companyName: string;
  duration: string;
  startDate: string;
  endDate: string;
  academicYear: string;
  spocName: string;
  spocEmail?: string;
  status: MouStatus;
  link: string;
  school: CampusSchool;
  department: string;
  approvalStage: ApprovalStage;
  approvalHistory: ApprovalLogEntry[];
  attachment?: DocumentAttachment | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  daysRemaining?: number;
  computedHealth?: 'Active' | 'Expiring Soon' | 'Critical' | 'Expired';
}

export interface InternshipRecord {
  id: string;
  srNo: number;
  academicYear: string;
  school: CampusSchool;
  department: string;
  companyName: string;
  mouId?: string;
  beneficiariesCount: number;
  duration: string;
  attachment?: DocumentAttachment | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentApplication {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  rollNumber: string;
  school: CampusSchool;
  department: string;
  mouId: string;
  companyName: string;
  mouDepartment: string;
  academicYear: string;
  preferredDuration: string;
  statementOfPurpose: string;
  status: ApplicationStatus;
  coordinatorRemarks?: string;
  resumeAttachment?: DocumentAttachment | null;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  type: 'EXPIRY_CRITICAL' | 'EXPIRY_WARNING' | 'EXPIRED' | 'APPROVAL_NEEDED' | 'APPLICATION_PENDING';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  message: string;
  targetType: 'mou' | 'application';
  targetId: string;
  school: CampusSchool;
  department: string;
  daysRemaining?: number;
  createdAt: string;
}

export interface HistoricalTrendPoint {
  academicYear: string;
  mouCount: number;
  activeMouCount: number;
  internshipRecords: number;
  beneficiaries: number;
}

export interface DepartmentBreakdownPoint {
  department: string;
  school: CampusSchool;
  mouCount: number;
  activeMous: number;
  expiringSoonMous: number;
  beneficiaries: number;
  applicationsCount: number;
}

export interface DashboardOverview {
  scopeLabel: string;
  kpis: {
    totalMous: number;
    activeMous: number;
    expiringSoonMous: number;
    expiredMous: number;
    pendingApprovals: number;
    totalInternshipRecords: number;
    totalBeneficiaries: number;
    totalApplications: number;
    partnerCompaniesCount: number;
  };
  historicalTrends: HistoricalTrendPoint[];
  departmentBreakdown: DepartmentBreakdownPoint[];
  schoolBreakdown: Array<{
    school: CampusSchool;
    mouCount: number;
    beneficiaries: number;
    departmentsCount: number;
  }>;
  recentAlerts: NotificationItem[];
}
