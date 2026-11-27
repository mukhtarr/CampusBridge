import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Search,
  Send,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { exportToCSV, exportToPDF } from '../lib/exportUtils';
import {
  ACADEMIC_YEARS,
  CAMPUS_SCHOOLS,
  type ApplicationStatus,
  type MouRecord,
  type StudentApplication,
  type UserProfile,
} from '../types/campus';

interface StudentPortalProps {
  user: UserProfile;
  mous: MouRecord[];
  applications: StudentApplication[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const APP_STATUS_CLASS: Record<ApplicationStatus, string> = {
  Submitted: 'text-slate-700',
  'Under Review': 'text-blue-700',
  Shortlisted: 'text-amber-700',
  Approved: 'text-emerald-700',
  Completed: 'text-emerald-800',
  Rejected: 'text-red-700',
};

const APPLICATION_STEPS: ApplicationStatus[] = [
  'Submitted',
  'Under Review',
  'Shortlisted',
  'Approved',
  'Completed',
];

export const StudentPortal: React.FC<StudentPortalProps> = ({
  user,
  mous,
  applications,
  onRefresh,
  onNotify,
}) => {
  const isStudent = user.role === 'STUDENT';
  const canReview = user.role === 'COORDINATOR' || user.role === 'DIRECTOR';

  const [tab, setTab] = useState<'opportunities' | 'applications'>(
    isStudent ? 'opportunities' : 'applications'
  );
  const [search, setSearch] = useState('');
  const [schoolFilter, setSchoolFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Student Apply Modal
  const [selectedMou, setSelectedMou] = useState<MouRecord | null>(null);
  const [academicYear, setAcademicYear] = useState('2026-27');
  const [preferredDuration, setPreferredDuration] = useState('8 Weeks');
  const [statementOfPurpose, setStatementOfPurpose] = useState('');
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [applying, setApplying] = useState(false);

  // Coordinator Review Modal
  const [reviewApp, setReviewApp] = useState<StudentApplication | null>(null);
  const [reviewStatus, setReviewStatus] = useState<ApplicationStatus>('Under Review');
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const activeEligibleMous = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mous.filter((m) => {
      if (m.approvalStage !== 'Approved' || m.status === 'Expired') return false;
      if (schoolFilter !== 'ALL' && m.school !== schoolFilter) return false;
      if (!q) return true;
      return (
        m.companyName.toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q) ||
        m.spocName.toLowerCase().includes(q)
      );
    });
  }, [mous, search, schoolFilter]);

