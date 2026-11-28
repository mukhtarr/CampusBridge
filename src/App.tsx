import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Briefcase,
  FileCheck2,
  GraduationCap,
  LogOut,
  Menu,
  RefreshCw,
  Shield,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { AccessControlView } from './components/AccessControlView';
import { AuthPortal } from './components/AuthPortal';
import { ExecutiveDashboard } from './components/ExecutiveDashboard';
import { InternshipManager } from './components/InternshipManager';
import { MouManager } from './components/MouManager';
import { NotificationsView } from './components/NotificationsView';
import { StudentPortal } from './components/StudentPortal';
import { api, setAuthToken } from './lib/api';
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
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const notify = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadWorkspaceData = useCallback(
    async (activeUser: UserProfile) => {
      setLoadingData(true);
      try {
        const [ovRes, mouRes, appRes, notifRes, intRes] = await Promise.all([
          api.getOverview(),
          api.getMous(),
          api.getApplications(),
          api.getNotifications(),
          activeUser.role === 'STUDENT'
            ? Promise.resolve({ internships: [] })
            : api.getInternships(),
        ]);
        setOverview(ovRes);
        setMous(mouRes.mous);
        setApplications(appRes.applications);
        setNotifications(notifRes.notifications);
        setInternships(intRes.internships);
        setLastSyncedAt(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        );
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to load workspace data.', 'error');
      } finally {
        setLoadingData(false);
      }
    },
    [notify]
  );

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
    setLastSyncedAt(null);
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

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-slate-900 text-slate-100 shrink-0">
        <div className="h-16 px-5 border-b border-slate-800 flex items-center">
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            CampusBridge
          </span>
        </div>

        <div className="p-4 border-b border-slate-800 space-y-1">
          <p className="text-xs font-semibold text-white truncate">{user.name}</p>
          <p className="text-[11px] text-slate-300 truncate">{ROLE_LABELS[user.role]}</p>
          <p className="text-[11px] text-slate-400 truncate">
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
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`font-mono-num text-[11px] font-semibold ${
                      active ? 'text-blue-100' : 'text-amber-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800">
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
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
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-slate-900 text-slate-100 flex flex-col">
            <div className="h-16 px-5 border-b border-slate-800 flex items-center justify-between">
              <span className="font-display text-lg font-bold text-white">CampusBridge</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 text-slate-400 hover:text-white rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 border-b border-slate-800 space-y-1">
              <p className="text-xs font-semibold text-white">{user.name}</p>
              <p className="text-[11px] text-slate-300">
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
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      {item.icon}
                      <span>{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span
                        className={`font-mono-num text-[11px] font-semibold ${
                          active ? 'text-blue-100' : 'text-amber-400'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-800">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-md"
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

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => loadWorkspaceData(user)}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer disabled:opacity-60"
              title="Refresh data"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            {user.role !== 'STUDENT' && (
              <button
                type="button"
                onClick={() => setActiveSection('notifications')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5 text-amber-600" />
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

          <motion.div
            key={activeSection}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeSection === 'overview' && (
              <ExecutiveDashboard
                user={user}
                overview={overview}
                mous={mous}
                internships={internships}
                applications={applications}
                notifications={notifications}
                loading={loadingData}
                lastSyncedAt={lastSyncedAt}
                onNavigate={(section) => setActiveSection(section)}
              />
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
          </motion.div>
        </main>
      </div>
    </div>
  );
}
