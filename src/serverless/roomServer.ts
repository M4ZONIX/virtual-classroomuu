import {
  addOrUpdateParticipant,
  addWhiteboardStroke,
  appendChatMessage,
  canParticipantToggleMic,
  createInitialRoom,
  removeParticipantById,
  sanitizeRoomCode,
  toggleQuestionUpvote,
  voteInPoll,
} from '../shared/roomLogic.ts';
import type {
  ClassroomPoll,
  ParticipantRole,
  QuestionItem,
  RoomSettings,
  RoomSnapshot,
  WhiteboardStroke,
} from '../shared/types.ts';
import {
  addRoomMember,
  clearRoomMembers,
  getRoom,
  getRoomCursor,
  isRoomMember,
  publishRoomEvent,
  readRoomEvents,
  removeRoomMember,
  saveRoom,
  withRoomLock,
} from './redis.ts';

type Message = Record<string, unknown>;

const text = (value: unknown) => (typeof value === 'string' ? value : '');

async function emit(
  roomId: string,
  event: Record<string, unknown>,
  targetId: string | null = null,
  excludedId: string | null = null,
) {
  await publishRoomEvent(roomId, event, targetId, excludedId);
}

async function fail(roomId: string, participantId: string, message: string) {
  await emit(roomId, { type: 'error', message }, participantId);
}

async function removeParticipant(
  room: RoomSnapshot,
  participantId: string,
  reason: 'left' | 'removed',
  excludedId: string | null = null,
) {
  if (!removeParticipantById(room, participantId)) return;
  await saveRoom(room);
  await removeRoomMember(room.roomId, participantId);
  await emit(room.roomId, { type: 'participant:left', participantId, reason }, null, excludedId);
}

