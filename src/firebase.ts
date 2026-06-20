import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: "AIzaSyBqDEh_Mm8WCIrs0S9gF24ONaehMOrCVkE",
  authDomain: "gen-lang-client-0933467146.firebaseapp.com",
  projectId: "gen-lang-client-0933467146",
  storageBucket: "gen-lang-client-0933467146.firebasestorage.app",
  messagingSenderId: "1000408054088",
  appId: "1:1000408054088:web:8a64ade06b239e433b1b7d"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
export { GoogleAuthProvider };
