import React, { useState, useEffect } from 'react';
import { User, Lock, Mail, LogOut, Check, CircleAlert, Sparkles } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User as FirebaseUser,
  signInWithPopup,
} from 'firebase/auth';

interface AuthModalProps {
  onUserChanged: (user: FirebaseUser | null) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ onUserChanged }) => {
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      onUserChanged(user);
    });
    return () => unsubscribe();
  }, [onUserChanged]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setIsLoading(true);

    if (!email || !password) {
      setError("Bitte fülle alle Felder aus.");
      setIsLoading(false);
      return;
    }

    try {
      if (isSignUp) {
        await createUserWithEmailAndPassword(auth, email, password);
        setSuccess("Konto erfolgreich erstellt! Du bist eingeloggt.");
        setEmail('');
        setPassword('');
        setTimeout(() => setIsOpen(false), 2000);
      } else {
        await signInWithEmailAndPassword(auth, email, password);
        setSuccess("Willkommen zurück!");
        setEmail('');
        setPassword('');
        setTimeout(() => setIsOpen(false), 1500);
      }
    } catch (err: any) {
      console.error(err);
      if (err.code === 'auth/email-already-in-use') {
        setError("Diese E-Mail wird bereits verwendet.");
      } else if (err.code === 'auth/weak-password') {
        setError("Das Passwort ist zu kurz (mind. 6 Zeichen).");
      } else if (err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
        setError("Ungültiges Passwort oder Login-Daten.");
      } else {
        setError(err.message || "Authentifizierung fehlgeschlagen.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setSuccess(null);
    setIsLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setSuccess("Erfolgreich mit Google verbunden!");
      setTimeout(() => setIsOpen(false), 1500);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Google-Anmeldung fehlgeschlagen.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogOut = async () => {
    try {
      await signOut(auth);
      setSuccess("Erfolgreich abgemeldet.");
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: any) {
      setError("Fehler beim Abmelden.");
    }
  };

  return (
    <div className="relative" id="auth-panel">
      {currentUser ? (
        <div className="flex items-center gap-3 bg-slate-900 border border-slate-800 rounded-lg py-1.5 px-3">
          <div className="flex flex-col text-right">
            <span className="text-[10px] text-slate-500 font-mono">ANGEMELDET ALS</span>
            <span className="text-xs font-semibold text-slate-200 truncate max-w-[150px]">
              {currentUser.email}
            </span>
          </div>
          <button
            onClick={handleLogOut}
            className="p-2 rounded-md bg-slate-950 border border-slate-800 text-slate-400 hover:text-red-400 hover:border-red-550 transition-all cursor-pointer"
            id="auth-logout-btn"
            title="Abmelden"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <button
          onClick={() => setIsOpen(true)}
          className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-850 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-slate-200 transition-all font-bold px-2.5 py-1 rounded-md text-[10px] uppercase font-mono tracking-wider cursor-pointer"
          id="auth-open-modal-btn"
        >
          <User className="w-3.5 h-3.5 text-cyan-400" />
          Sync
        </button>
      )}

      {/* Modal dialog overlay */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div
            className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-2xl relative animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
            id="auth-dialog-card"
          >
            {/* Header */}
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-850">
              <h3 className="text-sm font-black text-slate-100 tracking-wide flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-400" />
                {isSignUp ? 'NEUES KONTO ERSTELLEN' : 'CLOUD-PRESETS FREISCHALTEN'}
              </h3>
              <button
                onClick={() => setIsOpen(false)}
                className="text-slate-450 hover:text-slate-200 text-sm font-sans px-2 cursor-pointer"
                id="auth-close-modal-btn"
              >
                ✕
              </button>
            </div>

            {/* Notification bubbles */}
            {error && (
              <div className="flex items-center gap-2 text-xs bg-red-950/35 border border-red-500/20 text-red-300 p-2.5 rounded-lg mb-4">
                <CircleAlert className="w-4 h-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="flex items-center gap-2 text-xs bg-emerald-950/35 border border-emerald-500/20 text-emerald-300 p-2.5 rounded-lg mb-4">
                <Check className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>{success}</span>
              </div>
            )}

            <form onSubmit={handleAuth} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-mono text-slate-500 tracking-wider">E-MAIL ADRESSE</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@beispiel.de"
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-slate-950 border border-slate-800 text-slate-200 outline-none focus:border-cyan-500 transition-colors"
                    id="auth-email-input"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-mono text-slate-500 tracking-wider">PASSWORT</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-slate-950 border border-slate-800 text-slate-200 outline-none focus:border-cyan-500 transition-colors"
                    id="auth-pass-input"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full mt-2 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold rounded-lg text-xs transition-colors shadow-md shadow-cyan-500/10 cursor-pointer disabled:opacity-50"
                id="auth-submit-btn"
              >
                {isLoading ? 'AUSFÜHREN...' : isSignUp ? 'REGISTRIEREN & SYNCEN' : 'EINLOGGEN'}
              </button>
            </form>

            <div className="relative my-4 flex items-center justify-center">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-800"></div>
              </div>
              <span className="relative bg-slate-900 px-3 text-[10px] font-mono tracking-wider text-slate-500">ODER</span>
            </div>

            <button
              onClick={handleGoogleSignIn}
              disabled={isLoading}
              className="w-full py-2 bg-slate-950 hover:bg-slate-850 border border-slate-800 hover:border-slate-700 text-slate-200 font-bold rounded-lg text-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              id="auth-google-btn"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" width="24" height="24" xmlns="http://www.w3.org/2000/svg">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335"/>
              </svg>
              MIT GOOGLE ANMELDEN
            </button>

            <div className="mt-4 pt-3 border-t border-slate-850 text-center">
              <button
                onClick={() => {
                  setIsSignUp(!isSignUp);
                  setError(null);
                }}
                className="text-[11px] text-cyan-400 hover:text-cyan-300 underline font-medium cursor-pointer"
                id="auth-toggle-view"
              >
                {isSignUp ? 'Du hast bereits ein Konto? Login' : 'Noch kein Konto? Registrieren'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
