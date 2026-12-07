export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = 'ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    credentials: 'include',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });
  const isJson = response.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await response.json().catch(() => ({})) : {};
  if (!response.ok) {
    if (response.status === 401) {
      window.dispatchEvent(new Event('ielts:unauthorized'));
    }
    const message = (data as any)?.error?.message || 'Something went wrong. Try again.';
    const code = (data as any)?.error?.code || 'ERROR';
    throw new ApiError(message, response.status, code);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
  del: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  upload: async <T>(file: File): Promise<T> => {
    const form = new FormData();
    form.append('file', file);
    const response = await fetch('/api/uploads', { method: 'POST', body: form, credentials: 'include' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new ApiError((data as any)?.error?.message || 'Upload failed.', response.status, (data as any)?.error?.code);
    }
    return data as T;
  },
};