export async function processRoomMessage(
  inputRoomId: string,
  participantId: string,
  msg: Message,
): Promise<void> {
  const type = text(msg.type);
  const roomId = sanitizeRoomCode(inputRoomId || text(msg.roomId));
  if (!roomId) return;

  await withRoomLock(roomId, async () => {
    if (type === 'room:join') {
      const cleanParticipantId = text(msg.participantId || participantId).trim().slice(0, 64);
      const name = text(msg.name).trim();
      const role: ParticipantRole = msg.role === 'host' ? 'host' : 'student';
      if (!cleanParticipantId || !name) {
        await fail(roomId, cleanParticipantId, 'کد کلاس و نام شرکت‌کننده الزامی است.');
        return;
      }

      const room =
        (await getRoom(roomId)) ??
        createInitialRoom(roomId, text(msg.title).trim().slice(0, 64) || 'کلاس مجازی');
      const result = addOrUpdateParticipant(room, {
        id: cleanParticipantId,
        name,
        role,
        micOn: Boolean(msg.micOn),
        camOn: Boolean(msg.camOn),
      });
      if (!result.ok) {
        await fail(roomId, cleanParticipantId, result.reason);
        return;
      }
      await saveRoom(room);
      await addRoomMember(roomId, cleanParticipantId);
      await emit(roomId, { type: 'room:state', room }, cleanParticipantId);
      await emit(
        roomId,
        {
          type: result.created ? 'participant:joined' : 'participant:updated',
          participant: result.participant,
        },
      );
      return;
    }

    const room = await getRoom(roomId);
    if (!room) {
      await fail(roomId, participantId, 'این کلاس دیگر در دسترس نیست.');
      return;
    }
    if (type === 'room:leave') {
      await removeParticipant(room, participantId, 'left');
      return;
    }

    const actor = room.participants.find((participant) => participant.id === participantId);
    if (!actor) return;

    const broadcast = (
      event: Record<string, unknown>,
      targetId: string | null = null,
      excludedId: string | null = null,
    ) => emit(roomId, event, targetId, excludedId);

    if (type === 'participant:update') {
      if (typeof msg.micOn === 'boolean') {
        if (msg.micOn && !canParticipantToggleMic(room, actor)) {
          actor.micOn = false;
          await fail(roomId, actor.id, 'ابتدا دست خود را بلند کنید تا استاد اجازه صحبت بدهد.');
        } else {
          actor.micOn = msg.micOn;
        }
      }
      if (typeof msg.camOn === 'boolean') actor.camOn = msg.camOn;
      if (typeof msg.handRaised === 'boolean') {
        actor.handRaised = msg.handRaised;
        actor.handRaisedAt = msg.handRaised ? Date.now() : null;
      }
      if (typeof msg.isPresenting === 'boolean') {
        if (msg.isPresenting && !room.settings.allowScreenShare && actor.role !== 'host') {
          await fail(roomId, actor.id, 'اشتراک صفحه نمایش توسط میزبان محدود شده است.');
        } else {
          actor.isPresenting = msg.isPresenting;
        }
      }
      if (typeof msg.isSpeaking === 'boolean') actor.isSpeaking = msg.isSpeaking;
      await saveRoom(room);
      await broadcast({ type: 'participant:updated', participant: actor });
      return;
    }

    if (type === 'chat:send') {
      const result = appendChatMessage(room, {
        id: text(msg.id) || `${actor.id}-${Date.now()}`,
        senderId: actor.id,
        senderName: actor.name,
        senderRole: actor.role,
        text: text(msg.text),
        timestamp: Date.now(),
      });
      if (!result.ok) {
        await fail(roomId, actor.id, result.reason);
        return;
      }
      await saveRoom(room);
      await broadcast({ type: 'chat:message', message: result.message });
      return;
    }

    if (type === 'chat:pin') {
      if (actor.role !== 'host') return;
      const messageId = typeof msg.messageId === 'string' ? msg.messageId : null;
      for (const message of room.chatMessages) {
        message.pinned = messageId !== null && message.id === messageId ? !message.pinned : false;
      }
      const pinnedMessage = room.chatMessages.find((message) => message.pinned);
      await saveRoom(room);
      await broadcast({ type: 'chat:pinned', messageId: pinnedMessage?.id ?? null });
      return;
    }

    if (type === 'reaction:send') {
      const emoji = text(msg.emoji).slice(0, 8);
      if (!emoji) return;
      await broadcast({
        type: 'reaction:received',
        id: text(msg.id) || `${actor.id}-${Date.now()}`,
        senderId: actor.id,
        senderName: actor.name,
        emoji,
        timestamp: Date.now(),
      });
      return;
    }

    if (type === 'poll:create') {
      if (actor.role !== 'host') return;
      const question = text(msg.question).trim().slice(0, 200);
      const options = (Array.isArray(msg.options) ? msg.options : [])
        .map((option, index) => ({
          id: `opt-${index}-${Date.now()}`,
          text: text(option).trim().slice(0, 120),
          voterIds: [],
        }))
        .filter((option) => option.text.length > 0);
      if (!question || options.length < 2) return;
      const poll: ClassroomPoll = {
        id: text(msg.id) || `poll-${Date.now()}`,
        question,
        options,
        createdBy: actor.name,
        createdAt: Date.now(),
        isOpen: true,
      };
      room.polls.unshift(poll);
      await saveRoom(room);
      await broadcast({ type: 'poll:updated', poll });
      return;
    }

    if (type === 'poll:vote') {
      const poll = room.polls.find((item) => item.id === text(msg.pollId));
      if (!poll) return;
      const updated = voteInPoll(poll, text(msg.optionId), actor.id);
      if (!updated) return;
      await saveRoom(room);
      await broadcast({ type: 'poll:updated', poll: updated });
      return;
    }

    if (type === 'poll:close') {
      if (actor.role !== 'host') return;
      const poll = room.polls.find((item) => item.id === text(msg.pollId));
      if (!poll) return;
      poll.isOpen = false;
      await saveRoom(room);
      await broadcast({ type: 'poll:updated', poll });
      return;
    }

    if (type === 'qa:ask') {
      const questionText = text(msg.text).trim().slice(0, 300);
      if (!questionText) return;
      const id = text(msg.id) || `qa-${Date.now()}`;
      if (room.questions.some((question) => question.id === id)) return;
      const question: QuestionItem = {
        id,
        authorId: actor.id,
        authorName: actor.name,
        text: questionText,
        upvoterIds: [actor.id],
        answered: false,
        createdAt: Date.now(),
      };
      room.questions.unshift(question);
      await saveRoom(room);
      await broadcast({ type: 'qa:updated', question });
      return;
    }

    if (type === 'qa:upvote') {
      const question = room.questions.find((item) => item.id === text(msg.questionId));
      if (!question) return;
      toggleQuestionUpvote(question, actor.id);
      await saveRoom(room);
      await broadcast({ type: 'qa:updated', question });
      return;
    }

    if (type === 'qa:toggle-answered') {
      if (actor.role !== 'host') return;
      const question = room.questions.find((item) => item.id === text(msg.questionId));
      if (!question) return;
      question.answered = !question.answered;
      await saveRoom(room);
      await broadcast({ type: 'qa:updated', question });
      return;
    }

    if (type === 'whiteboard:toggle') {
      if (actor.role !== 'host') {
        await fail(roomId, actor.id, 'تخته سفید فقط توسط استاد کلاس قابل کنترل است.');
        return;
      }
      room.whiteboardActive = Boolean(msg.active);
      await saveRoom(room);
      await broadcast({
        type: 'whiteboard:toggled',
        active: room.whiteboardActive,
        byName: actor.name,
      });
      return;
    }

    if (type === 'whiteboard:stroke') {
      const canDraw = actor.role === 'host' || Boolean(room.whiteboardAllowStudents);
      if (!canDraw) return;
      const stroke = msg.stroke as WhiteboardStroke | undefined;
      if (!stroke?.id || !Array.isArray(stroke.points)) return;
      const cleanStroke: WhiteboardStroke = {
        ...stroke,
        authorId: actor.id,
        pageIndex:
          typeof stroke.pageIndex === 'number' && stroke.pageIndex >= 0
            ? Math.floor(stroke.pageIndex)
            : room.whiteboardPage ?? 0,
      };
      if (!addWhiteboardStroke(room, cleanStroke)) return;
      await saveRoom(room);
      await broadcast({ type: 'whiteboard:stroke-added', stroke: cleanStroke }, null, actor.id);
      return;
    }

    if (type === 'whiteboard:stroke-remove') {
      const strokeId = text(msg.strokeId);
      const idx = room.whiteboardStrokes.findIndex((s) => s.id === strokeId);
      if (idx === -1) return;
      const target = room.whiteboardStrokes[idx];
      if (actor.role !== 'host' && (!room.whiteboardAllowStudents || target.authorId !== actor.id)) {
        return;
      }
      room.whiteboardStrokes.splice(idx, 1);
      await saveRoom(room);
      await broadcast({ type: 'whiteboard:stroke-removed', strokeId });
      return;
    }

    if (type === 'whiteboard:clear') {
      if (actor.role !== 'host') return;
      if (typeof msg.pageIndex === 'number') {
        const pageIdx = Math.floor(msg.pageIndex);
        room.whiteboardStrokes = room.whiteboardStrokes.filter(
          (s) => (s.pageIndex ?? 0) !== pageIdx,
        );
        await saveRoom(room);
        await broadcast({ type: 'whiteboard:cleared', pageIndex: pageIdx });
      } else {
        room.whiteboardStrokes = [];
        await saveRoom(room);
        await broadcast({ type: 'whiteboard:cleared' });
      }
      return;
    }

    if (type === 'whiteboard:page') {
      if (actor.role !== 'host') return;
      const action = text(msg.action) || 'set';
      let pageCount = Math.max(1, room.whiteboardPageCount ?? 1);
      let page = Math.max(0, Math.min(pageCount - 1, room.whiteboardPage ?? 0));
      if (action === 'add' && pageCount < 20) {
        pageCount += 1;
        page = pageCount - 1;
      } else if (action === 'delete' && pageCount > 1) {
        const removeIdx = page;
        room.whiteboardStrokes = room.whiteboardStrokes
          .filter((s) => (s.pageIndex ?? 0) !== removeIdx)
          .map((s) => {
            const pIdx = s.pageIndex ?? 0;
            return pIdx > removeIdx ? { ...s, pageIndex: pIdx - 1 } : s;
          });
        pageCount -= 1;
        page = Math.min(page, pageCount - 1);
        room.whiteboardPageCount = pageCount;
        room.whiteboardPage = page;
        await saveRoom(room);
        await broadcast({
          type: 'whiteboard:state',
          page,
          pageCount,
          strokes: room.whiteboardStrokes,
        });
        return;
      } else if (typeof msg.page === 'number') {
        page = Math.max(0, Math.min(pageCount - 1, Math.floor(msg.page)));
      }
      room.whiteboardPageCount = pageCount;
      room.whiteboardPage = page;
      await saveRoom(room);
      await broadcast({ type: 'whiteboard:page-updated', page, pageCount });
      return;
    }

    if (type === 'whiteboard:template') {
      if (actor.role !== 'host') return;
      const allowed = ['blank', 'dots', 'grid', 'lined', 'coordinate', 'dark'];
      const nextTemplate = text(msg.template) || 'dots';
      if (!allowed.includes(nextTemplate)) return;
      room.whiteboardTemplate = nextTemplate as typeof room.whiteboardTemplate;
      await saveRoom(room);
      await broadcast({ type: 'whiteboard:template-updated', template: nextTemplate });
      return;
    }

    if (type === 'whiteboard:permission') {
      if (actor.role !== 'host') return;
      room.whiteboardAllowStudents = Boolean(msg.allowStudents);
      await saveRoom(room);
      await broadcast({
        type: 'whiteboard:permission-updated',
        allowStudents: room.whiteboardAllowStudents,
      });
      return;
    }

    if (type === 'whiteboard:laser') {
      const canLaser = actor.role === 'host' || Boolean(room.whiteboardAllowStudents);
      if (!canLaser) return;
      await broadcast(
        {
          type: 'whiteboard:laser-moved',
          participantId: actor.id,
          name: actor.name,
          x: Math.max(0, Math.min(1, Number(msg.x) || 0)),
          y: Math.max(0, Math.min(1, Number(msg.y) || 0)),
          active: Boolean(msg.active),
          updatedAt: Date.now(),
        },
        null,
        actor.id,
      );
      return;
    }

    if (type === 'host:grant-mic') {
      if (actor.role !== 'host') return;
      const target = room.participants.find((participant) => participant.id === text(msg.targetId));
      if (!target) return;
      target.canSpeak = true;
      target.handRaised = false;
      target.handRaisedAt = null;
      await saveRoom(room);
      await broadcast({ type: 'participant:updated', participant: target });
      await broadcast({ type: 'host:mic-granted', byHostName: actor.name }, target.id);
      return;
    }

    if (type === 'host:revoke-mic' || type === 'host:mute-participant') {
      if (actor.role !== 'host') return;
      const target = room.participants.find((participant) => participant.id === text(msg.targetId));
      if (!target || (type === 'host:revoke-mic' && target.role === 'host')) return;
      target.micOn = false;
      if (target.role !== 'host') target.canSpeak = false;
      target.isSpeaking = false;
      await saveRoom(room);
      await broadcast({ type: 'participant:updated', participant: target });
      await broadcast({ type: 'host:force-mute', byHostName: actor.name }, target.id);
      return;
    }

    if (type === 'host:mute-all') {
      if (actor.role !== 'host') return;
      for (const participant of room.participants) {
        if (participant.id !== actor.id && (participant.micOn || participant.canSpeak)) {
          participant.micOn = false;
          participant.canSpeak = false;
          participant.isSpeaking = false;
          await broadcast({ type: 'participant:updated', participant });
        }
      }
      await saveRoom(room);
      await broadcast({ type: 'host:force-mute', byHostName: actor.name }, null, actor.id);
      return;
    }

    if (type === 'host:lower-hand' || type === 'host:remove-participant') {
      if (actor.role !== 'host') return;
      const targetId = text(msg.targetId);
      if (!targetId || targetId === actor.id) return;
      if (type === 'host:lower-hand') {
        const target = room.participants.find((participant) => participant.id === targetId);
        if (!target) return;
        target.handRaised = false;
        target.handRaisedAt = null;
        await saveRoom(room);
        await broadcast({ type: 'participant:updated', participant: target });
      } else {
        await emit(roomId, { type: 'participant:left', participantId: targetId, reason: 'removed' }, targetId);
        await removeParticipant(room, targetId, 'removed', targetId);
      }
      return;
    }

    if (type === 'host:lower-all-hands') {
      if (actor.role !== 'host') return;
      for (const participant of room.participants) {
        if (participant.handRaised) {
          participant.handRaised = false;
          participant.handRaisedAt = null;
          await broadcast({ type: 'participant:updated', participant });
        }
      }
      await saveRoom(room);
      return;
    }

    if (type === 'host:update-settings') {
      if (actor.role !== 'host') return;
      const next = (msg.settings as Partial<RoomSettings>) || {};
      if (typeof next.allowChat === 'boolean') room.settings.allowChat = next.allowChat;
      if (typeof next.allowScreenShare === 'boolean') room.settings.allowScreenShare = next.allowScreenShare;
      if (typeof next.allowMicToggle === 'boolean') room.settings.allowMicToggle = next.allowMicToggle;
      if (typeof next.isLocked === 'boolean') room.settings.isLocked = next.isLocked;
      await saveRoom(room);
      await broadcast({ type: 'settings:updated', settings: room.settings });
      return;
    }

    if (type === 'host:end-meeting') {
      if (actor.role !== 'host') return;
      for (const participant of room.participants) {
        await broadcast({ type: 'meeting:ended', byHostName: actor.name }, participant.id);
      }
      const endedRoom = createInitialRoom(roomId, room.title);
      await saveRoom(endedRoom);
      await clearRoomMembers(roomId);
      return;
    }

    if (type === 'webrtc:signal') {
      const targetId = text(msg.targetId);
      const signalType = msg.signalType;
      if (!targetId || !['offer', 'answer', 'ice'].includes(String(signalType))) return;
      await broadcast(
        {
          type: 'webrtc:signal',
          fromId: actor.id,
          signalType,
          payload: msg.payload,
        },
        targetId,
      );
    }
  });
}

export async function pollRoomEvents(roomId: string, participantId: string, cursor: number) {
  const [participantIsPresent, events] = await Promise.all([
    isRoomMember(roomId, participantId),
    readRoomEvents(roomId, cursor),
  ]);
  if (participantIsPresent && events.length && (events[0]?.cursor ?? cursor) > cursor + 1) {
    return withRoomLock(roomId, async () => {
      const currentRoom = await getRoom(roomId);
      if (!currentRoom || !(await isRoomMember(roomId, participantId))) {
        return { events: [], cursor };
      }
      const latestCursor = await getRoomCursor(roomId);
      return {
        events: [{ type: 'room:state', room: currentRoom }],
        cursor: latestCursor,
      };
    });
  }
  const visible = events.filter(
    (entry) =>
      (entry.targetId
        ? entry.targetId === participantId
        : participantIsPresent) &&
      entry.excludedId !== participantId,
  );
  const nextCursor = events.length ? Math.max(cursor, events[events.length - 1]?.cursor ?? cursor) : cursor;
  return {
    events: visible.map((entry) => entry.event),
    cursor: nextCursor,
  };
}
