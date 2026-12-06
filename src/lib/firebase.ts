import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);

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
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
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

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration — client is offline.');
      return false;
    }
    return true;
  }
}

export function mapEmployeeIdToEmail(employeeId: string): string {
  const cleaned = employeeId.trim().toLowerCase();
  if (cleaned.includes('@')) return cleaned;
  return `${cleaned}@rpboy.app`;
}

const ROUTE_PALETTE = [
  '#DC2626',
  '#2563EB',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#0891B2',
  '#DB2777',
  '#4F46E5',
];

export function deriveRouteColor(employeeId: string): string {
  const normalized = employeeId.trim().toUpperCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return ROUTE_PALETTE[hash % ROUTE_PALETTE.length];
}

/**
 * Used ONLY by an authenticated Distributor Admin (via Google Sign-In)
 * inside the Setup Utility to provision a new employee into the shared Firebase Auth & Firestore.
 * Uses a secondary Firebase app instance so the Admin session is not disturbed.
 */
export async function adminCreateEmployeeAccount(params: {
  employeeId: string;
  password: string;
  name: string;
  mobile: string;
  assignedArea: string;
}): Promise<{ uid: string; employeeId: string }> {
  const normalizedId = params.employeeId.trim().toUpperCase();
  const authEmail = mapEmployeeIdToEmail(normalizedId);
  const secondaryAppName = 'AdminProvisioner';
  const secondaryApp = getApps().some((a) => a.name === secondaryAppName)
    ? getApp(secondaryAppName)
    : initializeApp(firebaseConfig, secondaryAppName);
  const secondaryAuth = getAuth(secondaryApp);

  const cred = await createUserWithEmailAndPassword(secondaryAuth, authEmail, params.password);
  const newUid = cred.user.uid;
  await firebaseSignOut(secondaryAuth);

  try {
    await setDoc(doc(db, 'employees', newUid), {
      uid: newUid,
      employeeId: normalizedId,
      name: params.name.trim(),
      mobile: params.mobile.trim(),
      assignedArea: params.assignedArea.trim(),
      routeColor: deriveRouteColor(normalizedId),
      accountStatus: 'Pending Activation',
      dutyStatus: 'Off Duty',
      preferredLang: 'en',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `employees/${newUid}`);
  }

  return { uid: newUid, employeeId: normalizedId };
}

export { firebaseConfig };
