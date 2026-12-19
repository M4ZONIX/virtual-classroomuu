import type { ApiRequest, ApiResponse } from '../src/serverless/http.ts';
import { sendApiError, sendMethodNotAllowed } from '../src/serverless/http.ts';

export default function handler(req: ApiRequest, res: ApiResponse): void {
  if (req.method !== 'GET') {
    sendMethodNotAllowed(res, ['GET']);
    return;
  }

  try {
    const split = (value?: string) => (value ?? '').split(',').map((item) => item.trim()).filter(Boolean);
    const stunUrls = split(process.env.STUN_URLS);
    const turnUrls = split(process.env.TURN_URLS);
    const iceServers: Array<{ urls: string[]; username?: string; credential?: string }> = [
      {
        urls: stunUrls.length
          ? stunUrls
          : [
              'stun:stun.cloudflare.com:3478',
              'stun:stun.l.google.com:19302',
              'stun:stun1.l.google.com:19302',
              'stun:stun2.l.google.com:19302',
              'stun:stun3.l.google.com:19302',
            ],
      },
    ];
    if (turnUrls.length && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
      iceServers.push({
        urls: turnUrls,
        username: process.env.TURN_USERNAME,
        credential: process.env.TURN_CREDENTIAL,
      });
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ iceServers });
  } catch (error) {
    sendApiError(res, error);
  }
}
