import {getApp, getApps, initializeApp} from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {getFirestore} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
] as const;

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  googleAuthProvider.addScope(scope);
}

let isSigningIn = false;
// Cache OAuth access token strictly in memory (never in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
const tokenListeners = new Set<(token: string | null) => void>();

function notifyTokenListeners(token: string | null) {
  for (const listener of tokenListeners) {
    listener(token);
  }
}

onAuthStateChanged(auth, (user) => {
  if (!user) {
    cachedAccessToken = null;
    notifyTokenListeners(null);
  } else if (!cachedAccessToken && !isSigningIn) {
    notifyTokenListeners(null);
  }
});

export const signInWithGoogle = async () => {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, googleAuthProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken ?? null;
    notifyTokenListeners(cachedAccessToken);
    return result;
  } finally {
    isSigningIn = false;
  }
};

export const getWorkspaceAccessToken = (): string | null => cachedAccessToken;

export const subscribeWorkspaceAccessToken = (
  listener: (token: string | null) => void,
): (() => void) => {
  tokenListeners.add(listener);
  listener(cachedAccessToken);
  return () => {
    tokenListeners.delete(listener);
  };
};

export const logOutFirebase = async () => {
  cachedAccessToken = null;
  notifyTokenListeners(null);
  await signOut(auth);
};

export {onAuthStateChanged, type User};

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, {...init, headers});
}

export async function optionalAuthFetch(input: string, init: RequestInit = {}): Promise<Response> {
  try {
    await Promise.race([
      auth.authStateReady(),
      new Promise((resolve) => setTimeout(resolve, 400)),
    ]);
  } catch {
    // Proceed as guest
  }

  const headers = new Headers(init.headers);
  const user = auth.currentUser;
  if (user) {
    try {
      const token = await Promise.race([
        user.getIdToken(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 500)),
      ]);
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    } catch {
      // Proceed as guest if token refresh fails
    }
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, {...init, headers});
}
