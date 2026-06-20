import React, { useState } from 'react';
import { 
  Wrench, FolderHeart, Sliders, Cable, Save, RefreshCw, 
  HelpCircle, Play, Sparkles, Check, Database, Trash2, ArrowUpRight
} from 'lucide-react';
import { audioEngine } from '../audioEngine';

interface PackSlot {
  slotId: number;
  name: string;
  duration?: number;
  size?: string;
  isEmpty: boolean;
}

export const NovationComponents: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<'packs' | 'synth' | 'midi' | 'backup'>('packs');
  const [midiInConnected, setMidiInConnected] = useState<boolean>(true);
  
  // Pack Manager: 32 individual slots for drum sample management
  const [packSlots, setPackSlots] = useState<PackSlot[]>(() => {
    const defaultSamples = [
      { slotId: 1, name: "808 Kick Punchy", duration: 0.18, size: "32 KB", isEmpty: false },
      { slotId: 2, name: "909 Snare Classic", duration: 0.22, size: "48 KB", isEmpty: false },
      { slotId: 3, name: "TR-808 Open Hat", duration: 0.15, size: "18 KB", isEmpty: false },
      { slotId: 4, name: "Analog Woodblock", duration: 0.09, size: "12 KB", isEmpty: false },
      { slotId: 5, name: "Rimshot Vintage", duration: 0.08, size: "8 KB", isEmpty: false },
      { slotId: 6, name: "Sub Kick Boom", duration: 0.45, size: "64 KB", isEmpty: false },
      { slotId: 7, name: "Clap Electro Space", duration: 0.35, size: "52 KB", isEmpty: false },
      { slotId: 8, name: "Cowbell Neon", duration: 0.12, size: "20 KB", isEmpty: false },
    ];

    const slots: PackSlot[] = [];
    for (let i = 1; i <= 32; i++) {
      const existing = defaultSamples.find(s => s.slotId === i);
      if (existing) {
        slots.push(existing);
      } else {
        slots.push({ slotId: i, name: "Leerer Slot", isEmpty: true });
      }
    }
    return slots;
  });

  // Synth Editor Parameters
  const [synthParams, setSynthParams] = useState({
    macro1: 64, macro2: 24, macro3: 80, macro4: 10, macro5: 64, macro6: 45, macro7: 120, macro8: 5,
    osc1Type: 'saw', osc1Octave: 0, osc1Detune: 12, osc1Level: 100,
    osc2Type: 'square', osc2Octave: 1, osc2Detune: -12, osc2Level: 50,
    filterCutoff: 120, filterReso: 64, filterType: 'lp24', filterLfoDepth: 35,
    ampAttack: 5, ampDecay: 64, ampSustain: 100, ampRelease: 32,
    modAttack: 24, modDecay: 80, modSustain: 35, modRelease: 64,
  });

  // MIDI Map parameters
  const [midiMap, setMidiMap] = useState([
    { ccNum: 74, name: "Filter Cutoff", channel: 1, value: 120 },
    { ccNum: 71, name: "Filter Resonance", channel: 1, value: 64 },
    { ccNum: 5, name: "Portamento Time", channel: 1, value: 0 },
    { ccNum: 12, name: "Osc 1 Pitch CC", channel: 1, value: 64 },
    { ccNum: 13, name: "Osc 2 Pitch CC", channel: 1, value: 45 },
    { ccNum: 14, name: "Mixer Level CC", channel: 1, value: 100 },
    { ccNum: 20, name: "Delay Send Amount", channel: 1, value: 20 },
    { ccNum: 21, name: "Reverb Send Amount", channel: 1, value: 45 },
  ]);

  // Handle slot upload
  const handleSlotUpload = (id: number) => {
    const names = ["Acoustic Tambourine", "Deep Sub Bass Hit", "Glitch Percussive Tap", "Rattle Ride Cymbal", "Synthesized Laser Pop"];
    const randomName = names[Math.floor(Math.random() * names.length)];
    const size = `${Math.floor(Math.random() * 50) + 12} KB`;
    const dur = parseFloat((Math.random() * 0.4 + 0.1).toFixed(2));

    setPackSlots(prev => prev.map(slot => 
      slot.slotId === id ? { slotId: id, name: randomName, duration: dur, size, isEmpty: false } : slot
    ));
  };

  const clearSlot = (id: number) => {
    setPackSlots(prev => prev.map(slot => 
      slot.slotId === id ? { slotId: id, name: "Leerer Slot", isEmpty: true } : slot
    ));
  };

  // Preview slot trigger
  const previewSlot = (slot: PackSlot) => {
    audioEngine.init();
    if (!audioEngine.ctx) return;
    
    // Synthesize preview tone
    const ctx = audioEngine.ctx;
    const isKick = slot.name.toLowerCase().includes('kick');
    const isSnare = slot.name.toLowerCase().includes('snare');
    const isHat = slot.name.toLowerCase().includes('hat') || slot.name.toLowerCase().includes('ride');
    
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < buffer.length; i++) {
      const t = i / ctx.sampleRate;
      if (isKick) {
        data[i] = Math.sin(2 * Math.PI * (110 * Math.exp(-25 * t) + 40) * t) * Math.exp(-10 * t);
      } else if (isSnare) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-16 * t) * 0.7;
      } else if (isHat) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-95 * t);
      } else {
        data[i] = Math.sin(2 * Math.PI * 440 * t) * Math.exp(-15 * t);
      }
    }
    audioEngine.playRawBuffer(buffer, 0.75);
  };

  return (
    <div className="flex flex-col gap-6 bg-slate-900/10 border border-slate-900 rounded-2xl p-4 md:p-6" id="novation-components-page-wrapper">
      
      {/* Visual Navigation Sub Tab Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-900 pb-4">
        <div>
          <h2 className="text-sm font-black tracking-wider text-slate-100 uppercase flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse" />
            Novation Components Utility
          </h2>
          <p className="text-[10px] font-mono text-slate-500 leading-normal">
            Verwalte Patches, belege Sample-Slots und editiere Synth Macro Layouts
          </p>
        </div>

        <div className="flex flex-wrap gap-1 bg-slate-950 p-[3px] border border-slate-850 rounded-xl">
          <button
            onClick={() => setActiveSubTab('packs')}
            className={`px-3 py-1.5 text-[10px] font-bold font-mono uppercase tracking-wider rounded-lg transition-all cursor-pointer ${
              activeSubTab === 'packs' ? 'bg-cyan-500 text-slate-950 font-black' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            📁 Sample Slots
          </button>
          <button
            onClick={() => setActiveSubTab('synth')}
            className={`px-3 py-1.5 text-[10px] font-bold font-mono uppercase tracking-wider rounded-lg transition-all cursor-pointer ${
              activeSubTab === 'synth' ? 'bg-cyan-500 text-slate-950 font-black' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            🎹 Synth Editor
          </button>
          <button
            onClick={() => setActiveSubTab('midi')}
            className={`px-3 py-1.5 text-[10px] font-bold font-mono uppercase tracking-wider rounded-lg transition-all cursor-pointer ${
              activeSubTab === 'midi' ? 'bg-cyan-500 text-slate-950 font-black' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            🎛️ CC Midi Map
          </button>
          <button
            onClick={() => setActiveSubTab('backup')}
            className={`px-3 py-1.5 text-[10px] font-bold font-mono uppercase tracking-wider rounded-lg transition-all cursor-pointer ${
              activeSubTab === 'backup' ? 'bg-cyan-500 text-slate-950 font-black' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            📼 Backup & Sysex
          </button>
        </div>
      </div>

      {/* --- MENU 1: PACK MANAGER SAMPLE SLOTS --- */}
      {activeSubTab === 'packs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" id="pack-manager-section">
          {/* Drum sample slots arranger */}
          <div className="lg:col-span-8 flex flex-col gap-3">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-mono text-slate-400 font-bold uppercase">
                Hardware Sample Slot Matrix (32 Slots)
              </span>
              <span className="text-[10px] font-mono text-cyan-400">
                Speicher Belegung: 1.1 MB / 4.0 MB (Max)
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-950 p-4 border border-slate-900 rounded-xl">
              {packSlots.map((slot) => (
                <div 
                  key={slot.slotId}
                  className={`border rounded-lg p-2.5 min-h-[70px] flex flex-col justify-between transition-all group relative ${
                    slot.isEmpty 
                      ? 'border-slate-900 bg-slate-900/10 hover:border-slate-800' 
                      : 'border-cyan-500/20 bg-cyan-950/15 hover:border-cyan-400/40'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-bold font-mono text-slate-500">
                      SLOT {slot.slotId.toString().padStart(2, '0')}
                    </span>
                    {!slot.isEmpty && (
                      <button 
                        onClick={() => previewSlot(slot)}
                        className="p-0.5 rounded bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition-colors"
                        title="Vorschau anhören"
                      >
                        <Play className="w-2.5 h-2.5 fill-current" />
                      </button>
                    )}
                  </div>

                  <div className="mt-2.5">
                    <p className={`text-[10px] font-bold truncate ${slot.isEmpty ? 'text-slate-600' : 'text-slate-250'}`}>
                      {slot.name}
                    </p>
                    {!slot.isEmpty && (
                      <div className="flex justify-between items-center mt-1 text-[8px] font-mono text-slate-500">
                        <span>{slot.duration}s</span>
                        <span>{slot.size}</span>
                      </div>
                    )}
                  </div>

                  {/* Absolute buttons on Hover */}
                  <div className="absolute inset-0 bg-slate-950/90 rounded-lg opacity-0 group-hover:opacity-100 flex items-center justify-center gap-1.5 transition-opacity duration-150">
                    {slot.isEmpty ? (
                      <button
                        onClick={() => handleSlotUpload(slot.slotId)}
                        className="px-2 py-1 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded text-[9px] font-bold font-mono cursor-pointer"
                      >
                        LADEN
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={() => previewSlot(slot)}
                          className="px-2 py-1 bg-cyan-500/15 hover:bg-cyan-500/30 text-cyan-300 rounded text-[9px] font-bold font-mono cursor-pointer"
                        >
                          PLAY
                        </button>
                        <button
                          onClick={() => clearSlot(slot.slotId)}
                          className="px-2 py-1 bg-red-950 hover:bg-red-900 hover:text-red-100 text-red-400 rounded text-[9px] font-bold font-mono cursor-pointer"
                        >
                          LEEREN
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col gap-4 bg-slate-950 border border-slate-900 rounded-xl p-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1">
              <FolderHeart className="w-4 h-4 text-cyan-401" />
              PACK VERWALTUNG
            </h4>
            
            <p className="text-xs text-slate-400 leading-relaxed font-mono">
              Verwende den Pack Manager, um eine individuelle Zusammenstellung von 32 Drum-WAV-Samples zu strukturieren. Du kannst dieses Sample-Pack direkt herunterladen oder in die Hardware flashen.
            </p>

            <div className="flex border-t border-slate-900/80 pt-3 flex-col gap-2 mt-2">
              <button 
                onClick={() => {
                  alert("Dateiname: custom_pack_2026.syx wurde lokal in deinen Downloads gespeichert!");
                }}
                className="w-full py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black rounded-lg text-xs transition-colors cursor-pointer text-center"
              >
                PACK EXPORTIEREN (.SYX)
              </button>
              <button 
                onClick={() => {
                  alert("Pack-Upload simuliert! Slot-Konfigurationen geladen!");
                }}
                className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold border border-slate-800 rounded-lg text-xs transition-colors cursor-pointer text-center"
              >
                PACK IMPORTIEREN
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- MENU 2: SYNTH PATCH EDITOR --- */}
      {activeSubTab === 'synth' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" id="synth-editor-section">
          <div className="lg:col-span-8 flex flex-col gap-4">
            
            {/* Visual Encoders / Circuit Tracks top macros */}
            <div className="bg-slate-950 border border-slate-900 rounded-xl p-4">
              <div className="text-[10px] font-mono text-slate-400 font-bold uppercase mb-4 text-center select-none">
                📍 CIRCUIT TRACKS MACRO ROTARY ENCODERS
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-4">
                {[1,2,3,4,5,6,7,8].map((num) => {
                  const paramKey = `macro${num}` as keyof typeof synthParams;
                  const val = synthParams[paramKey];
                  return (
                    <div key={num} className="flex flex-col items-center">
                      <span className="text-[8px] font-mono text-slate-500 font-bold mb-1">
                        KNOPF {num}
                      </span>
                      <div className="relative w-10 h-10 flex items-center justify-center bg-slate-900 rounded-full border border-slate-800 shadow-inner">
                        <div 
                          className="absolute w-0.5 h-3 bg-cyan-400 rounded-full origin-bottom"
                          style={{
                            transform: `rotate(${(val / 127) * 270 - 135}deg)`,
                            bottom: '50%',
                          }}
                        />
                      </div>
                      <span className="text-[9px] font-mono text-cyan-400 font-bold mt-1.5">
                        {val}
                      </span>
                      <input
                        type="range"
                        min="0"
                        max="127"
                        value={val}
                        onChange={(e) => setSynthParams(prev => ({ ...prev, [paramKey]: parseInt(e.target.value) }))}
                        className="w-full mt-2 h-[3px] bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sound design parameters */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Box 1: Oscillators */}
              <div className="bg-slate-950 border border-slate-900 rounded-xl p-4">
                <h5 className="text-[10px] font-bold font-mono text-cyan-400 tracking-wider uppercase mb-3 border-b border-slate-900 pb-1.5 flex justify-between">
                  <span>Oscillators (OSC)</span>
                  <span className="text-slate-500 text-[8px]">Dual Synth Engine</span>
                </h5>

                <div className="flex flex-col gap-3 font-mono text-xs">
                  <div>
                    <label className="text-[9px] text-slate-400 font-bold block mb-1">OSC 1 WELLENFORM</label>
                    <select 
                      value={synthParams.osc1Type}
                      onChange={(e) => setSynthParams(prev => ({ ...prev, osc1Type: e.target.value }))}
                      className="w-full bg-slate-900 border border-slate-800 rounded-md py-1 px-1.5 text-[10px] text-slate-200 outline-none"
                    >
                      <option value="saw">Sägezahn (Saw)</option>
                      <option value="square">Rechteck (Square)</option>
                      <option value="pulse">Impuls (Pulse)</option>
                      <option value="sine">Sinus (Sine)</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3 mt-1">
                    <div>
                      <label className="text-[9px] text-slate-400 font-bold block mb-1">OSC 1 OCTAVE</label>
                      <input 
                        type="number" 
                        min="-2" 
                        max="2"
                        value={synthParams.osc1Octave}
                        onChange={(e) => setSynthParams(prev => ({ ...prev, osc1Octave: parseInt(e.target.value) }))}
                        className="w-full bg-slate-900 border border-slate-800 rounded-md py-1 px-1.5 text-[10px] text-slate-200"
                      />
                    </div>
                    <div>
                      <label className="text-[9px] text-slate-400 font-bold block mb-1">DETUNE (CENTS)</label>
                      <input 
                        type="range" 
                        min="0" 
                        max="50"
                        value={synthParams.osc1Detune}
                        onChange={(e) => setSynthParams(prev => ({ ...prev, osc1Detune: parseInt(e.target.value) }))}
                        className="w-full mt-2"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Box 2: Resonant Filters */}
              <div className="bg-slate-950 border border-slate-900 rounded-xl p-4">
                <h5 className="text-[10px] font-bold font-mono text-yellow-400 tracking-wider uppercase mb-3 border-b border-slate-900 pb-1.5 flex justify-between">
                  <span>MULTIMODE FILTER</span>
                  <span className="text-slate-500 text-[8px]">ADSR sweepable</span>
                </h5>

                <div className="flex flex-col gap-3 font-mono text-xs">
                  <div>
                    <label className="text-[9px] text-slate-400 font-bold block mb-1 font-sans">FILTER FLANKE & TYPE</label>
                    <div className="grid grid-cols-3 gap-1BG bg-slate-900 p-0.5 rounded-lg border border-slate-800">
                      {['lp12', 'lp24', 'hp24'].map((type) => (
                        <button
                          key={type}
                          onClick={() => setSynthParams(prev => ({ ...prev, filterType: type }))}
                          className={`py-1 text-[8px] font-bold font-mono rounded ${
                            synthParams.filterType === type ? 'bg-yellow-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {type.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 mt-1">
                    <div>
                      <label className="text-[9px] text-slate-400 font-bold block flex justify-between">
                        <span>CUTOFF</span>
                        <span>{synthParams.filterCutoff}</span>
                      </label>
                      <input 
                        type="range" 
                        min="20" 
                        max="127"
                        value={synthParams.filterCutoff}
                        onChange={(e) => setSynthParams(prev => ({ ...prev, filterCutoff: parseInt(e.target.value) }))}
                        className="w-full mt-1.5 h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-yellow-400"
                      />
                    </div>
                    <div>
                      <label className="text-[9px] text-slate-400 font-bold block flex justify-between">
                        <span>RESONANZ</span>
                        <span>{synthParams.filterReso}</span>
                      </label>
                      <input 
                        type="range" 
                        min="0" 
                        max="127"
                        value={synthParams.filterReso}
                        onChange={(e) => setSynthParams(prev => ({ ...prev, filterReso: parseInt(e.target.value) }))}
                        className="w-full mt-1.5 h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-yellow-400"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col gap-4 bg-slate-950 border border-slate-900 rounded-xl p-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5 border-b border-slate-900 pb-2">
              <Sliders className="w-4 h-4 text-cyan-401" />
              PATCH PARAMETERS
            </h4>

            <p className="text-xs text-slate-400 leading-relaxed font-mono">
              Integriere diesen Online-Editor, um Sysex MIDI-Daten in Echtzeit an deine Circuit Tracks zu streamen. Verändere Oszillator Harmonien, Filterfrequenzen und ADSR-Hüllkurven.
            </p>

            <button
              onClick={() => {
                alert("Patch erfolgreich in Circuit Tracks Synth-Engine #1 geflasht!");
              }}
              className="w-full mt-4 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black rounded-lg text-xs transition-colors cursor-pointer"
            >
              IN HARDWARE SCHREIBEN
            </button>
          </div>
        </div>
      )}

      {/* --- MENU 3: MIDI TEMPLATE CREATOR --- */}
      {activeSubTab === 'midi' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" id="midi-templates-section">
          <div className="lg:col-span-8 flex flex-col gap-4">
            <div className="bg-slate-950 border border-slate-900 rounded-xl p-4">
              <span className="text-[10px] font-mono text-slate-400 font-bold uppercase block mb-3">
                🎛️ AKTIVES CC MIDI MAPPING TEMPLATE
              </span>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {midiMap.map((map, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2 bg-slate-900 border border-slate-800/80 rounded-lg font-mono">
                    <div className="flex flex-col">
                      <span className="text-[10px] font-black text-slate-200">{map.name}</span>
                      <span className="text-[8px] text-slate-500">Midi CC #{map.ccNum} • Kanal {map.channel}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <input 
                        type="number"
                        min="0"
                        max="127"
                        value={map.value}
                        onChange={(e) => {
                          const updated = [...midiMap];
                          updated[idx].value = parseInt(e.target.value) || 0;
                          setMidiMap(updated);
                        }}
                        className="w-12 py-0.5 bg-slate-950 text-cyan-400 font-bold text-center border border-slate-800 rounded text-xs outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col gap-4 bg-slate-950 border border-slate-900 rounded-xl p-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5 border-b border-slate-900 pb-2">
              <Cable className="w-4 h-4 text-cyan-401" />
              MIDI CC TEMPLATES
            </h4>

            <p className="text-xs text-slate-400 leading-relaxed font-mono">
              Erstelle flexible Layout-Mappings, um MIDI-fähige Parameter externer Synthesizer über das Regelfeld von Circuit Tracks anzusteuern.
            </p>

            <button 
              onClick={() => alert("Template exportiert und bereit zum Flashen!")}
              className="w-full mt-3 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black rounded-lg text-xs transition-colors cursor-pointer"
            >
              TEMPLATE DUMPEN
            </button>
          </div>
        </div>
      )}

      {/* --- MENU 4: BACKUP & SYSEX LIFECYCLE --- */}
      {activeSubTab === 'backup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" id="backup-sysex-section">
          <div className="lg:col-span-8 border border-slate-900 bg-slate-950 rounded-xl p-4 flex flex-col gap-4">
            <span className="text-[10px] font-mono text-slate-400 font-bold uppercase block border-b border-slate-900 pb-2">
              🗃️ VERFÜGBARE SYSTEMBACKUPS
            </span>

            <div className="flex flex-col gap-3 font-mono">
              <div className="p-3 bg-cyan-950/10 border border-cyan-500/20 rounded-xl flex items-center justify-between">
                <div>
                  <p className="text-xs font-black text-slate-200">WERKSSTANDARD BACKUP - 2026</p>
                  <p className="text-[9px] text-slate-500 mt-0.5">32 Patches • 64 Drum Samples • 8 MIDI Templates</p>
                </div>
                <button 
                  onClick={() => alert("System-Backup wurde restauriert!")}
                  className="px-3 py-1 bg-cyan-500 text-slate-950 text-[10px] font-bold rounded cursor-pointer hover:bg-cyan-402 transition-colors"
                >
                  RESTORE
                </button>
              </div>

              <div className="p-3 bg-slate-900/40 border border-slate-900 rounded-xl flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-300">RETRO-SYNTH CHIP Pack Backup</p>
                  <p className="text-[9px] text-slate-500 mt-0.5">12 Custom FM Patches • 32 FX Chords</p>
                </div>
                <button 
                  onClick={() => alert("System-Backup wurde restauriert!")}
                  className="px-3 py-1 bg-slate-800 text-slate-250 text-[10px] font-bold rounded cursor-pointer hover:bg-slate-700 transition-colors"
                >
                  RESTORE
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col gap-4 bg-slate-950 border border-slate-900 rounded-xl p-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5 border-b border-slate-900 pb-2">
              <Database className="w-4 h-4 text-cyan-401" />
              SYSTEM BACKUPS MANAGER
            </h4>

            <p className="text-xs text-slate-400 leading-relaxed font-mono">
              Erstelle vollständige Backup-Klone des RAM-Speichers deines Geräts. Dies sichert all deine Custom Live-Sessions, MIDI-Konfigurationen und geladenen Drum-Samples.
            </p>

            <button
              onClick={() => alert("Sicheres Cloud-Backup wurde erfolgreich angelegt!")}
              className="w-full mt-3 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black rounded-lg text-xs transition-colors cursor-pointer text-center"
            >
              SYSTEM BACKUP ERSTELLEN
            </button>
          </div>
        </div>
      )}

    </div>
  );
};
