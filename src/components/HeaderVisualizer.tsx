import React, { useEffect, useRef, useState } from 'react';
import { Volume2, Activity, BarChart2 } from 'lucide-react';
import { audioEngine } from '../audioEngine';
import { TrackId } from '../types';

interface HeaderVisualizerProps {
  isPlaying: boolean;
}

export const HeaderVisualizer: React.FC<HeaderVisualizerProps> = ({ isPlaying }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visMode, setVisMode] = useState<'scope' | 'bars'>('scope');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationId: number;

    const render = () => {
      // Clear canvas with back background
      ctx.fillStyle = '#020617'; // bg-slate-950
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw subtle retro grid background inside boxes
      ctx.fillStyle = 'rgba(30, 41, 59, 0.15)'; // extremely subtle
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.2)';
      ctx.lineWidth = 0.5;

      // Draw vertical grid lines
      for (let x = 0; x < canvas.width; x += 20) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      // Draw horizontal grid lines
      for (let y = 0; y < canvas.height; y += 10) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }

      // Check if context exists
      const masterAnalyser = audioEngine.getMasterAnalyser();

      // Box coordinates
      // Total Dimension: 340 width, 40 height
      // Master Box: (0, 0, 160, 40)
      // Track 1-4 Boxes:
      // T1: (168, 0, 38, 40)
      // T2: (211, 0, 38, 40)
      // T3: (254, 0, 38, 40)
      // T4: (297, 0, 38, 40)

      // 1. Draw Master
      drawSubScope(
        ctx,
        masterAnalyser,
        0, 0, 160, 40,
        visMode,
        '#06b6d4', // Cyan
        'MASTER OUT',
        isPlaying
      );

      // 2. Draw Track 0 (Track 1)
      drawSubScope(
        ctx,
        audioEngine.getTrackAnalyser(0),
        168, 0, 38, 40,
        visMode,
        '#eab308', // Yellow
        'T1',
        isPlaying
      );

      // 3. Draw Track 1 (Track 2)
      drawSubScope(
        ctx,
        audioEngine.getTrackAnalyser(1),
        211, 0, 38, 40,
        visMode,
        '#22c55e', // Green
        'T2',
        isPlaying
      );

      // 4. Draw Track 2 (Track 3)
      drawSubScope(
        ctx,
        audioEngine.getTrackAnalyser(2),
        254, 0, 38, 40,
        visMode,
        '#ec4899', // Hot Pink
        'T3',
        isPlaying
      );

      // 5. Draw Track 3 (Track 4)
      drawSubScope(
        ctx,
        audioEngine.getTrackAnalyser(3),
        297, 0, 38, 40,
        visMode,
        '#f97316', // Orange
        'T4',
        isPlaying
      );

      animationId = requestAnimationFrame(render);
    };

    // Helper functions for drawing
    function drawSubScope(
      c: CanvasRenderingContext2D,
      analyser: AnalyserNode | null,
      rx: number, ry: number, rw: number, rh: number,
      mode: 'scope' | 'bars',
      color: string,
      label: string,
      playing: boolean
    ) {
      // Draw container borders
      c.strokeStyle = 'rgba(71, 85, 105, 0.15)'; // slate-600 subtle
      c.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

      // Draw baseline center line
      c.beginPath();
      c.strokeStyle = 'rgba(30, 41, 59, 0.4)';
      c.moveTo(rx, ry + rh / 2);
      c.lineTo(rx + rw, ry + rh / 2);
      c.stroke();

      let dataArray: Uint8Array | null = null;
      let bufferLength = 0;

      // Extract raw audio signal data
      if (analyser && playing) {
        bufferLength = analyser.frequencyBinCount;
        dataArray = new Uint8Array(bufferLength);
        if (mode === 'scope') {
          analyser.getByteTimeDomainData(dataArray);
        } else {
          analyser.getByteFrequencyData(dataArray);
        }
      }

      if (dataArray && bufferLength > 0) {
        c.strokeStyle = color;
        c.fillStyle = color;
        c.lineWidth = 1.5;
        
        // Add cyber glow
        c.shadowBlur = 3;
        c.shadowColor = color;

        if (mode === 'scope') {
          c.beginPath();
          // Map to width
          const points = Math.min(bufferLength, rw);
          const step = bufferLength / points;

          for (let i = 0; i < points; i++) {
            const dataIdx = Math.floor(i * step);
            const v = dataArray[dataIdx] / 128.0; // 0.0 to 2.0 (norm is 1.0)
            const yOffset = v - 1.0; // -1.0 to 1.0
            const y = ry + rh / 2 + yOffset * (rh / 2) * 0.9;
            const x = rx + i * (rw / points);

            if (i === 0) {
              c.moveTo(x, y);
            } else {
              c.lineTo(x, y);
            }
          }
          c.stroke();
        } else {
          // Spectrum FFT bar view
          const barCount = Math.min(16, rw > 50 ? 24 : 12);
          const barWidth = Math.max(1.5, rw / barCount - 1);
          
          for (let i = 0; i < barCount; i++) {
            // Focus on expressive lower half of spectrum (0 to 128Hz index-ish)
            const binIdx = Math.floor((i / barCount) * (bufferLength * 0.4));
            const val = dataArray[binIdx]; // 0 to 255
            const barHeight = (val / 255) * rh * 0.85;
            
            const x = rx + i * (rw / barCount) + 0.5;
            const y = ry + rh - barHeight - 1;
            c.fillRect(x, y, barWidth - 0.5, barHeight);
          }
        }
        
        // Clear shadow parameters so they don't leak
        c.shadowBlur = 0;
      } else {
        // Draw inactive flat signal line
        c.strokeStyle = 'rgba(71, 85, 105, 0.25)';
        c.lineWidth = 1;

        c.beginPath();
        c.moveTo(rx + 2, ry + rh / 2);
        c.lineTo(rx + rw - 2, ry + rh / 2);
        c.stroke();
      }

      // Draw small text label overlay
      c.fillStyle = 'rgba(148, 163, 184, 0.65)';
      c.font = '7px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      c.textBaseline = 'top';
      c.fillText(label, rx + 4, ry + 2);
    }

    render();

    return () => {
      cancelAnimationFrame(animationId);
    };
  }, [isPlaying, visMode]);

  return (
    <div className="hidden lg:flex items-center gap-3 bg-slate-900/40 p-1.5 border border-slate-900 rounded-xl" id="header-visualizer-container">
      {/* Control Buttons */}
      <div className="flex flex-col gap-1">
        <button
          onClick={() => setVisMode('scope')}
          className={`p-1 rounded-md transition-all text-[8px] flex items-center justify-center cursor-pointer ${
            visMode === 'scope'
              ? 'bg-cyan-500/20 border border-cyan-500/30 text-cyan-400 font-extrabold shadow-sm shadow-cyan-500/5'
              : 'border border-transparent text-slate-500 hover:text-slate-300'
          }`}
          title="Oscilloscope Mode"
          id="btn-vis-mode-scope"
        >
          <Activity className="w-3 h-3" />
        </button>
        <button
          onClick={() => setVisMode('bars')}
          className={`p-1 rounded-md transition-all text-[8px] flex items-center justify-center cursor-pointer ${
            visMode === 'bars'
              ? 'bg-cyan-500/20 border border-cyan-500/30 text-cyan-400 font-extrabold shadow-sm shadow-cyan-500/5'
              : 'border border-transparent text-slate-500 hover:text-slate-300'
          }`}
          title="Frequency Spectrum Mode"
          id="btn-vis-mode-bars"
        >
          <BarChart2 className="w-3 h-3" />
        </button>
      </div>

      {/* Visualizer Screens */}
      <div className="relative cursor-pointer" onClick={() => setVisMode(m => m === 'scope' ? 'bars' : 'scope')} title="Tippen um Modus zu wechseln">
        <canvas
          ref={canvasRef}
          width={335}
          height={40}
          className="rounded-lg border border-slate-800 bg-slate-950 block shadow-inner shadow-black/80"
          id="header-vis-canvas"
        />
      </div>
    </div>
  );
};
