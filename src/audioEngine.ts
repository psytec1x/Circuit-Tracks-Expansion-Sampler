import { EffectParams, SampleMetadata, TrackId } from './types';
import { saveSampleToStore, getSampleFromStore, deleteSampleFromStore } from './db';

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

class AudioEngine {
  public ctx: AudioContext | null = null;
  
  // Channels for the 4 tracks
  private tracks: {
    [key in TrackId]: {
      audioBuffer: AudioBuffer | null;
      metadata: SampleMetadata | null;
      sourceNode: AudioBufferSourceNode | null;
      
      // Node chain
      gainNode: GainNode;
      pannerNode: StereoPannerNode;
      eqLowNode: BiquadFilterNode;
      eqMidNode: BiquadFilterNode;
      eqHighNode: BiquadFilterNode;
      filterNode: BiquadFilterNode;
      bitcrusherNode: ScriptProcessorNode;
      delayNode: DelayNode;
      delayFeedbackNode: GainNode;
      delayDryGain: GainNode;
      delayWetGain: GainNode;
      reverbNode: ConvolverNode;
      reverbDryGain: GainNode;
      reverbWetGain: GainNode;
      analyserNode: AnalyserNode;
      
      effects: EffectParams;
      startTime: number; // For keeping track of elapsed play time
      offset: number; // current playback position
      _crusherRef?: any;
    };
  } | null = null;

  // Master output elements
  private masterGain: GainNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;
  private masterVolume: number = 0.9;
  private reverbImpulseBuffer: AudioBuffer | null = null;

  // MIDI Synchronization fields
  private midiAccess: MIDIAccess | null = null;
  private selectedInput: MIDIInput | null = null;
  private selectedOutput: MIDIOutput | null = null;
  private midiSyncMode: 'master' | 'slave' = 'slave';
  private masterClockTimer: any = null;
  private isMidiSynced: boolean = false;
  private midiClockTicks: number = 0;
  private lastMidiClockTime: number = 0;
  private midiClockIntervals: number[] = [];
  public calculatedBpm: number = 120;
  private isPlaying: boolean = false;
  
  // Callbacks for updating React state
  private onBpmChangeCallback: ((bpm: number) => void) | null = null;
  private onMidiDeviceListChangeCallback: ((inputs: any[], outputs: any[], selectedInputId: string | null, selectedOutputId: string | null) => void) | null = null;
  private onPlaybackStateChangeCallback: ((playing: boolean) => void) | null = null;
  private onTrackProgressCallback: ((trackId: TrackId, progress: number) => void) | null = null;

  // Beats per loop setting for sync (e.g. Track 0 is a 4-beat loop, Track 1 is 8 beats)
  private trackSyncBeats: { [key in TrackId]: number } = {
    0: 4,
    1: 4,
    2: 4,
    3: 4,
  };

  constructor() {
    // Lazy initialisation inside user gesture
  }

  public init() {
    if (this.ctx) return;
    
    // Create audio context
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    this.ctx = new AudioContextClass();
    
    // Create master gain
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.masterVolume, this.ctx.currentTime);
    
    // Create master analyser
    this.masterAnalyser = this.ctx.createAnalyser();
    this.masterAnalyser.fftSize = 256;
    
    this.masterGain.connect(this.masterAnalyser);
    this.masterAnalyser.connect(this.ctx.destination);
    
    // Create standard reverb impulse buffer
    this.reverbImpulseBuffer = this.generateReverbImpulse(1.5, 3.0);

    // Initialize individual tracks
    this.tracks = {
      0: this.initTrackNodeChain(0),
      1: this.initTrackNodeChain(1),
      2: this.initTrackNodeChain(2),
      3: this.initTrackNodeChain(3),
    };

    // Load persisted WAV samples if available
    this.loadPersistedSamples();

