export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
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
  if (options.token) {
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

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new ApiError(data?.error || 'কাজটি সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।', res.status);
  }
  return data;
}
