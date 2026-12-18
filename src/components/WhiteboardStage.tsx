import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Circle,
  Download,
  Eraser,
  Eye,
  Grid3X3,
  Highlighter,
  Minus,
  PenTool,
  Plus,
  Redo2,
  Sparkles,
  Square,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import type {
  WhiteboardLaserCursor,
  WhiteboardPoint,
  WhiteboardStroke,
  WhiteboardTemplate,
  WhiteboardTool,
} from '../shared/types.ts';
import { toPersianDigits } from '../utils/persianTime.ts';

type ActiveBoardTool = WhiteboardTool | 'laser';

interface WhiteboardStageProps {
  strokes: WhiteboardStroke[];
  localId: string;
  isHost: boolean;
  allowStudents: boolean;
  page: number;
  pageCount: number;
  template: WhiteboardTemplate;
  laserCursors: Record<string, WhiteboardLaserCursor>;
  onAddStroke: (stroke: WhiteboardStroke) => void;
  onRemoveStroke: (strokeId: string) => void;
  onClearBoard: (pageIndex?: number) => void;
  onChangePage: (action: 'add' | 'delete' | 'set', page?: number) => void;
  onChangeTemplate: (template: WhiteboardTemplate) => void;
  onToggleAllowStudents: (allow: boolean) => void;
  onSendLaser: (x: number, y: number, active: boolean) => void;
  onCloseBoard: () => void;
}

const PEN_COLORS_LIGHT = [
  '#1f1f1f',
  '#1a73e8',
  '#d93025',
  '#188038',
  '#e37400',
  '#9334e6',
  '#00897b',
];

const PEN_COLORS_DARK = [
  '#f8fafc',
  '#8ab4f8',
  '#f28b82',
  '#81c995',
  '#fdd663',
  '#c58af9',
  '#78d9ec',
];

const STICKY_COLORS = ['#fef08a', '#bae6fd', '#bbf7d0', '#fbcfe8', '#fed7aa'];

const TEMPLATES: Array<{ id: WhiteboardTemplate; label: string }> = [
  { id: 'dots', label: 'نقطه‌ای' },
  { id: 'grid', label: 'شطرنجی' },
  { id: 'lined', label: 'خط‌دار' },
  { id: 'coordinate', label: 'مختصات' },
  { id: 'blank', label: 'سفید' },
  { id: 'dark', label: 'تخته تیره' },
];

const CANVAS_W = 1600;
const CANVAS_H = 900;

