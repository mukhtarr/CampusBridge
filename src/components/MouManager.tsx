import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  GitPullRequest,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { exportToCSV, exportToPDF } from '../lib/exportUtils';
import {
  ACADEMIC_YEARS,
  ALL_DEPARTMENTS,
  CAMPUS_SCHOOLS,
  SCHOOL_DEPARTMENTS,
  type CampusSchool,
  type DocumentAttachment,
  type MouRecord,
  type MouStatus,
  type UserProfile,
} from '../types/campus';
import { DocumentPreviewModal } from './DocumentPreviewModal';

interface MouManagerProps {
  user: UserProfile;
  mous: MouRecord[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const STATUS_TEXT_CLASS: Record<MouStatus, string> = {
  Active: 'text-emerald-700',
  'Expiring Soon': 'text-amber-700',
  Expired: 'text-red-700',
  'Pending Renewal': 'text-blue-700',
  Draft: 'text-slate-600',
};

export const MouManager: React.FC<MouManagerProps> = ({ user, mous, onRefresh, onNotify }) => {
  const [search, setSearch] = useState('');
  const [schoolFilter, setSchoolFilter] = useState<string>('ALL');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Add / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMou, setEditingMou] = useState<MouRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form fields
  const [srNo, setSrNo] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [duration, setDuration] = useState('3 Years');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [academicYear, setAcademicYear] = useState<string>('2026-27');
  const [spocName, setSpocName] = useState('');
  const [spocEmail, setSpocEmail] = useState('');
  const [status, setStatus] = useState<MouStatus>('Active');
  const [link, setLink] = useState('https://');
  const [department, setDepartment] = useState(
    user.role === 'COORDINATOR' ? user.department : ALL_DEPARTMENTS[0]
  );
  const [submitForApproval, setSubmitForApproval] = useState(true);
  const [file, setFile] = useState<File | null>(null);

  // Workflow modal
  const [workflowMou, setWorkflowMou] = useState<MouRecord | null>(null);
  const [workflowRemarks, setWorkflowRemarks] = useState('');
  const [workflowBusy, setWorkflowBusy] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<MouRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<DocumentAttachment | null>(null);

  const canManage = user.role === 'COORDINATOR' || user.role === 'DIRECTOR';

  const availableDepartments = useMemo(() => {
    if (user.role === 'PRINCIPAL') {
      return [...(SCHOOL_DEPARTMENTS[user.school as CampusSchool] ?? [])];
    }
    if (user.role === 'HOD' || user.role === 'COORDINATOR') {
      return [user.department];
    }
    if (schoolFilter !== 'ALL' && CAMPUS_SCHOOLS.includes(schoolFilter as CampusSchool)) {
      return [...SCHOOL_DEPARTMENTS[schoolFilter as CampusSchool]];
    }
    return ALL_DEPARTMENTS;
  }, [user, schoolFilter]);

  const filteredMous = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mous.filter((m) => {
      if (schoolFilter !== 'ALL' && m.school !== schoolFilter) return false;
      if (deptFilter !== 'ALL' && m.department !== deptFilter) return false;
      if (yearFilter !== 'ALL' && m.academicYear !== yearFilter) return false;
      if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.companyName.toLowerCase().includes(q) ||
        m.spocName.toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q) ||
        String(m.srNo).includes(q)
      );
    });
  }, [mous, search, schoolFilter, deptFilter, yearFilter, statusFilter]);

  const openCreateModal = () => {
    setEditingMou(null);
    const nextSr = mous.reduce((max, m) => Math.max(max, m.srNo), 0) + 1;
    setSrNo(String(nextSr));
    setCompanyName('');
    setDuration('3 Years');
    setStartDate(new Date().toISOString().slice(0, 10));
    const end = new Date();
    end.setFullYear(end.getFullYear() + 3);
    setEndDate(end.toISOString().slice(0, 10));
    setAcademicYear('2026-27');
    setSpocName('');
    setSpocEmail('');
    setStatus('Active');
    setLink('https://');
    setDepartment(user.role === 'COORDINATOR' ? user.department : ALL_DEPARTMENTS[0]);
    setSubmitForApproval(true);
    setFile(null);
    setModalOpen(true);
  };

  const openEditModal = (mou: MouRecord) => {
    setEditingMou(mou);
    setSrNo(String(mou.srNo));
    setCompanyName(mou.companyName);
    setDuration(mou.duration);
    setStartDate(mou.startDate);
    setEndDate(mou.endDate);
    setAcademicYear(mou.academicYear);
    setSpocName(mou.spocName);
    setSpocEmail(mou.spocEmail || '');
    setStatus(mou.status);
    setLink(mou.link || '');
    setDepartment(mou.department);
    setFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fd = new FormData();
      if (srNo) fd.append('srNo', srNo);
      fd.append('companyName', companyName);
      fd.append('duration', duration);
      fd.append('startDate', startDate);
      fd.append('endDate', endDate);
      fd.append('academicYear', academicYear);
      fd.append('spocName', spocName);
      fd.append('spocEmail', spocEmail);
      fd.append('status', status);
      fd.append('link', link);
      fd.append('department', department);
      fd.append('submitForApproval', String(submitForApproval));
      if (file) fd.append('attachment', file);

      if (editingMou) {
        await api.updateMou(editingMou.id, fd);
        onNotify(`Updated MoU with ${companyName}.`);
      } else {
        await api.createMou(fd);
        onNotify(`Added MoU with ${companyName}.`);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save MoU.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteMou(deleteTarget.id);
      onNotify(`Removed MoU with ${deleteTarget.companyName}.`);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete MoU.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleWorkflowAction = async (action: 'submit' | 'approve' | 'reject' | 'renew') => {
    if (!workflowMou) return;
    setWorkflowBusy(true);
    try {
      const res = await api.workflowMou(workflowMou.id, action, workflowRemarks);
      setWorkflowMou(res.mou);
      setWorkflowRemarks('');
      onNotify(`Workflow updated: ${res.mou.approvalStage}`);
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Workflow action failed.', 'error');
    } finally {
      setWorkflowBusy(false);
    }
  };

  const handleExportCSV = () => {
    exportToCSV(
      `campus-mous-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'SR. NO',
        'NAME OF COMPANY',
        'SCHOOL',
        'DEPARTMENT',
        'DURATION',
        'START DATE',
        'END DATE',
        'ACADEMIC YEAR',
        'SPOC NAME',
        'STATUS',
        'APPROVAL STAGE',
        'LINK',
      ],
      filteredMous.map((m) => [
        m.srNo,
        m.companyName,
        m.school,
        m.department,
        m.duration,
        m.startDate,
        m.endDate,
        m.academicYear,
        m.spocName,
        m.status,
        m.approvalStage,
        m.link,
      ])
    );
  };

  const handleExportPDF = () => {
    const activeCount = filteredMous.filter((m) => m.status === 'Active').length;
    const expiringCount = filteredMous.filter((m) => m.status === 'Expiring Soon').length;
    const expiredCount = filteredMous.filter((m) => m.status === 'Expired').length;

    exportToPDF({
      filename: `campus-mous-report-${new Date().toISOString().slice(0, 10)}.pdf`,
      title: 'Institutional MoU Registry Report',
      subtitle: `${user.role} Scope: ${user.role === 'DIRECTOR' ? 'Entire Campus' : user.role === 'PRINCIPAL' ? user.school : user.department}`,
      summaryItems: [
        { label: 'Total MoUs', value: filteredMous.length },
        { label: 'Active', value: activeCount },
        { label: 'Expiring Soon', value: expiringCount },
        { label: 'Expired', value: expiredCount },
      ],
      headers: [
        'SR. NO',
        'COMPANY',
        'DEPARTMENT',
        'DURATION',
        'START',
        'END',
        'ACAD. YEAR',
        'SPOC',
        'STATUS',
        'STAGE',
      ],
      rows: filteredMous.map((m) => [
        m.srNo,
        m.companyName,
        m.department,
        m.duration,
        m.startDate,
        m.endDate,
        m.academicYear,
        m.spocName,
        m.status,
        m.approvalStage,
      ]),
    });
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by company, SPOC, department, or Sr. No..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Export PDF</span>
            </button>
            {canManage && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add MoU</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {user.role === 'DIRECTOR' && (
            <select
              value={schoolFilter}
              onChange={(e) => {
                setSchoolFilter(e.target.value);
                setDeptFilter('ALL');
              }}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-700"
            >
              <option value="ALL">All Schools</option>
              {CAMPUS_SCHOOLS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          )}

          {(user.role === 'DIRECTOR' || user.role === 'PRINCIPAL') && (
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-700"
            >
              <option value="ALL">All Departments</option>
              {availableDepartments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          )}

          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-700"
          >
            <option value="ALL">All Academic Years</option>
            {ACADEMIC_YEARS.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-700"
          >
            <option value="ALL">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Expiring Soon">Expiring Soon</option>
            <option value="Pending Renewal">Pending Renewal</option>
            <option value="Expired">Expired</option>
            <option value="Draft">Draft</option>
          </select>

          <span className="text-xs text-slate-500 font-mono-num ml-auto">
            {filteredMous.length} {filteredMous.length === 1 ? 'record' : 'records'}
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filteredMous.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-800">No MoU records match your filters</p>
            <p className="text-xs text-slate-500">
              Adjust your search filters or add a new institutional MoU agreement.
            </p>
            {canManage && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add First MoU</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 tracking-wide">
                  <th className="py-3 px-3 whitespace-nowrap">SR. NO</th>
                  <th className="py-3 px-3 min-w-[200px]">NAME OF COMPANY</th>
                  <th className="py-3 px-3 whitespace-nowrap">DURATION</th>
                  <th className="py-3 px-3 whitespace-nowrap">START DATE</th>
                  <th className="py-3 px-3 whitespace-nowrap">END DATE</th>
                  <th className="py-3 px-3 whitespace-nowrap">ACADEMIC YEAR</th>
                  <th className="py-3 px-3 min-w-[140px]">SPOC NAME</th>
                  <th className="py-3 px-3 whitespace-nowrap">STATUS</th>
                  <th className="py-3 px-3 whitespace-nowrap">LINK</th>
                  <th className="py-3 px-3 min-w-[160px]">DEPARTMENT</th>
                  <th className="py-3 px-3 whitespace-nowrap">WORKFLOW</th>
                  <th className="py-3 px-3 whitespace-nowrap">DOCUMENT</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredMous.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-3 font-mono-num text-slate-700 whitespace-nowrap">
                      {m.srNo}
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-900">
                      <div>{m.companyName}</div>
                      {typeof m.daysRemaining === 'number' && m.daysRemaining >= 0 && m.daysRemaining <= 90 && (
                        <div className="text-[11px] text-amber-700 font-mono-num mt-0.5">
                          Renews in {m.daysRemaining}d
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-700 whitespace-nowrap">{m.duration}</td>
                    <td className="py-3 px-3 font-mono-num text-slate-600 whitespace-nowrap">
                      {m.startDate}
                    </td>
                    <td className="py-3 px-3 font-mono-num text-slate-600 whitespace-nowrap">
                      {m.endDate}
                    </td>
                    <td className="py-3 px-3 font-mono-num text-slate-700 whitespace-nowrap">
                      {m.academicYear}
                    </td>
                    <td className="py-3 px-3 text-slate-700">
                      <div>{m.spocName}</div>
                      {m.spocEmail && <div className="text-[11px] text-slate-500">{m.spocEmail}</div>}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={`font-medium ${STATUS_TEXT_CLASS[m.status]}`}>
                        {m.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {m.link ? (
                        <a
                          href={m.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                        >
                          <span>Visit</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      <div>{m.department}</div>
                      <div className="text-[11px] text-slate-400">{m.school}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setWorkflowMou(m);
                          setWorkflowRemarks('');
                        }}
                        className="inline-flex items-center gap-1.5 text-slate-700 hover:text-blue-700 font-medium cursor-pointer"
                      >
                        <GitPullRequest className="w-3.5 h-3.5" />
                        <span>{m.approvalStage}</span>
                      </button>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {m.attachment ? (
                        <button
                          type="button"
                          onClick={() => setPreviewAttachment(m.attachment!)}
                          className="inline-flex items-center gap-1 text-blue-700 hover:underline cursor-pointer max-w-[140px]"
                          title={`Open ${m.attachment.originalName}`}
                        >
                          <FileText className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{m.attachment.originalName}</span>
                        </button>
                      ) : (
                        <span className="text-slate-400">No file</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {(user.role === 'HOD' || user.role === 'PRINCIPAL' || user.role === 'DIRECTOR') &&
                          (m.approvalStage === 'Pending HOD' || m.approvalStage === 'Pending Principal') && (
                            <button
                              type="button"
                              onClick={() => {
                                setWorkflowMou(m);
                                setWorkflowRemarks('');
                              }}
                              className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                              title="Review & Approve"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(m)}
                              className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-slate-100 rounded cursor-pointer"
                              title="Edit MoU"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(m)}
                              className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                              title="Delete MoU"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit MoU Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {editingMou ? `Edit MoU — ${editingMou.companyName}` : 'Add New MoU Record'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">SR. NO</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={srNo}
                    onChange={(e) => setSrNo(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    NAME OF COMPANY
                  </label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g., Infosys Limited"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">DURATION</label>
                  <input
                    type="text"
                    required
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    placeholder="e.g., 3 Years"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">START DATE</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">END DATE</label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ACADEMIC YEAR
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">SPOC NAME</label>
                  <input
                    type="text"
                    required
                    value={spocName}
                    onChange={(e) => setSpocName(e.target.value)}
                    placeholder="Contact person"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    SPOC EMAIL (Optional)
                  </label>
                  <input
                    type="email"
                    value={spocEmail}
                    onChange={(e) => setSpocEmail(e.target.value)}
                    placeholder="spoc@company.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">STATUS</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as MouStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Expiring Soon">Expiring Soon</option>
                    <option value="Pending Renewal">Pending Renewal</option>
                    <option value="Expired">Expired</option>
                    <option value="Draft">Draft</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    LINK (Company / MoU URL)
                  </label>
                  <input
                    type="url"
                    value={link}
                    onChange={(e) => setLink(e.target.value)}
                    placeholder="https://company.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">DEPARTMENT</label>
                {user.role === 'DIRECTOR' && !editingMou ? (
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    {ALL_DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    readOnly
                    value={department}
                    className="w-full px-3 py-2 text-sm border border-slate-200 bg-slate-50 text-slate-600 rounded-md"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  SIGNED MoU DOCUMENT / CERTIFICATE (PDF, PNG, JPG, DOCX up to 10MB)
                </label>
                <label className="flex items-center gap-3 px-4 py-3 border border-dashed border-slate-300 rounded-md hover:border-blue-500 cursor-pointer bg-slate-50">
                  <Upload className="w-4 h-4 text-slate-500 shrink-0" />
                  <span className="text-xs text-slate-700 truncate">
                    {file
                      ? `Selected: ${file.name}`
                      : editingMou?.attachment
                        ? `Current file: ${editingMou.attachment.originalName} (click to replace)`
                        : 'Choose PDF or certificate file to upload'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                    className="hidden"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              {!editingMou && user.role === 'COORDINATOR' && (
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={submitForApproval}
                    onChange={(e) => setSubmitForApproval(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Submit immediately to HOD for approval workflow</span>
                </label>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-md cursor-pointer"
                >
                  {submitting ? 'Saving...' : editingMou ? 'Save Changes' : 'Create MoU'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Approval & Renewal Workflow Modal */}
      {workflowMou && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Approval &amp; Renewal Workflow
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {workflowMou.companyName} · {workflowMou.department}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWorkflowMou(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-md flex items-center justify-between text-xs">
              <span className="text-slate-600">Current Stage</span>
              <span className="font-semibold text-slate-900">{workflowMou.approvalStage}</span>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-800 mb-2">Approval History</p>
              {workflowMou.approvalHistory.length === 0 ? (
                <p className="text-xs text-slate-500">No workflow history logged yet.</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {workflowMou.approvalHistory.map((entry, idx) => (
                    <div key={idx} className="p-2.5 border border-slate-200 rounded-md text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{entry.action}</span>
                        <span className="text-[11px] font-mono-num text-slate-500">
                          {new Date(entry.timestamp).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-slate-600 mt-0.5">{entry.remarks}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {entry.actorName} · {entry.actorRole}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-200">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Remarks / Review Note
                </label>
                <textarea
                  rows={2}
                  value={workflowRemarks}
                  onChange={(e) => setWorkflowRemarks(e.target.value)}
                  placeholder="Optional remarks for this workflow step..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                {canManage &&
                  (workflowMou.approvalStage === 'Draft' ||
                    workflowMou.approvalStage === 'Revision Requested') && (
                    <button
                      type="button"
                      disabled={workflowBusy}
                      onClick={() => handleWorkflowAction('submit')}
                      className="px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
                    >
                      Submit to HOD
                    </button>
                  )}

                {canManage &&
                  (workflowMou.status === 'Expiring Soon' || workflowMou.status === 'Expired') && (
                    <button
                      type="button"
                      disabled={workflowBusy}
                      onClick={() => handleWorkflowAction('renew')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-300 hover:bg-amber-100 rounded-md cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Initiate Renewal</span>
                    </button>
                  )}

                {(user.role === 'HOD' || user.role === 'PRINCIPAL' || user.role === 'DIRECTOR') &&
                  workflowMou.approvalStage !== 'Approved' && (
                    <>
                      <button
                        type="button"
                        disabled={workflowBusy}
                        onClick={() => handleWorkflowAction('reject')}
                        className="px-3.5 py-2 text-xs font-medium text-red-700 border border-red-300 hover:bg-red-50 rounded-md cursor-pointer"
                      >
                        Request Revision
                      </button>
                      <button
                        type="button"
                        disabled={workflowBusy}
                        onClick={() => handleWorkflowAction('approve')}
                        className="px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                      >
                        {user.role === 'HOD' ? 'Approve & Forward to Principal' : 'Grant Final Approval'}
                      </button>
                    </>
                  )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-slate-900">Delete MoU Record</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to delete the MoU with{' '}
              <span className="font-semibold text-slate-900">{deleteTarget.companyName}</span>? Any
              uploaded document attachment will also be permanently removed.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="px-4 py-2 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-md cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Delete Record'}
              </button>
            </div>
          </div>
        </div>
      )}

      <DocumentPreviewModal
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
        onError={(msg) => onNotify(msg, 'error')}
      />
    </div>
  );
};
