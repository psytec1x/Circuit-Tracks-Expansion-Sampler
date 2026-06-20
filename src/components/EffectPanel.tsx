import React, { useState } from 'react';
import { TrackId, EffectParams } from '../types';
import { Sliders, Activity, Disc, RefreshCw, Layers, ChevronDown, ChevronUp, Zap, Radio, Volume2 } from 'lucide-react';

interface EffectPanelProps {
  tracksState: {
    [key in TrackId]: {
      effects: EffectParams;
      sample: {
        name: string;
        duration: number;
      } | null;
    }
  };
  onUpdateEffects: (trackId: TrackId, params: Partial<EffectParams>) => void;
}

export const EffectPanel: React.FC<EffectPanelProps> = ({
  tracksState,
  onUpdateEffects,
}) => {
  // Store expanded state for each of the 4 channels. Spur 1 (0) acts as expanded by default.
  const [expandedTracks, setExpandedTracks] = useState<{ [key in TrackId]: boolean }>({
    0: true,
    1: false,
    2: false,
    3: false,
  });

  const toggleExpand = (id: TrackId) => {
    setExpandedTracks((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  // Convert standard input slider values to logarithmic frequency scale (20 to 20000 Hz)
  const logToFreq = (val: number): number => {
    const minP = 0;
    const maxP = 100;
    const minF = 20;
    const maxF = 20000;
    
    const scale = (Math.log(maxF) - Math.log(minF)) / (maxP - minP);
    return Math.round(Math.exp(Math.log(minF) + scale * (val - minP)));
  };

  const freqToLog = (freq: number): number => {
    const minP = 0;
    const maxP = 100;
    const minF = 20;
    const maxF = 20000;
    
    const scale = (Math.log(maxF) - Math.log(minF)) / (maxP - minP);
    return (Math.log(freq) - Math.log(minF)) / scale + minP;
  };

  // Human descriptive names for channels
  const trackThemeColors: { [key in TrackId]: { text: string; bg: string; border: string; accent: string; bar: string } } = {
    0: { text: 'text-cyan-400', bg: 'bg-cyan-950/25', border: 'border-cyan-500/25', accent: 'cyan', bar: 'bg-cyan-500' },
    1: { text: 'text-orange-400', bg: 'bg-orange-950/25', border: 'border-orange-500/25', accent: 'orange', bar: 'bg-orange-500' },
    2: { text: 'text-emerald-400', bg: 'bg-emerald-950/25', border: 'border-emerald-500/25', accent: 'emerald', bar: 'bg-emerald-500' },
    3: { text: 'text-indigo-400', bg: 'bg-indigo-950/25', border: 'border-indigo-500/25', accent: 'indigo', bar: 'bg-indigo-500' },
  };

  return (
    <div className="w-full bg-slate-950 border border-slate-800 rounded-xl p-5 shadow-inner" id="multi-effects-rack-panel">
      {/* Rack Title Panel */}
      <div className="flex items-center justify-between border-b border-slate-900 pb-3 mb-5">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-cyan-400" />
          <h3 className="text-sm font-bold tracking-wider text-slate-200">
            KANAL-EFFEKTGERÄTE ROUTING <span className="text-slate-500 font-mono text-[10px] ml-1">FILTER &gt; BITCRUSHER &gt; DELAY &gt; REVERB</span>
          </h3>
        </div>
        <div className="text-[10px] font-mono text-slate-450 bg-slate-900 border border-slate-805 px-2 py-0.5 rounded">
          4 UNABHÄNGIGE FX SEKTIONEN
        </div>
      </div>

      {/* List of 4 Spur FX Panels */}
      <div className="flex flex-col gap-4">
        {([0, 1, 2, 3] as TrackId[]).map((id) => {
          const trackData = tracksState[id];
          const effects = trackData.effects;
          const isExpanded = expandedTracks[id];
          const colors = trackThemeColors[id];
          const trackName = trackData.sample ? trackData.sample.name : `Spur ${id + 1}`;

          // Count active effects for summary badges
          const activeFXCount = [
            effects.bitcrusherActive,
            effects.delayActive,
            effects.reverbActive,
          ].filter(Boolean).length + (effects.filterCutoff < 19000 || effects.filterCutoff > 100 ? 1 : 0);

          return (
            <div 
              key={id}
              className={`border rounded-lg transition-all overflow-hidden bg-slate-900/10 ${colors.border} ${
                isExpanded ? 'bg-slate-950/40 p-1 border-slate-700/50' : 'hover:bg-slate-900/25'
              }`}
              id={`multi-fx-track-${id}`}
            >
              {/* Header block with interactive actions */}
              <div 
                onClick={() => toggleExpand(id)}
                className={`flex items-center justify-between p-3 cursor-pointer select-none ${colors.bg}`}
              >
                <div className="flex items-center gap-3">
                  <span className={`w-2.5 h-2.5 rounded-full ${colors.bar} ${trackData.sample ? 'animate-pulse' : 'opacity-40'}`} />
                  <span className={`text-xs font-bold leading-none uppercase tracking-widest ${colors.text}`}>
                    SPUR {id + 1}
                  </span>
                  <span className="text-xs text-slate-250 font-bold ml-1 truncate max-w-[200px] md:max-w-xs">
                    {trackName}
                  </span>
                </div>

                <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                  {/* Status indicators of active effects */}
                  <div className="hidden sm:flex items-center gap-1.5 text-[8px] font-mono select-none">
                    <span className={`px-1.5 py-0.5 rounded border border-slate-800/80 ${effects.filterCutoff < 19000 || effects.filterCutoff > 100 ? 'text-cyan-400 bg-cyan-950/30' : 'text-slate-600 bg-slate-950/20'}`}>
                      FIL
                    </span>
                    <span className={`px-1.5 py-0.5 rounded border border-slate-800/80 ${effects.bitcrusherActive ? 'text-red-400 bg-red-950/30' : 'text-slate-600 bg-slate-950/20'}`}>
                      BC
                    </span>
                    <span className={`px-1.5 py-0.5 rounded border border-slate-800/80 ${effects.delayActive ? 'text-orange-400 bg-orange-950/30' : 'text-slate-600 bg-slate-950/20'}`}>
                      DLY
                    </span>
                    <span className={`px-1.5 py-0.5 rounded border border-slate-800/80 ${effects.reverbActive ? 'text-indigo-400 bg-indigo-950/30' : 'text-slate-600 bg-slate-950/20'}`}>
                      REV
                    </span>
                  </div>

                  {/* Volume visual bar */}
                  <div className="flex items-center gap-1 text-[9px] font-mono text-slate-500">
                    <Volume2 className="w-3 h-3 text-slate-400" />
                    <span>{Math.round(effects.volume * 100)}%</span>
                  </div>

                  {/* Collapsible Trigger button */}
                  <button 
                    onClick={() => toggleExpand(id)}
                    className="p-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 transition-all cursor-pointer"
                  >
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Collapsible Content Area */}
              {isExpanded && (
                <div className="p-4 grid grid-cols-1 md:grid-cols-4 gap-4 border-t border-slate-900 bg-slate-950/30">
                  
                  {/* Module 1: RESONANT FILTER */}
                  <div className="bg-slate-900/40 border border-slate-850 rounded-lg p-3.5 flex flex-col justify-between" id={`fx-module-filter-${id}`}>
                    <div>
                      <div className="flex items-center justify-between mb-3 border-b border-slate-850 pb-1.5">
                        <span className="text-xs font-bold text-slate-350 tracking-wide flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-cyan-500" />
                          1. FILTER
                        </span>
                        <span className="text-[9px] font-mono text-slate-500">BIQUAD</span>
                      </div>

                      {/* Filter Type Radio Selector */}
                      <div className="grid grid-cols-3 gap-1 mb-4">
                        {(['lowpass', 'highpass', 'bandpass'] as const).map((type) => (
                          <button
                            key={type}
                            onClick={() => onUpdateEffects(id, { filterType: type })}
                            className={`py-1 rounded text-[10px] font-mono uppercase tracking-tight transition-all cursor-pointer ${
                              effects.filterType === type
                                ? 'bg-cyan-500 text-slate-900 font-bold'
                                : 'bg-slate-950 text-slate-500 hover:text-slate-350'
                            }`}
                          >
                            {type.substring(0, 4)}
                          </button>
                        ))}
                      </div>

                      {/* Cutoff parameter */}
                      <div className="mb-3.5">
                        <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1">
                          <span>CUTOFF</span>
                          <span className="text-cyan-400 font-bold">{effects.filterCutoff} Hz</span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={freqToLog(effects.filterCutoff)}
                          onChange={(e) => onUpdateEffects(id, { filterCutoff: logToFreq(parseFloat(e.target.value)) })}
                          className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                        />
                      </div>

                      {/* Resonance parameter */}
                      <div>
                        <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1">
                          <span>RESONANCE</span>
                          <span className="text-cyan-400 font-bold">Q: {effects.filterReso.toFixed(1)}</span>
                        </div>
                        <input
                          type="range"
                          min="0.1"
                          max="20"
                          step="0.1"
                          value={effects.filterReso}
                          onChange={(e) => onUpdateEffects(id, { filterReso: parseFloat(e.target.value) })}
                          className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Module 2: BITCRUSHER ROUTER */}
                  <div className="bg-slate-900/40 border border-slate-850 rounded-lg p-3.5 flex flex-col justify-between" id={`fx-module-bitcrusher-${id}`}>
                    <div>
                      <div className="flex items-center justify-between mb-3 border-b border-slate-850 pb-1.5">
                        <span className="text-xs font-bold text-slate-355 tracking-wide flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${effects.bitcrusherActive ? 'bg-red-500 animate-pulse' : 'bg-slate-650'}`} />
                          2. BITCRUSHER
                        </span>
                        <button
                          onClick={() => onUpdateEffects(id, { bitcrusherActive: !effects.bitcrusherActive })}
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase transition-all cursor-pointer ${
                            effects.bitcrusherActive ? 'bg-red-500 text-slate-950' : 'bg-slate-950 text-slate-500 hover:text-slate-350'
                          }`}
                        >
                          {effects.bitcrusherActive ? 'ON' : 'BYPASS'}
                        </button>
                      </div>

                      <div className={`transition-opacity ${effects.bitcrusherActive ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
                        {/* Bit Depth */}
                        <div className="mb-3.5">
                          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1">
                            <span>RESOLUTION</span>
                            <span className="text-red-400 font-bold">{effects.bitcrusherBits} bit</span>
                          </div>
                          <input
                            type="range"
                            min="2"
                            max="16"
                            step="1"
                            value={effects.bitcrusherBits}
                            onChange={(e) => onUpdateEffects(id, { bitcrusherBits: parseInt(e.target.value) })}
                            className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-red-400"
                          />
                        </div>

                        {/* Downsampler */}
                        <div>
                          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1">
                            <span>DOWNSAMPLE</span>
                            <span className="text-red-400 font-bold">{Math.round(effects.bitcrusherRate * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min="0.02"
                            max="1.0"
                            step="0.02"
                            value={effects.bitcrusherRate}
                            onChange={(e) => onUpdateEffects(id, { bitcrusherRate: parseFloat(e.target.value) })}
                            className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-red-400"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Module 3: TAPE DELAY */}
                  <div className="bg-slate-900/40 border border-slate-850 rounded-lg p-3.5 flex flex-col justify-between" id={`fx-module-delay-${id}`}>
                    <div>
                      <div className="flex items-center justify-between mb-3 border-b border-slate-850 pb-1.5">
                        <span className="text-xs font-bold text-slate-350 tracking-wide flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${effects.delayActive ? 'bg-orange-500 animate-pulse' : 'bg-slate-650'}`} />
                          3. DELAY
                        </span>
                        <button
                          onClick={() => onUpdateEffects(id, { delayActive: !effects.delayActive })}
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase transition-all cursor-pointer ${
                            effects.delayActive ? 'bg-orange-500 text-slate-950' : 'bg-slate-950 text-slate-500 hover:text-slate-350'
                          }`}
                        >
                          {effects.delayActive ? 'ON' : 'BYPASS'}
                        </button>
                      </div>

                      <div className={`transition-opacity ${effects.delayActive ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
                        {/* Delay Time */}
                        <div className="mb-3.5">
                          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1">
                            <span>TIME (Synchronisiert)</span>
                            <span className="text-orange-400 font-bold">{(effects.delayTime).toFixed(2)}s</span>
                          </div>
                          <input
                            type="range"
                            min="0.05"
                            max="2.0"
                            step="0.01"
                            value={effects.delayTime}
                            disabled={true}
                            className="w-full h-1 bg-slate-850 rounded-lg appearance-none cursor-not-allowed accent-orange-400"
                            title="Wird automatisch synchron zur MIDI-Clock eingestellt"
                          />
                        </div>

                        {/* Delay Feedback */}
                        <div className="mb-3.5">
                          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1">
                            <span>FEEDBACK</span>
                            <span className="text-orange-400 font-bold">{Math.round(effects.delayFeedback * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="0.95"
                            step="0.01"
                            value={effects.delayFeedback}
                            onChange={(e) => onUpdateEffects(id, { delayFeedback: parseFloat(e.target.value) })}
                            className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-400"
                          />
                        </div>

                        {/* Delay Mix */}
                        <div>
                          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1">
                            <span>WET/DRY MIX</span>
                            <span className="text-orange-400 font-bold">{Math.round(effects.delayMix * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.01"
                            value={effects.delayMix}
                            onChange={(e) => onUpdateEffects(id, { delayMix: parseFloat(e.target.value) })}
                            className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-400"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Module 4: REVERB SPACE */}
                  <div className="bg-slate-900/40 border border-slate-850 rounded-lg p-3.5 flex flex-col justify-between" id={`fx-module-reverb-${id}`}>
                    <div>
                      <div className="flex items-center justify-between mb-3 border-b border-slate-850 pb-1.5">
                        <span className="text-xs font-bold text-slate-350 tracking-wide flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${effects.reverbActive ? 'bg-indigo-500 animate-pulse' : 'bg-slate-650'}`} />
                          4. REVERB
                        </span>
                        <button
                          onClick={() => onUpdateEffects(id, { reverbActive: !effects.reverbActive })}
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase transition-all cursor-pointer ${
                            effects.reverbActive ? 'bg-indigo-500 text-slate-950' : 'bg-slate-950 text-slate-500 hover:text-slate-355'
                          }`}
                        >
                          {effects.reverbActive ? 'ON' : 'BYPASS'}
                        </button>
                      </div>

                      <div className={`transition-opacity ${effects.reverbActive ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
                        {/* Space Size */}
                        <div className="mb-3.5">
                          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1">
                            <span>SPACE DECAY</span>
                            <span className="text-indigo-400 font-bold">{Math.round(effects.reverbSize * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min="0.1"
                            max="1.0"
                            step="0.01"
                            value={effects.reverbSize}
                            onChange={(e) => onUpdateEffects(id, { reverbSize: parseFloat(e.target.value) })}
                            className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-400"
                          />
                        </div>

                        {/* Wet mix */}
                        <div>
                          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1">
                            <span>WET/DRY MIX</span>
                            <span className="text-indigo-400 font-bold">{Math.round(effects.reverbMix * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.01"
                            value={effects.reverbMix}
                            onChange={(e) => onUpdateEffects(id, { reverbMix: parseFloat(e.target.value) })}
                            className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-400"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
