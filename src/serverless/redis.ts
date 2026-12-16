import type { RoomSnapshot } from '../shared/types.ts';

type RedisResult<T> = { result?: T; error?: string };

export function getRedisConfig(): { url: string; token: string } | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL
  )?.replace(/\/+$/, '');
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN;

  if (!url || !token) return null;
  return { url, token };
}

async function command<T>(...args: Array<string | number>): Promise<T> {
  const redis = getRedisConfig();
  if (!redis) {
    throw new Error('اتصال Redis تنظیم نشده است. متغیرهای Upstash را در Vercel تعریف کنید.');
  }

  const response = await fetch(`${redis.url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${redis.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify([args]),
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`Redis request failed (${response.status}).`);
  }

  const data = (await response.json()) as Array<RedisResult<T>>;
  const first = data[0];
  if (!first || first.error) throw new Error('Redis command failed.');
  return first.result as T;
}

const roomKey = (roomId: string) => `classroom:${roomId}:state`;
const eventsKey = (roomId: string) => `classroom:${roomId}:events`;
const sequenceKey = (roomId: string) => `classroom:${roomId}:sequence`;
const membersKey = (roomId: string) => `classroom:${roomId}:members`;
const lockKey = (roomId: string) => `classroom:${roomId}:lock`;
const ROOM_TTL_SECONDS = 60 * 60 * 6;

export async function getRoom(roomId: string): Promise<RoomSnapshot | null> {
  const value = await command<string | null>('GET', roomKey(roomId));
  if (!value) return null;
  return JSON.parse(value) as RoomSnapshot;
}

export async function saveRoom(room: RoomSnapshot): Promise<void> {
  await command('SET', roomKey(room.roomId), JSON.stringify(room), 'EX', ROOM_TTL_SECONDS);
}

export async function addRoomMember(roomId: string, participantId: string): Promise<void> {
  await command('SADD', membersKey(roomId), participantId);
  await command('EXPIRE', membersKey(roomId), ROOM_TTL_SECONDS);
}

export async function removeRoomMember(roomId: string, participantId: string): Promise<void> {
  await command('SREM', membersKey(roomId), participantId);
}

export async function clearRoomMembers(roomId: string): Promise<void> {
  await command('DEL', membersKey(roomId));
}

export async function isRoomMember(roomId: string, participantId: string): Promise<boolean> {
  return (await command<number>('SISMEMBER', membersKey(roomId), participantId)) === 1;
}

export async function deleteRoom(roomId: string): Promise<void> {
  await command(
    'DEL',
    roomKey(roomId),
    eventsKey(roomId),
    sequenceKey(roomId),
    membersKey(roomId),
  );
}

export interface StoredRoomEvent {
  cursor: number;
  targetId: string | null;
  excludedId: string | null;
  event: Record<string, unknown>;
}

export async function publishRoomEvent(
  roomId: string,
  event: Record<string, unknown>,
  targetId: string | null = null,
  excludedId: string | null = null,
): Promise<number> {
  const entry: Omit<StoredRoomEvent, 'cursor'> = { targetId, excludedId, event };
  return command<number>(
    'EVAL',
    "local cursor = redis.call('INCR', KEYS[1]); local entry = cjson.decode(ARGV[1]); entry.cursor = cursor; redis.call('ZADD', KEYS[2], cursor, cjson.encode(entry)); redis.call('ZREMRANGEBYRANK', KEYS[2], 0, -501); redis.call('EXPIRE', KEYS[1], ARGV[2]); redis.call('EXPIRE', KEYS[2], ARGV[2]); return cursor",
    2,
    sequenceKey(roomId),
    eventsKey(roomId),
    JSON.stringify(entry),
    ROOM_TTL_SECONDS,
  );
}

export async function readRoomEvents(
  roomId: string,
  after: number,
): Promise<StoredRoomEvent[]> {
  const rows = await command<string[]>(
    'ZRANGEBYSCORE',
    eventsKey(roomId),
    `(${Math.max(0, after)}`,
    '+inf',
  );
  return rows.map((row) => JSON.parse(row) as StoredRoomEvent);
}

export async function getRoomCursor(roomId: string): Promise<number> {
  const value = await command<string | null>('GET', sequenceKey(roomId));
  return Number(value) || 0;
}

export async function withRoomLock<T>(roomId: string, operation: () => Promise<T>): Promise<T> {
  const key = lockKey(roomId);
  const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  let acquired = false;

  for (let attempt = 0; attempt < 30; attempt += 1) {
    const result = await command<string | null>('SET', key, token, 'NX', 'PX', 10_000);
    if (result === 'OK') {
      acquired = true;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 40 + attempt * 10));
  }

  if (!acquired) {
    throw new Error('اتاق شلوغ است؛ لطفاً دوباره تلاش کنید.');
  }

  try {
    return await operation();
  } finally {
    await command(
      'EVAL',
      "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end",
      1,
      key,
      token,
    );
  }
}
