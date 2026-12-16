import type { ApiRequest, ApiResponse } from '../src/serverless/http.ts';
import { sendApiError, sendMethodNotAllowed } from '../src/serverless/http.ts';
import { getRoom, saveRoom, withRoomLock } from '../src/serverless/redis.ts';
import { createInitialRoom, generateMeetCode, sanitizeRoomCode } from '../src/shared/roomLogic.ts';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendMethodNotAllowed(res, ['POST']);
    return;
  }

  try {
    const body = req.body as { roomId?: unknown; title?: unknown } | null;
    const requestedCode = typeof body?.roomId === 'string' ? sanitizeRoomCode(body.roomId) : '';
    const roomId = requestedCode || generateMeetCode();
    const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 64) : 'کلاس مجازی';
    const room = await withRoomLock(roomId, async () => {
      const current = await getRoom(roomId);
      if (current) {
        if (title && current.title === 'کلاس مجازی') current.title = title;
        await saveRoom(current);
        return current;
      }
      const created = createInitialRoom(roomId, title || 'کلاس مجازی');
      await saveRoom(created);
      return created;
    });
    res.status(200).json({ roomId: room.roomId, title: room.title });
  } catch (error) {
    sendApiError(res, error);
  }
}
