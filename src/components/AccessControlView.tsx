import React, { useEffect, useState } from 'react';
import { Shield } from 'lucide-react';
import { api } from '../lib/api';
import {
  CAMPUS_SCHOOLS,
  ROLE_LABELS,
  SCHOOL_DEPARTMENTS,
  type CampusSchool,
  type UserProfile,
  type UserRole,
} from '../types/campus';

interface AccessControlViewProps {
  currentUser: UserProfile;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const AccessControlView: React.FC<AccessControlViewProps> = ({
  currentUser,
  onNotify,
}) => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRole, setEditRole] = useState<UserRole>('COORDINATOR');
  const [editSchool, setEditSchool] = useState<string>('School of Engineering and Technology');
  const [editDept, setEditDept] = useState<string>('Computer Engineering');

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await api.getUsers();
      setUsers(res.users);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load users.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const startEdit = (u: UserProfile) => {
    setEditingId(u.id);
    setEditRole(u.role);
    const school =
      u.school === 'All Schools' ? 'School of Engineering and Technology' : u.school;
    setEditSchool(school);
    const depts = SCHOOL_DEPARTMENTS[school as CampusSchool] ?? [];
    setEditDept(depts.includes(u.department) ? u.department : depts[0] || '');
  };

  const saveRole = async (id: string) => {
    try {
      await api.updateUserRole(id, {
        role: editRole,
        school: editRole === 'DIRECTOR' ? 'All Schools' : editSchool,
        department:
          editRole === 'DIRECTOR'
            ? 'All Departments'
            : editRole === 'PRINCIPAL'
              ? 'All School Departments'
              : editDept,
      });
      setEditingId(null);
      onNotify('Updated user access role.');
      await fetchUsers();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update role.', 'error');
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Shield className="w-4 h-4 text-blue-700" />
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Institutional Access Control &amp; Role Directory
            </h2>
            <p className="text-xs text-slate-500">
              Manage department coordinators, HODs, school principals, and student accounts.
            </p>
          </div>
        </div>
        <span className="text-xs font-mono-num text-slate-500">{users.length} accounts</span>
      </div>

      {loading ? (
        <div className="p-8 text-xs text-slate-500">Loading directory...</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">School</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {users.map((u) => {
                const isEditing = editingId === u.id;
                return (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{u.name}</div>
                      <div className="text-[11px] text-slate-500">{u.email}</div>
                    </td>
                    <td className="py-3 px-4">
                      {isEditing ? (
                        <select
                          value={editRole}
                          onChange={(e) => setEditRole(e.target.value as UserRole)}
                          className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                        >
                          <option value="COORDINATOR">Coordinator</option>
                          <option value="HOD">HOD</option>
                          <option value="PRINCIPAL">Principal</option>
                          <option value="STUDENT">Student</option>
                          <option value="DIRECTOR">Director</option>
                        </select>
                      ) : (
                        <span className="font-medium text-slate-800">{ROLE_LABELS[u.role]}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {isEditing && editRole !== 'DIRECTOR' ? (
                        <select
                          value={editSchool}
                          onChange={(e) => {
                            const s = e.target.value as CampusSchool;
                            setEditSchool(s);
                            setEditDept(SCHOOL_DEPARTMENTS[s][0]);
                          }}
                          className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                        >
                          {CAMPUS_SCHOOLS.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      ) : (
                        u.school
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {isEditing && editRole !== 'DIRECTOR' && editRole !== 'PRINCIPAL' ? (
                        <select
                          value={editDept}
                          onChange={(e) => setEditDept(e.target.value)}
                          className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                        >
                          {(SCHOOL_DEPARTMENTS[editSchool as CampusSchool] ?? []).map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      ) : (
                        u.department
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {u.id === currentUser.id ? (
                        <span className="text-slate-400">Current Session</span>
                      ) : isEditing ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-2.5 py-1 text-xs text-slate-600 border border-slate-300 rounded cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => saveRole(u.id)}
                            className="px-2.5 py-1 text-xs text-white bg-blue-700 rounded cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEdit(u)}
                          className="px-2.5 py-1 text-xs text-blue-700 border border-blue-200 hover:bg-blue-50 rounded cursor-pointer"
                        >
                          Edit Role
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
