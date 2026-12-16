import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { getRedisConfig, getRoom, getRoomCursor } from './redis.ts';
import { pollRoomEvents, processRoomMessage } from './roomServer.ts';

const originalFetch = globalThis.fetch;
const originalUrl = process.env.UPSTASH_REDIS_REST_URL;
const originalToken = process.env.UPSTASH_REDIS_REST_TOKEN;
const originalKvUrl = process.env.KV_REST_API_URL;
const originalKvToken = process.env.KV_REST_API_TOKEN;
const values = new Map<string, string>();
const sortedSets = new Map<string, Map<string, number>>();
const sets = new Map<string, Set<string>>();

function installRedisMock() {
  values.clear();
  sortedSets.clear();
  sets.clear();
  process.env.UPSTASH_REDIS_REST_URL = 'https://redis.test';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
  globalThis.fetch = (async (_input, init) => {
    const [args] = JSON.parse(String(init?.body)) as Array<Array<string | number>>;
    const [rawCommand, ...parts] = args;
    const operation = String(rawCommand).toUpperCase();
    const key = String(parts[0] ?? '');
    let result: unknown = 'OK';

    if (operation === 'GET') {
      result = values.get(key) ?? null;
    } else if (operation === 'SET') {
      if (parts.includes('NX') && values.has(key)) {
        result = null;
      } else {
        values.set(key, String(parts[1]));
      }
    } else if (operation === 'INCR') {
      const next = Number(values.get(key) ?? 0) + 1;
      values.set(key, String(next));
      result = next;
    } else if (operation === 'SADD') {
      const members = sets.get(key) ?? new Set<string>();
      const size = members.size;
      members.add(String(parts[1]));
      sets.set(key, members);
      result = members.size === size ? 0 : 1;
    } else if (operation === 'SREM') {
      result = sets.get(key)?.delete(String(parts[1])) ? 1 : 0;
    } else if (operation === 'SISMEMBER') {
      result = sets.get(key)?.has(String(parts[1])) ? 1 : 0;
    } else if (operation === 'ZADD') {
      const entries = sortedSets.get(key) ?? new Map<string, number>();
      entries.set(String(parts[2]), Number(parts[1]));
      sortedSets.set(key, entries);
      result = 1;
    } else if (operation === 'ZRANGEBYSCORE') {
      const minimum = String(parts[1] ?? '0');
      const lower = Number(minimum.replace('(', ''));
      result = [...(sortedSets.get(key) ?? new Map()).entries()]
        .filter(([_, score]) => (minimum.startsWith('(') ? score > lower : score >= lower))
        .sort((a, b) => a[1] - b[1])
        .map(([member]) => member);
    } else if (operation === 'ZREMRANGEBYRANK') {
      const entries = [...(sortedSets.get(key) ?? new Map()).entries()].sort((a, b) => a[1] - b[1]);
      const end = Number(parts[2]);
      const lastIndex = end < 0 ? entries.length + end : end;
      if (lastIndex >= 0) entries.splice(0, lastIndex + 1);
      sortedSets.set(key, new Map(entries));
      result = 0;
    } else if (operation === 'EXPIRE') {
      result = 1;
    } else if (operation === 'EVAL') {
      if (Number(parts[1]) === 2) {
        const sequenceKey = String(parts[2]);
        const eventsKey = String(parts[3]);
        const cursor = Number(values.get(sequenceKey) ?? 0) + 1;
        values.set(sequenceKey, String(cursor));
        const entry = JSON.parse(String(parts[4])) as Record<string, unknown>;
        entry.cursor = cursor;
        const events = sortedSets.get(eventsKey) ?? new Map<string, number>();
        events.set(JSON.stringify(entry), cursor);
        sortedSets.set(eventsKey, events);
        result = cursor;
      } else {
        const lockKey = String(parts[2]);
        const token = String(parts[3]);
        if (values.get(lockKey) === token) values.delete(lockKey);
        result = 1;
      }
    } else if (operation === 'DEL') {
      for (const item of parts) {
        values.delete(String(item));
        sortedSets.delete(String(item));
        sets.delete(String(item));
      }
      result = 1;
    } else {
      throw new Error(`Unsupported mocked Redis command: ${operation}`);
    }

    return new Response(JSON.stringify([{ result }]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
  else process.env.UPSTASH_REDIS_REST_URL = originalUrl;
  if (originalToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
  else process.env.UPSTASH_REDIS_REST_TOKEN = originalToken;
  if (originalKvUrl === undefined) delete process.env.KV_REST_API_URL;
  else process.env.KV_REST_API_URL = originalKvUrl;
  if (originalKvToken === undefined) delete process.env.KV_REST_API_TOKEN;
  else process.env.KV_REST_API_TOKEN = originalKvToken;
});

test('Redis client accepts the KV REST variables created by the Vercel integration', async () => {
  installRedisMock();
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  process.env.KV_REST_API_URL = 'https://redis.test';
  process.env.KV_REST_API_TOKEN = 'test-token';

  assert.deepEqual(getRedisConfig(), {
    url: 'https://redis.test',
    token: 'test-token',
  });
  assert.equal(await getRoomCursor('kv-alias-room'), 0);
});

test('serverless room events synchronize participants and enforce microphone grants', async () => {
  installRedisMock();
  const roomId = 'bio-101';
  await processRoomMessage(roomId, 'teacher-1', {
    type: 'room:join',
    participantId: 'teacher-1',
    name: 'استاد',
    role: 'host',
  });
  const hostCursor = await getRoomCursor(roomId);

  await processRoomMessage(roomId, 'student-1', {
    type: 'room:join',
    participantId: 'student-1',
    name: 'دانشجو',
    role: 'student',
  });
  const studentEvents = await pollRoomEvents(roomId, 'student-1', hostCursor);
  assert.ok(studentEvents.events.some((event) => event.type === 'room:state'));
  assert.ok(studentEvents.events.some((event) => event.type === 'participant:joined'));

  await processRoomMessage(roomId, 'student-1', {
    type: 'participant:update',
    micOn: true,
  });
  let room = await getRoom(roomId);
  assert.equal(room?.participants.find((participant) => participant.id === 'student-1')?.micOn, false);

  await processRoomMessage(roomId, 'teacher-1', {
    type: 'host:grant-mic',
    targetId: 'student-1',
  });
  await processRoomMessage(roomId, 'student-1', {
    type: 'participant:update',
    micOn: true,
  });
  room = await getRoom(roomId);
  assert.equal(room?.participants.find((participant) => participant.id === 'student-1')?.micOn, true);
});

test('serverless polling delivers private moderation and targeted WebRTC signals only to recipients', async () => {
  installRedisMock();
  const roomId = 'chem-102';
  for (const [id, role] of [['teacher-2', 'host'], ['student-2', 'student']] as const) {
    await processRoomMessage(roomId, id, {
      type: 'room:join',
      participantId: id,
      name: id,
      role,
    });
  }
  const cursor = await getRoomCursor(roomId);
  await processRoomMessage(roomId, 'teacher-2', {
    type: 'webrtc:signal',
    targetId: 'student-2',
    signalType: 'offer',
    payload: { sdp: 'offer' },
  });

  const forStudent = await pollRoomEvents(roomId, 'student-2', cursor);
  const forTeacher = await pollRoomEvents(roomId, 'teacher-2', cursor);
  const forStranger = await pollRoomEvents(roomId, 'not-in-room', 0);
  assert.equal(forStudent.events.some((event) => event.type === 'webrtc:signal'), true);
  assert.equal(forTeacher.events.some((event) => event.type === 'webrtc:signal'), false);
  assert.equal(forStranger.events.length, 0);

  const endCursor = await getRoomCursor(roomId);
  await processRoomMessage(roomId, 'teacher-2', { type: 'host:end-meeting' });
  const endedEvents = await pollRoomEvents(roomId, 'student-2', endCursor);
  assert.equal(endedEvents.events.some((event) => event.type === 'meeting:ended'), true);
});
