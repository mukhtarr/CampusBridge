import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, KeyRound, ShieldCheck, UserPlus } from 'lucide-react';
import { api, setAuthToken, type BootstrapStatus } from '../lib/api';
import {
  CAMPUS_SCHOOLS,
  ROLE_LABELS,
  SCHOOL_DEPARTMENTS,
  type CampusSchool,
  type UserProfile,
  type UserRole,
} from '../types/campus';

interface AuthPortalProps {
  onAuthenticated: (user: UserProfile) => void;
}

type AuthTab = 'login' | 'register' | 'director-setup';

export const AuthPortal: React.FC<AuthPortalProps> = ({ onAuthenticated }) => {
  const [bootstrap, setBootstrap] = useState<BootstrapStatus | null>(null);
  const [activeTab, setActiveTab] = useState<AuthTab>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regRole, setRegRole] = useState<UserRole>('COORDINATOR');
  const [regSchool, setRegSchool] = useState<CampusSchool>('School of Engineering and Technology');
  const [regDepartment, setRegDepartment] = useState<string>(
    SCHOOL_DEPARTMENTS['School of Engineering and Technology'][0]
  );
  const [regRollNumber, setRegRollNumber] = useState('');

  // Director setup state
  const [dirName, setDirName] = useState('');
  const [dirEmail, setDirEmail] = useState('');
  const [dirPassword, setDirPassword] = useState('');

  useEffect(() => {
    api
      .getBootstrapStatus()
      .then((status) => {
        setBootstrap(status);
        if (!status.directorClaimed && !status.envPasscodeConfigured && status.registeredDirectory.length === 0) {
          setActiveTab('director-setup');
        }
      })
      .catch(() => {
        setBootstrap({
          directorClaimed: false,
          envPasscodeConfigured: false,
          registeredDirectory: [],
        });
      });
  }, []);

  const handleSchoolChange = (school: CampusSchool) => {
    setRegSchool(school);
    const depts = SCHOOL_DEPARTMENTS[school];
    setRegDepartment(depts[0]);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.login({ email: loginEmail, password: loginPassword });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.register({
        name: regName,
        email: regEmail,
        password: regPassword,
        role: regRole,
        school: regSchool,
        department: regRole === 'PRINCIPAL' ? 'All School Departments' : regDepartment,
        rollNumber: regRole === 'STUDENT' ? regRollNumber : undefined,
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDirectorSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.setupDirector({
        name: dirName,
        email: dirEmail,
        password: dirPassword,
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Director setup failed.');
    } finally {
      setLoading(false);
    }
  };

  const canClaimDirector = Boolean(bootstrap && !bootstrap.directorClaimed && !bootstrap.envPasscodeConfigured);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            CampusBridge
          </span>
          <span className="text-xs text-slate-500 hidden sm:inline whitespace-nowrap">
            Institutional MoU &amp; Internship Governance Portal
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="max-w-6xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Institutional Context Column */}
          <div className="lg:col-span-5 space-y-6 pt-2">
            <div>
              <p className="text-xs font-medium text-blue-700 tracking-wide">
                Academic Industry Collaboration
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1.5 leading-tight [text-wrap:balance]">
                Centralized MoU &amp; Internship Management Across All Three Schools
              </h1>
              <p className="text-sm text-slate-600 mt-3 leading-relaxed">
                Track corporate Memoranda of Understanding, automate renewal deadline alerts, manage
                multi-tier HOD and Principal approvals, and enable students to apply for verified
                partner internships.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
              <div className="p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Building2 className="w-4 h-4 text-blue-700 shrink-0" />
                  <span>School of Engineering and Technology</span>
                </div>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  Computer · CSE (AIML) · CSE (DS) · Civil · Electrical &amp; Computer · Electronics
                  &amp; Computer Science · Mechanical
                </p>
              </div>
              <div className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">School of Pharmacy</p>
                  <p className="text-xs text-slate-500 mt-0.5">Pharmaceutical &amp; Clinical Research</p>
                </div>
                <span className="text-xs font-mono-num text-slate-500 whitespace-nowrap">1 Dept</span>
              </div>
              <div className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">School of Architecture</p>
                  <p className="text-xs text-slate-500 mt-0.5">Urban Design &amp; Practical Studio</p>
                </div>
                <span className="text-xs font-mono-num text-slate-500 whitespace-nowrap">1 Dept</span>
              </div>
            </div>

            {bootstrap && bootstrap.registeredDirectory.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <p className="text-xs font-semibold text-slate-800 mb-2">
                  Registered Campus Accounts (Click to fill email)
                </p>
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {bootstrap.registeredDirectory.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setLoginEmail(acc.email);
                        setActiveTab('login');
                      }}
                      className="w-full text-left px-3 py-2 rounded-md border border-slate-200 hover:border-blue-300 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 truncate">{acc.name}</p>
                        <p className="text-xs text-slate-500 truncate">{acc.email}</p>
                      </div>
                      <span className="text-xs text-slate-600 whitespace-nowrap shrink-0">
                        {ROLE_LABELS[acc.role]}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Authentication Card */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('login');
                  setError(null);
                }}
                className={`flex-1 min-w-[110px] px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('register');
                  setError(null);
                }}
                className={`flex-1 min-w-[130px] px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'register'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Create Account
              </button>
              {canClaimDirector && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('director-setup');
                    setError(null);
                  }}
                  className={`flex-1 min-w-[140px] px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    activeTab === 'director-setup'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Claim Director Access
                </button>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 px-4 py-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700"
              >
                {error}
              </div>
            )}

            {activeTab === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Sign In to CampusBridge
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Access your role-scoped MoU, Internship, or Student Application workspace.
                  </p>
                </div>

                <div>
                  <label htmlFor="login-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Institutional Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="name@campus.edu"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>

                <div>
                  <label htmlFor="login-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Password
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{loading ? 'Signing in...' : 'Sign In'}</span>
                </button>
              </form>
            )}

            {activeTab === 'register' && (
              <form onSubmit={handleRegister} className="space-y-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Register Institutional Account
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Select your role, school, and department to enter your scoped dashboard.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="reg-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Full Name
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      required
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Dr. Aarav Mehta"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Institutional Email
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="aarav.mehta@campus.edu"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="reg-role" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Role
                    </label>
                    <select
                      id="reg-role"
                      value={regRole}
                      onChange={(e) => setRegRole(e.target.value as UserRole)}
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="COORDINATOR">Department Coordinator</option>
                      <option value="HOD">Head of Department (HOD)</option>
                      <option value="PRINCIPAL">Principal (School Head)</option>
                      <option value="STUDENT">Student</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="reg-school" className="block text-xs font-medium text-slate-700 mb-1.5">
                      School
                    </label>
                    <select
                      id="reg-school"
                      value={regSchool}
                      onChange={(e) => handleSchoolChange(e.target.value as CampusSchool)}
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      {CAMPUS_SCHOOLS.map((school) => (
                        <option key={school} value={school}>
                          {school}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {regRole !== 'PRINCIPAL' && (
                  <div>
                    <label htmlFor="reg-dept" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Department
                    </label>
                    <select
                      id="reg-dept"
                      value={regDepartment}
                      onChange={(e) => setRegDepartment(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      {SCHOOL_DEPARTMENTS[regSchool].map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {regRole === 'STUDENT' && (
                  <div>
                    <label htmlFor="reg-roll" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Roll / PRN Number
                    </label>
                    <input
                      id="reg-roll"
                      type="text"
                      required
                      value={regRollNumber}
                      onChange={(e) => setRegRollNumber(e.target.value)}
                      placeholder="24CE1042"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="reg-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Password (minimum 6 characters)
                  </label>
                  <input
                    id="reg-password"
                    type="password"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Choose a strong password"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{loading ? 'Creating Account...' : 'Create Account & Enter Portal'}</span>
                </button>
              </form>
            )}

            {activeTab === 'director-setup' && canClaimDirector && (
              <form onSubmit={handleDirectorSetup} className="space-y-4">
                <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      First-Run Campus Director Setup
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Claim the campus-wide Director account to oversee all 3 schools, view complete
                      institutional analytics, and manage user roles. This setup locks automatically
                      once claimed.
                    </p>
                  </div>
                </div>

                <div>
                  <label htmlFor="dir-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Director Full Name
                  </label>
                  <input
                    id="dir-name"
                    type="text"
                    required
                    value={dirName}
                    onChange={(e) => setDirName(e.target.value)}
                    placeholder="Prof. Dr. S. K. Deshpande"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label htmlFor="dir-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Director Email
                  </label>
                  <input
                    id="dir-email"
                    type="email"
                    required
                    value={dirEmail}
                    onChange={(e) => setDirEmail(e.target.value)}
                    placeholder="director@campus.edu"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label htmlFor="dir-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Director Password (minimum 6 characters)
                  </label>
                  <input
                    id="dir-password"
                    type="password"
                    required
                    minLength={6}
                    value={dirPassword}
                    onChange={(e) => setDirPassword(e.target.value)}
                    placeholder="Set campus director password"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{loading ? 'Claiming Director Access...' : 'Initialize Director Account'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
