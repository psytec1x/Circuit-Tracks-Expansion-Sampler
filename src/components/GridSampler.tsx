import React, { useState, useRef } from 'react';
import { Upload, Trash2, ShieldAlert, Sparkles, Flame, Volume2, Grid } from 'lucide-react';
import { audioEngine } from '../audioEngine';

interface PadState {
  id: number;
  name: string;
  buffer: AudioBuffer | null;
  color: string;
  category: string;
}

// Generate high quality synthetic instrument sample on the fly using Web Audio
function createSyntheticDrum(ctx: AudioContext, type: 'kick' | 'snare' | 'hihat' | 'perc', seedFreq: number = 1.0): AudioBuffer {
  const sampleRate = ctx.sampleRate || 44100;
  const duration = type === 'kick' ? 0.35 : type === 'snare' ? 0.28 : type === 'hihat' ? 0.08 : 0.18;
  const length = Math.ceil(sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    if (type === 'kick') {
      // Pitch sweep from ~140Hz down to 42Hz + quick envelope
      const freq = (140 * seedFreq) * Math.exp(-22 * t) + 42;
      data[i] = Math.sin(2 * Math.PI * freq * t) * Math.exp(-9 * t);
    } else if (type === 'snare') {
      // Noise component + metallic tone combo
      const noise = Math.random() * 2 - 1;
      const pop = Math.sin(2 * Math.PI * 175 * seedFreq * t) * Math.exp(-30 * t);
      data[i] = (noise * 0.55 * Math.exp(-12 * t)) + (pop * 0.45 * Math.exp(-8 * t));
    } else if (type === 'hihat') {
      // Shrill metallic noise with fast decay
      const noise = Math.random() * 2 - 1;
      data[i] = noise * Math.exp(-90 * t);
      // Simple physical highpass differentiation filter
      if (i > 0) {
        data[i] = (data[i] - data[i - 1]) * 0.95;
      }
    } else {
      // Metallic cowbell or rimshot frequency
      data[i] = Math.sin(2 * Math.PI * 540 * seedFreq * t) * Math.sin(2 * Math.PI * 800 * t) * Math.exp(-18 * t);
    }
  }
  return buffer;
}