    // Start progress animation frame
    this.startProgressTracker();
  }

  private initTrackNodeChain(trackId: TrackId) {
    if (!this.ctx || !this.masterGain) throw new Error("Audio Context not initialized");

    const ctx = this.ctx;
    
    // Create Nodes
    const gainNode = ctx.createGain();
    const pannerNode = ctx.createStereoPanner();
    
    // 3-Band EQ Nodes (Lowshelf, Peaking, Highshelf)
    const eqLowNode = ctx.createBiquadFilter();
    eqLowNode.type = 'lowshelf';
    eqLowNode.frequency.setValueAtTime(220, ctx.currentTime);
    eqLowNode.gain.setValueAtTime(0, ctx.currentTime);

    const eqMidNode = ctx.createBiquadFilter();
    eqMidNode.type = 'peaking';
    eqMidNode.frequency.setValueAtTime(1500, ctx.currentTime);
    eqMidNode.Q.setValueAtTime(1.0, ctx.currentTime);
    eqMidNode.gain.setValueAtTime(0, ctx.currentTime);

    const eqHighNode = ctx.createBiquadFilter();
    eqHighNode.type = 'highshelf';
    eqHighNode.frequency.setValueAtTime(6000, ctx.currentTime);
    eqHighNode.gain.setValueAtTime(0, ctx.currentTime);

    const filterNode = ctx.createBiquadFilter();
    
    // Bitcrusher Node (ScriptProcessor has 4096 buffer size)
    const bitcrusherNode = ctx.createScriptProcessor(4096, 1, 1);
    let lastValue = 0;
    let phaser = 0;
    
    // Capture state variables to be read inside the callback
    const trackEffectsRef = { active: false, bits: 8, rate: 0.2 };
    
    bitcrusherNode.onaudioprocess = (e) => {
      const input = e.inputBuffer.getChannelData(0);
      const output = e.outputBuffer.getChannelData(0);
      
      if (!trackEffectsRef.active) {
        // High performance pass-through
        output.set(input);
        return;
      }
      
      const step = Math.pow(0.5, trackEffectsRef.bits);
      const rate = trackEffectsRef.rate;
      
      for (let i = 0; i < input.length; i++) {
        phaser += rate;
        if (phaser >= 1) {
          phaser -= 1;
          lastValue = step * Math.round(input[i] / step);
        }
        output[i] = lastValue;
      }
    };

    // Delay Nodes
    const delayNode = ctx.createDelay(4.0);
    const delayFeedbackNode = ctx.createGain();
    const delayDryGain = ctx.createGain();
    const delayWetGain = ctx.createGain();

    // Setup delay loop
    delayNode.connect(delayFeedbackNode);
    delayFeedbackNode.connect(delayNode);

    // Reverb Nodes
    const reverbNode = ctx.createConvolver();
    reverbNode.buffer = this.reverbImpulseBuffer;
    const reverbDryGain = ctx.createGain();
    const reverbWetGain = ctx.createGain();

    /* Routing Chain:
     * Source -> GainNode -> PannerNode -> FilterNode -> BitcrusherNode 
     * -> FX Splitting:
     *      - BitcrusherNode -> delayDryGain -> delayNode input & delayWetGain
     *      - delayWetGain -> reverbDryGain -> reverbNode & reverbWetGain
     * Let's make a beautiful linear, flexible channel routing:
     * Signal -> [Volume & Pan] -> [Filter] -> [Bitcrusher]
     * Bitcrusher output splits into to Delay Dry/Wet:
     */
    
    // Chain start: Panner -> EQ Low -> EQ Mid -> EQ High -> Filter -> Bitcrusher
    gainNode.connect(pannerNode);
    pannerNode.connect(eqLowNode);
    eqLowNode.connect(eqMidNode);
    eqMidNode.connect(eqHighNode);
    eqHighNode.connect(filterNode);
    filterNode.connect(bitcrusherNode);

    // Filter initialized
    filterNode.type = 'lowpass';
    filterNode.frequency.setValueAtTime(20000, ctx.currentTime);
    filterNode.Q.setValueAtTime(1, ctx.currentTime);

    // Bitcrusher splits into Delay Wet/Dry
    bitcrusherNode.connect(delayDryGain);
    bitcrusherNode.connect(delayNode);
    
    // Connect delay feedback & wet controls
    delayNode.connect(delayWetGain);

    // Both delay dry and wet merge and feed the Reverb Wet/Dry chain
    const postDelayNode = ctx.createGain();
    delayDryGain.connect(postDelayNode);
    delayWetGain.connect(postDelayNode);

    // Create Analyser for track
    const analyserNode = ctx.createAnalyser();
    analyserNode.fftSize = 256;
    postDelayNode.connect(analyserNode);

    // Reverb Split
    postDelayNode.connect(reverbDryGain);
    postDelayNode.connect(reverbNode);
    reverbNode.connect(reverbWetGain);

    // Merge everything to Master
    reverbDryGain.connect(this.masterGain);
    reverbWetGain.connect(this.masterGain);

    // Node parameter defaults
    delayDryGain.gain.setValueAtTime(1.0, ctx.currentTime);
    delayWetGain.gain.setValueAtTime(0.0, ctx.currentTime);
    reverbDryGain.gain.setValueAtTime(1.0, ctx.currentTime);
    reverbWetGain.gain.setValueAtTime(0.0, ctx.currentTime);

    return {
      audioBuffer: null,
      metadata: null,
      sourceNode: null,
      gainNode,
      pannerNode,
      eqLowNode,
      eqMidNode,
      eqHighNode,
      filterNode,
      bitcrusherNode,
      delayNode,
      delayFeedbackNode,
      delayDryGain,
      delayWetGain,
      reverbNode,
      reverbDryGain,
      reverbWetGain,
      analyserNode,
      effects: { ...DEFAULT_EFFECTS },
      startTime: 0,
      offset: 0,
      // store crusher ref for direct variable mutation in high frequency callback
      _crusherRef: trackEffectsRef,
    } as any;
  }

  private generateReverbImpulse(duration: number, decay: number): AudioBuffer {
    const sampleRate = this.ctx ? this.ctx.sampleRate : 44100;
    const length = sampleRate * duration;
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    const dummyCtx = new AudioContextClass();
    const impulse = dummyCtx.createBuffer(2, length, sampleRate);
    const left = impulse.getChannelData(0);
    const right = impulse.getChannelData(1);

    for (let i = 0; i < length; i++) {
      const percentage = i / length;
      const factor = Math.exp(-percentage * decay);
      // Noise
      left[i] = (Math.random() * 2 - 1) * factor;
      right[i] = (Math.random() * 2 - 1) * factor;
    }
    dummyCtx.close();
    return impulse;
  }

  // Load sample from IndexedDB on startup
  private async loadPersistedSamples() {
    if (!this.tracks) return;
    for (const trackIdStr of ['0', '1', '2', '3']) {
      const trackId = parseInt(trackIdStr) as TrackId;
      try {
        const result = await getSampleFromStore(`track_${trackId}`);
        if (result && this.ctx) {
          const audioBuffer = await this.ctx.decodeAudioData(result.arrayBuffer.slice(0));
          this.setAudioBuffer(trackId, audioBuffer, result.name);
        }
      } catch (err) {
        console.error("Error loading persisted sample for track", trackId, err);
      }
    }
  }

  public async setTrackSample(trackId: TrackId, file: File): Promise<SampleMetadata> {
    this.init();
    if (!this.ctx || !this.tracks) throw new Error("Audio engine not initialized");

    const arrayBuffer = await file.arrayBuffer();
    // Cache array buffer to save to DB (decoding consumes/neutrals the buffer, so copy it first)
    const dbBuffer = arrayBuffer.slice(0);

    const audioBuffer = await this.ctx.decodeAudioData(arrayBuffer);
    this.setAudioBuffer(trackId, audioBuffer, file.name);

    // Save to IndexedDB
    await saveSampleToStore(`track_${trackId}`, dbBuffer, file.name);

    const metadata: SampleMetadata = {
      id: `track_${trackId}`,
      name: file.name,
      size: file.size,
      duration: audioBuffer.duration,
      sampleRate: audioBuffer.sampleRate,
      uploadedAt: new Date().toISOString(),
    };
    
    this.tracks[trackId].metadata = metadata;
    return metadata;
  }

  public async setTrackSampleFromUrl(trackId: TrackId, url: string, name: string): Promise<SampleMetadata> {
    this.init();
    if (!this.ctx || !this.tracks) throw new Error("Audio engine not initialized");

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch cloud sample: ${response.statusText}`);
    }
    const arrayBuffer = await response.arrayBuffer();
    const dbBuffer = arrayBuffer.slice(0);

    const audioBuffer = await this.ctx.decodeAudioData(arrayBuffer);
    this.setAudioBuffer(trackId, audioBuffer, name, url);

    // Save to IndexedDB
    await saveSampleToStore(`track_${trackId}`, dbBuffer, name);

    const metadata: SampleMetadata = {
      id: `track_${trackId}`,
      name,
      size: dbBuffer.byteLength,
      duration: audioBuffer.duration,
      sampleRate: audioBuffer.sampleRate,
      uploadedAt: new Date().toISOString(),
      storageUrl: url,
    };

    this.tracks[trackId].metadata = metadata;
    return metadata;
  }

  private setAudioBuffer(trackId: TrackId, buffer: AudioBuffer, name: string, storageUrl?: string) {
    if (!this.tracks) return;
    const track = this.tracks[trackId];
    track.audioBuffer = buffer;
    track.metadata = {
      id: `track_${trackId}`,
      name,
      size: 0, // already decoded
      duration: buffer.duration,
      sampleRate: buffer.sampleRate,
      uploadedAt: new Date().toISOString(),
      storageUrl,
    };
    
    // Reset offset & stop current playback
    this.stopTrack(trackId);

    // Auto-estimate Original Sample BPM based on duration and syncBeats
    const beats = this.trackSyncBeats[trackId] || 4;
    let estimatedBpm = Math.round((60 * beats / buffer.duration) * 10) / 10;
    if (estimatedBpm < 40 || estimatedBpm > 260) {
      estimatedBpm = 120;
    }
    track.effects.trackBpm = estimatedBpm;
  }

  public async deleteTrackSample(trackId: TrackId) {
    if (!this.tracks) return;
    this.stopTrack(trackId);
    this.tracks[trackId].audioBuffer = null;
    this.tracks[trackId].metadata = null;
    await deleteSampleFromStore(`track_${trackId}`);
  }

  // Update effect routing settings
  public updateEffectParams(trackId: TrackId, params: Partial<EffectParams>) {
    if (!this.ctx || !this.tracks) return;
    const track = this.tracks[trackId];
    track.effects = { ...track.effects, ...params };
    const t = this.ctx.currentTime;

    const eff = track.effects;

    // 1. Volume & Mute / Solo logic
    let gainVal = eff.volume;
    if (eff.mute) {
      gainVal = 0;
    }
    // We handle global soloing logic inside play logic, but let's set gain here as well
    track.gainNode.gain.setTargetAtTime(gainVal, t, 0.01);

    // 2. Pan
    track.pannerNode.pan.setTargetAtTime(eff.pan, t, 0.01);

    // 3. Filter
    track.filterNode.type = eff.filterType;
    track.filterNode.frequency.setTargetAtTime(eff.filterCutoff, t, 0.02);
    track.filterNode.Q.setTargetAtTime(eff.filterReso, t, 0.02);

    // 4. Bitcrusher
    if (track._crusherRef) {
      track._crusherRef.active = eff.bitcrusherActive;
      track._crusherRef.bits = eff.bitcrusherBits;
      track._crusherRef.rate = eff.bitcrusherRate;
    }

    // 5. Delay
    if (eff.delayActive) {
      track.delayNode.delayTime.setTargetAtTime(eff.delayTime, t, 0.05);
      track.delayFeedbackNode.gain.setTargetAtTime(eff.delayFeedback, t, 0.02);
      
      // Wet/dry mix
      track.delayWetGain.gain.setTargetAtTime(eff.delayMix, t, 0.02);
      track.delayDryGain.gain.setTargetAtTime(1 - eff.delayMix, t, 0.02);
    } else {
      track.delayWetGain.gain.setTargetAtTime(0.0, t, 0.02);
      track.delayDryGain.gain.setTargetAtTime(1.0, t, 0.02);
    }

    // 6. Reverb
    if (eff.reverbActive) {
      track.reverbWetGain.gain.setTargetAtTime(eff.reverbMix, t, 0.02);
      track.reverbDryGain.gain.setTargetAtTime(1 - eff.reverbMix, t, 0.02);
      
      // Re-generate impulse with customized decay if changed drastically
      // and we have a custom reverb buffer generator
    } else {
      track.reverbWetGain.gain.setTargetAtTime(0.0, t, 0.02);
      track.reverbDryGain.gain.setTargetAtTime(1.0, t, 0.02);
    }

    // 7. 3-Band EQ gain updates
    if (track.eqLowNode) {
      track.eqLowNode.gain.setTargetAtTime(eff.eqLow, t, 0.02);
    }
    if (track.eqMidNode) {
      track.eqMidNode.gain.setTargetAtTime(eff.eqMid, t, 0.02);
    }
    if (track.eqHighNode) {
      track.eqHighNode.gain.setTargetAtTime(eff.eqHigh, t, 0.02);
    }

    // 8. Live playback rate updates for active source nodes
    if (track.sourceNode) {
      let desiredRate = 1.0;
      if (eff.syncActive && eff.trackBpm) {
        desiredRate = this.calculatedBpm / eff.trackBpm;
      }
      try {
        const currentRate = track.sourceNode.playbackRate.value || 1.0;
        if (Math.abs(currentRate - desiredRate) > 0.001 && desiredRate > 0.1) {
          const pos = (t - track.startTime) * currentRate;
          track.startTime = t - pos / desiredRate;
          track.sourceNode.playbackRate.setTargetAtTime(desiredRate, t, 0.05);
        }
      } catch (e) {
        console.warn("Failed live playbackRate adjust on active sourceNode:", e);
      }
    }
  }

  // Trigger specific sample track
  public playTrack(trackId: TrackId, time: number = 0) {
    if (!this.ctx || !this.tracks) return;
    const track = this.tracks[trackId];
    if (!track.audioBuffer) return;

    // Stop active buffer if playing
    this.stopTrack(trackId);

    const ctx = this.ctx;
    const sourceNode = ctx.createBufferSource();
    sourceNode.buffer = track.audioBuffer;

    // Connect to beginning of node chain: GainNode
    sourceNode.connect(track.gainNode);

    // Trim positions
    const startOffset = track.effects.trimStart * track.audioBuffer.duration;
    const endOffset = track.effects.trimEnd * track.audioBuffer.duration;
    const duration = Math.max(0.01, endOffset - startOffset);

    // Handle looping point customizations
    if (track.effects.loop) {
      sourceNode.loop = true;
      sourceNode.loopStart = startOffset;
      sourceNode.loopEnd = endOffset;
    }

    // Adjust playbackRate depending on Sync mode
    let rate = 1.0;
    if (track.effects.syncActive && track.effects.trackBpm) {
      rate = this.calculatedBpm / track.effects.trackBpm;
    }
    sourceNode.playbackRate.value = rate;

    // Trigger play
    const schedTime = time > 0 ? time : ctx.currentTime;
    sourceNode.start(schedTime, startOffset);
    track.sourceNode = sourceNode;
    track.startTime = schedTime - startOffset / rate;
  }

  public stopTrack(trackId: TrackId) {
    if (!this.tracks) return;
    const track = this.tracks[trackId];
    if (track.sourceNode) {
      try {
        track.sourceNode.stop();
      } catch (e) {
        // Safe check
      }
      track.sourceNode.disconnect();
      track.sourceNode = null;
    }
  }

  public playAll() {
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    this.isPlaying = true;
    if (this.onPlaybackStateChangeCallback) {
      this.onPlaybackStateChangeCallback(true);
    }

    // If master mode is active, trigger MIDI start and clock send
    if (this.midiSyncMode === 'master') {
      this.startMasterClock();
    }

    // Start all available tracks
    for (const trackIdStr of ['0', '1', '2', '3']) {
      const trackId = parseInt(trackIdStr) as TrackId;
      this.playTrack(trackId);
    }
  }

  public stopAll() {
    this.isPlaying = false;
    if (this.onPlaybackStateChangeCallback) {
      this.onPlaybackStateChangeCallback(false);
    }

    // If master mode is active, trigger MIDI stop and timer clear
    if (this.midiSyncMode === 'master') {
      this.stopMasterClock();
      this.sendMidiRealTimeMessage(0xFC); // MIDI STOP
    }

    for (const trackIdStr of ['0', '1', '2', '3']) {
      const trackId = parseInt(trackIdStr) as TrackId;
      this.stopTrack(trackId);
    }
  }

  public togglePlayback() {
    if (this.isPlaying) {
      this.stopAll();
    } else {
      this.playAll();
    }
  }

  // WebMIDI API Implementation for Circuit Tracks Sync
  public initMIDI() {
    if (!navigator.requestMIDIAccess) {
      console.warn("WebMIDI is not supported in this browser");
      return;
    }

    navigator.requestMIDIAccess({ sysex: false })
      .then((access) => {
        this.midiAccess = access;
        this.scanMidiDevices();
        access.onstatechange = () => this.scanMidiDevices();
      })
      .catch((err) => {
        console.error("Failed to access MIDI hardware", err);
      });
  }

  private scanMidiDevices() {
    if (!this.midiAccess) return;
    const inputs: any[] = [];
    this.midiAccess.inputs.forEach((port) => {
      inputs.push({
        id: port.id,
        name: port.name || "Unknown Device",
        manufacturer: port.manufacturer || "Unknown",
      });
    });

    const outputs: any[] = [];
    this.midiAccess.outputs.forEach((port) => {
      outputs.push({
        id: port.id,
        name: port.name || "Unknown Device",
        manufacturer: port.manufacturer || "Unknown",
      });
    });

    // Automatically connect to "Circuit" or "Circuit Tracks" if detected and none chosen
    if (!this.selectedInput && inputs.length > 0) {
      const circuitInput = inputs.find(d => d.name.toLowerCase().includes('circuit'));
      if (circuitInput) {
        this.selectMidiInput(circuitInput.id);
      } else {
        this.selectMidiInput(inputs[0].id);
      }
    }

    if (!this.selectedOutput && outputs.length > 0) {
      const circuitOutput = outputs.find(d => d.name.toLowerCase().includes('circuit'));
      if (circuitOutput) {
        this.selectMidiOutput(circuitOutput.id);
      } else {
        this.selectMidiOutput(outputs[0].id);
      }
    }

    if (this.onMidiDeviceListChangeCallback) {
      this.onMidiDeviceListChangeCallback(
        inputs,
        outputs,
        this.selectedInput ? this.selectedInput.id : null,
        this.selectedOutput ? this.selectedOutput.id : null
      );
    }
  }

  public selectMidiInput(id: string | null) {
    if (!this.midiAccess) return;
    
    // Disconnect old port listener
    if (this.selectedInput) {
      this.selectedInput.onmidimessage = null;
    }

    if (!id) {
      this.selectedInput = null;
      return;
    }

    const port = this.midiAccess.inputs.get(id);
    if (port) {
      this.selectedInput = port;
      port.onmidimessage = (event) => this.handleMidiMessage(event);
      this.midiClockIntervals = [];
      this.lastMidiClockTime = 0;
      this.midiClockTicks = 0;
      console.log(`MIDI Connected to input: ${port.name}`);
    }
  }

  public selectMidiOutput(id: string | null) {
    if (!this.midiAccess) return;

    if (!id) {
      this.selectedOutput = null;
      return;
    }

    const port = this.midiAccess.outputs.get(id);
    if (port) {
      this.selectedOutput = port;
      console.log(`MIDI Connected to output: ${port.name}`);
    }
  }

  public getSyncMode(): 'master' | 'slave' {
    return this.midiSyncMode;
  }

  public setSyncMode(mode: 'master' | 'slave') {
    this.midiSyncMode = mode;
    if (mode === 'slave') {
      this.stopMasterClock();
    } else {
      // If we switched to master while playing, start clock immediately
      if (this.isPlaying) {
        this.startMasterClock();
      }
    }
  }

  public setBpm(bpm: number) {
    if (bpm < 40 || bpm > 260) return;
    this.calculatedBpm = bpm;
    if (this.onBpmChangeCallback) {
      this.onBpmChangeCallback(this.calculatedBpm);
    }
    this.syncDelayTimesToBpm();
    
    // Iterate over each track and update the live playback rate for the new master BPM:
    if (this.tracks) {
      const t = this.ctx ? this.ctx.currentTime : 0;
      for (const trackIdStr of ['0', '1', '2', '3']) {
        const trackId = parseInt(trackIdStr) as TrackId;
        const track = this.tracks[trackId];
        const eff = track.effects;
        if (track.sourceNode) {
          let desiredRate = 1.0;
          if (eff.syncActive && eff.trackBpm) {
            desiredRate = this.calculatedBpm / eff.trackBpm;
          }
          try {
            const currentRate = track.sourceNode.playbackRate.value || 1.0;
            if (this.ctx && Math.abs(currentRate - desiredRate) > 0.001 && desiredRate > 0.1) {
              const pos = (t - track.startTime) * currentRate;
              track.startTime = t - pos / desiredRate;
              track.sourceNode.playbackRate.setTargetAtTime(desiredRate, t, 0.05);
            }
          } catch (e) {
            // silent
          }
        }
      }
    }
    
    // If master mode is active, restart the master clock timer to align/apply the new BPM immediately!
    if (this.isPlaying && this.midiSyncMode === 'master') {
      this.startMasterClock();
    }
  }

  private sendMidiRealTimeMessage(status: number) {
    if (this.selectedOutput) {
      try {
        this.selectedOutput.send([status]);
      } catch (e) {
        console.error("Failed to send MIDI real-time message:", e);
      }
    }
  }

  private startMasterClock() {
    this.stopMasterClock();
    if (this.midiSyncMode !== 'master') return;

    // Send MIDI START 0xFA
    this.sendMidiRealTimeMessage(0xFA);

    const tickIntervalMs = 2500 / this.calculatedBpm; // (60 / BPM) / 24 * 1000 = 2500 / BPM
    let nextTickTime = performance.now();

    const runClock = () => {
      if (!this.isPlaying || this.midiSyncMode !== 'master') return;

      const now = performance.now();
      if (now >= nextTickTime) {
        // Prevent high-frequency catch-up clock bursts if browser is throttled
        if (now - nextTickTime > tickIntervalMs * 2) {
          nextTickTime = now;
        }
        // Send MIDI CLOCK 0xF8
        this.sendMidiRealTimeMessage(0xF8);
        nextTickTime += tickIntervalMs;
      }

      // High resolution setTimeout callback loop
      const delay = Math.max(1, nextTickTime - performance.now());
      this.masterClockTimer = setTimeout(runClock, delay);
    };

    this.masterClockTimer = setTimeout(runClock, 0);
  }

  private stopMasterClock() {
    if (this.masterClockTimer) {
      clearTimeout(this.masterClockTimer);
      this.masterClockTimer = null;
    }
  }

  // Pure low latency MIDI Synchronizer parsing MIDI Clock (0xF8), Start (0xFA), Continue (0xFB), Stop (0xFC)
  private handleMidiMessage(event: any) {
    if (this.midiSyncMode === 'master') return; // Ignore input clocks when we are Master!
    const status = event.data[0];
    
    // MIDI Real-Time Commands:
    // 0xF8 = Clock Tick (sent 24 times per quarter note)
    if (status === 0xF8) {
      this.handleMidiClockTick();
    }
    // 0xFA = Start command from Hardware Sequencer
    else if (status === 0xFA) {
      console.log("MIDI START received from Circuit Tracks");
      this.midiClockTicks = 0;
      this.midiClockIntervals = []; // Clear intervals for fresh calculations!
      this.lastMidiClockTime = 0;
      this.isMidiSynced = true;
      this.playAll();
    }
    // 0xFB = Continue Sync
    else if (status === 0xFB) {
      console.log("MIDI CONTINUE received");
      this.isMidiSynced = true;
      this.playAll();
    }
    // 0xFC = Stop Command
    else if (status === 0xFC) {
      console.log("MIDI STOP received from Circuit Tracks");
      this.isMidiSynced = false;
      this.stopAll();
    }
  }

  private handleMidiClockTick() {
    const now = performance.now();
    
    if (this.lastMidiClockTime > 0) {
      const interval = now - this.lastMidiClockTime; // interval in ms
      
      // Filter outline jitter anomalies
      if (interval > 5 && interval < 200) {
        this.midiClockIntervals.push(interval);
        if (this.midiClockIntervals.length > 24) {
          this.midiClockIntervals.shift(); // keep sliding window of last 24 ticks (1 quarter note)
        }
        
        // Only calculate BPM if we received enough ticks to prevent wild startup swings
        if (this.midiClockIntervals.length >= 12) {
          // Calculate average clock interval
          const sum = this.midiClockIntervals.reduce((acc, val) => acc + val, 0);
          const avgIntervalMs = sum / this.midiClockIntervals.length;
          
          // BPM Calculation: BPM = 60 / (averageTickMs * 24 / 1000) = 2500 / avgIntervalMs
          const newBpm = Math.round((25000 / avgIntervalMs) * 10) / 100; // 2 decimals accuracy
          if (Math.abs(newBpm - this.calculatedBpm) > 0.05 && newBpm > 40 && newBpm < 260) {
            this.calculatedBpm = newBpm;
            if (this.onBpmChangeCallback) {
              this.onBpmChangeCallback(this.calculatedBpm);
            }
            
            // Dynamically adjust Delay Times if they are synced to MIDI tempo!
            this.syncDelayTimesToBpm();
          }
        }
      }
    }
    
    this.lastMidiClockTime = now;
    this.midiClockTicks++;

    // Rigid Synchronization: At beat boundaries, we make sure loops stay completely aligned
    // 24 ticks = 1 beat, 96 ticks = 1 bar (4 beats)
    // Avoid double-triggering right on start (when midiClockTicks is 0)
    if (this.isPlaying && this.isMidiSynced && this.tracks && this.midiClockTicks > 0) {
      for (const trackIdStr of ['0', '1', '2', '3']) {
        const trackId = parseInt(trackIdStr) as TrackId;
        const track = this.tracks[trackId];
        const loopLengthBeats = this.trackSyncBeats[trackId];
        const ticksPerLoop = 24 * loopLengthBeats;
        
        if (this.midiClockTicks % ticksPerLoop === 0) {
          // Re-trigger/align track loop point to ensure ZERO drift between digital samples and hardware clocks
          this.playTrack(trackId);
        }
      }
    }
  }

  // Adjust delay times to align with BPM beats (e.g. 1/8 note, 1/4 note delay lines)
  private syncDelayTimesToBpm() {
    if (!this.tracks || !this.ctx) return;
    const beatDurationSeconds = 60 / this.calculatedBpm;
    
    for (const trackIdStr of ['0', '1', '2', '3']) {
      const trackId = parseInt(trackIdStr) as TrackId;
      const track = this.tracks[trackId];
      if (track.effects.delayActive) {
        // Set delay to standard eighth note delay (0.5 beats) synced to hardware clock
        const syncedDelayTime = beatDurationSeconds * 0.5; 
        track.delayNode.delayTime.setTargetAtTime(syncedDelayTime, this.ctx.currentTime, 0.05);
        track.effects.delayTime = syncedDelayTime;
      }
    }
  }

  public setTrackSyncBeats(trackId: TrackId, beats: number) {
    this.trackSyncBeats[trackId] = beats;
  }

  public getTrackSyncBeats(trackId: TrackId): number {
    return this.trackSyncBeats[trackId];
  }

  // Set callbacks
  public setBpmCallback(cb: (bpm: number) => void) {
    this.onBpmChangeCallback = cb;
  }

  public setMidiDevicesCallback(cb: (inputs: any[], outputs: any[], selectedInputId: string | null, selectedOutputId: string | null) => void) {
    this.onMidiDeviceListChangeCallback = cb;
  }

  public setPlaybackStateCallback(cb: (playing: boolean) => void) {
    this.onPlaybackStateChangeCallback = cb;
  }

  public setTrackProgressCallback(cb: (trackId: TrackId, progress: number) => void) {
    this.onTrackProgressCallback = cb;
  }

  // Returns track characteristics for Canvas Rendering of waveform values
  public getTrackWaveformBuffer(trackId: TrackId): AudioBuffer | null {
    if (!this.tracks) return null;
    return this.tracks[trackId].audioBuffer;
  }

  public getTrackMetadata(trackId: TrackId): SampleMetadata | null {
    if (!this.tracks) return null;
    return this.tracks[trackId].metadata;
  }

  public getTrackEffects(trackId: TrackId): EffectParams | null {
    if (!this.tracks) return null;
    return this.tracks[trackId].effects;
  }

  public getMasterVolume(): number {
    return this.masterVolume;
  }

  public getMasterAnalyser(): AnalyserNode | null {
    return this.masterAnalyser;
  }

  public getTrackAnalyser(trackId: TrackId): AnalyserNode | null {
    if (!this.tracks) return null;
    return this.tracks[trackId].analyserNode;
  }

  public setMasterVolume(volume: number) {
    this.masterVolume = volume;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setValueAtTime(volume, this.ctx.currentTime);
    }
  }

  // Plays a raw AudioBuffer instantly with adjustable gain for our grid pads
  public playRawBuffer(buffer: AudioBuffer, volume: number = 0.8) {
    this.init();
    if (!this.ctx || !this.masterGain) return;
    try {
      const sourceNode = this.ctx.createBufferSource();
      sourceNode.buffer = buffer;
      
      const triggerGain = this.ctx.createGain();
      triggerGain.gain.setValueAtTime(volume, this.ctx.currentTime);
      
      sourceNode.connect(triggerGain);
      triggerGain.connect(this.masterGain);
      sourceNode.start(0);
    } catch (e) {
      console.error("Failed to play raw buffer trigger:", e);
    }
  }

  // Staggered interval tracker to inform UI of track progress loops
  private startProgressTracker() {
    const trackProgress = () => {
      if (this.ctx && this.isPlaying && this.tracks && this.onTrackProgressCallback) {
        const now = this.ctx.currentTime;
        for (const trackIdStr of ['0', '1', '2', '3']) {
          const trackId = parseInt(trackIdStr) as TrackId;
          const track = this.tracks[trackId];
          if (track.audioBuffer && track.sourceNode) {
            const duration = track.audioBuffer.duration;
            const startOffset = track.effects.trimStart * duration;
            const endOffset = track.effects.trimEnd * duration;
            const playLength = endOffset - startOffset;
            
            let rate = 1.0;
            if (track.effects.syncActive && track.effects.trackBpm) {
              rate = this.calculatedBpm / track.effects.trackBpm;
            }
            
            let elapsed = ((now - track.startTime) * rate) % playLength;
            if (elapsed < 0) elapsed = 0;
            
            const progress = (startOffset + elapsed) / duration;
            this.onTrackProgressCallback(trackId, progress);
          } else {
            this.onTrackProgressCallback(trackId, 0);
          }
        }
      }
      requestAnimationFrame(trackProgress);
    };
    requestAnimationFrame(trackProgress);
  }
}

// Single active globally instantiated Low latency AudioEngine instance
export const audioEngine = new AudioEngine();
