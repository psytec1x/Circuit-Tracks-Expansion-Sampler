import React, { useRef, useState, useEffect } from 'react';
import { TrackId, EffectParams, SampleMetadata } from '../types';
import { WaveformDisplay } from './WaveformDisplay';
import { Trash2, Volume2, Music, UploadCloud, Play, Square, Circle, Mic, Repeat } from 'lucide-react';
import { audioEngine } from '../audioEngine';

interface TrackCardProps {
  trackId: TrackId;
  isActive: boolean;
  onSelect: () => void;
  metadata: SampleMetadata | null;
  audioBuffer: AudioBuffer | null;
  effects: EffectParams;
  progress: number;
  onUploadSample: (file: File) => void;
  onDeleteSample: () => void;
  onUpdateEffects: (params: Partial<EffectParams>) => void;
  syncBeats: number;
  onUpdateSyncBeats: (beats: number) => void;
  anySoloActive: boolean;
  onPlayTrack: () => void;
  onStopTrack: () => void;
}

export const TrackCard: React.FC<TrackCardProps> = ({
  trackId,
  isActive,
  onSelect,
  metadata,
  audioBuffer,
  effects,
  progress,
  onUploadSample,
  onDeleteSample,
  onUpdateEffects,
  syncBeats,
  onUpdateSyncBeats,
  anySoloActive,
  onPlayTrack,
  onStopTrack,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // States for recording integration in the track card
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch (e) {}
      }
    };
  }, []);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      let options = {};
      if (MediaRecorder.isTypeSupported('audio/webm')) {
        options = { mimeType: 'audio/webm' };
      } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
        options = { mimeType: 'audio/mp4' };
      }

      const mediaRecorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];
      setRecordingSeconds(0);

      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const mimeType = mediaRecorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        
        const file = new File([blob], `Rec_Spur_${trackId + 1}_${Date.now().toString().slice(-4)}.wav`, {
          type: mimeType,
        });

        onUploadSample(file);

        // Stop micro stream tracks
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);

      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);

    } catch (err) {
      console.error('Recording failed:', err);
      alert('Konnte die Aufnahme nicht starten. Bitte die Mikrofon-Freigabe im Browser gewähren.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
  };

  const formatTime = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const isPlayingNow = progress > 0 && progress < 1;

  // Determine if this channel should actually be muted because another is soloed
  const isSilencedBySolo = anySoloActive && !effects.solo && !effects.mute;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.type.includes('wav') || file.name.endsWith('.wav')) {
        onUploadSample(file);
      } else {
        alert("Bitte lade eine .wav Datei hoch!");
      }
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(true);
  };

  const handleDragLeave = () => {
    setIsDraggingFile(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.name.endsWith('.wav')) {
        onUploadSample(file);
      } else {
        alert("Nur .wav Dateien werden unterstützt.");
      }
    }
  };

  return (
    <div
      onClick={onSelect}
      className={`relative flex flex-col p-4 rounded-xl border transition-all cursor-pointer ${
        isActive
          ? 'bg-slate-900/90 border-cyan-500 shadow-md shadow-cyan-500/10'
          : 'bg-slate-950/85 border-slate-850 hover:border-slate-700'
      } ${isSilencedBySolo ? 'opacity-50' : ''}`}
      style={{ minHeight: '260px' }}
      id={`track-card-${trackId}`}
    >
      {/* Waveform track header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span
            className={`flex items-center justify-center w-7 h-7 rounded-lg text-xs font-bold leading-none ${
              isActive ? 'bg-cyan-500 text-slate-950' : 'bg-slate-800 text-slate-300'
            }`}
            id={`track-badge-${trackId}`}
          >
            S{trackId + 1}
          </span>
          <div className="overflow-hidden">
            <h4 className="text-xs font-semibold text-slate-200 truncate pr-2 max-w-[140px]">
              {metadata ? metadata.name : `Track Spur ${trackId + 1}`}
            </h4>
            <p className="text-[10px] font-mono text-slate-500">
              {metadata ? `${(metadata.duration).toFixed(2)}s` : 'Kein Sample'}
            </p>
          </div>
        </div>

        {/* Delete sample trigger */}
        {metadata && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDeleteSample();
            }}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-red-400 hover:border-red-500/30 transition-all cursor-pointer"
            id={`track-delete-btn-${trackId}`}
            title="Sample entfernen"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Main sample load zone / Waveform viewer */}
      {audioBuffer ? (
        <div className="mb-4" onClick={(e) => e.stopPropagation()}>
          <WaveformDisplay
            audioBuffer={audioBuffer}
            trimStart={effects.trimStart}
            trimEnd={effects.trimEnd}
            progress={progress}
            onTrimChange={(start, end) => onUpdateEffects({ trimStart: start, trimEnd: end })}
          />
          <div className="flex justify-between items-center text-[10px] font-mono text-slate-450 mt-1.5 px-0.5 select-none" id={`track-time-range-${trackId}`}>
            <span className="text-slate-500">0.00s (Start)</span>
            <span className="text-cyan-400 font-bold bg-slate-900 border border-slate-800/80 px-1.5 py-0.5 rounded leading-none">
              {progress > 0 ? `${(progress * audioBuffer.duration).toFixed(2)}s` : '0.00s'}
            </span>
            <span className="text-slate-500">{(audioBuffer.duration).toFixed(2)}s (End)</span>
          </div>
        </div>
      ) : (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={(e) => {
            e.stopPropagation();
            fileInputRef.current?.click();
          }}
          className={`flex-1 flex flex-col items-center justify-center border-2 border-dashed rounded-lg p-4 transition-colors mb-4 text-center ${
            isDraggingFile
              ? 'border-cyan-500 bg-cyan-950/20 text-cyan-400'
              : 'border-slate-800 hover:border-slate-700 bg-slate-900/30 hover:bg-slate-900/55'
          }`}
          id={`track-dropzone-${trackId}`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".wav"
            onChange={handleFileChange}
            className="hidden"
          />
          <UploadCloud className="w-6 h-6 text-slate-500 mb-1.5 animate-pulse" />
          <p className="text-[11px] font-medium text-slate-400">WAV Sample laden</p>
          <p className="text-[9px] text-slate-600 mt-0.5">Drag & Drop oder Drücken</p>
        </div>
      )}

      {/* Track Transport Section */}
      <div 
        className="mb-3 bg-slate-900/60 border border-slate-800/80 rounded-lg p-2 flex items-center justify-between gap-1"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="text-[9px] font-bold font-mono tracking-wider text-slate-500 uppercase select-none">
          Transport
        </span>
        
        <div className="flex items-center gap-1.5">
          {/* Individual Play */}
          <button
            onClick={() => {
              if (audioBuffer) {
                onPlayTrack();
              } else {
                alert("Bitte lade oder nimm zuerst ein Sample auf!");
              }
            }}
            disabled={!audioBuffer && !isRecording}
            className={`p-1.5 rounded-md transition-all cursor-pointer flex items-center justify-center ${
              isPlayingNow
                ? 'bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/20'
                : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-emerald-400 hover:border-emerald-500/20 disabled:opacity-30 disabled:hover:text-slate-400'
            }`}
            id={`track-play-btn-${trackId}`}
            title="Spur abspielen"
          >
            <Play className={`w-3.5 h-3.5 ${isPlayingNow ? 'fill-current' : ''}`} />
          </button>

          {/* Individual Stop */}
          <button
            onClick={onStopTrack}
            disabled={!audioBuffer && !isRecording}
            className="p-1.5 rounded-md bg-slate-950 border border-slate-800 text-slate-400 hover:text-rose-400 hover:border-rose-500/20 transition-all cursor-pointer flex items-center justify-center disabled:opacity-30 disabled:hover:text-amber-400"
            id={`track-stop-btn-${trackId}`}
            title="Wiedergabe stoppen"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>

          {/* Individual Record */}
          <button
            onClick={isRecording ? stopRecording : startRecording}
            className={`p-1.5 rounded-md transition-all cursor-pointer flex items-center gap-1 ${
              isRecording
                ? 'bg-rose-500 text-slate-950 shadow-sm shadow-rose-500/30 animate-pulse'
                : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-rose-500 hover:border-rose-500/30'
            }`}
            id={`track-rec-btn-${trackId}`}
            title={isRecording ? "Aufnahme stoppen" : "Über Mikrofon aufnehmen"}
          >
            {isRecording ? (
              <>
                <Circle className="w-3.5 h-3.5 fill-current" />
                <span className="text-[9px] font-bold font-mono pl-0.5">{formatTime(recordingSeconds)}</span>
              </>
            ) : (
              <Mic className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Channel Strip Mix Actions (MUTE / SOLO) */}
      <div className="grid grid-cols-3 gap-2 mb-3" onClick={(e) => e.stopPropagation()}>
        {/* MUTE button */}
        <button
          onClick={() => onUpdateEffects({ mute: !effects.mute })}
          className={`py-1 rounded text-[10px] font-bold font-mono tracking-wider transition-all cursor-pointer ${
            effects.mute
              ? 'bg-red-500 text-slate-950 shadow-xs shadow-red-500/30'
              : 'bg-slate-900 border border-slate-800/60 text-slate-400 hover:text-slate-200'
          }`}
          id={`track-mute-${trackId}`}
        >
          MUTE
        </button>

        {/* SOLO button */}
        <button
          onClick={() => onUpdateEffects({ solo: !effects.solo })}
          className={`py-1 rounded text-[10px] font-bold font-mono tracking-wider transition-all cursor-pointer ${
            effects.solo
              ? 'bg-yellow-500 text-slate-950 shadow-xs shadow-yellow-500/30'
              : 'bg-slate-900 border border-slate-800/60 text-slate-400 hover:text-slate-200'
          }`}
          id={`track-solo-${trackId}`}
        >
          SOLO
        </button>

        {/* LOOP toggle button */}
        <button
          onClick={() => onUpdateEffects({ loop: !effects.loop })}
          className={`py-1 rounded text-[10px] font-bold font-mono tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1 ${
            effects.loop
              ? 'bg-cyan-500 text-slate-950 shadow-xs shadow-cyan-500/30'
              : 'bg-slate-900 border border-slate-800/60 text-slate-400 hover:text-slate-200'
          }`}
          id={`track-loop-${trackId}`}
          title="Loop umschalten"
        >
          <Repeat className="w-3 h-3" />
          LOOP
        </button>
      </div>

      {/* Loop Size grid control (Größe des loops) */}
      <div className="mb-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-1">
          <span className="text-[9px] font-bold font-mono text-slate-500 uppercase">Loop-Größe (Beats)</span>
          <span className="text-[10px] font-mono text-cyan-400 font-bold">{syncBeats} Beats</span>
        </div>
        <div className="flex border border-slate-800/80 bg-slate-950 p-[2px] rounded-lg w-full">
          {[1, 2, 4, 8, 16].map((beats) => (
            <button
              key={beats}
              onClick={() => onUpdateSyncBeats(beats)}
              className={`flex-1 py-1 text-[9px] font-bold font-mono rounded-md transition-all cursor-pointer ${
                syncBeats === beats
                  ? 'bg-cyan-500 text-slate-950 font-black shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {beats === 4 ? '1 Bar' : beats === 8 ? '2 Bars' : beats === 16 ? '4 Bars' : `${beats}B`}
            </button>
          ))}
        </div>
      </div>

      {/* BPM & Sync section */}
      <div className="mb-3.5 bg-slate-900/30 border border-slate-800/40 rounded-lg p-2.5 flex flex-col gap-2" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <span className="text-[9px] font-bold font-mono text-slate-500 uppercase tracking-wider">TEMPO / SYNC</span>
          {effects.syncActive && (
            <span className="text-[8px] font-mono font-bold text-cyan-400 bg-cyan-500/10 px-1 py-0.5 rounded leading-none border border-cyan-500/20">
              {(audioEngine.calculatedBpm / (effects.trackBpm || 120)).toFixed(2)}x Speed
            </span>
          )}
        </div>
        
        <div className="flex gap-2 items-center">
          {/* Track original BPM adjuster */}
          <div className="flex-1 flex items-center justify-between gap-1 bg-slate-950 p-1 border border-slate-800/80 rounded-md">
            <button
              onClick={() => {
                const current = effects.trackBpm || 120;
                onUpdateEffects({ trackBpm: Math.max(40, Math.round((current - 1) * 10) / 10) });
              }}
              className="px-1.5 py-0.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded text-[10px] font-bold text-slate-400 hover:text-slate-200 transition-colors cursor-pointer select-none"
              title="-1 Original-BPM"
            >
              -
            </button>
            <div className="flex flex-col items-center flex-1 leading-none">
              <span className="text-[10px] font-bold font-mono text-slate-200">
                {(effects.trackBpm || 120).toFixed(1)}
              </span>
              <span className="text-[7px] font-mono font-bold text-slate-500 uppercase text-center mt-0.5">Track BPM</span>
            </div>
            <button
              onClick={() => {
                const current = effects.trackBpm || 120;
                onUpdateEffects({ trackBpm: Math.min(260, Math.round((current + 1) * 10) / 10) });
              }}
              className="px-1.5 py-0.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded text-[10px] font-bold text-slate-400 hover:text-slate-200 transition-colors cursor-pointer select-none"
              title="+1 Original-BPM"
            >
              +
            </button>
          </div>

          {/* Sync status trigger */}
          <button
            onClick={() => {
              const newSyncActive = !effects.syncActive;
              onUpdateEffects({ syncActive: newSyncActive });
            }}
            className={`px-3 py-1.5 rounded-md font-mono font-bold text-[10px] tracking-wider transition-all duration-250 cursor-pointer flex flex-col items-center justify-center leading-none select-none h-[32px] min-w-[54px] ${
              effects.syncActive
                ? 'bg-cyan-500 text-slate-950 font-black shadow-md shadow-cyan-500/25 border border-cyan-400/30'
                : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-cyan-400 hover:border-cyan-500/30'
            }`}
            title="Spur an das Master-Tempo angleichen / dehnen"
          >
            <span className="text-[7px] uppercase tracking-widest block font-bold leading-none mb-0.5">BPM</span>
            <span className="leading-none">SYNC</span>
          </button>
        </div>
      </div>

      {/* 3-Band Channel EQ knobs */}
      <div className="mb-3.5 bg-slate-900/40 border border-slate-800/40 rounded-lg p-2" onClick={(e) => e.stopPropagation()}>
        <div className="text-[9px] font-bold font-mono text-slate-500 uppercase mb-1.5 select-none tracking-wider text-center">
          3-Band EQ
        </div>
        <div className="grid grid-cols-3 gap-2">
          {/* EQ LOW (BASS) */}
          <div className="flex flex-col items-center">
            <span className="text-[8px] font-mono text-slate-400 font-bold mb-1">BASS</span>
            <div className="relative w-8 h-8 flex items-center justify-center bg-slate-950 rounded-full border border-slate-800 shadow-inner">
              <div 
                className="absolute w-0.5 h-3 bg-cyan-400 rounded-full origin-bottom"
                style={{
                  transform: `rotate(${((effects.eqLow + 24) / 36) * 270 - 135}deg)`,
                  bottom: '50%',
                }}
              />
            </div>
            <span className="text-[8px] font-mono font-bold text-slate-500 mt-1">
              {effects.eqLow > 0 ? `+${effects.eqLow}` : effects.eqLow}dB
            </span>
            <input
              type="range"
              min="-24"
              max="12"
              step="1"
              value={effects.eqLow}
              onChange={(e) => onUpdateEffects({ eqLow: parseInt(e.target.value) })}
              className="w-full mt-1.5 h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-400"
              title="Bass (Low Shelf)"
            />
          </div>

          {/* EQ MID (MITTEN) */}
          <div className="flex flex-col items-center">
            <span className="text-[8px] font-mono text-slate-400 font-bold mb-1 font-sans">MITTEN</span>
            <div className="relative w-8 h-8 flex items-center justify-center bg-slate-950 rounded-full border border-slate-800 shadow-inner">
              <div 
                className="absolute w-0.5 h-3 bg-yellow-400 rounded-full origin-bottom"
                style={{
                  transform: `rotate(${((effects.eqMid + 24) / 36) * 270 - 135}deg)`,
                  bottom: '50%',
                }}
              />
            </div>
            <span className="text-[8px] font-mono font-bold text-slate-500 mt-1">
              {effects.eqMid > 0 ? `+${effects.eqMid}` : effects.eqMid}dB
            </span>
            <input
              type="range"
              min="-24"
              max="12"
              step="1"
              value={effects.eqMid}
              onChange={(e) => onUpdateEffects({ eqMid: parseInt(e.target.value) })}
              className="w-full mt-1.5 h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-yellow-400"
              title="Mitten (Peaking Mid)"
            />
          </div>

          {/* EQ HIGH (TIEFEN / HÖHEN) */}
          <div className="flex flex-col items-center">
            <span className="text-[8px] font-mono text-slate-400 font-bold mb-1 uppercase">Höhen</span>
            <div className="relative w-8 h-8 flex items-center justify-center bg-slate-950 rounded-full border border-slate-800 shadow-inner">
              <div 
                className="absolute w-0.5 h-3 bg-orange-400 rounded-full origin-bottom"
                style={{
                  transform: `rotate(${((effects.eqHigh + 24) / 36) * 270 - 135}deg)`,
                  bottom: '50%',
                }}
              />
            </div>
            <span className="text-[8px] font-mono font-bold text-slate-500 mt-1">
              {effects.eqHigh > 0 ? `+${effects.eqHigh}` : effects.eqHigh}dB
            </span>
            <input
              type="range"
              min="-24"
              max="12"
              step="1"
              value={effects.eqHigh}
              onChange={(e) => onUpdateEffects({ eqHigh: parseInt(e.target.value) })}
              className="w-full mt-1.5 h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-400"
              title="Höhen (High Shelf)"
            />
          </div>
        </div>
      </div>

      {/* Tactile sliders for Volume and Panning */}
      <div className="grid grid-cols-2 gap-4 mt-auto pt-2 border-t border-slate-900" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
            <span>VOL</span>
            <span>{Math.round(effects.volume * 100)}</span>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={effects.volume}
            onChange={(e) => onUpdateEffects({ volume: parseFloat(e.target.value) })}
            className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
            id={`track-vol-slider-${trackId}`}
          />
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
            <span>PAN</span>
            <span>
              {effects.pan === 0 ? 'C' : effects.pan > 0 ? `R${Math.round(effects.pan * 10)}` : `L${Math.round(Math.abs(effects.pan) * 10)}`}
            </span>
          </div>
          <input
            type="range"
            min="-1"
            max="1"
            step="0.1"
            value={effects.pan}
            onChange={(e) => onUpdateEffects({ pan: parseFloat(e.target.value) })}
            className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
            id={`track-pan-slider-${trackId}`}
          />
        </div>
      </div>
    </div>
  );
};
