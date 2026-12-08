import { initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';

// Firebase web config is public by design (it only identifies the project).
// Override with VITE_FIREBASE_* at build time if the project changes.
const firebaseConfig: FirebaseOptions = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyAZbMdCmTouIYPXyq_L9wijWLLEVIcRNeE',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'ielts-web-f1283.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'ielts-web-f1283',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'ielts-web-f1283.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '463246812131',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:463246812131:web:5d82d7523e2bb0acbdf6d6',
};

const firebaseApp = initializeApp(firebaseConfig);

export const firebaseAuth = getAuth(firebaseApp);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export interface GoogleIdentity {
  idToken: string;
  email: string;
  name: string;
  picture: string | null;
}

/** True when the PWA is running inside the native WebView shell. */
export function isEmbeddedShell(): boolean {
  return typeof window !== 'undefined' && Boolean((window as unknown as { AndroidDownload?: unknown }).AndroidDownload);
}

function toIdentity(user: { getIdToken: () => Promise<string>; email: string | null; displayName: string | null; photoURL: string | null }): Promise<GoogleIdentity> {
  return user.getIdToken().then((idToken) => ({
    idToken,
    email: user.email || '',
    name: user.displayName || user.email?.split('@')[0] || 'IELTS Learner',
    picture: user.photoURL || null,
  }));
}

/**
 * Opens Google's account picker. In a browser a popup is used; in the WebView
 * shell a redirect is used, because a popup opened in an external browser would
 * lose the postMessage result when it tried to return to the app.
 * Returns null when the page is navigating away for a redirect.
 */
export async function signInWithGoogle(): Promise<GoogleIdentity | null> {
  if (isEmbeddedShell()) {
    await signInWithRedirect(firebaseAuth, googleProvider);
    return null;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(Object.assign(new Error('Google sign-in timed out'), { code: 'auth/signin-timeout' }));
    }, 45_000);
  });
  try {
    const credential = await Promise.race([signInWithPopup(firebaseAuth, googleProvider), timeout]);
    return await toIdentity(credential.user);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Called by /auth/google/return after Firebase redirects back into the app. */
export async function completeGoogleRedirect(): Promise<GoogleIdentity | null> {
  const result = await getRedirectResult(firebaseAuth);
  return result ? toIdentity(result.user) : null;
}
