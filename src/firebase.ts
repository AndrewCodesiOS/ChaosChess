import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInAnonymously,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';

const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID || 'chaos-chess-33fe5').trim();
const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY || '').trim();
const appId = (
  import.meta.env.VITE_FIREBASE_APP_ID || '1:976374479235:web:39fb74679a5aab0c7ddeb6'
).trim();
const messagingSenderId = (
  import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '976374479235'
).trim();
const authDomain = (
  import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'chaos-chess-33fe5.firebaseapp.com'
).trim();
const storageBucket = (
  import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'chaos-chess-33fe5.firebasestorage.app'
).trim();
const measurementId = (import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-B4KNBHTYNB').trim();
const firestoreDatabaseId = (import.meta.env.VITE_FIREBASE_DATABASE_ID || '(default)').trim();

export const isFirebaseConfigured = Boolean(apiKey && appId && projectId);

const firebaseConfig = {
  apiKey,
  authDomain,
  projectId,
  storageBucket,
  messagingSenderId,
  appId,
  measurementId,
};

let app: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;

if (isFirebaseConfigured) {
  app = initializeApp(firebaseConfig);
  const dbId =
    firestoreDatabaseId && firestoreDatabaseId !== '(default)'
      ? firestoreDatabaseId
      : undefined;
  try {
    dbInstance = dbId
      ? initializeFirestore(app, { experimentalAutoDetectLongPolling: true }, dbId)
      : initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
  } catch {
    dbInstance = dbId ? getFirestore(app, dbId) : getFirestore(app);
  }
  authInstance = getAuth(app);
}

export const db: Firestore | null = dbInstance;
export const auth: Auth | null = authInstance;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const FIREBASE_PROJECT_ID = projectId;
export const FIREBASE_CONSOLE_AUTH_URL = `https://console.firebase.google.com/project/${projectId}/authentication/providers`;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isQuotaExceededError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return msg.toLowerCase().includes('quota exceeded') || msg.includes('resource-exhausted');
}

export function formatSafePlayerName(user: User | null): string {
  if (!user) return 'Player';
  if (user.isAnonymous) return 'Guest';
  const raw = (user.displayName ?? '').trim();
  // Never store email addresses as public match labels (PII isolation)
  if (!raw || raw.includes('@')) return 'Player';
  const cleaned = raw.replace(/\s+/g, ' ').slice(0, 40).trim();
  return cleaned.length > 0 ? cleaned : 'Player';
}

export async function signInWithGoogle(): Promise<User> {
  if (!auth) {
    throw new Error('Add VITE_FIREBASE_API_KEY and VITE_FIREBASE_APP_ID in Settings → Secrets first.');
  }
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signInAsGuest(): Promise<User> {
  if (!auth) {
    throw new Error('Add VITE_FIREBASE_API_KEY and VITE_FIREBASE_APP_ID in Settings → Secrets first.');
  }
  try {
    const cred = await signInAnonymously(auth);
    return cred.user;
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'auth/operation-not-allowed' ||
      code === 'auth/admin-restricted-operation'
    ) {
      throw new Error(
        'Guest sign-in is not enabled yet in Firebase Console. Enable Anonymous sign-in under Authentication → Sign-in method, or use Sign in with Google.'
      );
    }
    throw err;
  }
}

export async function signOutUser(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

async function testConnection(): Promise<void> {
  if (typeof window === 'undefined' || !db) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
