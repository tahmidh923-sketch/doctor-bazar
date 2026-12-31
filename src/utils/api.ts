import { auth } from '../firebase';
import { handleFirebaseApiRequest } from '../services/firebaseBackend';

export type ApiBackendMode = 'auto' | 'firebase' | 'express';

let apiBackendMode: ApiBackendMode = 'auto';

export function setApiBackendMode(mode: ApiBackendMode): void {
  apiBackendMode = mode;
}

export function getApiBackendMode(): ApiBackendMode {
  return apiBackendMode;
}

export function isFirebaseApiMode(): boolean {
  if (apiBackendMode === 'firebase') return true;
  if (apiBackendMode === 'express') return false;
  return Boolean(auth.currentUser?.emailVerified);
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function runFirebaseApi<T>(
  url: string,
  method: string,
  body: unknown,
): Promise<T> {
  try {
    return await handleFirebaseApiRequest<T>(url, { method, body });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const status =
      err && typeof err === 'object' && 'status' in err && typeof (err as { status: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 500;
    const message = err instanceof Error && err.message ? err.message : 'কাজটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।';
    throw new ApiError(message, status);
  }
}

export async function apiFetch<T>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string | null;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'BharaKhata',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token && options.token !== 'firebase') {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const method = (options.method ?? 'GET').toUpperCase();
  const isMutation = method !== 'GET' && method !== 'HEAD';

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ApiError(
      isMutation
        ? 'ইন্টারনেট সংযোগ নেই — আপনার সংরক্ষিত তথ্য অক্ষত আছে। নতুন পরিবর্তন সেভ করতে ইন্টারনেট সংযোগ দিন।'
        : 'ইন্টারনেট সংযোগ নেই — অফলাইনে সংরক্ষিত তথ্য দেখানো হচ্ছে।',
      0,
    );
  }

  if (
    options.token === 'firebase' ||
    apiBackendMode === 'firebase' ||
    (apiBackendMode === 'auto' && Boolean(auth.currentUser?.emailVerified))
  ) {
    return runFirebaseApi<T>(url, method, options.body);
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      credentials: 'same-origin',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(
      isMutation
        ? 'ইন্টারনেট সংযোগ নেই — আপনার সংরক্ষিত তথ্য অক্ষত আছে। নতুন পরিবর্তন সেভ করতে ইন্টারনেট সংযোগ দিন।'
        : 'সার্ভারের সাথে সংযোগ করা যাচ্ছে না।',
      0,
    );
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const isNonJsonResponse = !contentType.includes('application/json');
  const isMissingExpressBackend =
    url.startsWith('/api/') && (res.status === 404 || res.status === 405 || isNonJsonResponse);

  if (isMissingExpressBackend && apiBackendMode === 'auto') {
    apiBackendMode = 'firebase';
    return runFirebaseApi<T>(url, method, options.body);
  }

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new ApiError(data?.error || 'কাজটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।', res.status);
  }
  return data;
}
