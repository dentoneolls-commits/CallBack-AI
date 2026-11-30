import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export const OperationType: {
  readonly CREATE: 'create';
  readonly UPDATE: 'update';
  readonly DELETE: 'delete';
  readonly LIST: 'list';
  readonly GET: 'get';
  readonly WRITE: 'write';
} = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

export const isFirebaseConfigured: boolean;
export const activeProjectId: string | null;
export const app: FirebaseApp | null;
export const auth: Auth | null;
export const db: Firestore | null;

export function parseFirebaseConfigInput(rawInput: string): FirebaseWebConfig;
export function getActiveFirebaseConfig(): FirebaseWebConfig | null;
export function saveManualFirebaseConfig(rawInput: string): FirebaseWebConfig;
export function clearManualFirebaseConfig(): void;
export function handleFirestoreError(
  error: unknown,
  operationType: 'create' | 'update' | 'delete' | 'list' | 'get' | 'write',
  path: string | null
): never;
export function testConnection(): Promise<{ ok: boolean; error?: string }>;
