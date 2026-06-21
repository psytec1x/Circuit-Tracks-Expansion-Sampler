import { useState, useEffect } from 'react';
import { TrackId, EffectParams, SampleMetadata, MidiState } from './types';
import { audioEngine } from './audioEngine';
import { TrackCard } from './components/TrackCard';
import { EffectPanel } from './components/EffectPanel';
import { MidiSyncPanel } from './components/MidiSyncPanel';
import { AuthModal } from './components/AuthModal';
import { PresetsPanel } from './components/PresetsPanel';
import { User as FirebaseUser } from 'firebase/auth';
import { Music, Sliders, Cable, Sparkles, HelpCircle, Volume2 } from 'lucide-react';
import { GridSampler } from './components/GridSampler';
import { NovationComponents } from './components/NovationComponents';
import { HeaderVisualizer } from './components/HeaderVisualizer';

const DEFAULT_EFFECTS: EffectParams = {
  volume: 0.8,
  pan: 0,
  mute: false,
  solo: false,
  loop: true,
  trimStart: 0,
  trimEnd: 1,
  
  filterType: 'lowpass',
  filterCutoff: 20000,
  filterReso: 1,

  bitcrusherActive: false,
  bitcrusherBits: 8,
  bitcrusherRate: 0.2,

  delayActive: false,
  delayTime: 0.3,
  delayFeedback: 0.4,
  delayMix: 0.3,

  reverbActive: false,
  reverbMix: 0.2,
  reverbSize: 0.5,

  eqLow: 0,
  eqMid: 0,
  eqHigh: 0,
  syncActive: false,
  trackBpm: 120,
};

