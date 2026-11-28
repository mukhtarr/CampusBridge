import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  Download,
  FileCheck2,
  FileText,
  GraduationCap,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { exportToCSV, exportToPDF } from '../lib/exportUtils';
import {
  ACADEMIC_YEARS,
  ALL_DEPARTMENTS,
  CAMPUS_SCHOOLS,
  ROLE_LABELS,
  SCHOOL_DEPARTMENTS,
  getSchoolForDepartment,
  type CampusSchool,
  type DashboardOverview,
  type InternshipRecord,
  type MouRecord,
  type NotificationItem,
  type StudentApplication,
  type UserProfile,
} from '../types/campus';
import {
  DepartmentDistributionChart,
  HistoricalTrendChart,
  MouHealthBreakdown,
  TopPartnersChart,
} from './Charts';

interface ExecutiveDashboardProps {
  user: UserProfile;
  overview: DashboardOverview | null;
  mous: MouRecord[];
  internships: InternshipRecord[];
  applications: StudentApplication[];
  notifications: NotificationItem[];
  loading: boolean;
  lastSyncedAt: string | null;
  onNavigate: (
    section: 'mous' | 'internships' | 'applications' | 'notifications'
  ) => void;
}

type YearWindow = 'ALL' | 'RECENT_3' | 'CURRENT';

