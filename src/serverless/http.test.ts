import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sendApiError } from './http.ts';
import type { ApiResponse } from './http.ts';

function createResponse() {
  let statusCode = 200;
  let body: unknown;
  const response: ApiResponse = {
    status(code) {
      statusCode = code;
      return response;
    },
    setHeader() {},
    json(value) {
      body = value;
    },
    end() {},
  };
  return {
    response,
    getStatus: () => statusCode,
    getBody: () => body as { error: string },
  };
}

test('missing Upstash configuration returns an actionable service-unavailable error', () => {
  const result = createResponse();
  sendApiError(
    result.response,
    new Error('اتصال Redis تنظیم نشده است. متغیرهای Upstash را در Vercel تعریف کنید.'),
  );

  assert.equal(result.getStatus(), 503);
  assert.match(result.getBody().error, /Upstash Redis/);
  assert.match(result.getBody().error, /VERCEL_SETUP\.md/);
});

test('unexpected API errors keep a generic server response', () => {
  const result = createResponse();
  sendApiError(result.response, new Error('private backend detail'));

  assert.equal(result.getStatus(), 500);
  assert.equal(result.getBody().error, 'خطای داخلی سرور؛ لطفاً دوباره تلاش کنید.');
  assert.doesNotMatch(result.getBody().error, /private backend detail/);
});
