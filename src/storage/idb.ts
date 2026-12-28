import type { ComicProject, NewsPack, ProjectSnapshot } from '../domain/types';

export const DB_NAME = 'comic-newsroom';
export const DB_VERSION = 3;
export const STORE_PROJECTS = 'projects';
export const STORE_NEWS_PACKS = 'newsPacks';
export const STORE_SNAPSHOTS = 'projectSnapshots';

let dbPromise: Promise<IDBDatabase> | null = null;
let factoryOverride: IDBFactory | null = null;

/** 테스트에서 별도 IndexedDB 팩토리를 주입할 때 쓴다. null이면 전역 indexedDB. */
export function configureIdb(factory: IDBFactory | null): void {
  factoryOverride = factory;
  dbPromise = null;
}

function getFactory(): IDBFactory {
  const factory = factoryOverride ?? (typeof indexedDB !== 'undefined' ? indexedDB : null);
  if (!factory) throw new Error('이 브라우저에서는 저장소를 사용할 수 없어요.');
  return factory;
}

export function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  const factory = getFactory();
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = factory.open(DB_NAME, DB_VERSION);
    } catch (error) {
      reject(error instanceof Error ? error : new Error('저장소를 열지 못했어요.'));
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        const store = db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_NEWS_PACKS)) {
        db.createObjectStore(STORE_NEWS_PACKS, { keyPath: 'packId' });
      }
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        const snapshots = db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'id' });
        snapshots.createIndex('projectId', 'projectId', { unique: false });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error('저장소를 열지 못했어요.'));
    request.onblocked = () => reject(new Error('다른 창에서 저장소를 쓰고 있어요. 그 창을 닫고 다시 시도해 주세요.'));
  });
  dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
}

function runRequest<T>(
  storeName: string,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        let tx: IDBTransaction;
        let request: IDBRequest<T>;
        try {
          tx = db.transaction(storeName, mode);
          request = operation(tx.objectStore(storeName));
        } catch (error) {
          reject(error instanceof Error ? error : new Error('저장소 요청을 만들지 못했어요.'));
          return;
        }
        let result: T;
        let settled = false;
        const settle = (fn: () => void) => {
          if (settled) return;
          settled = true;
          fn();
        };
        request.onsuccess = () => {
          result = request.result;
        };
        request.onerror = () => {
          settle(() => reject(request.error ?? new Error('저장소 요청이 실패했어요.')));
        };
        tx.oncomplete = () => {
          settle(() => resolve(result));
        };
        tx.onerror = () => {
          settle(() => reject(tx.error ?? request.error ?? new Error('저장소 요청이 실패했어요.')));
        };
        tx.onabort = () => {
          settle(() => reject(tx.error ?? request.error ?? new Error('저장이 취소되었어요.')));
        };
      }),
  );
}

export async function closeDb(): Promise<void> {
  if (!dbPromise) return;
  try {
    const db = await dbPromise;
    db.close();
  } catch {
    // 무시
  }
  dbPromise = null;
}

export function listProjects(): Promise<ComicProject[]> {
  return runRequest<ComicProject[]>(STORE_PROJECTS, 'readonly', (store) => store.getAll());
}

export function getProject(id: string): Promise<ComicProject | undefined> {
  return runRequest<ComicProject | undefined>(STORE_PROJECTS, 'readonly', (store) => store.get(id));
}

export function putProject(project: ComicProject): Promise<IDBValidKey> {
  return runRequest<IDBValidKey>(STORE_PROJECTS, 'readwrite', (store) => store.put(project));
}

export function deleteProject(id: string): Promise<undefined> {
  return runRequest<undefined>(STORE_PROJECTS, 'readwrite', (store) => store.delete(id));
}

export function listPacks(): Promise<NewsPack[]> {
  return runRequest<NewsPack[]>(STORE_NEWS_PACKS, 'readonly', (store) => store.getAll());
}

export function getPack(packId: string): Promise<NewsPack | undefined> {
  return runRequest<NewsPack | undefined>(STORE_NEWS_PACKS, 'readonly', (store) => store.get(packId));
}

export function putPack(pack: NewsPack): Promise<IDBValidKey> {
  return runRequest<IDBValidKey>(STORE_NEWS_PACKS, 'readwrite', (store) => store.put(pack));
}

export function deletePack(packId: string): Promise<undefined> {
  return runRequest<undefined>(STORE_NEWS_PACKS, 'readwrite', (store) => store.delete(packId));
}

export function listProjectSnapshots(projectId?: string): Promise<ProjectSnapshot[]> {
  return runRequest<ProjectSnapshot[]>(STORE_SNAPSHOTS, 'readonly', (store) => {
    if (projectId !== undefined) {
      return store.index('projectId').getAll(projectId);
    }
    return store.getAll();
  });
}

export function putProjectSnapshot(snapshot: ProjectSnapshot): Promise<IDBValidKey> {
  return runRequest<IDBValidKey>(STORE_SNAPSHOTS, 'readwrite', (store) => store.put(snapshot));
}

export function deleteProjectSnapshot(id: string): Promise<undefined> {
  return runRequest<undefined>(STORE_SNAPSHOTS, 'readwrite', (store) => store.delete(id));
}

export async function deleteSnapshotsForProject(projectId: string): Promise<void> {
  const snapshots = await listProjectSnapshots(projectId);
  for (const snapshot of snapshots) {
    await deleteProjectSnapshot(snapshot.id);
  }
}

export async function clearAllData(): Promise<void> {
  await runRequest<undefined>(STORE_PROJECTS, 'readwrite', (store) => store.clear());
  await runRequest<undefined>(STORE_NEWS_PACKS, 'readwrite', (store) => store.clear());
  await runRequest<undefined>(STORE_SNAPSHOTS, 'readwrite', (store) => store.clear());
}
