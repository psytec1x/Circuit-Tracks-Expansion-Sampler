import React, { useRef, useEffect, useState } from 'react';

interface WaveformDisplayProps {
  audioBuffer: AudioBuffer | null;
  trimStart: number;
  trimEnd: number;
  progress: number;
  onTrimChange: (start: number, end: number) => void;
}

export const WaveformDisplay: React.FC<WaveformDisplayProps> = ({
  audioBuffer,
  trimStart,
  trimEnd,
  progress,
  onTrimChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState<'start' | 'end' | null>(null);

  // Redraw canvas peaks
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Handle high DPI screens
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;

    // Draw background
    ctx.fillStyle = '#090d16'; // Deep slate
    ctx.fillRect(0, 0, width, height);

    if (!audioBuffer) {
      // Draw empty placeholder grid
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1;
      
      // Horizontal center line
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();

      // Grid lines
      for (let i = 1; i < 8; i++) {
        const x = (width / 8) * i;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }

      ctx.fillStyle = '#475569';
      ctx.font = '10px ui-monospace, SFMono-Regular, Consolas';
      ctx.textAlign = 'center';
      ctx.fillText('SPUR LEER / KEIN SAMPLE', width / 2, height / 2 + 3);
      return;
    }

    const channelData = audioBuffer.getChannelData(0);
    const amp = height / 2;

    const step = Math.ceil(channelData.length / width);
    const startX = trimStart * width;
    const endX = trimEnd * width;

    // Draw dark inactive sections
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, startX, height);
    ctx.fillRect(endX, 0, width - endX, height);

    // Render peaks
    for (let i = 0; i < width; i++) {
      let min = 1.0;
      let max = -1.0;
      
      for (let j = 0; j < step; j++) {
        const idx = i * step + j;
        if (idx < channelData.length) {
          const datum = channelData[idx];
          if (datum < min) min = datum;
          if (datum > max) max = datum;
        }
      }

      const x = i;
      const yMin = (1 + min) * amp;
      const yMax = (1 + max) * amp;

      const isActive = x >= startX && x <= endX;
      ctx.strokeStyle = isActive ? '#06b6d4' : '#334155'; // Cyan 500 when active, Slate 700 inactive
      ctx.lineWidth = 1.5;

      ctx.beginPath();
      ctx.moveTo(x, yMin);
      ctx.lineTo(x, yMax);
      ctx.stroke();
    }

    // Draw Trim handles
    ctx.fillStyle = '#06b6d4'; // Trim In handle (Cyan)
    ctx.fillRect(startX - 2, 0, 4, height);
    ctx.beginPath();
    ctx.arc(startX, 8, 5, 0, 2 * Math.PI);
    ctx.fill();

    ctx.fillStyle = '#f97316'; // Trim Out handle (Orange)
    ctx.fillRect(endX - 2, 0, 4, height);
    ctx.beginPath();
    ctx.arc(endX, height - 8, 5, 0, 2 * Math.PI);
    ctx.fill();

    // Dynamic playhead moving from left to right representing play time progress
    if (progress > 0) {
      const progressX = progress * width;
      ctx.strokeStyle = '#22c55e'; // Green 500
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(progressX, 0);
      ctx.lineTo(progressX, height);
      ctx.stroke();

      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(progressX, height / 2, 4, 0, 2 * Math.PI);
      ctx.fill();
    }

  }, [audioBuffer, trimStart, trimEnd, progress]);

  // Handle Drag Trimming controls for the active view
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!audioBuffer) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const normalizedX = Math.max(0, Math.min(1, x / rect.width));

    canvas.setPointerCapture(e.pointerId);

    const startDiff = Math.abs(normalizedX - trimStart);
    const endDiff = Math.abs(normalizedX - trimEnd);

    if (startDiff < 0.08 && startDiff < endDiff) {
      setIsDragging('start');
    } else if (endDiff < 0.08) {
      setIsDragging('end');
    } else {
      if (normalizedX < trimStart + (trimEnd - trimStart) / 2) {
        onTrimChange(normalizedX, trimEnd);
        setIsDragging('start');
      } else {
        onTrimChange(trimStart, normalizedX);
        setIsDragging('end');
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDragging || !audioBuffer) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const normalizedX = Math.max(0, Math.min(1, x / rect.width));

    if (isDragging === 'start') {
      const newStart = Math.min(normalizedX, trimEnd - 0.01);
      onTrimChange(newStart, trimEnd);
    } else {
      const newEnd = Math.max(normalizedX, trimStart + 0.01);
      onTrimChange(trimStart, newEnd);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    canvasRef.current.releasePointerCapture(e.pointerId);
    setIsDragging(null);
  };

  return (
    <div ref={containerRef} className="relative w-full h-24 rounded-lg overflow-hidden border border-slate-800 bg-slate-950">
      {/* Waveform Canvas */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="w-full h-full block cursor-ew-resize touch-none"
        id="waveform-canvas"
      />

      {/* Info labels Overlay */}
      {audioBuffer && (
        <div className="absolute bottom-1 left-2 pointer-events-none flex gap-2.5 text-[8px] uppercase tracking-wider font-mono text-slate-400 bg-slate-950/70 py-0.5 px-1.5 rounded backdrop-blur-xs select-none">
          <span className="flex items-center gap-1">
            <span className="w-1 rounded-full aspect-square bg-cyan-400" />
            In: {Math.round(trimStart * 100)}%
          </span>
          <span className="flex items-center gap-1">
            <span className="w-1 rounded-full aspect-square bg-orange-400" />
            Out: {Math.round(trimEnd * 100)}%
          </span>
        </div>
      )}
    </div>
  );
};
