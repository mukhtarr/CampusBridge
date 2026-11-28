import type {
  DashboardOverview,
  InternshipRecord,
  MouRecord,
  NotificationItem,
  StudentApplication,
  UserProfile,
  UserRole,
} from '../types/campus';

let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface BootstrapStatus {
  directorClaimed: boolean;
  envPasscodeConfigured: boolean;
  registeredDirectory: Array<{
    name: string;
    email: string;
    role: UserRole;
    school: string;
    department: string;
  }>;
}

export const api = {
  getBootstrapStatus: () => request<BootstrapStatus>('/api/auth/bootstrap-status'),

  setupDirector: (payload: { name: string; email: string; password: string }) =>
    request<{ user: UserProfile; token: string }>('/api/auth/setup-director', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  register: (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    school: string;
    department: string;
    rollNumber?: string;
  }) =>
    request<{ user: UserProfile; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ user: UserProfile; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMe: () => request<{ user: UserProfile }>('/api/auth/me'),

  getOverview: () => request<DashboardOverview>('/api/dashboard/overview'),

  getNotifications: () => request<{ notifications: NotificationItem[] }>('/api/notifications'),

  getMous: () => request<{ mous: MouRecord[] }>('/api/mous'),

  createMou: (formData: FormData) =>
    request<{ mou: MouRecord }>('/api/mous', {
      method: 'POST',
      body: formData,
    }),

  updateMou: (id: string, formData: FormData) =>
    request<{ mou: MouRecord }>(`/api/mous/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: formData,
    }),

  deleteMou: (id: string) =>
    request<{ deleted: boolean }>(`/api/mous/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  workflowMou: (id: string, action: 'submit' | 'approve' | 'reject' | 'renew', remarks: string) =>
    request<{ mou: MouRecord }>(`/api/mous/${encodeURIComponent(id)}/workflow`, {
      method: 'POST',
      body: JSON.stringify({ action, remarks }),
    }),

  getInternships: () => request<{ internships: InternshipRecord[] }>('/api/internships'),

  createInternship: (formData: FormData) =>
    request<{ internship: InternshipRecord }>('/api/internships', {
      method: 'POST',
      body: formData,
    }),

  updateInternship: (id: string, formData: FormData) =>
    request<{ internship: InternshipRecord }>(`/api/internships/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: formData,
    }),

  deleteInternship: (id: string) =>
    request<{ deleted: boolean }>(`/api/internships/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getApplications: () => request<{ applications: StudentApplication[] }>('/api/applications'),

  createApplication: (formData: FormData) =>
    request<{ application: StudentApplication }>('/api/applications', {
      method: 'POST',
      body: formData,
    }),

  updateApplicationStatus: (
    id: string,
    status: StudentApplication['status'],
    coordinatorRemarks: string
  ) =>
    request<{ application: StudentApplication }>(
      `/api/applications/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status, coordinatorRemarks }),
      }
    ),

  getUsers: () => request<{ users: UserProfile[] }>('/api/users'),

  updateUserRole: (
    id: string,
    payload: { role: UserRole; school: string; department: string }
  ) =>
    request<{ user: UserProfile }>(`/api/users/${encodeURIComponent(id)}/role`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  fetchAttachmentBlob: async (
    storedName: string
  ): Promise<{ blob: Blob; mimeType: string }> => {
    const headers = new Headers();
    if (memoryToken) {
      headers.set('Authorization', `Bearer ${memoryToken}`);
    }
    const res = await fetch(`/api/files/${encodeURIComponent(storedName)}`, { headers });
    if (!res.ok) {
      throw new Error('Unable to open document.');
    }
    const blob = await res.blob();
    const mimeType = res.headers.get('content-type') || blob.type || '';
    return { blob, mimeType };
  },

  downloadAttachment: async (storedName: string, originalName: string): Promise<void> => {
    const headers = new Headers();
    if (memoryToken) {
      headers.set('Authorization', `Bearer ${memoryToken}`);
    }
    const res = await fetch(`/api/files/${encodeURIComponent(storedName)}`, { headers });
    if (!res.ok) {
      throw new Error('Unable to download document.');
    }
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = originalName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 30_000);
  },
};
