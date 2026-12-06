import { PendingDutyEndSubmission, PendingRoutePoint } from '../types/rpboy';

const DB_NAME = 'rpboy_offline_db';
const DB_VERSION = 1;
const STORE_DUTY_END = 'pending_duty_end';
const STORE_ROUTE_POINTS = 'pending_route_points';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DUTY_END)) {
        db.createObjectStore(STORE_DUTY_END, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ROUTE_POINTS)) {
        db.createObjectStore(STORE_ROUTE_POINTS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function savePendingDutyEnd(item: PendingDutyEndSubmission): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_DUTY_END, 'readwrite');
    tx.objectStore(STORE_DUTY_END).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getPendingDutyEnds(uid: string): Promise<PendingDutyEndSubmission[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DUTY_END, 'readonly');
    const req = tx.objectStore(STORE_DUTY_END).getAll();
    req.onsuccess = () => {
      const all = (req.result || []) as PendingDutyEndSubmission[];
      resolve(all.filter((x) => x.uid === uid));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function removePendingDutyEnd(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_DUTY_END, 'readwrite');
    tx.objectStore(STORE_DUTY_END).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function enqueueRoutePoint(point: PendingRoutePoint): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ROUTE_POINTS, 'readwrite');
    tx.objectStore(STORE_ROUTE_POINTS).put(point);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getPendingRoutePoints(uid: string): Promise<PendingRoutePoint[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ROUTE_POINTS, 'readonly');
    const req = tx.objectStore(STORE_ROUTE_POINTS).getAll();
    req.onsuccess = () => {
      const all = (req.result || []) as PendingRoutePoint[];
      resolve(
        all.filter((x) => x.uid === uid).sort((a, b) => a.recordedAtMs - b.recordedAtMs)
      );
    };
    req.onerror = () => reject(req.error);
  });
}

export async function removePendingRoutePoint(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ROUTE_POINTS, 'readwrite');
    tx.objectStore(STORE_ROUTE_POINTS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
