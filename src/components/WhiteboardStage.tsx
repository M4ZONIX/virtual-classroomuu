import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Eye, Highlighter, PenTool, Trash2, X } from 'lucide-react';
import type { WhiteboardPoint, WhiteboardStroke } from '../shared/types.ts';

interface WhiteboardStageProps {
  strokes: WhiteboardStroke[];
  localId: string;
  canControl: boolean;
  onAddStroke: (stroke: WhiteboardStroke) => void;
  onClearBoard: () => void;
  onCloseBoard: () => void;
}

const PEN_COLORS = ['#202124', '#1a73e8', '#d93025', '#188038', '#e37400', '#9334e6'];

export const WhiteboardStage: React.FC<WhiteboardStageProps> = ({
  strokes,
  localId,
  canControl,
  onAddStroke,
  onClearBoard,
  onCloseBoard,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<'pen' | 'highlighter' | 'eraser'>('pen');
  const [color, setColor] = useState('#1a73e8');
  const [width, setWidth] = useState(4);
  const drawingRef = useRef(false);
  const activePointsRef = useRef<WhiteboardPoint[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#e8eaed';
    for (let x = 24; x < w; x += 28) {
      for (let y = 24; y < h; y += 28) {
        ctx.beginPath();
        ctx.arc(x, y, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const drawStroke = (s: WhiteboardStroke) => {
      if (s.points.length === 0) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (s.tool === 'eraser') {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = s.width * 4;
        ctx.globalAlpha = 1;
      } else if (s.tool === 'highlighter') {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.width * 3.5;
        ctx.globalAlpha = 0.28;
      } else {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.width;
        ctx.globalAlpha = 1;
      }

      ctx.beginPath();
      const first = s.points[0];
      ctx.moveTo(first.x * w, first.y * h);
      for (let i = 1; i < s.points.length; i += 1) {
        ctx.lineTo(s.points[i].x * w, s.points[i].y * h);
      }
      if (s.points.length === 1) {
        ctx.lineTo(first.x * w + 0.1, first.y * h + 0.1);
      }
      ctx.stroke();
      ctx.restore();
    };

    for (const stroke of strokes) {
      drawStroke(stroke);
    }
  }, [strokes]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): WhiteboardPoint => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canControl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    activePointsRef.current = [getNormalizedPoint(e)];
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canControl || !drawingRef.current) return;
    const pt = getNormalizedPoint(e);
    const pts = activePointsRef.current;
    const prev = pts[pts.length - 1];
    pts.push(pt);

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx && prev) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (tool === 'eraser') {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = width * 4;
      } else if (tool === 'highlighter') {
        ctx.strokeStyle = color;
        ctx.lineWidth = width * 3.5;
        ctx.globalAlpha = 0.28;
      } else {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
      }
      ctx.beginPath();
      ctx.moveTo(prev.x * canvas.width, prev.y * canvas.height);
      ctx.lineTo(pt.x * canvas.width, pt.y * canvas.height);
      ctx.stroke();
      ctx.restore();
    }
  };

  const finishStroke = () => {
    if (!canControl || !drawingRef.current) return;
    drawingRef.current = false;
    if (activePointsRef.current.length > 0) {
      onAddStroke({
        id: `wb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        authorId: localId,
        color,
        width,
        tool,
        points: [...activePointsRef.current],
      });
    }
    activePointsRef.current = [];
  };

  return (
    <div>
      {/* Host-only Whiteboard Toolbar / Student Read-only Header */}
      <div>
        {canControl ? (
          <>
            <div>
              <span>
                تخته سفید استاد
              </span>
              <div>
                <button
                  type="button"
                  onClick={() => setTool('pen')}
                  aria-label="قلم"
                >
                  <PenTool />
                </button>
                <button
                  type="button"
                  onClick={() => setTool('highlighter')}
                  aria-label="هایلایتر"
                >
                  <Highlighter />
                </button>
                <button
                  type="button"
                  onClick={() => setTool('eraser')}
                  aria-label="پاک‌کن"
                >
                  <Eraser />
                </button>
              </div>

              <div>
                {PEN_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`رنگ ${c}`}
                    onClick={() => {
                      setColor(c);
                      if (tool === 'eraser') setTool('pen');
                    }}
                  />
                ))}
              </div>

              <select
                aria-label="ضخامت قلم"
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
              >
                <option value={2}>نازک</option>
                <option value={4}>متوسط</option>
                <option value={8}>ضخیم</option>
              </select>
            </div>

            <div>
              <button
                type="button"
                onClick={onClearBoard}
              >
                <Trash2 />
                <span>پاک کردن</span>
              </button>
              <button
                type="button"
                onClick={onCloseBoard}
              >
                <X />
                <span>بستن تخته</span>
              </button>
            </div>
          </>
        ) : (
          <div>
            <div>
              <Eye />
              <span>تخته سفید استاد</span>
            </div>
            <span>نمای مشاهده برای دانشجو</span>
          </div>
        )}
      </div>

      {/* Canvas */}
      <div>
        <canvas
          ref={canvasRef}
          width={1280}
          height={720}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
        />
      </div>
    </div>
  );
};