  const filteredApplications = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((a) => {
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.companyName.toLowerCase().includes(q) ||
        a.studentName.toLowerCase().includes(q) ||
        a.rollNumber.toLowerCase().includes(q) ||
        a.department.toLowerCase().includes(q)
      );
    });
  }, [applications, search, statusFilter]);

  const appliedMouIds = useMemo(
    () =>
      new Set(
        applications.filter((a) => a.status !== 'Rejected').map((a) => a.mouId)
      ),
    [applications]
  );

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMou) return;
    setApplying(true);
    try {
      const fd = new FormData();
      fd.append('mouId', selectedMou.id);
      fd.append('academicYear', academicYear);
      fd.append('preferredDuration', preferredDuration);
      fd.append('statementOfPurpose', statementOfPurpose);
      if (resumeFile) fd.append('resume', resumeFile);

      await api.createApplication(fd);
      onNotify(`Application submitted to ${selectedMou.companyName}.`);
      setSelectedMou(null);
      setStatementOfPurpose('');
      setResumeFile(null);
      setTab('applications');
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to submit application.', 'error');
    } finally {
      setApplying(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewApp) return;
    setUpdatingStatus(true);
    try {
      await api.updateApplicationStatus(reviewApp.id, reviewStatus, reviewRemarks);
      onNotify(`Updated application for ${reviewApp.studentName} to ${reviewStatus}.`);
      setReviewApp(null);
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleExportCSV = () => {
    exportToCSV(
      `internship-applications-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Student Name',
        'Roll Number',
        'Department',
        'Company Name',
        'Academic Year',
        'Duration',
        'Status',
        'Remarks',
        'Applied Date',
      ],
      filteredApplications.map((a) => [
        a.studentName,
        a.rollNumber,
        a.department,
        a.companyName,
        a.academicYear,
        a.preferredDuration,
        a.status,
        a.coordinatorRemarks || '',
        a.createdAt.slice(0, 10),
      ])
    );
  };

  const handleExportPDF = () => {
    exportToPDF({
      filename: `internship-applications-${new Date().toISOString().slice(0, 10)}.pdf`,
      title: 'Student Internship Applications Report',
      subtitle: `${user.name} · ${user.department}`,
      summaryItems: [
        { label: 'Applications', value: filteredApplications.length },
        {
          label: 'Approved / Completed',
          value: filteredApplications.filter(
            (a) => a.status === 'Approved' || a.status === 'Completed'
          ).length,
        },
        {
          label: 'In Progress',
          value: filteredApplications.filter(
            (a) => a.status === 'Submitted' || a.status === 'Under Review' || a.status === 'Shortlisted'
          ).length,
        },
      ],
      headers: ['Student', 'Roll No', 'Department', 'Company', 'Acad. Year', 'Duration', 'Status'],
      rows: filteredApplications.map((a) => [
        a.studentName,
        a.rollNumber,
        a.department,
        a.companyName,
        a.academicYear,
        a.preferredDuration,
        a.status,
      ]),
    });
  };

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {isStudent ? (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setTab('opportunities')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'opportunities'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                MoU Internship Companies ({activeEligibleMous.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('applications')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'applications'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                My Applications ({applications.length})
              </button>
            </div>
          ) : (
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Student Internship Applications Queue
              </h2>
              <p className="text-xs text-slate-500">
                Track and process student applications submitted against active campus MoUs.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(tab === 'applications' || !isStudent) && (
              <>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportPDF}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Export PDF</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                tab === 'opportunities'
                  ? 'Search active MoU companies or departments...'
                  : 'Search by student, roll number, or company...'
              }
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {tab === 'opportunities' && isStudent && (
            <select
              value={schoolFilter}
              onChange={(e) => setSchoolFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white text-slate-700"
            >
              <option value="ALL">All Campus Schools</option>
              {CAMPUS_SCHOOLS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          )}

          {(tab === 'applications' || !isStudent) && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white text-slate-700"
            >
              <option value="ALL">All Application Statuses</option>
              <option value="Submitted">Submitted</option>
              <option value="Under Review">Under Review</option>
              <option value="Shortlisted">Shortlisted</option>
              <option value="Approved">Approved</option>
              <option value="Completed">Completed</option>
              <option value="Rejected">Rejected</option>
            </select>
          )}
        </div>
      </div>

      {/* Student View 1: Active MoU Companies */}
      {isStudent && tab === 'opportunities' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {activeEligibleMous.length === 0 ? (
            <div className="col-span-full bg-white border border-slate-200 rounded-lg p-10 text-center">
              <p className="text-sm font-medium text-slate-800">No active MoU companies found</p>
              <p className="text-xs text-slate-500 mt-1">
                Try clearing your school or search filter.
              </p>
            </div>
          ) : (
            activeEligibleMous.map((mou) => {
              const alreadyApplied = appliedMouIds.has(mou.id);
              return (
                <div
                  key={mou.id}
                  className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="text-xs text-slate-500 flex items-center gap-1.5">
                      <span>{mou.department}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">Valid till {mou.endDate}</span>
                    </div>
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      {mou.companyName}
                    </h3>
                    <div className="text-xs text-slate-600 space-y-1 pt-1">
                      <p>
                        SPOC: <span className="text-slate-900 font-medium">{mou.spocName}</span>
                      </p>
                      <p>
                        Agreement Term:{' '}
                        <span className="font-mono-num text-slate-800">{mou.duration}</span>
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                    {mou.link ? (
                      <a
                        href={mou.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-blue-700"
                      >
                        <span>Company Site</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span />
                    )}

                    {alreadyApplied ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Applied</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMou(mou);
                          setPreferredDuration('8 Weeks');
                          setStatementOfPurpose('');
                          setResumeFile(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        <Briefcase className="w-3.5 h-3.5" />
                        <span>Apply</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Applications List (Student tracker OR Coordinator/Staff review table) */}
      {(tab === 'applications' || !isStudent) && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {filteredApplications.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-800">No internship applications yet</p>
              <p className="text-xs text-slate-500">
                {isStudent
                  ? 'Browse active MoU partner companies to submit your first internship application.'
                  : 'Student internship applications linked to your scope will appear here.'}
              </p>
              {isStudent && (
                <button
                  type="button"
                  onClick={() => setTab('opportunities')}
                  className="mt-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
                >
                  Browse Partner Companies
                </button>
              )}
            </div>
          ) : isStudent ? (
            <div className="divide-y divide-slate-200">
              {filteredApplications.map((app) => {
                const currentStepIdx = APPLICATION_STEPS.indexOf(app.status);
                return (
                  <div key={app.id} className="p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="text-xs text-slate-500 flex items-center gap-2">
                          <span className="font-mono-num">{app.academicYear}</span>
                          <span aria-hidden="true">·</span>
                          <span>{app.preferredDuration}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            Submitted {app.createdAt.slice(0, 10)}
                          </span>
                        </div>
                        <h3 className="font-display text-base font-semibold text-slate-900 mt-1">
                          {app.companyName}
                        </h3>
                        <p className="text-xs text-slate-600 mt-1">{app.statementOfPurpose}</p>
                      </div>

                      <div className="text-right shrink-0">
                        <span className={`text-xs font-semibold ${APP_STATUS_CLASS[app.status]}`}>
                          {app.status}
                        </span>
                        {app.resumeAttachment && (
                          <div className="mt-1">
                            <button
                              type="button"
                              onClick={() =>
                                api
                                  .downloadAttachment(
                                    app.resumeAttachment!.storedName,
                                    app.resumeAttachment!.originalName
                                  )
                                  .catch((err) => onNotify(err.message, 'error'))
                              }
                              className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>Resume PDF</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Visual Application Timeline */}
                    {app.status !== 'Rejected' ? (
                      <div className="grid grid-cols-5 gap-2 pt-1">
                        {APPLICATION_STEPS.map((step, idx) => {
                          const reached = currentStepIdx >= idx;
                          return (
                            <div key={step} className="space-y-1.5">
                              <div
                                className={`h-1.5 rounded-xs ${
                                  reached ? 'bg-blue-700' : 'bg-slate-200'
                                }`}
                              />
                              <p
                                className={`text-[11px] truncate ${
                                  reached ? 'font-medium text-slate-900' : 'text-slate-400'
                                }`}
                              >
                                {step}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700">
                        Application Not Selected · {app.coordinatorRemarks || 'No remarks provided.'}
                      </div>
                    )}

                    {app.coordinatorRemarks && app.status !== 'Rejected' && (
                      <div className="text-xs text-slate-600 flex items-center gap-2 pt-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>Coordinator Note: {app.coordinatorRemarks}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 tracking-wide">
                    <th className="py-3 px-3">Student</th>
                    <th className="py-3 px-3 whitespace-nowrap">Roll No</th>
                    <th className="py-3 px-3">Department</th>
                    <th className="py-3 px-3">MoU Partner Company</th>
                    <th className="py-3 px-3 whitespace-nowrap">Duration</th>
                    <th className="py-3 px-3 whitespace-nowrap">Status</th>
                    <th className="py-3 px-3 whitespace-nowrap">Resume</th>
                    {canReview && <th className="py-3 px-3 text-right whitespace-nowrap">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredApplications.map((app) => (
                    <tr key={app.id} className="hover:bg-slate-50">
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-900">{app.studentName}</div>
                        <div className="text-[11px] text-slate-500">{app.studentEmail}</div>
                      </td>
                      <td className="py-3 px-3 font-mono-num text-slate-700 whitespace-nowrap">
                        {app.rollNumber}
                      </td>
                      <td className="py-3 px-3 text-slate-700">{app.department}</td>
                      <td className="py-3 px-3 font-medium text-slate-900">{app.companyName}</td>
                      <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                        {app.preferredDuration}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`font-medium ${APP_STATUS_CLASS[app.status]}`}>
                          {app.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {app.resumeAttachment ? (
                          <button
                            type="button"
                            onClick={() =>
                              api
                                .downloadAttachment(
                                  app.resumeAttachment!.storedName,
                                  app.resumeAttachment!.originalName
                                )
                                .catch((err) => onNotify(err.message, 'error'))
                            }
                            className="inline-flex items-center gap-1 text-blue-700 hover:underline cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>
                        ) : (
                          <span className="text-slate-400">None</span>
                        )}
                      </td>
                      {canReview && (
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setReviewApp(app);
                              setReviewStatus(app.status);
                              setReviewRemarks(app.coordinatorRemarks || '');
                            }}
                            className="px-3 py-1.5 text-xs font-medium text-blue-700 border border-blue-200 hover:bg-blue-50 rounded-md cursor-pointer"
                          >
                            Update Status
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Student Apply Modal */}
      {selectedMou && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-lg w-full max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Apply for Internship
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedMou.companyName} · {selectedMou.department}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMou(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleApplySubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Academic Year
                  </label>
                  <select
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    {ACADEMIC_YEARS.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Preferred Duration
                  </label>
                  <input
                    type="text"
                    required
                    value={preferredDuration}
                    onChange={(e) => setPreferredDuration(e.target.value)}
                    placeholder="e.g., 8 Weeks"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Statement of Purpose / Relevant Skills
                </label>
                <textarea
                  rows={4}
                  required
                  value={statementOfPurpose}
                  onChange={(e) => setStatementOfPurpose(e.target.value)}
                  placeholder="Describe your coursework, technical skills, and internship availability..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Resume / CV (PDF or DOCX up to 10MB)
                </label>
                <label className="flex items-center gap-3 px-4 py-3 border border-dashed border-slate-300 rounded-md hover:border-blue-500 cursor-pointer bg-slate-50">
                  <Upload className="w-4 h-4 text-slate-500 shrink-0" />
                  <span className="text-xs text-slate-700 truncate">
                    {resumeFile ? `Selected: ${resumeFile.name}` : 'Upload resume PDF'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx"
                    className="hidden"
                    onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setSelectedMou(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={applying}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-md cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{applying ? 'Submitting...' : 'Submit Application'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Coordinator Application Status Update Modal */}
      {reviewApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Review Application
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {reviewApp.studentName} ({reviewApp.rollNumber}) · {reviewApp.companyName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewApp(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700">
              {reviewApp.statementOfPurpose}
            </div>

            <form onSubmit={handleReviewSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Application Status
                </label>
                <select
                  value={reviewStatus}
                  onChange={(e) => setReviewStatus(e.target.value as ApplicationStatus)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="Submitted">Submitted</option>
                  <option value="Under Review">Under Review</option>
                  <option value="Shortlisted">Shortlisted</option>
                  <option value="Approved">Approved</option>
                  <option value="Completed">Completed</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Coordinator Remarks
                </label>
                <textarea
                  rows={3}
                  value={reviewRemarks}
                  onChange={(e) => setReviewRemarks(e.target.value)}
                  placeholder="Provide feedback or next steps for the student..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setReviewApp(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingStatus}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
                >
                  {updatingStatus ? 'Updating...' : 'Save Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
