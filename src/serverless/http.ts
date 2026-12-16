export interface ApiRequest {
  method?: string;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

export interface ApiResponse {
  status(code: number): ApiResponse;
  setHeader(name: string, value: string): void;
  json(body: unknown): void;
  end(): void;
}

export function queryString(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export function sendMethodNotAllowed(res: ApiResponse, allowed: string[]): void {
  res.setHeader('Allow', allowed.join(', '));
  res.status(405).json({ error: 'روش درخواست پشتیبانی نمی‌شود.' });
}

export function sendApiError(res: ApiResponse, error: unknown): void {
  console.error('Vercel API request failed:', error);
  if (
    error instanceof Error &&
    error.message === 'اتصال Redis تنظیم نشده است. متغیرهای Upstash را در Vercel تعریف کنید.'
  ) {
    res.status(503).json({
      error: 'Upstash Redis به پروژه وصل نیست. راهنمای اتصال را در GitHub → فایل VERCEL_SETUP.md ببینید.',
    });
    return;
  }
  res.status(500).json({ error: 'خطای داخلی سرور؛ لطفاً دوباره تلاش کنید.' });
}
