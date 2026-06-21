import React, { useState, useEffect } from 'react';
import { Play, Square, Radio, Cable, Settings, Zap, ArrowLeftRight } from 'lucide-react';
import { MIDIInputDevice, MIDIOutputDevice } from '../types';

interface MidiSyncPanelProps {
  devices: MIDIInputDevice[];
  selectedInputId: string | null;
  onSelectDevice: (id: string | null) => void;
  calculatedBpm: number;
  isPlaying: boolean;
  onTogglePlayback: () => void;
  onInitMidi: () => void;

  // New master/slave configuration props
  outputs: MIDIOutputDevice[];
  selectedOutputId: string | null;
  onSelectOutput: (id: string | null) => void;
  syncMode: 'master' | 'slave';
  onChangeSyncMode: (mode: 'master' | 'slave') => void;
  onChangeBpm: (bpm: number) => void;
  onSyncAllTracks?: () => void;
}

export const MidiSyncPanel: React.FC<MidiSyncPanelProps> = ({
  devices,
  selectedInputId,
  onSelectDevice,
  calculatedBpm,
  isPlaying,
  onTogglePlayback,
  onInitMidi,
  outputs,
  selectedOutputId,
  onSelectOutput,
  syncMode,
  onChangeSyncMode,
  onChangeBpm,
  onSyncAllTracks,
}) => {
  const [pulse, setPulse] = useState(false);
  const [showConfig, setShowConfig] = useState(true);

  // Heartbeat visual pulsing on play
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setPulse(true);
      setTimeout(() => setPulse(false), 80);
    }, 60000 / calculatedBpm); // once per beat

    return () => clearInterval(interval);
  }, [isPlaying, calculatedBpm]);

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-xl p-5 shadow-lg flex flex-col gap-5" id="midi-sync-header">
      {/* Top row: Transport + BPM + Sync Mode Selector */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-5 w-full">
        {/* Play Pause button + Sync State */}
        <div className="flex items-center gap-4">
          <button
            onClick={onTogglePlayback}
            className={`w-14 h-14 rounded-full flex items-center justify-center transition-all shadow-md cursor-pointer shrink-0 ${
              isPlaying
                ? 'bg-red-500 hover:bg-red-600 text-slate-950 shadow-red-500/20'
                : 'bg-green-500 hover:bg-green-600 text-slate-950 shadow-green-500/20'
            }`}
            id="global-playback-btn"
            title={isPlaying ? "Stop" : "Play"}
          >
            {isPlaying ? (
              <Square className="w-5 h-5 fill-slate-950 text-slate-950" />
            ) : (
              <Play className="w-5 h-5 fill-slate-950 text-slate-950 ml-0.5" />
            )}
          </button>

          <div>
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="text-[10px] ui-monospace font-mono text-slate-400 tracking-wider">
                {syncMode === 'master' ? 'APP MASTER CLOCK' : 'SLAVE TO HARDWARE'}
              </span>
              <span className={`w-2 h-2 rounded-full ${isPlaying ? 'bg-emerald-500 animate-pulse' : 'bg-slate-700'}`} />
            </div>
            <div className="flex items-baseline gap-2">
              {syncMode === 'master' ? (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={Math.round(calculatedBpm)}
                    onChange={(e) => onChangeBpm(parseFloat(e.target.value) || 120)}
                    min="40"
                    max="260"
                    className="bg-slate-900 border border-slate-800 text-slate-100 text-2xl font-black font-mono w-20 text-center rounded-lg py-0.5 outline-none focus:border-cyan-500"
                  />
                  <div className="flex flex-col gap-0.5">
                    <button 
                      onClick={() => onChangeBpm(calculatedBpm + 1)}
                      className="text-[9px] font-bold font-mono px-1 py-0.2 bg-slate-900 border border-slate-800 rounded hover:bg-slate-800 text-slate-300"
                    >
                      +
                    </button>
                    <button 
                      onClick={() => onChangeBpm(calculatedBpm - 1)}
                      className="text-[9px] font-bold font-mono px-1 py-0.2 bg-slate-900 border border-slate-800 rounded hover:bg-slate-800 text-slate-300"
                    >
                      -
                    </button>
                  </div>
                </div>
              ) : (
                <h2 className="text-3xl font-black font-mono tracking-tighter text-slate-100" id="bpm-display">
                  {calculatedBpm.toFixed(1)}
                </h2>
              )}
              <span className="text-xs font-bold text-slate-400 font-mono">BPM</span>
            </div>
          </div>

          {/* LED Beat Pulse */}
          <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-slate-900 border border-slate-800/60 ml-2">
            <div
              className={`w-3 h-3 rounded-full transition-all duration-75 ${
                pulse
                  ? 'bg-cyan-400 shadow-md shadow-cyan-400/80 scale-110'
                  : 'bg-slate-800 scale-100'
              }`}
            />
          </div>

          {/* Global Tracks Sync Button */}
          {onSyncAllTracks && (
            <button
              onClick={onSyncAllTracks}
              className="flex items-center gap-1 bg-slate-900 hover:bg-cyan-500 hover:text-slate-950 border border-slate-800 hover:border-cyan-400 font-bold px-3 py-2 rounded-lg text-xs transition-all cursor-pointer ml-3 font-mono text-cyan-400 select-none shadow-sm"
              title="Alle Spuren an das aktuelle Master-Tempo synchronisieren"
            >
              <Zap className="w-3.5 h-3.5" />
              SYNC ALL
            </button>
          )}
        </div>

        {/* Sync Mode Selection [Master / Slave] */}
        <div className="flex flex-col gap-1.5 shrink-0" id="sync-mode-selector">
          <label className="text-[10px] font-mono font-bold text-slate-400 tracking-wider">
            MIDI CLOCK MASTER / SLAVE
          </label>
          <div className="inline-flex bg-slate-900 border border-slate-800 p-1 rounded-xl">
            <button
              onClick={() => onChangeSyncMode('slave')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold font-mono transition-all flex items-center gap-1.5 cursor-pointer ${
                syncMode === 'slave'
                  ? 'bg-cyan-500 text-slate-950 font-black shadow-cyan-500/10 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              SLAVE (Modus Circuit)
            </button>
            <button
              onClick={() => onChangeSyncMode('master')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold font-mono transition-all flex items-center gap-1.5 cursor-pointer ${
                syncMode === 'master'
                  ? 'bg-cyan-500 text-slate-950 font-black shadow-cyan-500/10 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              MASTER (App steuert)
            </button>
          </div>
        </div>
      </div>

      {/* Bottom configuration settings panel */}
      {showConfig && (
        <div className="pt-4 border-t border-slate-900 flex flex-col md:flex-row flex-wrap items-stretch md:items-center justify-between gap-4">
          {/* MIDI Port drop-downs based on selected mode */}
          <div className="flex flex-col md:flex-row gap-4 flex-1">
            {syncMode === 'slave' ? (
              // Slave Mode MIDI Inputs selection
              <div className="flex flex-col gap-1 w-full md:max-w-md">
                <div className="flex items-center gap-1.5 text-slate-400 text-xs font-mono mb-1">
                  <Cable className="w-3.5 h-3.5 text-cyan-400" />
                  <span>MIDI INPUT (Midi Clock Quelle):</span>
                </div>
                {devices.length === 0 ? (
                  <button
                    onClick={onInitMidi}
                    className="flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-850 border border-slate-800 text-slate-300 font-medium px-4 py-2 rounded-lg text-xs transition-all cursor-pointer"
                  >
                    <Radio className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                    MIDI aktivieren
                  </button>
                ) : (
                  <select
                    value={selectedInputId || ''}
                    onChange={(e) => onSelectDevice(e.target.value || null)}
                    className="bg-slate-900 border border-slate-800 text-slate-200 text-xs font-mono rounded-lg px-3 py-2 outline-none w-full cursor-pointer focus:border-cyan-500"
                  >
                    <option value="">-- Keyboard / Hardware Sequencer wählen --</option>
                    {devices.map((device) => (
                      <option key={device.id} value={device.id}>
                        {device.name} ({device.manufacturer || 'Generisch'})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ) : (
              // Master Mode MIDI Outputs selection
              <div className="flex flex-col gap-1 w-full md:max-w-md">
                <div className="flex items-center gap-1.5 text-slate-400 text-xs font-mono mb-1">
                  <Cable className="w-3.5 h-3.5 text-orange-400" />
                  <span>MIDI OUTPUT (Clock an Hardware senden):</span>
                </div>
                {outputs.length === 0 ? (
                  <div className="text-xs text-slate-600 bg-slate-900/40 p-2 rounded-lg border border-slate-850">
                    Keine MIDI-Ausgangsports verfügbar. Schließe ein MIDI-Device an.
                  </div>
                ) : (
                  <select
                    value={selectedOutputId || ''}
                    onChange={(e) => onSelectOutput(e.target.value || null)}
                    className="bg-slate-900 border border-slate-800 text-slate-200 text-xs font-mono rounded-lg px-3 py-2 outline-none w-full cursor-pointer focus:border-orange-500"
                  >
                    <option value="">-- Ziel-Synthesizer / Circuit wählen --</option>
                    {outputs.map((device) => (
                      <option key={device.id} value={device.id}>
                        {device.name} ({device.manufacturer || 'Generisch'})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>

          {/* Quick Info text / setup hint */}
          <div className="text-[11px] leading-relaxed text-slate-500 font-mono border-t md:border-t-0 md:border-l border-slate-900 pt-3 md:pt-0 pl-0 md:pl-4 max-w-sm flex-1">
            {syncMode === 'slave' ? (
              <span>
                <b>Slave Modus:</b> Die App passt sich automatisch dem Tempo (BPM) Deines Hardware-Sequencers (z.B. Novation Circuit) an. Aktiviere Clock/TX am Gerät.
              </span>
            ) : (
              <span>
                <b>Master Modus:</b> Die App erzeugt die Master Midi Clock und übermittelt Start-, Stop- und Clock-Ticks (24 PPQN) an die ausgewählte Hardware.
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
