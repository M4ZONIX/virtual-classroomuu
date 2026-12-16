import type { ApiRequest, ApiResponse } from '../src/serverless/http.ts';
import { queryString, sendApiError, sendMethodNotAllowed } from '../src/serverless/http.ts';
import { getRoom, getRoomCursor } from '../src/serverless/redis.ts';
import { pollRoomEvents, processRoomMessage } from '../src/serverless/roomServer.ts';
import { sanitizeRoomCode } from '../src/shared/roomLogic.ts';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    if (req.method === 'GET') {
      const roomId = sanitizeRoomCode(queryString(req.query?.roomId));
      const participantId = queryString(req.query?.participantId).trim().slice(0, 64);
      const cursor = Math.max(0, Number(queryString(req.query?.cursor)) || 0);
      if (!roomId || !participantId) {
        res.status(400).json({ error: 'کد کلاس و شناسه شرکت‌کننده الزامی است.' });
        return;
      }

      const result = await pollRoomEvents(roomId, participantId, cursor);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(result);
      return;
    }

    if (req.method === 'POST') {
      const body = req.body as {
        roomId?: unknown;
        participantId?: unknown;
        message?: unknown;
      } | null;
      const roomId = sanitizeRoomCode(typeof body?.roomId === 'string' ? body.roomId : '');
      const participantId =
        typeof body?.participantId === 'string' ? body.participantId.trim().slice(0, 64) : '';
      const message =
        body?.message && typeof body.message === 'object'
          ? (body.message as Record<string, unknown>)
          : null;
      if (!roomId || !participantId || !message) {
        res.status(400).json({ error: 'درخواست کلاس نامعتبر است.' });
        return;
      }

      await processRoomMessage(roomId, participantId, message);
      if (message.type === 'room:join') {
        const [room, cursor] = await Promise.all([getRoom(roomId), getRoomCursor(roomId)]);
        if (!room?.participants.some((participant) => participant.id === participantId)) {
          res.status(403).json({ error: 'امکان ورود به این کلاس وجود ندارد.' });
          return;
        }
        res.status(200).json({ room, cursor });
        return;
      }

      res.status(202).json({ accepted: true });
      return;
    }

    sendMethodNotAllowed(res, ['GET', 'POST']);
  } catch (error) {
    sendApiError(res, error);
  }
}
