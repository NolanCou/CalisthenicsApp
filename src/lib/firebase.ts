import firebaseConfig from '../../firebase/firebase-applet-config.json';
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';

export const app =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);

function initDb(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId,
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db: Firestore = initDb();

export const isEmbeddedIframe: boolean = (() => {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
})();

export function normalizeLocalhostForAuth(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  if (window.location.hostname === '127.0.0.1') {
    const targetUrl = new URL(window.location.href);
    targetUrl.hostname = 'localhost';
    window.location.replace(targetUrl.toString());
    return true;
  }
  return false;
}

export interface GoogleSignInOutcome {
  user: User | null;
  error: string | null;
  errorCode: string | null;
  needsExternalBrowser: boolean;
  redirectingToLocalhost: boolean;
}

function getFirebaseErrorCode(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code: unknown }).code === 'string'
  ) {
    return (error as { code: string }).code;
  }
  return 'auth/unknown';
}

export async function signInWithGooglePopup(): Promise<GoogleSignInOutcome> {
  if (normalizeLocalhostForAuth()) {
    return {
      user: null,
      error: null,
      errorCode: null,
      needsExternalBrowser: false,
      redirectingToLocalhost: true,
    };
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const credential = await signInWithPopup(auth, provider);
    return {
      user: credential.user,
      error: null,
      errorCode: null,
      needsExternalBrowser: false,
      redirectingToLocalhost: false,
    };
  } catch (error: unknown) {
    const errorCode = getFirebaseErrorCode(error);
    switch (errorCode) {
      case 'auth/popup-blocked':
        return {
          user: null,
          error:
            'La fenêtre de connexion Google a été bloquée. Ouvre l’application dans ton navigateur pour te connecter.',
          errorCode,
          needsExternalBrowser: true,
          redirectingToLocalhost: false,
        };
      case 'auth/popup-closed-by-user':
        return {
          user: null,
          error: 'Connexion annulée avant la fin. Réessaie quand tu es prêt.',
          errorCode,
          needsExternalBrowser: isEmbeddedIframe,
          redirectingToLocalhost: false,
        };
      case 'auth/cancelled-popup-request':
        return {
          user: null,
          error: 'Une autre tentative de connexion est déjà en cours.',
          errorCode,
          needsExternalBrowser: false,
          redirectingToLocalhost: false,
        };
      case 'auth/unauthorized-domain':
        return {
          user: null,
          error:
            'Ce domaine ne permet pas encore la connexion Google. Ouvre l’application dans le navigateur ou vérifie l’URL d’accès.',
          errorCode,
          needsExternalBrowser: true,
          redirectingToLocalhost: false,
        };
      case 'auth/network-request-failed':
        return {
          user: null,
          error:
            'Connexion réseau impossible pour l’instant. Vérifie ton accès puis réessaie.',
          errorCode,
          needsExternalBrowser: false,
          redirectingToLocalhost: false,
        };
      default:
        return {
          user: null,
          error:
            'Impossible de finaliser la connexion Google. Tu peux réessayer ou ouvrir l’application dans le navigateur.',
          errorCode,
          needsExternalBrowser: isEmbeddedIframe,
          redirectingToLocalhost: false,
        };
    }
  }
}

export async function signOutFromAuth(): Promise<void> {
  await signOut(auth);
}

export { firebaseConfig };
