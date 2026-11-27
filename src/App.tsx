import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  FileCheck2,
  FileText,
  GraduationCap,
  LogOut,
  Menu,
  Shield,
  X,
} from 'lucide-react';
import { AccessControlView } from './components/AccessControlView';
import { AuthPortal } from './components/AuthPortal';
import { DepartmentDistributionChart, HistoricalTrendChart } from './components/Charts';
import { InternshipManager } from './components/InternshipManager';
import { MouManager } from './components/MouManager';
import { NotificationsView } from './components/NotificationsView';
import { StudentPortal } from './components/StudentPortal';
import { api, setAuthToken } from './lib/api';
import { exportToCSV, exportToPDF } from './lib/exportUtils';
import {
  ROLE_LABELS,
  type DashboardOverview,
  type InternshipRecord,
  type MouRecord,
  type NotificationItem,
  type StudentApplication,
  type UserProfile,
} from './types/campus';

type NavSection =
  | 'overview'
  | 'mous'
  | 'internships'
  | 'applications'
  | 'notifications'
  | 'access';

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [mous, setMous] = useState<MouRecord[]>([]);
  const [internships, setInternships] = useState<InternshipRecord[]>([]);
  const [applications, setApplications] = useState<StudentApplication[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const notify = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadWorkspaceData = useCallback(async (activeUser: UserProfile) => {
    setLoadingData(true);
    try {
      const [ovRes, mouRes, appRes, notifRes, intRes] = await Promise.all([
        api.getOverview(),
        api.getMous(),
        api.getApplications(),
        api.getNotifications(),
        activeUser.role === 'STUDENT' ? Promise.resolve({ internships: [] }) : api.getInternships(),
      ]);
      setOverview(ovRes);
      setMous(mouRes.mous);
      setApplications(appRes.applications);
      setNotifications(notifRes.notifications);
      setInternships(intRes.internships);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load workspace data.', 'error');
    } finally {
      setLoadingData(false);
    }
  }, [notify]);

  useEffect(() => {
    if (!user) return;
    loadWorkspaceData(user);
    const interval = setInterval(() => {
      loadWorkspaceData(user);
    }, 30_000);
    return () => clearInterval(interval);
  }, [user, loadWorkspaceData]);

  const handleAuthenticated = (loggedInUser: UserProfile) => {
    setUser(loggedInUser);
    setActiveSection(loggedInUser.role === 'STUDENT' ? 'applications' : 'overview');
  };

  const handleSignOut = () => {
    setAuthToken(null);
    setUser(null);
    setOverview(null);
    setMous([]);
    setInternships([]);
    setApplications([]);
    setNotifications([]);
  };

  if (!user) {
    return <AuthPortal onAuthenticated={handleAuthenticated} />;
  }

  const navItems: Array<{ id: NavSection; label: string; icon: React.ReactNode; badge?: number }> =
    user.role === 'STUDENT'
      ? [
          {
            id: 'applications',
            label: 'Internships & Applications',
            icon: <Briefcase className="w-4 h-4" />,
          },
          {
            id: 'overview',
            label: 'Department Trends',
            icon: <BarChart3 className="w-4 h-4" />,
          },
        ]
      : [
          {
            id: 'overview',
            label: 'Executive Overview',
            icon: <BarChart3 className="w-4 h-4" />,
          },
          {
            id: 'mous',
            label: 'MoU Registry',
            icon: <FileCheck2 className="w-4 h-4" />,
          },
          {
            id: 'internships',
            label: 'Internship Records',
            icon: <GraduationCap className="w-4 h-4" />,
          },
          {
            id: 'applications',
            label: 'Student Applications',
            icon: <Briefcase className="w-4 h-4" />,
          },
          {
            id: 'notifications',
            label: 'Renewal Alerts',
            icon: <Bell className="w-4 h-4" />,
            badge: notifications.length,
          },
          ...(user.role === 'DIRECTOR'
            ? [
                {
                  id: 'access' as const,
                  label: 'Access Control',
                  icon: <Shield className="w-4 h-4" />,
                },
              ]
            : []),
        ];

  const sectionTitleMap: Record<NavSection, string> = {
    overview: user.role === 'STUDENT' ? 'Department Trends' : 'Executive Overview',
    mous: 'MoU Registry',
    internships: 'Internship Records',
    applications: user.role === 'STUDENT' ? 'Internships & Applications' : 'Student Applications',
    notifications: 'Renewal Deadlines & Alerts',
    access: 'Access Control',
  };

  const handleExportOverviewCSV = () => {
    if (!overview) return;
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
      overview.departmentBreakdown.map((d) => [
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

  const handleExportOverviewPDF = () => {
    if (!overview) return;
    exportToPDF({
      filename: `institutional-overview-${new Date().toISOString().slice(0, 10)}.pdf`,
      title: 'Institutional Collaboration & Internship Summary Report',
      subtitle: `${ROLE_LABELS[user.role]} Scope: ${overview.scopeLabel}`,
      summaryItems: [
        { label: 'Total MoUs', value: overview.kpis.totalMous },
        { label: 'Active MoUs', value: overview.kpis.activeMous },
        { label: 'Expiring <= 90d', value: overview.kpis.expiringSoonMous },
        { label: 'Beneficiaries', value: overview.kpis.totalBeneficiaries },
        { label: 'Pending Approvals', value: overview.kpis.pendingApprovals },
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
      rows: overview.departmentBreakdown.map((d) => [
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

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-white border-r border-slate-200 shrink-0">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            CampusBridge
          </span>
        </div>

        <div className="p-4 border-b border-slate-200 space-y-1">
          <p className="text-xs font-semibold text-slate-900 truncate">{user.name}</p>
          <p className="text-[11px] text-slate-500 truncate">{ROLE_LABELS[user.role]}</p>
          <p className="text-[11px] text-slate-500 truncate">
            {user.role === 'DIRECTOR'
              ? 'All Schools'
              : user.role === 'PRINCIPAL'
                ? user.school
                : user.department}
          </p>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="font-mono-num text-[11px] font-semibold text-amber-700">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200">
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white border-r border-slate-200 flex flex-col">
            <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
              <span className="font-display text-lg font-bold text-slate-900">CampusBridge</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 border-b border-slate-200 space-y-1">
              <p className="text-xs font-semibold text-slate-900">{user.name}</p>
              <p className="text-[11px] text-slate-500">
                {ROLE_LABELS[user.role]} · {user.department}
              </p>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-xs font-medium rounded-md ${
                      active
                        ? 'bg-blue-50 text-blue-800'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      {item.icon}
                      <span>{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="font-mono-num text-[11px] font-semibold text-amber-700">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-200">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-md cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline">CampusBridge</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-900 truncate">
                {sectionTitleMap[activeSection]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {user.role !== 'STUDENT' && (
              <button
                type="button"
                onClick={() => setActiveSection('notifications')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5 text-slate-600" />
                <span className="font-mono-num">{notifications.length} Alerts</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {toast && (
            <div
              role="status"
              className={`px-4 py-3 rounded-md border text-xs flex items-center justify-between gap-3 ${
                toast.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <span>{toast.message}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="p-0.5 hover:opacity-70 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeSection === 'overview' && (
            <div className="space-y-6">
              {/* Scope Bar & Executive Exports */}
              <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">
                    {ROLE_LABELS[user.role]} Visibility Scope
                  </p>
                  <p className="font-display text-base font-semibold text-slate-900 mt-0.5">
                    {overview?.scopeLabel || user.department}
                  </p>
                </div>

                {user.role !== 'STUDENT' && overview && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleExportOverviewCSV}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Summary CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportOverviewPDF}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Executive PDF Report</span>
                    </button>
                  </div>
                )}
              </div>

              {/* 4-Column KPI Strip */}
              {loadingData && !overview ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className="bg-white border border-slate-200 rounded-lg p-5 h-24 animate-pulse"
                    />
                  ))}
                </div>
              ) : overview ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white border border-slate-200 rounded-lg p-5">
                      <p className="text-xs text-slate-500">Active MoU Agreements</p>
                      <div className="mt-2 flex items-baseline justify-between gap-2">
                        <span className="font-mono-num text-2xl font-bold text-slate-900">
                          {overview.kpis.activeMous}
                        </span>
                        <span className="text-xs font-mono-num text-slate-500">
                          {overview.kpis.totalMous} total
                        </span>
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-lg p-5">
                      <p className="text-xs text-slate-500">Expiring Within 90 Days</p>
                      <div className="mt-2 flex items-baseline justify-between gap-2">
                        <span
                          className={`font-mono-num text-2xl font-bold ${
                            overview.kpis.expiringSoonMous > 0 ? 'text-amber-700' : 'text-slate-900'
                          }`}
                        >
                          {overview.kpis.expiringSoonMous}
                        </span>
                        <span className="text-xs font-mono-num text-red-700">
                          {overview.kpis.expiredMous} expired
                        </span>
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-lg p-5">
                      <p className="text-xs text-slate-500">Internship Beneficiaries</p>
                      <div className="mt-2 flex items-baseline justify-between gap-2">
                        <span className="font-mono-num text-2xl font-bold text-blue-700">
                          {overview.kpis.totalBeneficiaries}
                        </span>
                        <span className="text-xs font-mono-num text-slate-500">
                          {overview.kpis.totalInternshipRecords} cohorts
                        </span>
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-lg p-5">
                      <p className="text-xs text-slate-500">
                        {user.role === 'STUDENT' ? 'My Applications' : 'Pending MoU Approvals'}
                      </p>
                      <div className="mt-2 flex items-baseline justify-between gap-2">
                        <span className="font-mono-num text-2xl font-bold text-slate-900">
                          {user.role === 'STUDENT'
                            ? overview.kpis.totalApplications
                            : overview.kpis.pendingApprovals}
                        </span>
                        <span className="text-xs font-mono-num text-slate-500">
                          {overview.kpis.partnerCompaniesCount} partners
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Charts Row */}
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                    <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                      <div>
                        <h2 className="font-display text-sm font-semibold text-slate-900">
                          Historical Trends &amp; Partnership Growth
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Multi-year academic progression of signed MoUs and completed student
                          internships.
                        </p>
                      </div>
                      <HistoricalTrendChart data={overview.historicalTrends} />
                    </div>

                    <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                      <div>
                        <h2 className="font-display text-sm font-semibold text-slate-900">
                          Department Collaboration Breakdown
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Comparative MoU count and internship beneficiary volume across departments
                          in your scope.
                        </p>
                      </div>
                      <DepartmentDistributionChart data={overview.departmentBreakdown} />
                    </div>
                  </div>

                  {/* School Summary (Director) & Urgent Alerts */}
                  {user.role === 'DIRECTOR' && overview.schoolBreakdown.length > 0 && (
                    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-blue-700" />
                        <h2 className="font-display text-sm font-semibold text-slate-900">
                          Campus School-Level Collaboration Summary
                        </h2>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                              <th className="py-3 px-5">School</th>
                              <th className="py-3 px-4 text-right">Departments</th>
                              <th className="py-3 px-4 text-right">MoUs Signed</th>
                              <th className="py-3 px-5 text-right">Internship Beneficiaries</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 text-xs">
                            {overview.schoolBreakdown.map((s) => (
                              <tr key={s.school} className="hover:bg-slate-50">
                                <td className="py-3 px-5 font-medium text-slate-900">{s.school}</td>
                                <td className="py-3 px-4 text-right font-mono-num text-slate-600">
                                  {s.departmentsCount}
                                </td>
                                <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-900">
                                  {s.mouCount}
                                </td>
                                <td className="py-3 px-5 text-right font-mono-num font-semibold text-blue-700">
                                  {s.beneficiaries}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Upcoming Deadlines & Action Queue Preview */}
                  {user.role !== 'STUDENT' && (
                    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 text-amber-700" />
                          <h2 className="font-display text-sm font-semibold text-slate-900">
                            Automated Renewal &amp; Approval Alerts
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveSection('notifications')}
                          className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                        >
                          View All ({notifications.length})
                        </button>
                      </div>

                      {overview.recentAlerts.length === 0 ? (
                        <div className="p-6 text-xs text-slate-500">
                          No urgent renewal deadlines or pending approvals in your scope.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-200">
                          {overview.recentAlerts.slice(0, 5).map((alert) => (
                            <div
                              key={alert.id}
                              className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                            >
                              <div>
                                <p className="font-semibold text-slate-900">{alert.title}</p>
                                <p className="text-slate-600 mt-0.5">
                                  {alert.department} · {alert.message}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveSection(
                                    alert.targetType === 'mou' ? 'mous' : 'applications'
                                  )
                                }
                                className="px-3 py-1.5 text-xs font-medium text-blue-700 border border-blue-200 hover:bg-blue-50 rounded-md whitespace-nowrap cursor-pointer"
                              >
                                {alert.targetType === 'mou' ? 'Manage MoU' : 'Review'}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : null}
            </div>
          )}

          {activeSection === 'mous' && user.role !== 'STUDENT' && (
            <MouManager
              user={user}
              mous={mous}
              onRefresh={() => loadWorkspaceData(user)}
              onNotify={notify}
            />
          )}

          {activeSection === 'internships' && user.role !== 'STUDENT' && (
            <InternshipManager
              user={user}
              internships={internships}
              mous={mous}
              onRefresh={() => loadWorkspaceData(user)}
              onNotify={notify}
            />
          )}

          {activeSection === 'applications' && (
            <StudentPortal
              user={user}
              mous={mous}
              applications={applications}
              onRefresh={() => loadWorkspaceData(user)}
              onNotify={notify}
            />
          )}

          {activeSection === 'notifications' && user.role !== 'STUDENT' && (
            <NotificationsView
              notifications={notifications}
              onNavigateTarget={(targetType) =>
                setActiveSection(targetType === 'mou' ? 'mous' : 'applications')
              }
            />
          )}

          {activeSection === 'access' && user.role === 'DIRECTOR' && (
            <AccessControlView currentUser={user} onNotify={notify} />
          )}
        </main>
      </div>
    </div>
  );
}