export default function App() {
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  
  // Active page tab: 'mix' | 'pads' | 'components'
  const [activeTab, setActiveTab] = useState<'mix' | 'pads' | 'components'>('mix');
  
  // Global Master Volume state (0.0 to 1.5)
  const [masterVolume, setMasterVolumeState] = useState<number>(0.9);
  
  // Track Active selection for FX panel routing edits (index 0 to 3)
  const [selectedTrackId, setSelectedTrackId] = useState<TrackId>(0);

  // Synchronised state mapping for each track
  const [tracksState, setTracksState] = useState<{
    [key in TrackId]: {
      sample: SampleMetadata | null;
      effects: EffectParams;
      audioBuffer: AudioBuffer | null;
      syncBeats: number;
    }
  }>({
    0: { sample: null, effects: { ...DEFAULT_EFFECTS }, audioBuffer: null, syncBeats: 4 },
    1: { sample: null, effects: { ...DEFAULT_EFFECTS }, audioBuffer: null, syncBeats: 4 },
    2: { sample: null, effects: { ...DEFAULT_EFFECTS }, audioBuffer: null, syncBeats: 4 },
    3: { sample: null, effects: { ...DEFAULT_EFFECTS }, audioBuffer: null, syncBeats: 4 },
  });

  // Track playback rendering progress points (0 to 1)
  const [trackProgresses, setTrackProgresses] = useState<{ [key in TrackId]: number }>({
    0: 0,
    1: 0,
    2: 0,
    3: 0,
  });

  // Midi Hardware Sync Configurations
  const [midiState, setMidiState] = useState<MidiState>({
    inputs: [],
    selectedInputId: null,
    outputs: [],
    selectedOutputId: null,
    syncMode: 'slave',
    syncActive: false,
    isPlaying: false,
    currentBpm: 120,
    isClockSynced: false,
  });

  // Solo State checking
  const anySoloActive = tracksState[0].effects.solo || 
                        tracksState[1].effects.solo || 
                        tracksState[2].effects.solo || 
                        tracksState[3].effects.solo;

  // React initialization: hook up Low latency Web Audio and Midi listeners
  useEffect(() => {
    // Wait for user gesture or activate immediately
    audioEngine.initMIDI();

    audioEngine.setBpmCallback((bpm) => {
      setMidiState((prev) => ({ ...prev, currentBpm: bpm, isClockSynced: true }));
    });

    audioEngine.setMidiDevicesCallback((inputs, outputs, selectedInputId, selectedOutputId) => {
      setMidiState((prev) => ({
        ...prev,
        inputs,
        outputs,
        selectedInputId: prev.selectedInputId || selectedInputId,
        selectedOutputId: prev.selectedOutputId || selectedOutputId,
      }));
    });

    audioEngine.setPlaybackStateCallback((playing) => {
      setMidiState((prev) => ({ ...prev, isPlaying: playing }));
    });

    audioEngine.setTrackProgressCallback((trackId, progress) => {
      setTrackProgresses((prev) => ({ ...prev, [trackId]: progress }));
    });

    // Check periodically for loaded samples in engine on startup (loaded from IndexedDB)
    const checkPersistedSamples = setInterval(() => {
      let updated = false;
      const nextState = { ...tracksState };
      
      for (const trackId of [0, 1, 2, 3] as TrackId[]) {
        const metadata = audioEngine.getTrackMetadata(trackId);
        const buffer = audioEngine.getTrackWaveformBuffer(trackId);
        if (metadata && !nextState[trackId].sample) {
          nextState[trackId].sample = metadata;
          nextState[trackId].audioBuffer = buffer;
          nextState[trackId].effects = audioEngine.getTrackEffects(trackId) || DEFAULT_EFFECTS;
          updated = true;
        }
      }

      if (updated) {
        setTracksState(nextState);
      }
    }, 1000);

    return () => {
      clearInterval(checkPersistedSamples);
    };
  }, []);

  const handleSelectMidiDevice = (id: string | null) => {
    audioEngine.selectMidiInput(id);
    setMidiState((prev) => ({ ...prev, selectedInputId: id }));
  };

  const handleSelectMidiOutput = (id: string | null) => {
    audioEngine.selectMidiOutput(id);
    setMidiState((prev) => ({ ...prev, selectedOutputId: id }));
  };

  const handleSelectSyncMode = (mode: 'master' | 'slave') => {
    audioEngine.setSyncMode(mode);
    setMidiState((prev) => ({ ...prev, syncMode: mode }));
  };

  const handleChangeMasterBpm = (bpm: number) => {
    audioEngine.setBpm(bpm);
    setMidiState((prev) => ({ ...prev, currentBpm: bpm }));
  };

  const handleMasterVolumeChange = (volume: number) => {
    audioEngine.setMasterVolume(volume);
    setMasterVolumeState(volume);
  };

  const handleUploadSample = async (trackId: TrackId, file: File) => {
    let storageUrl: string | undefined = undefined;
    let uploadFailed = false;

    if (currentUser) {
      try {
        const { ref, uploadBytes, getDownloadURL } = await import('firebase/storage');
        const { storage } = await import('./firebase');
        
        const cleanFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const storagePath = `users/${currentUser.uid}/tracks/track_${trackId}_${Date.now()}_${cleanFileName}`;
        const storageRef = ref(storage, storagePath);

        const snapshot = await uploadBytes(storageRef, file);
        storageUrl = await getDownloadURL(snapshot.ref);
      } catch (storageErr) {
        console.error("Firebase Storage Upload failed, using offline playback:", storageErr);
        uploadFailed = true;
      }
    }

    try {
      const metadata = await audioEngine.setTrackSample(trackId, file);
      
      if (storageUrl) {
        metadata.storageUrl = storageUrl;
        const extTrack = (audioEngine as any).tracks?.[trackId];
        if (extTrack && extTrack.metadata) {
          extTrack.metadata.storageUrl = storageUrl;
        }
      }

      const buffer = audioEngine.getTrackWaveformBuffer(trackId);
      
      setTracksState((prev) => ({
        ...prev,
        [trackId]: {
          ...prev[trackId],
          sample: {
            ...metadata,
            storageUrl,
          },
          audioBuffer: buffer,
        }
      }));

      if (uploadFailed) {
        console.warn("Sample wurde lokal erfolgreich geladen, aber Cloud-Speicher war nicht erreichbar.");
      }
    } catch (err) {
      console.error(err);
      alert("Fehler beim Dekodieren des WAV-Samples.");
    }
  };

  const handleDeleteSample = async (trackId: TrackId) => {
    const existingSample = tracksState[trackId].sample;
    if (existingSample?.storageUrl && currentUser) {
      try {
        const { ref, deleteObject } = await import('firebase/storage');
        const { storage } = await import('./firebase');
        const fileRef = ref(storage, existingSample.storageUrl);
        await deleteObject(fileRef);
      } catch (err) {
        console.warn("Could not delete from storage, continuing...", err);
      }
    }
    await audioEngine.deleteTrackSample(trackId);
    setTracksState((prev) => ({
      ...prev,
      [trackId]: {
        ...prev[trackId],
        sample: null,
        audioBuffer: null,
      }
    }));
  };

  const handleUpdateEffects = (trackId: TrackId, params: Partial<EffectParams>) => {
    audioEngine.updateEffectParams(trackId, params);
    setTracksState((prev) => ({
      ...prev,
      [trackId]: {
        ...prev[trackId],
        effects: {
          ...prev[trackId].effects,
          ...params,
        }
      }
    }));
  };

  const handleUpdateSyncBeats = (trackId: TrackId, beats: number) => {
    audioEngine.setTrackSyncBeats(trackId, beats);
    setTracksState((prev) => ({
      ...prev,
      [trackId]: {
        ...prev[trackId],
        syncBeats: beats,
      }
    }));
  };

  const handleTogglePlayback = () => {
    audioEngine.init(); // Warmup context if not initialized
    audioEngine.togglePlayback();
  };

  const handleSyncAllTracks = () => {
    const currentBpm = midiState.currentBpm;
    for (const trackId of [0, 1, 2, 3] as TrackId[]) {
      handleUpdateEffects(trackId, { syncActive: true, trackBpm: currentBpm });
    }
  };

  // Restores tracks config states from loaded Cloud Preset
  const handleLoadCloudPreset = async (presetTracks: any) => {
    // Keep of tracks we are loading
    const nextState = { ...tracksState };
    
    for (const trackIdStr of ['0', '1', '2', '3']) {
      const trackId = parseInt(trackIdStr) as TrackId;
      if (presetTracks[trackId]) {
        // Load settings to Audio Engine
        audioEngine.updateEffectParams(trackId, presetTracks[trackId].effects);
        
        let loadedBuffer: AudioBuffer | null = null;
        let finalSample = presetTracks[trackId].sample;

        // If a file storageUrl exists, download and set track sample automatically!
        if (finalSample && finalSample.storageUrl) {
          try {
            const metadata = await audioEngine.setTrackSampleFromUrl(
              trackId,
              finalSample.storageUrl,
              finalSample.name
            );
            loadedBuffer = audioEngine.getTrackWaveformBuffer(trackId);
            finalSample = metadata;
          } catch (err) {
            console.error(`Failed to load cloud storage sample for Track ${trackId + 1}:`, err);
          }
        }

        nextState[trackId] = {
          ...nextState[trackId],
          effects: presetTracks[trackId].effects,
          sample: finalSample,
          audioBuffer: loadedBuffer || (finalSample ? nextState[trackId].audioBuffer : null),
        };
      }
    }
    setTracksState(nextState);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-cyan-500/30 selection:text-cyan-300">
      
      {/* Top Header Panel */}
      <header className="border-b border-slate-900 bg-slate-950/80 backdrop-blur-md sticky top-0 z-40 navbar">
        <div className="max-w-7xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-cyan-500 text-slate-950 p-2 rounded-xl flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-sm font-black tracking-wide text-slate-100 uppercase flex items-center gap-1.5">
                Circuit Tracks
                <span className="text-[10px] bg-cyan-950 text-cyan-400 font-extrabold px-1.5 py-0.5 rounded-sm border border-cyan-500/20">
                  EXPANSION
                </span>
              </h1>
              <p className="text-[10px] font-mono text-slate-500 leading-none">
                4-Track Low Latency Companion Engine
              </p>
            </div>
          </div>

          {/* Real-time Oscilloscope/Spectrum Visualatizer */}
          <HeaderVisualizer isPlaying={midiState.isPlaying} />

          <div className="flex items-center gap-4">
            {/* Global Master Volume Slider */}
            <div className="flex items-center gap-2 px-2.5 py-1 bg-slate-900/60 hover:bg-slate-900 border border-slate-800 rounded-lg shrink-0 transition-colors" id="master-volume-container">
              <Volume2 className="w-4 h-4 text-cyan-400 shrink-0" />
              <div className="flex flex-col select-none">
                <span className="text-[8px] text-slate-500 uppercase font-black font-mono leading-none tracking-wider mb-0.5">
                  MASTER VOL
                </span>
                <span className="text-[10px] text-cyan-400 font-bold font-mono leading-none">
                  {Math.round(masterVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="1.5"
                step="0.01"
                value={masterVolume}
                onChange={(e) => handleMasterVolumeChange(parseFloat(e.target.value))}
                className="w-16 sm:w-24 md:w-32 h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-400 focus:outline-none"
                id="global-master-volume-slider"
                title={`Master Volume: ${Math.round(masterVolume * 100)}%`}
              />
            </div>

            {/* User Sign In and Profile */}
            <AuthModal onUserChanged={(user) => setCurrentUser(user)} />
          </div>
        </div>
      </header>

      {/* Main Screen Layout Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 flex flex-col gap-6">
        
        {/* Navigation Selector Tabs Bar */}
        <div className="flex bg-slate-950/90 border border-slate-900/60 p-1 rounded-xl w-full sticky top-16 z-30 shadow-md backdrop-blur-md" id="app-nav-container">
          <button
            onClick={() => setActiveTab('mix')}
            className={`flex-1 py-2 text-[10px] md:text-xs font-black font-mono tracking-widest text-center rounded-lg transition-all cursor-pointer ${
              activeTab === 'mix'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/10'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/30'
            }`}
            id="nav-btn-mix"
          >
            🎚️ MIX & EXPAN-FX (MAIN)
          </button>
          
          <button
            onClick={() => setActiveTab('pads')}
            className={`flex-1 py-2 text-[10px] md:text-xs font-black font-mono tracking-widest text-center rounded-lg transition-all cursor-pointer ${
              activeTab === 'pads'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/10'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/30'
            }`}
            id="nav-btn-pads"
          >
            🏁 64-PAD SAMPLER
          </button>
          
          <button
            onClick={() => setActiveTab('components')}
            className={`flex-1 py-2 text-[10px] md:text-xs font-black font-mono tracking-widest text-center rounded-lg transition-all cursor-pointer ${
              activeTab === 'components'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/10'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/30'
            }`}
            id="nav-btn-components"
          >
            🛠️ NOVATION COMPONENTS
          </button>
        </div>

        {/* MIDI Hardware Connection Strip Selector */}
        <MidiSyncPanel
          devices={midiState.inputs}
          selectedInputId={midiState.selectedInputId}
          onSelectDevice={handleSelectMidiDevice}
          calculatedBpm={midiState.currentBpm}
          isPlaying={midiState.isPlaying}
          onTogglePlayback={handleTogglePlayback}
          onInitMidi={() => audioEngine.initMIDI()}
          outputs={midiState.outputs}
          selectedOutputId={midiState.selectedOutputId}
          onSelectOutput={handleSelectMidiOutput}
          syncMode={midiState.syncMode}
          onChangeSyncMode={handleSelectSyncMode}
          onChangeBpm={handleChangeMasterBpm}
          onSyncAllTracks={handleSyncAllTracks}
        />

        {/* Conditionally Render Selected Page Dashboard */}
        {activeTab === 'mix' && (
          <div className="flex flex-col gap-6" id="mix-page-view">
            {/* 4 Custom Sample Spurs Controls Grid */}
            <div>
              <div className="flex items-center gap-2 mb-4">
                <Music className="w-4 h-4 text-cyan-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-350">
                  SAMPLE SPUREN & MIX STRIP (WAV)
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" id="tracks-cards-grid">
                {([0, 1, 2, 3] as TrackId[]).map((id) => (
                  <TrackCard
                    key={id}
                    trackId={id}
                    isActive={selectedTrackId === id}
                    onSelect={() => setSelectedTrackId(id)}
                    metadata={tracksState[id].sample}
                    audioBuffer={tracksState[id].audioBuffer}
                    effects={tracksState[id].effects}
                    progress={trackProgresses[id]}
                    onUploadSample={(file) => handleUploadSample(id, file)}
                    onDeleteSample={() => handleDeleteSample(id)}
                    onUpdateEffects={(params) => handleUpdateEffects(id, params)}
                    syncBeats={tracksState[id].syncBeats}
                    onUpdateSyncBeats={(beats) => handleUpdateSyncBeats(id, beats)}
                    anySoloActive={anySoloActive}
                    onPlayTrack={() => audioEngine.playTrack(id)}
                    onStopTrack={() => audioEngine.stopTrack(id)}
                  />
                ))}
              </div>
            </div>

            {/* Effect Parameters Adjustments Rack */}
            <EffectPanel
              tracksState={tracksState}
              onUpdateEffects={(id, params) => handleUpdateEffects(id, params)}
            />

            {/* Presets & Custom Cloud Configurations Panel */}
            <PresetsPanel
              currentUser={currentUser}
              currentTracksState={tracksState}
              onLoadPreset={handleLoadCloudPreset}
            />
          </div>
        )}

        {/* Page 2: 64-Pad Sampler Matrix */}
        {activeTab === 'pads' && (
          <div id="pads-page-view">
            <GridSampler />
          </div>
        )}

        {/* Page 3: Novation Components Companion */}
        {activeTab === 'components' && (
          <div id="components-page-view">
            <NovationComponents />
          </div>
        )}

        {/* Documentation Helper Guide Card Box */}
        <div className="bg-slate-900/40 border border-slate-900 rounded-xl p-5" id="setup-manual-guide">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5 mb-3">
            <HelpCircle className="w-4 h-4 text-cyan-400" />
            OTG VERBINDUNGS- & SYNCHRONISATIONSANLEITUNG
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-slate-400 leading-relaxed font-mono">
            <div>
              <p className="font-bold text-slate-200 mb-1">1. Hardware Kabel Setup</p>
              Verbinde das Smartphone oder Tablet über ein USB-C-OTG-Adapterkabel direkt mit dem rückseitigen USB-C-Anschluss der Novation Circuit Tracks.
            </div>
            <div>
              <p className="font-bold text-slate-200 mb-1">2. MIDI TX Clock aktivieren</p>
              Halte auf der Circuit Tracks beim Einschalten die Taste [SHIFT] gedrückt. Stelle sicher, dass die LED für MIDI Clock Out (TX) aktiv ist (blau leuchtet).
            </div>
            <div>
              <p className="font-bold text-slate-200 mb-1">3. Drücke Play am Gerät</p>
              Drücke Play auf der Circuit Tracks Hardware. Der Audio-Engine-Sequenzer hier startet synchron mit absolut null Latenzabdrift und passt die Filter-Effekte live an das Hardware-Tempo an.
            </div>
          </div>
        </div>

      </main>

      {/* Footer Branding Area */}
      <footer className="mt-auto border-t border-slate-900 bg-slate-950 py-4 text-center">
        <p className="text-[10px] font-mono text-slate-600">
          Circuit Tracks Sample Expansion Companion App. Synchronized via Chrome WebMIDI & Low-Latency Web Audio.
        </p>
      </footer>
    </div>
  );
}
