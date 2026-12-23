import type {
  AIAdvisoryResponse,
  ChatMessage,
  SavedTaxPlan,
  TaxProfileInput,
} from './taxTypes.ts';

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  createdAt: string;
}

export interface TaxProfileRecord {
  id: string;
  userId: string;
  name: string;
  isActive: boolean;
  input: TaxProfileInput;
  createdAt: string;
  updatedAt: string;
}

export interface SavedPlanRecord extends SavedTaxPlan {
  profileId: string | null;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('X-Requested-With', 'TaxSavingAssistant');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers,
  });

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    const errMsg = (data && typeof data.error === 'string' && data.error) || `Request failed (${res.status})`;
    const errCode = data && typeof data.code === 'string' ? data.code : undefined;
    throw new ApiError(errMsg, res.status, errCode);
  }
  return data as T;
}

export const authApi = {
  me: () => apiFetch<{ user: PublicUser | null }>('/api/auth/me'),
  register: (payload: { email: string; fullName: string; password: string }) =>
    apiFetch<{ user: PublicUser; profiles: TaxProfileRecord[] }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    apiFetch<{ user: PublicUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
};

export const dataApi = {
  listProfiles: () => apiFetch<{ profiles: TaxProfileRecord[] }>('/api/profiles'),
  createProfile: (payload: { name: string; input: TaxProfileInput; setActive?: boolean }) =>
    apiFetch<{ profile: TaxProfileRecord }>('/api/profiles', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateProfile: (
    id: string,
    payload: { name?: string; input?: TaxProfileInput; isActive?: boolean }
  ) =>
    apiFetch<{ profile: TaxProfileRecord }>(`/api/profiles/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteProfile: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/profiles/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listPlans: () => apiFetch<{ plans: SavedPlanRecord[] }>('/api/plans'),
  createPlan: (payload: {
    profileId?: string | null;
    name: string;
    notes: string;
    input: TaxProfileInput;
  }) =>
    apiFetch<{ plan: SavedPlanRecord }>('/api/plans', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deletePlan: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/plans/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getChatHistory: (profileId?: string | null) =>
    apiFetch<{ messages: ChatMessage[] }>(
      profileId
        ? `/api/chat-history?profileId=${encodeURIComponent(profileId)}`
        : '/api/chat-history'
    ),
  clearChatHistory: (profileId?: string | null) =>
    apiFetch<{ ok: boolean }>(
      profileId
        ? `/api/chat-history?profileId=${encodeURIComponent(profileId)}`
        : '/api/chat-history',
      { method: 'DELETE' }
    ),
  getAdvisory: (profileId?: string | null) =>
    apiFetch<{ advisory: AIAdvisoryResponse | null }>(
      profileId ? `/api/advisory?profileId=${encodeURIComponent(profileId)}` : '/api/advisory'
    ),
  getAdvisoryHistory: (profileId?: string | null) =>
    apiFetch<{
      history: Array<{ id: string; advisory: AIAdvisoryResponse; generatedAt: string }>;
    }>(
      profileId
        ? `/api/advisory/history?profileId=${encodeURIComponent(profileId)}`
        : '/api/advisory/history'
    ),
  getCurriculum: () => apiFetch<{ completedIds: string[] }>('/api/curriculum'),
  saveCurriculum: (completedIds: string[]) =>
    apiFetch<{ completedIds: string[] }>('/api/curriculum', {
      method: 'PUT',
      body: JSON.stringify({ completedIds }),
    }),
  getAdvanceTax: (profileId: string) =>
    apiFetch<{
      payments: Array<{
        quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
        paid: boolean;
        paidAmount: number;
        paidDate: string;
        notes: string;
      }>;
    }>(`/api/advance-tax?profileId=${encodeURIComponent(profileId)}`),
  saveAdvanceTax: (
    profileId: string,
    payments: Array<{
      quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
      paid: boolean;
      paidAmount: number;
      paidDate: string;
      notes: string;
    }>
  ) =>
    apiFetch<{ ok: boolean }>('/api/advance-tax', {
      method: 'PUT',
      body: JSON.stringify({ profileId, payments }),
    }),
  getSkillWallet: () =>
    apiFetch<{
      tasks: Array<{
        taskId: string;
        status: 'not_started' | 'in_progress' | 'completed';
        evidenceNote: string;
        screenshotName: string;
        updatedAt: string;
      }>;
    }>('/api/skill-wallet'),
  saveSkillWalletTask: (task: {
    taskId: string;
    status: 'not_started' | 'in_progress' | 'completed';
    evidenceNote: string;
    screenshotName: string;
  }) =>
    apiFetch<{ ok: boolean }>('/api/skill-wallet', {
      method: 'PUT',
      body: JSON.stringify(task),
    }),
  exportBackup: () => apiFetch<Record<string, unknown>>('/api/backup/export'),
  restoreBackup: (mode: 'merge' | 'replace', backup: Record<string, unknown>) =>
    apiFetch<{
      profilesRestored: number;
      plansRestored: number;
      messagesRestored: number;
      advisoriesRestored: number;
      tasksRestored: number;
    }>('/api/backup/restore', {
      method: 'POST',
      body: JSON.stringify({ mode, backup }),
    }),
  extractDocument: (payload: {
    fileName: string;
    mimeType: 'application/pdf';
    base64Data: string;
    userConsented: boolean;
  }) =>
    apiFetch<{
      documentType: string;
      employerName?: string;
      employeeName?: string;
      financialYearDetected?: string;
      grossSalary?: number;
      basicSalary?: number;
      hraReceived?: number;
      specialAllowanceAndBonus?: number;
      standardDeduction?: number;
      professionalTax?: number;
      sec80C?: number;
      sec80CCD1B?: number;
      sec80CCD2?: number;
      sec80D?: number;
      sec80EEducationLoan?: number;
      sec80GDonations?: number;
      homeLoanInterest24b?: number;
      taxableIncomeReported?: number;
      tdsDeducted?: number;
      extractionNotes: string[];
    }>('/api/ai/extract-document', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