function drawTemplate(
  ctx: CanvasRenderingContext2D,
  template: WhiteboardTemplate,
  w: number,
  h: number,
) {
  if (template === 'dark') {
    ctx.fillStyle = '#18332a';
    ctx.fillRect(0, 0, w, h);
    // subtle chalkboard grain line grid
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let x = 40; x < w; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 40; y < h; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    return;
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  if (template === 'blank') return;

  if (template === 'dots') {
    ctx.fillStyle = '#dadce0';
    for (let x = 28; x < w; x += 32) {
      for (let y = 28; y < h; y += 32) {
        ctx.beginPath();
        ctx.arc(x, y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }

  if (template === 'grid') {
    ctx.strokeStyle = '#e8eaed';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#d2d6dc';
    ctx.lineWidth = 1.2;
    for (let x = 0; x <= w; x += 160) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 160) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    return;
  }

  if (template === 'lined') {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.2;
    for (let y = 64; y < h; y += 44) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w - 110, 0);
    ctx.lineTo(w - 110, h);
    ctx.stroke();
    return;
  }

  if (template === 'coordinate') {
    const cx = w / 2;
    const cy = h / 2;
    ctx.strokeStyle = '#edf2f7';
    ctx.lineWidth = 1;
    for (let x = cx % 40; x < w; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = cy % 40; y < h; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    // X axis
    ctx.beginPath();
    ctx.moveTo(32, cy);
    ctx.lineTo(w - 32, cy);
    ctx.stroke();
    // Y axis
    ctx.beginPath();
    ctx.moveTo(cx, h - 32);
    ctx.lineTo(cx, 32);
    ctx.stroke();
    // Arrows
    ctx.beginPath();
    ctx.moveTo(w - 44, cy - 8);
    ctx.lineTo(w - 30, cy);
    ctx.lineTo(w - 44, cy + 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 8, 44);
    ctx.lineTo(cx, 30);
    ctx.lineTo(cx + 8, 44);
    ctx.stroke();
    // Labels
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.fillText('x', w - 42, cy - 16);
    ctx.fillText('y', cx + 14, 46);
    ctx.font = '14px "JetBrains Mono", monospace';
    ctx.fillStyle = '#64748b';
    ctx.fillText('0', cx + 8, cy + 20);
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStrokeObject(
  ctx: CanvasRenderingContext2D,
  s: WhiteboardStroke,
  w: number,
  h: number,
  template: WhiteboardTemplate,
) {
  if (!s.points.length) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (s.tool === 'eraser') {
    ctx.strokeStyle = template === 'dark' ? '#18332a' : '#ffffff';
    ctx.lineWidth = s.width * 5;
    ctx.globalAlpha = 1;
    ctx.beginPath();
    const first = s.points[0];
    ctx.moveTo(first.x * w, first.y * h);
    for (let i = 1; i < s.points.length; i += 1) {
      ctx.lineTo(s.points[i].x * w, s.points[i].y * h);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (s.tool === 'pen' || s.tool === 'highlighter') {
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.tool === 'highlighter' ? s.width * 4 : s.width;
    ctx.globalAlpha = s.tool === 'highlighter' ? 0.3 : 1;
    ctx.beginPath();
    const first = s.points[0];
    ctx.moveTo(first.x * w, first.y * h);
    if (s.points.length === 1) {
      ctx.lineTo(first.x * w + 0.2, first.y * h + 0.2);
    } else if (s.points.length === 2) {
      ctx.lineTo(s.points[1].x * w, s.points[1].y * h);
    } else {
      for (let i = 1; i < s.points.length - 1; i += 1) {
        const curr = s.points[i];
        const next = s.points[i + 1];
        const mx = ((curr.x + next.x) / 2) * w;
        const my = ((curr.y + next.y) / 2) * h;
        ctx.quadraticCurveTo(curr.x * w, curr.y * h, mx, my);
      }
      const last = s.points[s.points.length - 1];
      ctx.lineTo(last.x * w, last.y * h);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (s.tool === 'line' && s.points.length >= 2) {
    const a = s.points[0];
    const b = s.points[s.points.length - 1];
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.beginPath();
    ctx.moveTo(a.x * w, a.y * h);
    ctx.lineTo(b.x * w, b.y * h);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (s.tool === 'arrow' && s.points.length >= 2) {
    const a = s.points[0];
    const b = s.points[s.points.length - 1];
    const x1 = a.x * w;
    const y1 = a.y * h;
    const x2 = b.x * w;
    const y2 = b.y * h;
    const headLen = Math.max(16, s.width * 4.2);
    const angle = Math.atan2(y2 - y1, x2 - x1);
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  if (s.tool === 'rect' && s.points.length >= 2) {
    const a = s.points[0];
    const b = s.points[s.points.length - 1];
    const x = Math.min(a.x, b.x) * w;
    const y = Math.min(a.y, b.y) * h;
    const rw = Math.abs(b.x - a.x) * w;
    const rh = Math.abs(b.y - a.y) * h;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width;
    drawRoundedRect(ctx, x, y, rw, rh, 10);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (s.tool === 'ellipse' && s.points.length >= 2) {
    const a = s.points[0];
    const b = s.points[s.points.length - 1];
    const cx = ((a.x + b.x) / 2) * w;
    const cy = ((a.y + b.y) / 2) * h;
    const rx = Math.max(1, (Math.abs(b.x - a.x) * w) / 2);
    const ry = Math.max(1, (Math.abs(b.y - a.y) * h) / 2);
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (s.tool === 'text' && s.text) {
    const p = s.points[0];
    const size = s.fontSize ?? Math.max(24, s.width * 7);
    ctx.fillStyle = s.color;
    ctx.font = `600 ${size}px "Vazirmatn", "Plus Jakarta Sans", sans-serif`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'right';
    ctx.direction = 'rtl';
    const lines = s.text.split('\n');
    lines.forEach((line, idx) => {
      ctx.fillText(line, p.x * w, p.y * h + idx * size * 1.38);
    });
    ctx.restore();
    return;
  }

  if (s.tool === 'sticky' && s.text) {
    const p = s.points[0];
    const noteW = 240;
    const noteH = 148;
    const nx = Math.max(16, Math.min(w - noteW - 16, p.x * w - noteW / 2));
    const ny = Math.max(16, Math.min(h - noteH - 16, p.y * h - 24));
    ctx.shadowColor = 'rgba(0,0,0,0.18)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = s.fillColor || '#fef08a';
    drawRoundedRect(ctx, nx, ny, noteW, noteH, 14);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#1f2937';
    ctx.font = '600 20px "Vazirmatn", sans-serif';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'right';
    ctx.direction = 'rtl';

    // simple word-wrap
    const words = s.text.split(/\s+/);
    let line = '';
    let ly = ny + 20;
    const maxW = noteW - 32;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, nx + noteW - 16, ly);
        line = word;
        ly += 28;
        if (ly > ny + noteH - 28) break;
      } else {
        line = test;
      }
    }
    if (line && ly <= ny + noteH - 24) {
      ctx.fillText(line, nx + noteW - 16, ly);
    }
  }

  ctx.restore();
}

export const WhiteboardStage: React.FC<WhiteboardStageProps> = ({
  strokes,
  localId,
  isHost,
  allowStudents,
  page,
  pageCount,
  template,
  laserCursors,
  onAddStroke,
  onRemoveStroke,
  onClearBoard,
  onChangePage,
  onChangeTemplate,
  onToggleAllowStudents,
  onSendLaser,
  onCloseBoard,
}) => {
  const canDraw = isHost || allowStudents;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<ActiveBoardTool>('pen');
  const [color, setColor] = useState<string>(template === 'dark' ? '#f8fafc' : '#1a73e8');
  const [stickyColor, setStickyColor] = useState<string>(STICKY_COLORS[0]);
  const [width, setWidth] = useState(4);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [redoStack, setRedoStack] = useState<WhiteboardStroke[]>([]);
  const [localLaser, setLocalLaser] = useState<WhiteboardPoint | null>(null);

  const [textDraft, setTextDraft] = useState<{
    x: number;
    y: number;
    kind: 'text' | 'sticky';
    value: string;
  } | null>(null);

  const drawingRef = useRef(false);
  const activePointsRef = useRef<WhiteboardPoint[]>([]);
  const lastLaserSentRef = useRef(0);

  const palette = template === 'dark' ? PEN_COLORS_DARK : PEN_COLORS_LIGHT;

  useEffect(() => {
    if (template === 'dark' && color === '#1f1f1f') setColor('#f8fafc');
    if (template !== 'dark' && color === '#f8fafc') setColor('#1f1f1f');
  }, [template, color]);

  const pageStrokes = useMemo(
    () => strokes.filter((s) => (s.pageIndex ?? 0) === page),
    [strokes, page],
  );

  const renderCanvas = useCallback(
    (previewStroke?: WhiteboardStroke | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      drawTemplate(ctx, template, canvas.width, canvas.height);
      for (const stroke of pageStrokes) {
        drawStrokeObject(ctx, stroke, canvas.width, canvas.height, template);
      }
      if (previewStroke) {
        drawStrokeObject(ctx, previewStroke, canvas.width, canvas.height, template);
      }
    },
    [pageStrokes, template],
  );

  useEffect(() => {
    renderCanvas(null);
  }, [renderCanvas]);

  const handleUndo = useCallback(() => {
    if (!canDraw) return;
    const candidate = [...pageStrokes]
      .reverse()
      .find((s) => isHost || s.authorId === localId);
    if (!candidate) return;
    setRedoStack((prev) => [...prev.slice(-20), candidate]);
    onRemoveStroke(candidate.id);
  }, [canDraw, isHost, localId, onRemoveStroke, pageStrokes]);

  const handleRedo = useCallback(() => {
    if (!canDraw || redoStack.length === 0) return;
    const last = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    onAddStroke({ ...last, pageIndex: page });
  }, [canDraw, onAddStroke, page, redoStack]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (textDraft) {
        if (e.key === 'Escape') setTextDraft(null);
        return;
      }
      if (!canDraw) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canDraw, handleRedo, handleUndo, textDraft]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): WhiteboardPoint => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const commitTextDraft = () => {
    if (!textDraft) return;
    const trimmed = textDraft.value.trim();
    if (trimmed) {
      onAddStroke({
        id: `wb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        authorId: localId,
        color,
        width,
        tool: textDraft.kind,
        points: [{ x: textDraft.x, y: textDraft.y }],
        pageIndex: page,
        text: trimmed,
        fillColor: textDraft.kind === 'sticky' ? stickyColor : undefined,
        fontSize: textDraft.kind === 'text' ? Math.max(24, width * 7) : undefined,
      });
      setRedoStack([]);
    }
    setTextDraft(null);
  };

  const emitLaser = (pt: WhiteboardPoint, active: boolean) => {
    const now = Date.now();
    if (active && now - lastLaserSentRef.current < 36) return;
    lastLaserSentRef.current = now;
    onSendLaser(pt.x, pt.y, active);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    const pt = getNormalizedPoint(e);

    if (tool === 'laser') {
      setLocalLaser(pt);
      emitLaser(pt, true);
      return;
    }

    if (tool === 'text' || tool === 'sticky') {
      setTextDraft({ x: pt.x, y: pt.y, kind: tool, value: '' });
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    activePointsRef.current = [pt];
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    const pt = getNormalizedPoint(e);

    if (tool === 'laser') {
      setLocalLaser(pt);
      emitLaser(pt, true);
      return;
    }

    if (!drawingRef.current) return;
    const pts = activePointsRef.current;
    if (tool === 'pen' || tool === 'highlighter' || tool === 'eraser') {
      pts.push(pt);
      renderCanvas({
        id: '__preview__',
        authorId: localId,
        color,
        width,
        tool,
        points: pts,
      });
    } else {
      const start = pts[0] ?? pt;
      activePointsRef.current = [start, pt];
      renderCanvas({
        id: '__preview__',
        authorId: localId,
        color,
        width,
        tool,
        points: [start, pt],
      });
    }
  };

  const finishStroke = () => {
    if (tool === 'laser') {
      setLocalLaser(null);
      emitLaser({ x: 0, y: 0 }, false);
      return;
    }
    if (!canDraw || !drawingRef.current) return;
    drawingRef.current = false;
    const pts = activePointsRef.current;
    if (pts.length > 0 && tool !== 'text' && tool !== 'sticky') {
      onAddStroke({
        id: `wb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        authorId: localId,
        color,
        width,
        tool,
        points: [...pts],
        pageIndex: page,
      });
      setRedoStack([]);
    }
    activePointsRef.current = [];
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `whiteboard-page-${page + 1}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const activeRemoteLasers = useMemo(
    () =>
      Object.values(laserCursors).filter(
        (c) => c.active && c.participantId !== localId && Date.now() - c.updatedAt < 4000,
      ),
    [laserCursors, localId],
  );

  const tools: Array<{ id: ActiveBoardTool; label: string; icon: React.ReactNode }> = [
    { id: 'pen', label: 'قلم', icon: <PenTool className="w-[18px] h-[18px]" /> },
    { id: 'highlighter', label: 'هایلایتر', icon: <Highlighter className="w-[18px] h-[18px]" /> },
    { id: 'eraser', label: 'پاک‌کن', icon: <Eraser className="w-[18px] h-[18px]" /> },
    { id: 'line', label: 'خط مستقیم', icon: <Minus className="w-[18px] h-[18px] -rotate-45" /> },
    { id: 'arrow', label: 'فلش', icon: <ArrowUpRight className="w-[18px] h-[18px]" /> },
    { id: 'rect', label: 'مستطیل', icon: <Square className="w-[18px] h-[18px]" /> },
    { id: 'ellipse', label: 'دایره / بیضی', icon: <Circle className="w-[18px] h-[18px]" /> },
    { id: 'text', label: 'متن', icon: <Type className="w-[18px] h-[18px]" /> },
    { id: 'sticky', label: 'یادداشت', icon: <StickyNote className="w-[18px] h-[18px]" /> },
    { id: 'laser', label: 'لیزر پوینتر', icon: <Sparkles className="w-[18px] h-[18px]" /> },
  ];

  return (
    <div className="relative flex flex-col w-full h-full bg-[#1e1f20] rounded-2xl overflow-hidden border border-white/10 shadow-2xl">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#1e1f20] border-b border-white/10 text-[#e3e3e3] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-medium whitespace-nowrap">
            تخته هوشمند استاد
          </span>
          {!canDraw && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#c4c7c5] bg-[#28292a] px-2.5 py-1 rounded-full whitespace-nowrap">
              <Eye className="w-3.5 h-3.5" />
              نمای زنده دانشجو
            </span>
          )}
          {!isHost && allowStudents && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#81c995] bg-[#2c6a38]/35 px-2.5 py-1 rounded-full whitespace-nowrap">
              <Users className="w-3.5 h-3.5" />
              حالت همکاری فعال است
            </span>
          )}
        </div>

        {/* Multi-page Controls */}
        <div className="flex items-center gap-1 bg-[#28292a] rounded-full px-1.5 py-1">
          <button
            type="button"
            disabled={!isHost || page <= 0}
            onClick={() => onChangePage('set', page - 1)}
            aria-label="صفحه قبلی تخته"
            className="p-1.5 rounded-full hover:bg-white/10 disabled:opacity-35 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="px-2 text-xs tabular-nums whitespace-nowrap text-[#e3e3e3]">
            صفحه {toPersianDigits(page + 1)} از {toPersianDigits(pageCount)}
          </span>
          <button
            type="button"
            disabled={!isHost || page >= pageCount - 1}
            onClick={() => onChangePage('set', page + 1)}
            aria-label="صفحه بعدی تخته"
            className="p-1.5 rounded-full hover:bg-white/10 disabled:opacity-35 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          {isHost && (
            <>
              <span className="w-px h-4 bg-white/15 mx-0.5" />
              <button
                type="button"
                disabled={pageCount >= 20}
                onClick={() => onChangePage('add')}
                title="افزودن صفحه جدید"
                aria-label="افزودن صفحه جدید"
                className="p-1.5 rounded-full hover:bg-white/10 text-[#a8c7fa] disabled:opacity-35 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
              {pageCount > 1 && (
                <button
                  type="button"
                  onClick={() => onChangePage('delete')}
                  title="حذف این صفحه"
                  aria-label="حذف این صفحه"
                  className="p-1.5 rounded-full hover:bg-[#dc362e]/20 text-[#f28b82] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5">
          {isHost && (
            <>
              <button
                type="button"
                onClick={() => onToggleAllowStudents(!allowStudents)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  allowStudents
                    ? 'bg-[#2c6a38] text-[#e3f9e7]'
                    : 'bg-[#28292a] text-[#e3e3e3] hover:bg-[#333537]'
                }`}
                title="اجازه رسم همزمان دانشجویان روی تخته"
              >
                <Users className="w-3.5 h-3.5" />
                <span>{allowStudents ? 'همکاری فعال' : 'فقط استاد'}</span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setTemplateMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs bg-[#28292a] hover:bg-[#333537] text-[#e3e3e3] transition-colors whitespace-nowrap cursor-pointer"
                  title="پس‌زمینه تخته"
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">پس‌زمینه</span>
                </button>
                {templateMenuOpen && (
                  <div className="absolute left-0 top-full mt-2 z-30 w-36 bg-[#28292a] border border-white/10 rounded-xl shadow-2xl p-1.5">
                    {TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          onChangeTemplate(tpl.id);
                          setTemplateMenuOpen(false);
                        }}
                        className={`w-full text-right px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                          template === tpl.id
                            ? 'bg-[#a8c7fa]/20 text-[#a8c7fa] font-medium'
                            : 'text-[#e3e3e3] hover:bg-white/10'
                        }`}
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {canDraw && (
            <>
              <button
                type="button"
                onClick={handleUndo}
                title="برگشت (Ctrl+Z)"
                aria-label="برگشت"
                className="p-2 rounded-full bg-[#28292a] hover:bg-[#333537] text-[#e3e3e3] transition-colors cursor-pointer"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                title="جلو (Ctrl+Y)"
                aria-label="جلو"
                className="p-2 rounded-full bg-[#28292a] hover:bg-[#333537] text-[#e3e3e3] disabled:opacity-35 transition-colors cursor-pointer"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleDownloadPng}
            title="دانلود تصویر این صفحه (PNG)"
            aria-label="دانلود تصویر تخته"
            className="p-2 rounded-full bg-[#28292a] hover:bg-[#333537] text-[#e3e3e3] transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
          </button>

          {isHost && (
            <>
              <button
                type="button"
                onClick={() => onClearBoard(page)}
                title="پاک کردن این صفحه"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs bg-[#28292a] hover:bg-[#dc362e]/25 text-[#f28b82] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden md:inline">پاک کردن</span>
              </button>
              <button
                type="button"
                onClick={onCloseBoard}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium bg-[#dc362e] hover:bg-[#c5221f] text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>بستن</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Canvas Stage */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center p-2 sm:p-3 bg-[#131314]">
        <div className="relative w-full h-full flex items-center justify-center">
          <div className="relative aspect-[16/9] max-w-full max-h-full w-full rounded-xl overflow-hidden shadow-2xl ring-1 ring-white/10">
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
              onPointerLeave={() => {
                if (tool === 'laser') {
                  setLocalLaser(null);
                  emitLaser({ x: 0, y: 0 }, false);
                }
              }}
              className={`w-full h-full block touch-none select-none ${
                !canDraw
                  ? 'cursor-default'
                  : tool === 'laser'
                    ? 'cursor-none'
                    : tool === 'text' || tool === 'sticky'
                      ? 'cursor-text'
                      : 'cursor-crosshair'
              }`}
            />

            {/* Remote & Local Laser Pointer Overlay */}
            {localLaser && (
              <div
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-20"
                style={{ left: `${localLaser.x * 100}%`, top: `${localLaser.y * 100}%` }}
              >
                <div className="w-4 h-4 rounded-full bg-red-500 shadow-[0_0_18px_6px_rgba(239,68,68,0.85)] ring-2 ring-white" />
              </div>
            )}

            {activeRemoteLasers.map((cursor) => (
              <div
                key={cursor.participantId}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-20 transition-all duration-75"
                style={{ left: `${cursor.x * 100}%`, top: `${cursor.y * 100}%` }}
              >
                <div className="w-4 h-4 rounded-full bg-red-500 shadow-[0_0_18px_6px_rgba(239,68,68,0.85)] ring-2 ring-white" />
                <span className="mt-1 block whitespace-nowrap rounded-full bg-[#1e1f20]/90 px-2 py-0.5 text-[11px] text-white shadow">
                  {cursor.name}
                </span>
              </div>
            ))}

            {/* Inline Text / Sticky Note Editor */}
            {textDraft && (
              <div
                className="absolute z-30"
                style={{
                  left: `${Math.min(82, Math.max(4, textDraft.x * 100))}%`,
                  top: `${Math.min(76, Math.max(6, textDraft.y * 100))}%`,
                }}
              >
                <div
                  className="p-2 rounded-xl shadow-2xl border border-black/15 min-w-[200px]"
                  style={{
                    backgroundColor: textDraft.kind === 'sticky' ? stickyColor : '#1e1f20',
                  }}
                >
                  <textarea
                    autoFocus
                    rows={2}
                    dir="rtl"
                    value={textDraft.value}
                    onChange={(e) => setTextDraft({ ...textDraft, value: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        commitTextDraft();
                      } else if (e.key === 'Escape') {
                        setTextDraft(null);
                      }
                    }}
                    placeholder={textDraft.kind === 'sticky' ? 'یادداشت…' : 'متن را بنویسید…'}
                    className={`w-full resize-none rounded-lg px-2 py-1.5 text-sm outline-none ${
                      textDraft.kind === 'sticky'
                        ? 'bg-transparent text-neutral-900 placeholder:text-neutral-600'
                        : 'bg-[#28292a] text-white placeholder:text-white/50'
                    }`}
                  />
                  <div className="mt-1.5 flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setTextDraft(null)}
                      className="px-2 py-1 rounded-md text-xs text-neutral-500 hover:bg-black/10 cursor-pointer"
                    >
                      انصراف
                    </button>
                    <button
                      type="button"
                      onClick={commitTextDraft}
                      className="px-2.5 py-1 rounded-md text-xs font-medium bg-[#1a73e8] text-white hover:bg-[#1557b0] cursor-pointer"
                    >
                      ثبت
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Floating Vertical Tool Rail */}
            {canDraw && (
              <div className="absolute right-1.5 sm:right-3 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-0.5 sm:gap-1 p-1 sm:p-1.5 rounded-2xl bg-[#1e1f20]/95 border border-white/10 shadow-2xl max-h-[82%] overflow-y-auto no-scrollbar">
                {tools.map((t) => {
                  const active = tool === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTool(t.id)}
                      title={t.label}
                      aria-label={t.label}
                      aria-pressed={active}
                      className={`w-8 h-8 sm:w-9 sm:h-9 shrink-0 flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#a8c7fa] text-[#062e6f] shadow-sm'
                          : 'text-[#e3e3e3] hover:bg-white/10'
                      }`}
                    >
                      {t.icon}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Bottom Floating Color & Width Bar */}
            {canDraw && (
              <div className="absolute bottom-2 sm:bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 sm:gap-2.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-[#1e1f20]/95 border border-white/10 shadow-2xl max-w-[94%] overflow-x-auto no-scrollbar">
                {tool === 'sticky' ? (
                  <div className="flex items-center gap-1.5">
                    {STICKY_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`رنگ یادداشت ${c}`}
                        onClick={() => setStickyColor(c)}
                        className={`w-6 h-6 rounded-full transition-transform cursor-pointer ${
                          stickyColor === c ? 'scale-115 ring-2 ring-white ring-offset-2 ring-offset-[#1e1f20]' : ''
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    {palette.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`رنگ ${c}`}
                        onClick={() => {
                          setColor(c);
                          if (tool === 'eraser' || tool === 'laser') setTool('pen');
                        }}
                        className={`w-5 h-5 rounded-full transition-transform cursor-pointer ${
                          color === c && tool !== 'eraser'
                            ? 'scale-125 ring-2 ring-[#a8c7fa] ring-offset-2 ring-offset-[#1e1f20]'
                            : 'border border-white/25'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                )}

                <span className="w-px h-5 bg-white/15" />

                <div className="flex items-center gap-1">
                  {[
                    { val: 2, label: 'نازک', dot: 4 },
                    { val: 4, label: 'متوسط', dot: 7 },
                    { val: 7, label: 'ضخیم', dot: 10 },
                    { val: 11, label: 'پهن', dot: 13 },
                  ].map((s) => (
                    <button
                      key={s.val}
                      type="button"
                      onClick={() => setWidth(s.val)}
                      title={`ضخامت ${s.label}`}
                      aria-label={`ضخامت ${s.label}`}
                      className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                        width === s.val ? 'bg-[#a8c7fa]/25 ring-1 ring-[#a8c7fa]' : 'hover:bg-white/10'
                      }`}
                    >
                      <span
                        className="rounded-full bg-[#e3e3e3]"
                        style={{ width: s.dot, height: s.dot }}
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
