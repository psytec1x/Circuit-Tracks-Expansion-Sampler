export type TrackId = 0 | 1 | 2 | 3;

export interface EffectParams {
  volume: number;        // 0 to 1
  pan: number;           // -1 to 1
  mute: boolean;
  solo: boolean;
  loop: boolean;
  trimStart: number;     // 0 to 1 (normalized)
  trimEnd: number;       // 0 to 1 (normalized)
  
  // Resonant Filter
  filterType: 'lowpass' | 'highpass' | 'bandpass';
  filterCutoff: number;  // 20 to 20000 Hz
  filterReso: number;    // 0 to 20

  // Bitcrusher
  bitcrusherActive: boolean;
  bitcrusherBits: number;  // 2 to 16
  bitcrusherRate: number;  // 0.01 to 1.0 (relative samplerate reduction)

  // Delay
  delayActive: boolean;
  delayTime: number;       // 0 to 2.0 seconds
  delayFeedback: number;   // 0 to 0.95
  delayMix: number;        // 0 to 1

  // Reverb
  reverbActive: boolean;
  reverbMix: number;       // 0 to 1
  reverbSize: number;      // 0 to 1 (reverb feedback/room size)

  // 3-Band EQ
  eqLow: number;           // -24 to +12 dB
  eqMid: number;           // -24 to +12 dB
  eqHigh: number;          // -24 to +12 dB

  // BPM Synchronization
  syncActive: boolean;
  trackBpm: number;
}

export interface SampleMetadata {
  id: string;
  name: string;
  size: number;
  duration: number;
  sampleRate: number;
  uploadedAt: string;
  storageUrl?: string;
}

export interface Preset {
  id?: string;
  userId: string;
  name: string;
  createdAt: string;
  tracks: {
    [key: number]: {
      sample: SampleMetadata | null;
      effects: EffectParams;
    };
  };
}

export interface MidiState {
  inputs: MIDIInputDevice[];
  selectedInputId: string | null;
  outputs: MIDIOutputDevice[];
  selectedOutputId: string | null;
  syncMode: 'master' | 'slave';
  syncActive: boolean;
  isPlaying: boolean;
  currentBpm: number;
  isClockSynced: boolean;
}

export interface MIDIInputDevice {
  id: string;
  name: string;
  manufacturer: string;
}

export interface MIDIOutputDevice {
  id: string;
  name: string;
  manufacturer: string;
}