export const ExecutiveDashboard: React.FC<ExecutiveDashboardProps> = ({
  user,
  overview,
  mous,
  internships,
  applications,
  notifications,
  loading,
  lastSyncedAt,
  onNavigate,
}) => {
  const [yearWindow, setYearWindow] = useState<YearWindow>('ALL');
  const [schoolFocus, setSchoolFocus] = useState<string>('ALL');
  const [deptFocus, setDeptFocus] = useState<string>('ALL');

  const isDirector = user.role === 'DIRECTOR';
  const isPrincipal = user.role === 'PRINCIPAL';
  const isStudent = user.role === 'STUDENT';
  const canCreateRecords = user.role === 'COORDINATOR' || user.role === 'DIRECTOR';

  const yearAllowedSet = useMemo(() => {
    if (yearWindow === 'CURRENT') return new Set(['2026-27']);
    if (yearWindow === 'RECENT_3') return new Set(['2024-25', '2025-26', '2026-27']);
    return null;
  }, [yearWindow]);

  const filteredMous = useMemo(() => {
    return mous.filter((m) => {
      if (schoolFocus !== 'ALL' && m.school !== schoolFocus) return false;
      if (deptFocus !== 'ALL' && m.department !== deptFocus) return false;
      if (yearAllowedSet && !yearAllowedSet.has(m.academicYear)) return false;
      return true;
    });
  }, [mous, schoolFocus, deptFocus, yearAllowedSet]);

  const filteredInternships = useMemo(() => {
    return internships.filter((i) => {
      if (schoolFocus !== 'ALL' && i.school !== schoolFocus) return false;
      if (deptFocus !== 'ALL' && i.department !== deptFocus) return false;
      if (yearAllowedSet && !yearAllowedSet.has(i.academicYear)) return false;
      return true;
    });
  }, [internships, schoolFocus, deptFocus, yearAllowedSet]);

  const filteredApplications = useMemo(() => {
    return applications.filter((a) => {
      if (schoolFocus !== 'ALL' && a.school !== schoolFocus) return false;
      if (deptFocus !== 'ALL' && a.department !== deptFocus && a.mouDepartment !== deptFocus) {
        return false;
      }
      if (yearAllowedSet && !yearAllowedSet.has(a.academicYear)) return false;
      return true;
    });
  }, [applications, schoolFocus, deptFocus, yearAllowedSet]);

  const filteredAlerts = useMemo(() => {
    return notifications.filter((n) => {
      if (schoolFocus !== 'ALL' && n.school !== schoolFocus) return false;
      if (deptFocus !== 'ALL' && n.department !== deptFocus) return false;
      return true;
    });
  }, [notifications, schoolFocus, deptFocus]);

  const computedStats = useMemo(() => {
    const healthyActive = filteredMous.filter(
      (m) => m.status === 'Active' && (m.daysRemaining === undefined || m.daysRemaining > 90)
    ).length;
    const expiring31to90 = filteredMous.filter(
      (m) =>
        m.status === 'Expiring Soon' &&
        typeof m.daysRemaining === 'number' &&
        m.daysRemaining > 30
    ).length;
    const critical30 = filteredMous.filter(
      (m) =>
        typeof m.daysRemaining === 'number' &&
        m.daysRemaining >= 0 &&
        m.daysRemaining <= 30
    ).length;
    const expired = filteredMous.filter((m) => m.status === 'Expired').length;
    const pendingApproval = filteredMous.filter(
      (m) => m.approvalStage === 'Pending HOD' || m.approvalStage === 'Pending Principal'
    ).length;

    const totalActiveValid = filteredMous.filter(
      (m) => m.status === 'Active' || m.status === 'Expiring Soon'
    ).length;

    const totalBeneficiaries = filteredInternships.reduce(
      (sum, r) => sum + r.beneficiariesCount,
      0
    );
    const partnerCompanies = new Set(
      filteredMous.map((m) => m.companyName.trim().toLowerCase())
    ).size;

    const yearSet = new Set<string>(ACADEMIC_YEARS);
    filteredMous.forEach((m) => yearSet.add(m.academicYear));
    filteredInternships.forEach((i) => yearSet.add(i.academicYear));
    const years = Array.from(yearSet)
      .filter((y) => !yearAllowedSet || yearAllowedSet.has(y))
      .sort();

    const historicalTrends = years.map((yr) => {
      const yrMous = filteredMous.filter((m) => m.academicYear === yr);
      const yrInts = filteredInternships.filter((i) => i.academicYear === yr);
      return {
        academicYear: yr,
        mouCount: yrMous.length,
        activeMouCount: yrMous.filter((m) => m.status !== 'Expired').length,
        internshipRecords: yrInts.length,
        beneficiaries: yrInts.reduce((s, r) => s + r.beneficiariesCount, 0),
      };
    });

    const visibleDepartments = isDirector
      ? schoolFocus !== 'ALL' && CAMPUS_SCHOOLS.includes(schoolFocus as CampusSchool)
        ? [...SCHOOL_DEPARTMENTS[schoolFocus as CampusSchool]]
        : ALL_DEPARTMENTS
      : isPrincipal
        ? [...(SCHOOL_DEPARTMENTS[user.school as CampusSchool] ?? [])]
        : [user.department];

    const departmentBreakdown = visibleDepartments.map((dept) => {
      const school = getSchoolForDepartment(dept);
      const deptMous = mous.filter(
        (m) =>
          m.department === dept &&
          (!yearAllowedSet || yearAllowedSet.has(m.academicYear))
      );
      const deptInts = internships.filter(
        (i) =>
          i.department === dept &&
          (!yearAllowedSet || yearAllowedSet.has(i.academicYear))
      );
      const deptApps = applications.filter(
        (a) =>
          (a.department === dept || a.mouDepartment === dept) &&
          (!yearAllowedSet || yearAllowedSet.has(a.academicYear))
      );
      return {
        department: dept,
        school,
        mouCount: deptMous.length,
        activeMous: deptMous.filter(
          (m) => m.status === 'Active' || m.status === 'Expiring Soon'
        ).length,
        expiringSoonMous: deptMous.filter((m) => m.status === 'Expiring Soon').length,
        beneficiaries: deptInts.reduce((s, r) => s + r.beneficiariesCount, 0),
        applicationsCount: deptApps.length,
      };
    });

    const partnerMap = new Map<
      string,
      { companyName: string; department: string; beneficiaries: number; cohorts: number }
    >();
    for (const rec of filteredInternships) {
      const key = rec.companyName.trim().toLowerCase();
      const existing = partnerMap.get(key);
      if (existing) {
        existing.beneficiaries += rec.beneficiariesCount;
        existing.cohorts += 1;
      } else {
        partnerMap.set(key, {
          companyName: rec.companyName,
          department: rec.department,
          beneficiaries: rec.beneficiariesCount,
          cohorts: 1,
        });
      }
    }
    const topPartners = Array.from(partnerMap.values())
      .sort((a, b) => b.beneficiaries - a.beneficiaries)
      .slice(0, 6);

    const schoolBreakdown = CAMPUS_SCHOOLS.map((school) => {
      const sMous = filteredMous.filter((m) => m.school === school);
      const sInts = filteredInternships.filter((i) => i.school === school);
      return {
        school,
        departmentsCount: SCHOOL_DEPARTMENTS[school].length,
        mouCount: sMous.length,
        activeCount: sMous.filter((m) => m.status === 'Active' || m.status === 'Expiring Soon')
          .length,
        expiringCount: sMous.filter((m) => m.status === 'Expiring Soon').length,
        beneficiaries: sInts.reduce((sum, r) => sum + r.beneficiariesCount, 0),
      };
    });

    return {
      healthyActive,
      expiring31to90,
      critical30,
      expired,
      pendingApproval,
      totalActiveValid,
      totalMous: filteredMous.length,
      totalBeneficiaries,
      totalCohorts: filteredInternships.length,
      totalApplications: filteredApplications.length,
      partnerCompanies,
      historicalTrends,
      departmentBreakdown,
      topPartners,
      schoolBreakdown,
    };
  }, [
    filteredMous,
    filteredInternships,
    filteredApplications,
    mous,
    internships,
    applications,
    yearAllowedSet,
    schoolFocus,
    isDirector,
    isPrincipal,
    user.school,
    user.department,
  ]);

  const hasFilters = yearWindow !== 'ALL' || schoolFocus !== 'ALL' || deptFocus !== 'ALL';

  const handleExportSummaryCSV = () => {
    exportToCSV(
      `institutional-summary-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Department',
        'School',
        'Total MoUs',
        'Active MoUs',
        'Expiring Soon',
        'Internship Beneficiaries',
        'Student Applications',
      ],
      computedStats.departmentBreakdown.map((d) => [
        d.department,
        d.school,
        d.mouCount,
        d.activeMous,
        d.expiringSoonMous,
        d.beneficiaries,
        d.applicationsCount,
      ])
    );
  };

  const handleExportSummaryPDF = () => {
    exportToPDF({
      filename: `institutional-overview-${new Date().toISOString().slice(0, 10)}.pdf`,
      title: 'Institutional Collaboration & Internship Summary Report',
      subtitle: `${ROLE_LABELS[user.role]} Scope: ${overview?.scopeLabel || user.department}`,
      summaryItems: [
        { label: 'Total MoUs', value: computedStats.totalMous },
        { label: 'Active MoUs', value: computedStats.totalActiveValid },
        { label: 'Expiring <= 90d', value: computedStats.expiring31to90 + computedStats.critical30 },
        { label: 'Beneficiaries', value: computedStats.totalBeneficiaries },
        { label: 'Pending Approvals', value: computedStats.pendingApproval },
      ],
      headers: [
        'Department',
        'School',
        'Total MoUs',
        'Active',
        'Expiring Soon',
        'Beneficiaries',
        'Applications',
      ],
      rows: computedStats.departmentBreakdown.map((d) => [
        d.department,
        d.school,
        d.mouCount,
        d.activeMous,
        d.expiringSoonMous,
        d.beneficiaries,
        d.applicationsCount,
      ]),
    });
  };

  if (loading && !overview) {
    return (
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6 h-24 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="bg-white border border-slate-200 rounded-lg p-5 h-28 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Executive Command Header */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-blue-700">{ROLE_LABELS[user.role]} Workspace</span>
              <span aria-hidden="true">·</span>
              <span>{overview?.scopeLabel || user.department}</span>
              {lastSyncedAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">Synced {lastSyncedAt}</span>
                </>
              )}
            </div>
            <h2 className="font-display text-xl font-bold text-slate-900 tracking-tight">
              Institutional Partnerships &amp; Internship Analytics
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canCreateRecords && (
              <button
                type="button"
                onClick={() => onNavigate('mous')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Manage MoUs</span>
              </button>
            )}
            {!isStudent && (
              <>
                <button
                  type="button"
                  onClick={handleExportSummaryCSV}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Summary CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportSummaryPDF}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Executive PDF</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Interactive Drill-Down Controls */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'ALL', label: 'All Years (2021–27)' },
                  { id: 'RECENT_3', label: 'Last 3 Years' },
                  { id: 'CURRENT', label: '2026–27' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setYearWindow(opt.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    yearWindow === opt.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {isDirector && (
              <select
                value={schoolFocus}
                onChange={(e) => {
                  setSchoolFocus(e.target.value);
                  setDeptFocus('ALL');
                }}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-700"
              >
                <option value="ALL">All 3 Schools</option>
                {CAMPUS_SCHOOLS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}

            {deptFocus !== 'ALL' && (
              <span className="text-xs text-blue-700 font-medium px-2">
                Filtered: {deptFocus}
              </span>
            )}
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setYearWindow('ALL');
                setSchoolFocus('ALL');
                setDeptFocus('ALL');
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Scope Filters</span>
            </button>
          )}
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => !isStudent && onNavigate('mous')}
          className="bg-white border border-slate-200 hover:border-slate-300 rounded-lg p-5 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Active MoUs</span>
            <FileCheck2 className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span className="font-mono-num text-2xl font-bold text-slate-900">
              {computedStats.totalActiveValid}
            </span>
            <span className="text-xs font-mono-num text-slate-500">
              of {computedStats.totalMous} total
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1.5">
            {computedStats.partnerCompanies} unique partner organizations
          </p>
        </button>

        <button
          type="button"
          onClick={() => !isStudent && onNavigate('notifications')}
          className="bg-white border border-slate-200 hover:border-slate-300 rounded-lg p-5 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Renewal Horizon (&lt;= 90d)</span>
            <AlertTriangle
              className={`w-4 h-4 ${
                computedStats.critical30 + computedStats.expiring31to90 > 0
                  ? 'text-amber-600'
                  : 'text-slate-400'
              }`}
            />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span
              className={`font-mono-num text-2xl font-bold ${
                computedStats.critical30 + computedStats.expiring31to90 > 0
                  ? 'text-amber-700'
                  : 'text-slate-900'
              }`}
            >
              {computedStats.critical30 + computedStats.expiring31to90}
            </span>
            <span className="text-xs font-mono-num text-red-700">
              {computedStats.expired} expired
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1.5">
            {computedStats.critical30} critical within 30 days
          </p>
        </button>

        <button
          type="button"
          onClick={() => !isStudent && onNavigate('internships')}
          className="bg-white border border-slate-200 hover:border-slate-300 rounded-lg p-5 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Internship Beneficiaries</span>
            <GraduationCap className="w-4 h-4 text-blue-700" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span className="font-mono-num text-2xl font-bold text-blue-700">
              {computedStats.totalBeneficiaries}
            </span>
            <span className="text-xs font-mono-num text-slate-500">
              {computedStats.totalCohorts} cohorts
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1.5">
            Avg{' '}
            <span className="font-mono-num">
              {computedStats.totalCohorts > 0
                ? Math.round(computedStats.totalBeneficiaries / computedStats.totalCohorts)
                : 0}
            </span>{' '}
            students per cohort
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(isStudent ? 'applications' : 'mous')}
          className="bg-white border border-slate-200 hover:border-slate-300 rounded-lg p-5 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>{isStudent ? 'My Applications' : 'Pending Workflow Sign-Off'}</span>
            <ArrowUpRight className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span className="font-mono-num text-2xl font-bold text-slate-900">
              {isStudent ? computedStats.totalApplications : computedStats.pendingApproval}
            </span>
            <span className="text-xs font-mono-num text-slate-500">
              {computedStats.totalApplications} applications
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1.5">
            {isStudent
              ? 'Active student internship submissions'
              : 'HOD & Principal review queue'}
          </p>
        </button>
      </section>

      {/* Primary Analytics Grid */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Historical Trends &amp; Partnership Growth
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Academic-year progression combining MoU signing volume with student internship
              placements.
            </p>
          </div>
          <HistoricalTrendChart data={computedStats.historicalTrends} />
        </div>

        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              MoU Portfolio Health &amp; Renewal Horizon
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any tier below to inspect agreements in the MoU registry.
            </p>
          </div>
          <MouHealthBreakdown
            active={computedStats.healthyActive}
            expiringSoon={computedStats.expiring31to90}
            critical={computedStats.critical30}
            expired={computedStats.expired}
            pendingApproval={computedStats.pendingApproval}
            onSelectStatus={() => !isStudent && onNavigate('mous')}
          />
        </div>
      </section>

      {/* Secondary Analytics Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Department Collaboration Breakdown
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare signed MoUs and student beneficiaries across departments in your scope.
            </p>
          </div>
          <DepartmentDistributionChart
            data={computedStats.departmentBreakdown}
            selectedDepartment={deptFocus}
            onSelectDepartment={
              isDirector || isPrincipal ? (dept) => setDeptFocus(dept) : undefined
            }
          />
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Top Industry Partners by Internship Beneficiaries
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Leading partner organizations driving student industry placements.
              </p>
            </div>
            {!isStudent && (
              <button
                type="button"
                onClick={() => onNavigate('internships')}
                className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Full Ledger
              </button>
            )}
          </div>
          <TopPartnersChart partners={computedStats.topPartners} />
        </div>
      </section>

      {/* Campus School Summary (Director only) */}
      {isDirector && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-700" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                School-by-School Institutional Rollup
              </h3>
            </div>
            <span className="text-xs text-slate-500">Click any school row to focus dashboard</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-3 px-5">School</th>
                  <th className="py-3 px-4 text-right">Departments</th>
                  <th className="py-3 px-4 text-right">Total MoUs</th>
                  <th className="py-3 px-4 text-right">Active / Expiring</th>
                  <th className="py-3 px-5 text-right">Internship Beneficiaries</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {computedStats.schoolBreakdown.map((s) => {
                  const focused = schoolFocus === s.school;
                  return (
                    <tr
                      key={s.school}
                      onClick={() => {
                        setSchoolFocus(focused ? 'ALL' : s.school);
                        setDeptFocus('ALL');
                      }}
                      className={`cursor-pointer transition-colors ${
                        focused ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-5 font-medium text-slate-900">{s.school}</td>
                      <td className="py-3 px-4 text-right font-mono-num text-slate-600">
                        {s.departmentsCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900">
                        {s.mouCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-slate-700">
                        {s.activeCount} active
                        {s.expiringCount > 0 ? ` · ${s.expiringCount} expiring` : ''}
                      </td>
                      <td className="py-3 px-5 text-right font-mono-num font-semibold text-blue-700">
                        {s.beneficiaries}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Actionable Renewal & Approval Queue */}
      {!isStudent && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Priority Renewal &amp; Approval Queue
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
            >
              View All Alerts ({filteredAlerts.length})
            </button>
          </div>

          {filteredAlerts.length === 0 ? (
            <div className="p-6 text-xs text-slate-500">
              No urgent renewal deadlines or pending approvals match the current filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredAlerts.slice(0, 6).map((alert) => (
                <div
                  key={alert.id}
                  className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs hover:bg-slate-50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-semibold ${
                          alert.severity === 'critical'
                            ? 'text-red-700'
                            : alert.severity === 'warning'
                              ? 'text-amber-700'
                              : 'text-blue-700'
                        }`}
                      >
                        {alert.severity === 'critical'
                          ? 'Urgent'
                          : alert.severity === 'warning'
                            ? 'Upcoming'
                            : 'Action'}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-semibold text-slate-900">{alert.title}</span>
                      <span className="text-slate-400">· {alert.department}</span>
                    </div>
                    <p className="text-slate-600 mt-0.5">{alert.message}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(alert.targetType === 'mou' ? 'mous' : 'applications')
                    }
                    className="px-3 py-1.5 text-xs font-medium text-blue-700 border border-blue-200 hover:bg-blue-50 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {alert.targetType === 'mou' ? 'Open MoU' : 'Review'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
