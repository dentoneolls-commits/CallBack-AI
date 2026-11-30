import { getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  setPersistence,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';

const STORAGE_KEY = 'callbackai_firebase_config';

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

function readEnvFirebaseConfig() {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const storageBucket = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET;
  const messagingSenderId = import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID;
  const appId = import.meta.env.VITE_FIREBASE_APP_ID;

  if (apiKey && projectId && appId) {
    return {
      apiKey,
      authDomain: authDomain || `${projectId}.firebaseapp.com`,
      projectId,
      storageBucket: storageBucket || `${projectId}.appspot.com`,
      messagingSenderId: messagingSenderId || '',
      appId,
    };
  }
  return null;
}

export function parseFirebaseConfigInput(rawInput) {
  if (!rawInput || typeof rawInput !== 'string') {
    throw new Error('Please paste your firebaseConfig object.');
  }

  let cleaned = rawInput.trim();

  // Strip optional variable declaration like `const firebaseConfig =` and trailing semicolon
  cleaned = cleaned
    .replace(/^(export\s+)?(const|let|var)\s+\w+\s*=\s*/i, '')
    .replace(/;+\s*$/, '')
    .trim();

  // Extract object braces if extra comments/code surround it
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('Could not find a valid { ... } firebaseConfig object.');
  }
  cleaned = cleaned.slice(firstBrace, lastBrace + 1);

  // Strip single-line comments without stripping URLs like https://
  cleaned = cleaned.replace(/(^|\s)\/\/.*$/gm, '');

  // Convert JS object literal keys/quotes safely to valid JSON
  const jsonReady = cleaned
    .replace(/(['"])?([a-zA-Z0-9_]+)(['"])?\s*:/g, '"$2":')
    .replace(/'([^'\\]*(?:\\.[^'\\]*)*)'/g, '"$1"')
    .replace(/,\s*([}\]])/g, '$1');

  let parsed;
  try {
    parsed = JSON.parse(jsonReady);
  } catch {
    throw new Error(
      'Unable to parse firebaseConfig. Paste the JSON or JS object from Firebase Console -> Project Settings.'
    );
  }

  if (!parsed || typeof parsed !== 'object' || !parsed.apiKey || !parsed.projectId || !parsed.appId) {
    throw new Error('firebaseConfig must include apiKey, projectId, and appId.');
  }

  return {
    apiKey: String(parsed.apiKey).trim(),
    authDomain: String(parsed.authDomain || `${parsed.projectId}.firebaseapp.com`).trim(),
    projectId: String(parsed.projectId).trim(),
    storageBucket: String(parsed.storageBucket || `${parsed.projectId}.appspot.com`).trim(),
    messagingSenderId: String(parsed.messagingSenderId || '').trim(),
    appId: String(parsed.appId).trim(),
  };
}

function readStoredFirebaseConfig() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.apiKey && parsed.projectId && parsed.appId) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function getActiveFirebaseConfig() {
  return readEnvFirebaseConfig() || readStoredFirebaseConfig();
}

export function saveManualFirebaseConfig(rawInput) {
  const normalized = parseFirebaseConfigInput(rawInput);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  }
  return normalized;
}

export function clearManualFirebaseConfig() {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(STORAGE_KEY);
  }
}

const activeConfig = getActiveFirebaseConfig();

export const isFirebaseConfigured = Boolean(activeConfig);
export const activeProjectId = activeConfig?.projectId || null;

let app = null;
let auth = null;
let db = null;

if (activeConfig) {
  app = getApps().length ? getApps()[0] : initializeApp(activeConfig);
  auth = getAuth(app);
  setPersistence(auth, browserLocalPersistence).catch((err) => {
    console.warn('Auth persistence warning:', err);
  });
  db = getFirestore(app);
}

export { app, auth, db };

export function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid ?? null,
      email: auth?.currentUser?.email ?? null,
      emailVerified: auth?.currentUser?.emailVerified ?? null,
      isAnonymous: auth?.currentUser?.isAnonymous ?? null,
      tenantId: auth?.currentUser?.tenantId ?? null,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'settings', 'seo'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration: client is offline.');
    }
  }
}

if (db) {
  testConnection();
}
