import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, query, where, getDocs, addDoc, deleteDoc, doc, limit } from 'firebase/firestore';
import { User as FirebaseUser } from 'firebase/auth';
import { Preset, EffectParams, SampleMetadata } from '../types';
import { FolderHeart, Save, RefreshCw, Trash2, Cloud, Lock } from 'lucide-react';

interface PresetsPanelProps {
  currentUser: FirebaseUser | null;
  currentTracksState: {
    [key: number]: {
      sample: SampleMetadata | null;
      effects: EffectParams;
    };
  };
  onLoadPreset: (tracksState: {
    [key: number]: {
      sample: SampleMetadata | null;
      effects: EffectParams;
    };
  }) => void;
}

export const PresetsPanel: React.FC<PresetsPanelProps> = ({
  currentUser,
  currentTracksState,
  onLoadPreset,
}) => {
  const [presets, setPresets] = useState<Preset[]>([]);
  const [newPresetName, setNewPresetName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPresets = async () => {
    if (!currentUser) {
      setPresets([]);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const q = query(
        collection(db, 'presets'),
        where('userId', '==', currentUser.uid),
        limit(20)
      );
      const querySnapshot = await getDocs(q);
      const fetched: Preset[] = [];
      querySnapshot.forEach((doc) => {
        fetched.push({
          id: doc.id,
          ...doc.data(),
        } as Preset);
      });
      setPresets(fetched);
    } catch (err: any) {
      console.error(err);
      setError("Fehler beim Abrufen der Cloud-Presets.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPresets();
  }, [currentUser]);

  const handleCreatePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (!newPresetName.trim()) {
      setError("Bitte gib einen Preset-Namen ein.");
      return;
    }

    setIsSaving(true);
    setError(null);

    // Filter out complex AudioBuffers or unneeded fields for firestore compatibility
    const tracksToSave: any = {};
    for (const id of [0, 1, 2, 3]) {
      tracksToSave[id] = {
        sample: currentTracksState[id].sample,
        effects: currentTracksState[id].effects,
      };
    }

    const presetPayload: Preset = {
      userId: currentUser.uid,
      name: newPresetName.trim(),
      createdAt: new Date().toISOString(),
      tracks: tracksToSave,
    };

    try {
      await addDoc(collection(db, 'presets'), presetPayload);
      setNewPresetName('');
      await fetchPresets();
    } catch (err: any) {
      console.error(err);
      setError("Fehler beim Speichern des Presets in der Cloud.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeletePreset = async (presetId: string) => {
    if (!presetId) return;
    setError(null);
    try {
      await deleteDoc(doc(db, 'presets', presetId));
      fetchPresets();
    } catch (err: any) {
      console.error(err);
      setError("Fehler beim Löschen des Presets.");
    }
  };

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-xl p-5 shadow-inner" id="presets-cloud-manager">
      <div className="flex items-center justify-between border-b border-slate-900 pb-3 mb-4">
        <div className="flex items-center gap-2">
          <FolderHeart className="w-5 h-5 text-cyan-400" />
          <h3 className="text-sm font-bold tracking-wider text-slate-200">PRESETS & CLOUD SAVE</h3>
        </div>
        {currentUser ? (
          <span className="flex items-center gap-1 text-[11px] font-mono text-emerald-400">
            <Cloud className="w-3.5 h-3.5 animate-pulse" />
            LIVE VERBUNDEN
          </span>
        ) : (
          <span className="flex items-center gap-1 text-[11px] font-mono text-slate-500">
            <Lock className="w-3.5 h-3.5" />
            NUR OFFLINE-MODUS
          </span>
        )}
      </div>

      {error && (
        <p className="text-xs text-red-400 bg-red-950/25 border border-red-900/30 rounded py-2 px-3 mb-4" id="preset-error">
          {error}
        </p>
      )}

      {/* Saving Input Form */}
      {currentUser ? (
        <form onSubmit={handleCreatePreset} className="flex gap-2 items-center mb-5" id="save-preset-form">
          <input
            type="text"
            placeholder="Neuer Preset Name..."
            value={newPresetName}
            onChange={(e) => setNewPresetName(e.target.value)}
            disabled={isSaving}
            className="flex-1 bg-slate-900 border border-slate-800 text-xs font-mono rounded-lg px-3 py-2.5 outline-none text-slate-200 focus:border-cyan-500 transition-colors"
            id="preset-name-input"
          />
          <button
            type="submit"
            disabled={isSaving}
            className="flex items-center gap-1.5 bg-cyan-500 hover:bg-cyan-650 text-slate-950 font-bold px-4 py-2.5 rounded-lg text-xs transition-colors cursor-pointer disabled:opacity-50"
            id="preset-save-submit"
          >
            <Save className="w-3.5 h-3.5" />
            SPEICHERN
          </button>
        </form>
      ) : (
        <div className="bg-slate-900/40 border border-dashed border-slate-850 p-4 rounded-lg text-center mb-5">
          <p className="text-xs text-slate-450 leading-relaxed max-w-sm mx-auto">
            Logge dich oben mit deinem Account ein, um eigene Loops, Mixer-Einstellungen und FX-Kombinationen dauerhaft in der Cloud zu sichern und abzurufen.
          </p>
        </div>
      )}

      {/* presets display board */}
      {isLoading ? (
        <div className="flex items-center justify-center p-6 gap-2 text-slate-400 text-xs font-mono">
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-cyan-400" />
          Presets werden geladen...
        </div>
      ) : presets.length === 0 ? (
        <p className="text-xs text-slate-500 text-center py-6 font-mono">
          {currentUser ? 'Noch keine Presets gespeichert. Erstelle dein erstes!' : 'Verbinde dich, um deine Cloud-Preset-Bank anzuzeigen.'}
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3" id="presets-list-grid">
          {presets.map((preset) => (
            <div
              key={preset.id}
              className="bg-slate-900 border border-slate-850 hover:border-slate-700 p-3 rounded-lg flex items-center justify-between group transition-all"
            >
              <div
                onClick={() => onLoadPreset(preset.tracks)}
                className="flex-1 cursor-pointer overflow-hidden"
                title="Preset laden"
              >
                <h4 className="text-xs font-bold text-slate-200 truncate group-hover:text-cyan-400 transition-colors">
                  {preset.name}
                </h4>
                <p className="text-[9px] font-mono text-slate-500">
                  {new Date(preset.createdAt).toLocaleDateString()}
                </p>
              </div>

              <button
                onClick={() => handleDeletePreset(preset.id!)}
                className="p-1 px-1.5 text-slate-500 hover:text-red-400 hover:bg-slate-950 rounded transition-colors cursor-pointer"
                id={`delete-preset-btn-${preset.id}`}
                title="Preset löschen"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
