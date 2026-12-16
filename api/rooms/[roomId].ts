import type { ApiRequest, ApiResponse } from '../../src/serverless/http.ts';
import { queryString, sendApiError, sendMethodNotAllowed } from '../../src/serverless/http.ts';
import { getRoom } from '../../src/serverless/redis.ts';
import { sanitizeRoomCode } from '../../src/shared/roomLogic.ts';
import type { RoomPreviewInfo } from '../../src/shared/types.ts';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'GET') {
    sendMethodNotAllowed(res, ['GET']);
    return;
  }

  try {
    const roomId = sanitizeRoomCode(queryString(req.query?.roomId));
    if (!roomId) {
      res.status(400).json({ error: 'کد کلاس نامعتبر است.' });
      return;
    }

    const room = await getRoom(roomId);
    const preview: RoomPreviewInfo = {
      roomId,
      title: room?.title ?? 'کلاس مجازی',
      participantCount: room?.participants.length ?? 0,
      participantsPreview: (room?.participants ?? []).slice(0, 5).map((participant) => ({
        id: participant.id,
        name: participant.name,
        avatarColor: participant.avatarColor,
      })),
      isLocked: room?.settings.isLocked ?? false,
    };
    res.status(200).json(preview);
  } catch (error) {
    sendApiError(res, error);
  }
}
