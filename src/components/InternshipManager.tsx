import React, { useMemo, useState } from 'react';
import { Download, FileText, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { api } from '../lib/api';
import { exportToCSV, exportToPDF } from '../lib/exportUtils';
import {
  ACADEMIC_YEARS,
  ALL_DEPARTMENTS,
  SCHOOL_DEPARTMENTS,
  type CampusSchool,
  type DocumentAttachment,
  type InternshipRecord,
  type MouRecord,
  type UserProfile,
} from '../types/campus';
import { DocumentPreviewModal } from './DocumentPreviewModal';

interface InternshipManagerProps {
  user: UserProfile;
  internships: InternshipRecord[];
  mous: MouRecord[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const InternshipManager: React.FC<InternshipManagerProps> = ({
  user,
  internships,
  mous,
  onRefresh,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<InternshipRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [srNo, setSrNo] = useState('');
  const [academicYear, setAcademicYear] = useState<string>('2026-27');
  const [department, setDepartment] = useState(
    user.role === 'COORDINATOR' ? user.department : ALL_DEPARTMENTS[0]
  );
  const [companyName, setCompanyName] = useState('');
  const [mouId, setMouId] = useState('');
  const [beneficiariesCount, setBeneficiariesCount] = useState('15');
  const [duration, setDuration] = useState('8 Weeks');
  const [file, setFile] = useState<File | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<InternshipRecord | null>(null);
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
    return ALL_DEPARTMENTS;
  }, [user]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return internships.filter((rec) => {
      if (deptFilter !== 'ALL' && rec.department !== deptFilter) return false;
      if (yearFilter !== 'ALL' && rec.academicYear !== yearFilter) return false;
      if (!q) return true;
      return (
        rec.companyName.toLowerCase().includes(q) ||
        rec.department.toLowerCase().includes(q) ||
        rec.academicYear.toLowerCase().includes(q) ||
        String(rec.srNo).includes(q)
      );
    });
  }, [internships, search, deptFilter, yearFilter]);

  const totalBeneficiaries = useMemo(
    () => filtered.reduce((sum, r) => sum + r.beneficiariesCount, 0),
    [filtered]
  );

  const openCreateModal = () => {
    setEditingRecord(null);
    const nextSr = internships.reduce((max, r) => Math.max(max, r.srNo), 0) + 1;
    setSrNo(String(nextSr));
    setAcademicYear('2026-27');
    setDepartment(user.role === 'COORDINATOR' ? user.department : ALL_DEPARTMENTS[0]);
    setCompanyName('');
    setMouId('');
    setBeneficiariesCount('15');
    setDuration('8 Weeks');
    setFile(null);
    setModalOpen(true);
  };

  const openEditModal = (rec: InternshipRecord) => {
    setEditingRecord(rec);
    setSrNo(String(rec.srNo));
    setAcademicYear(rec.academicYear);
    setDepartment(rec.department);
    setCompanyName(rec.companyName);
    setMouId(rec.mouId || '');
    setBeneficiariesCount(String(rec.beneficiariesCount));
    setDuration(rec.duration);
    setFile(null);
    setModalOpen(true);
  };

  const handleSelectMou = (selectedId: string) => {
    setMouId(selectedId);
    const matched = mous.find((m) => m.id === selectedId);
    if (matched) {
      setCompanyName(matched.companyName);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fd = new FormData();
      if (srNo) fd.append('srNo', srNo);
      fd.append('academicYear', academicYear);
      fd.append('department', department);
      fd.append('companyName', companyName);
      if (mouId) fd.append('mouId', mouId);
      fd.append('beneficiariesCount', beneficiariesCount);
      fd.append('duration', duration);
      if (file) fd.append('attachment', file);

      if (editingRecord) {
        await api.updateInternship(editingRecord.id, fd);
        onNotify(`Updated internship record for ${companyName}.`);
      } else {
        await api.createInternship(fd);
        onNotify(`Added internship record for ${companyName}.`);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save internship record.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteInternship(deleteTarget.id);
      onNotify(`Deleted internship record (${deleteTarget.companyName}).`);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete record.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCSV = () => {
    exportToCSV(
      `campus-internships-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Sr. No.', 'Academic Year', 'Department', 'Company Name', 'No. Of Beneficiaries', 'Duration'],
      filtered.map((r) => [
        r.srNo,
        r.academicYear,
        r.department,
        r.companyName,
        r.beneficiariesCount,
        r.duration,
      ])
    );
  };

  const handleExportPDF = () => {
    exportToPDF({
      filename: `campus-internships-report-${new Date().toISOString().slice(0, 10)}.pdf`,
      title: 'Institutional Internship Completion Report',
      subtitle: `${user.role} Scope: ${user.role === 'DIRECTOR' ? 'Entire Campus' : user.role === 'PRINCIPAL' ? user.school : user.department}`,
      summaryItems: [
        { label: 'Records', value: filtered.length },
        { label: 'Total Beneficiaries', value: totalBeneficiaries },
        {
          label: 'Partner Companies',
          value: new Set(filtered.map((r) => r.companyName.toLowerCase())).size,
        },
      ],
      headers: ['Sr. No.', 'Academic Year', 'Department', 'Company Name', 'No. Of Beneficiaries', 'Duration'],
      rows: filtered.map((r) => [
        r.srNo,
        r.academicYear,
        r.department,
        r.companyName,
        r.beneficiariesCount,
        r.duration,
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
              placeholder="Search by company, department, or academic year..."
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
                <span>Log Internship</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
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

          <div className="text-xs text-slate-600 font-mono-num ml-auto">
            {filtered.length} records · {totalBeneficiaries} beneficiaries
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-800">No internship records found</p>
            <p className="text-xs text-slate-500">
              Log completed student internship cohorts and upload certificates.
            </p>
            {canManage && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log First Internship Record</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 tracking-wide">
                  <th className="py-3 px-3 whitespace-nowrap">Sr. No.</th>
                  <th className="py-3 px-3 whitespace-nowrap">Academic Year</th>
                  <th className="py-3 px-3 min-w-[200px]">Department</th>
                  <th className="py-3 px-3 min-w-[220px]">Company Name</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">No. Of Beneficiaries</th>
                  <th className="py-3 px-3 whitespace-nowrap">Duration</th>
                  <th className="py-3 px-3 whitespace-nowrap">Certificates / Docs</th>
                  {canManage && <th className="py-3 px-3 text-right whitespace-nowrap">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-3 font-mono-num text-slate-700 whitespace-nowrap">
                      {rec.srNo}
                    </td>
                    <td className="py-3 px-3 font-mono-num text-slate-700 whitespace-nowrap">
                      {rec.academicYear}
                    </td>
                    <td className="py-3 px-3 text-slate-700">
                      <div>{rec.department}</div>
                      <div className="text-[11px] text-slate-400">{rec.school}</div>
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-900">{rec.companyName}</td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                      {rec.beneficiariesCount}
                    </td>
                    <td className="py-3 px-3 text-slate-700 whitespace-nowrap">{rec.duration}</td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {rec.attachment ? (
                        <button
                          type="button"
                          onClick={() => setPreviewAttachment(rec.attachment!)}
                          className="inline-flex items-center gap-1 text-blue-700 hover:underline cursor-pointer max-w-[160px]"
                          title={`Open ${rec.attachment.originalName}`}
                        >
                          <FileText className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{rec.attachment.originalName}</span>
                        </button>
                      ) : (
                        <span className="text-slate-400">No certificate</span>
                      )}
                    </td>
                    {canManage && (
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(rec)}
                            className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-slate-100 rounded cursor-pointer"
                            title="Edit Record"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rec)}
                            className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                            title="Delete Record"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Internship Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-xl w-full max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {editingRecord ? `Edit Internship — ${editingRecord.companyName}` : 'Log Internship Cohort'}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Sr. No.</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={srNo}
                    onChange={(e) => setSrNo(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-md"
                  />
                </div>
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
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
                {user.role === 'DIRECTOR' && !editingRecord ? (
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
                  Link to Active MoU Partner (Optional)
                </label>
                <select
                  value={mouId}
                  onChange={(e) => handleSelectMou(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="">-- Enter company manually or select MoU --</option>
                  {mous.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.companyName} ({m.department})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Company Name</label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g., Tata Consultancy Services"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    No. Of Beneficiaries
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={beneficiariesCount}
                    onChange={(e) => setBeneficiariesCount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Duration</label>
                  <input
                    type="text"
                    required
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    placeholder="e.g., 8 Weeks / 6 Months"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  COMPLETION CERTIFICATES / SUMMARY PDF (Optional, up to 10MB)
                </label>
                <label className="flex items-center gap-3 px-4 py-3 border border-dashed border-slate-300 rounded-md hover:border-blue-500 cursor-pointer bg-slate-50">
                  <Upload className="w-4 h-4 text-slate-500 shrink-0" />
                  <span className="text-xs text-slate-700 truncate">
                    {file
                      ? `Selected: ${file.name}`
                      : editingRecord?.attachment
                        ? `Current file: ${editingRecord.attachment.originalName} (click to replace)`
                        : 'Upload consolidated certificate PDF or report'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                    className="hidden"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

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
                  {submitting ? 'Saving...' : editingRecord ? 'Save Changes' : 'Save Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Delete Internship Record
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Delete internship record for{' '}
              <span className="font-semibold text-slate-900">{deleteTarget.companyName}</span> (
              {deleteTarget.academicYear})?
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
                {deleting ? 'Deleting...' : 'Delete'}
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