export const GridSampler: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedPad, setSelectedPad] = useState<number | null>(null);
  const [volume, setVolume] = useState<number>(0.8);
  const [dragOverPad, setDragOverPad] = useState<number | null>(null);
  const [isSynthGenerating, setIsSynthGenerating] = useState<boolean>(false);

  // Initialize 64 pads state with dynamic colors & categories
  const [pads, setPads] = useState<PadState[]>(() => {
    const colorCategories = [
      { cat: 'Kick', color: 'border-rose-500/30 text-rose-400 bg-rose-950/20 active:bg-rose-550 active:shadow-rose-500/50 hover:border-rose-400/60' },     // Rows 1-2 (0-15)
      { cat: 'Snare', color: 'border-amber-500/30 text-amber-400 bg-amber-955/20 active:bg-amber-550 active:shadow-amber-500/50 hover:border-amber-400/60' },  // Rows 3-4 (16-31)
      { cat: 'HiHat', color: 'border-cyan-500/30 text-cyan-400 bg-cyan-955/20 active:bg-cyan-550 active:shadow-cyan-500/50 hover:border-cyan-400/60' },     // Rows 5-6 (32-47)
      { cat: 'Perc', color: 'border-emerald-500/30 text-emerald-400 bg-emerald-955/20 active:bg-emerald-550 active:shadow-emerald-500/50 hover:border-emerald-400/60' }, // Rows 7-8 (48-63)
    ];

    return Array.from({ length: 64 }, (_, idx) => {
      const catIndex = Math.floor(idx / 16);
      const { cat, color } = colorCategories[catIndex];
      return {
        id: idx,
        name: 'Leer',
        buffer: null,
        category: cat,
        color,
      };
    });
  });

  // Preload beautiful electronic sounds on first user click so they aren't hit with pure silence
  const handlePreloadFactorySounds = () => {
    audioEngine.init();
    if (!audioEngine.ctx) return;
    
    setIsSynthGenerating(true);
    const updatedPads = [...pads];
    
    for (let idx = 0; idx < 64; idx++) {
      const ctx = audioEngine.ctx;
      let buffer: AudioBuffer | null = null;
      let name = '';
      
      const padOffset = (idx % 16) + 1;
      const pitchMultiplier = 0.7 + (idx % 8) * 0.08;

      if (idx < 16) {
        buffer = createSyntheticDrum(ctx, 'kick', pitchMultiplier);
        name = `Kick ${padOffset}`;
      } else if (idx < 32) {
        buffer = createSyntheticDrum(ctx, 'snare', pitchMultiplier);
        name = `Snare ${padOffset - 16}`;
      } else if (idx < 48) {
        buffer = createSyntheticDrum(ctx, 'hihat', pitchMultiplier);
        name = `HiHat ${padOffset - 32}`;
      } else {
        buffer = createSyntheticDrum(ctx, 'perc', pitchMultiplier);
        name = `Perc ${padOffset - 48}`;
      }

      updatedPads[idx] = {
        ...updatedPads[idx],
        buffer,
        name,
      };
    }
    
    setPads(updatedPads);
    setIsSynthGenerating(false);
  };

  // Play a pad sample helper
  const triggerPad = (id: number) => {
    const pad = pads[id];
    audioEngine.init();

    if (pad.buffer) {
      audioEngine.playRawBuffer(pad.buffer, volume);
    } else {
      // If empty, generate a quick synth sample so the pads are never silent!
      if (!audioEngine.ctx) return;
      let type: 'kick' | 'snare' | 'hihat' | 'perc' = 'perc';
      if (id < 16) type = 'kick';
      else if (id < 32) type = 'snare';
      else if (id < 48) type = 'hihat';
      
      const tempBuffer = createSyntheticDrum(audioEngine.ctx, type);
      audioEngine.playRawBuffer(tempBuffer, volume);
    }
  };

  // Upload WAV file to pad
  const handleFileUpload = async (id: number, file: File) => {
    audioEngine.init();
    if (!audioEngine.ctx) return;

    try {
      const arrayBuffer = await file.arrayBuffer();
      // Use standard audio engine decoding
      const audioBuffer = await audioEngine.ctx.decodeAudioData(arrayBuffer);
      
      setPads((prev) => {
        const next = [...prev];
        next[id] = {
          ...next[id],
          buffer: audioBuffer,
          name: file.name.substring(0, 16).replace(/\.[^/.]+$/, ""), // clean name
        };
        return next;
      });
    } catch (err) {
      console.error(err);
      alert("Fehler beim Dekodieren der Audiodatei. Verwende standardmäßige WAV/MP3 Dateien.");
    }
  };

  // Handle Drag & Drop files on Grid Pads
  const handleDragOver = (e: React.DragEvent, id: number) => {
    e.preventDefault();
    setDragOverPad(id);
  };

  const handleDrop = async (e: React.DragEvent, id: number) => {
    e.preventDefault();
    setDragOverPad(null);
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      await handleFileUpload(id, files[0]);
    }
  };

  const deletePadSample = (id: number) => {
    setPads((prev) => {
      const next = [...prev];
      next[id] = {
        ...next[id],
        buffer: null,
        name: 'Leer',
      };
      return next;
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-slate-900/10 border border-slate-900 rounded-2xl p-4 md:p-6" id="circuit-pads-grid-container">
      
      {/* Pad Grid visual and trigger module */}
      <div className="lg:col-span-8 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Grid className="w-5 h-5 text-cyan-400" />
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-200">
              Circuit 64-Pad Matrix
            </h3>
          </div>
          
          <button
            onClick={handlePreloadFactorySounds}
            disabled={isSynthGenerating}
            className="text-[10px] font-black tracking-wider bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 px-3 py-1.5 rounded-lg transition-all shadow-md shadow-cyan-500/10 hover:shadow-cyan-500/25 flex items-center gap-1.5 cursor-pointer"
            id="preload-sounds-btn"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {isSynthGenerating ? 'SYNTHETISIERE...' : 'WERKSTUNES GELADEN'}
          </button>
        </div>

        {/* The 8x8 Circuit tactile pad board assembly */}
        <div 
          className="grid grid-cols-8 gap-1.5 sm:gap-2 p-3 bg-slate-950 border border-slate-900/90 rounded-2xl shadow-2xl relative"
          id="tactile-64-pad-array-board"
        >
          {pads.map((pad) => {
            const isSelected = selectedPad === pad.id;
            const hasBuffer = pad.buffer !== null;
            const isHoveredDrag = dragOverPad === pad.id;

            return (
              <div
                key={pad.id}
                onDragOver={(e) => handleDragOver(e, pad.id)}
                onDragLeave={() => setDragOverPad(null)}
                onDrop={(e) => handleDrop(e, pad.id)}
                onClick={() => {
                  setSelectedPad(pad.id);
                  triggerPad(pad.id);
                }}
                className={`aspect-square rounded-lg flex flex-col justify-between p-1.5 border-2 text-center transition-all cursor-pointer relative select-none uppercase overflow-hidden active:scale-95 active:border-white ${pad.color} ${
                  isSelected ? 'ring-2 ring-cyan-400 ring-offset-2 ring-offset-slate-950 scale-95 border-white bg-slate-850' : 'border-slate-850'
                } ${isHoveredDrag ? 'bg-cyan-500/20 border-cyan-400 scale-105' : ''}`}
                id={`tactile-pad-${pad.id}`}
                title="Klicken zum Triggern, Doppelklick/Rechts zum Bearbeiten"
              >
                {/* Pad hardware reference number */}
                <span className="text-[8px] font-bold font-mono text-slate-600/90 text-left block leading-none">
                  {pad.id + 1}
                </span>

                {/* Subdued glowing indicator bulb */}
                <div className={`w-1.5 h-1.5 rounded-full mx-auto my-1 transition-all ${
                  hasBuffer 
                    ? pad.category === 'Kick' ? 'bg-rose-400 shadow-[0_0_6px_rgba(244,63,94,0.7)]' :
                      pad.category === 'Snare' ? 'bg-amber-400 shadow-[0_0_6px_rgba(245,158,11,0.7)]' :
                      pad.category === 'HiHat' ? 'bg-cyan-400 shadow-[0_0_6px_rgba(6,182,212,0.7)]' :
                      'bg-emerald-400 shadow-[0_0_6px_rgba(16,185,129,0.7)]'
                    : 'bg-slate-800'
                }`} />

                {/* Highly optimized pad label */}
                <span className="text-[7px] font-black leading-tight tracking-wider truncate block text-slate-400">
                  {pad.name}
                </span>
              </div>
            );
          })}
        </div>

        <p className="text-[10px] text-slate-500 font-mono text-center">
          💡 Dragge eine WAV-Audiodatei direkt auf ein Pad deiner Wahl, um es augenblicklich als Trigger zu laden!
        </p>
      </div>

      {/* Control properties panel side view */}
      <div className="lg:col-span-4 flex flex-col gap-4 bg-slate-950 border border-slate-900 rounded-2xl p-4 shadow-xl">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 border-b border-slate-900 pb-2.5 flex items-center gap-1.5">
          <Volume2 className="w-4 h-4 text-cyan-400" />
          PAD LAUTSTÄRKE & AUDIO
        </h4>

        {/* Global pad performance volume fader */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span>MASTER TRIGGER VOL</span>
            <span className="text-cyan-400 font-bold">{Math.round(volume * 100)}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={volume}
            onChange={(e) => setVolume(parseFloat(e.target.value))}
            className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-400"
          />
        </div>

        {/* Selected Pad info actions */}
        {selectedPad !== null ? (
          <div className="flex-1 flex flex-col justify-between mt-2 pt-2 border-t border-slate-900">
            <div className="flex flex-col gap-4">
              <div>
                <span className="text-[10px] font-mono font-bold text-slate-500 uppercase block">Ausgewähltes Pad</span>
                <span className="text-sm font-black text-slate-200 uppercase mt-0.5 block flex items-center gap-1.5">
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-slate-900 text-cyan-400 border border-slate-800">
                    PAD #{selectedPad + 1}
                  </span>
                  {pads[selectedPad].name}
                </span>
              </div>

              <div className="bg-slate-900/40 border border-slate-900 rounded-lg p-3 text-xs text-slate-400 flex flex-col gap-1.5 font-mono">
                <p className="flex justify-between">
                  <span className="text-slate-500">Kategorie Bank:</span>
                  <span className="text-slate-300 font-bold uppercase">{pads[selectedPad].category}</span>
                </p>
                <p className="flex justify-between">
                  <span className="text-slate-500">Dateityp:</span>
                  <span className="text-slate-300 font-medium">
                    {pads[selectedPad].buffer ? 'WAV Audio' : 'Synthetisch'}
                  </span>
                </p>
                <p className="flex justify-between">
                  <span className="text-slate-500">Länge:</span>
                  <span className="text-slate-300">
                    {pads[selectedPad].buffer ? `${pads[selectedPad].buffer!.duration.toFixed(3)}s` : '0.2s (Auto-Synth)'}
                  </span>
                </p>
                <p className="flex justify-between">
                  <span className="text-slate-500">Abtastrate:</span>
                  <span className="text-slate-300">
                    {pads[selectedPad].buffer ? `${pads[selectedPad].buffer!.sampleRate} Hz` : 'Standard'}
                  </span>
                </p>
              </div>

              {/* Upload & Clear options */}
              <div className="flex flex-col gap-2">
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold rounded-lg text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <Upload className="w-3.5 h-3.5" />
                  EIGENES SAMPLE HOCHLADEN
                </button>
                
                {pads[selectedPad].buffer && (
                  <button
                    onClick={() => deletePadSample(selectedPad)}
                    className="w-full py-2 bg-slate-950 hover:bg-rose-950 border border-slate-850 hover:border-rose-900 text-slate-400 hover:text-rose-400 font-bold rounded-lg text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    AUSGEREIHTES SAMPLE LÖSCHEN
                  </button>
                )}
              </div>
            </div>

            <input
              type="file"
              ref={fileInputRef}
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  handleFileUpload(selectedPad, e.target.files[0]);
                }
              }}
            />
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6 border border-dashed border-slate-800 rounded-xl mt-4">
            <Flame className="w-8 h-8 text-slate-500 mb-2 animate-bounce" />
            <p className="text-xs font-bold text-slate-400 uppercase">Wähle ein Pad aus</p>
            <p className="text-[10px] text-slate-500 mt-1 font-mono">
              Drücke ein Element im Grid, um es zu spielen und Audiodateien zu importieren!
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
