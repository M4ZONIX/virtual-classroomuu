import type { ApiRequest, ApiResponse } from '../src/serverless/http.ts';
import { sendMethodNotAllowed } from '../src/serverless/http.ts';
import { getRedisConfig } from '../src/serverless/redis.ts';

async function pingRedis(url: string, token: string): Promise<{ ok: boolean; status?: number }> {
  try {
    const response = await fetch(`${url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([['PING']]),
      cache: 'no-store',
    });
    return { ok: response.ok, status: response.status };
  } catch {
    return { ok: false };
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'GET') {
    sendMethodNotAllowed(res, ['GET']);
    return;
  }

  const redis = getRedisConfig();
  if (!redis) {
    res.status(503).json({
      configured: false,
      reachable: false,
      source: null,
    });
    return;
  }

  const source =
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
      ? 'UPSTASH_REDIS_REST'
      : 'KV_REST_API';
  const result = await pingRedis(redis.url, redis.token);
  res.status(result.ok ? 200 : 503).json({
    configured: true,
    reachable: result.ok,
    status: result.status,
    source,
  });
}
