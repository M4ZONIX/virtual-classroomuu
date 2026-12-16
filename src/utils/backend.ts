// آدرس بک‌اند. اگر فرانت و سرور روی یک دامنه باشند (حالت پیشنهادی) نیازی به تنظیم نیست.
// فقط وقتی فرانت جای دیگری (مثلاً Vercel) و سرور جای دیگری است،
// VITE_BACKEND_URL را روی آدرس سرور بگذارید، مثلاً https://my-class.onrender.com
const raw = (import.meta.env.VITE_BACKEND_URL as string | undefined)?.trim() ?? '';
const base = raw.replace(/\/+$/, '');

export function apiUrl(path: string): string {
  return `${base}${path}`;
}

export function wsUrl(): string {
  if (base) {
    return `${base.replace(/^http/, 'ws')}/ws`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}
