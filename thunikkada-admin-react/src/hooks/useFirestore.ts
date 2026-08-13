import { useCallback, useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  limit,
  startAfter,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  ref,
  uploadBytesResumable,
  getDownloadURL,
} from 'firebase/storage';
import { db, storage } from '../firebase';

function toPlain<T>(data: DocumentData, id: string): T {
  return { ...data, id } as T;
}

export function useCollection<T extends { id: string }>(collectionName: string) {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const snap = await getDocs(collection(db, collectionName));
      setData(snap.docs.map((d) => toPlain<T>(d.data(), d.id)));
    } catch (err) {
      console.error(`Failed to load ${collectionName}:`, err);
      setError(`Failed to load ${collectionName}`);
    } finally {
      setLoading(false);
    }
  }, [collectionName]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { data, loading, error, refresh };
}

export function usePaginatedCollection<T extends { id: string }>(
  collectionName: string,
  pageSize = 10,
) {
  const [data, setData] = useState<T[]>([]);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = query(
        collection(db, collectionName),
        limit(pageSize),
      );
      const snap = await getDocs(q);
      const items = snap.docs.map((d) => toPlain<T>(d.data(), d.id));
      setData(items);
      setLastDoc(snap.docs[snap.docs.length - 1] || null);
      setHasMore(snap.docs.length === pageSize);
    } catch (err) {
      console.error(`Failed to load paginated ${collectionName}:`, err);
      setError(`Failed to load ${collectionName}`);
    } finally {
      setLoading(false);
    }
  }, [collectionName, pageSize]);

  const loadMore = useCallback(async () => {
    if (!lastDoc || !hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      const q = query(
        collection(db, collectionName),
        startAfter(lastDoc),
        limit(pageSize),
      );
      const snap = await getDocs(q);
      const newItems = snap.docs.map((d) => toPlain<T>(d.data(), d.id));
      setData((prev) => [...prev, ...newItems]);
      setLastDoc(snap.docs[snap.docs.length - 1] || null);
      setHasMore(snap.docs.length === pageSize);
    } catch (err) {
      console.error(`Failed to load more ${collectionName}:`, err);
    } finally {
      setLoadingMore(false);
    }
  }, [collectionName, pageSize, lastDoc, hasMore, loadingMore]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  return { data, loading, loadingMore, hasMore, error, loadMore, refresh: loadInitial };
}

export function useDocument<T extends { id: string }>(
  collectionName: string,
  id: string | undefined,
) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!id) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const snap = await getDoc(doc(db, collectionName, id));
      if (snap.exists()) {
        setData(toPlain<T>(snap.data(), snap.id));
      } else {
        setData(null);
        setError('Document not found');
      }
    } catch (err) {
      console.error('Failed to load document:', err);
      setError('Failed to load document');
    } finally {
      setLoading(false);
    }
  }, [collectionName, id]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { data, loading, error, refresh };
}

export async function createDoc<T extends DocumentData>(
  collectionName: string,
  data: T,
  id?: string,
): Promise<string> {
  const payload = {
    ...data,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  if (id) {
    await setDoc(doc(db, collectionName, id), payload);
    return id;
  }
  const refDoc = await addDoc(collection(db, collectionName), payload);
  return refDoc.id;
}

export async function updateDocument(
  collectionName: string,
  id: string,
  data: DocumentData,
): Promise<void> {
  await updateDoc(doc(db, collectionName, id), {
    ...data,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteDocument(
  collectionName: string,
  id: string,
): Promise<void> {
  await deleteDoc(doc(db, collectionName, id));
}

export async function getSettings(): Promise<DocumentData | null> {
  const snap = await getDoc(doc(db, 'settings', 'general'));
  return snap.exists() ? snap.data() : null;
}

export async function saveSettings(data: DocumentData): Promise<void> {
  await setDoc(
    doc(db, 'settings', 'general'),
    { ...data, updatedAt: new Date().toISOString() },
    { merge: true },
  );
}

export function uploadImage(
  file: File,
  path: string,
  onProgress?: (pct: number) => void,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const storageRef = ref(storage, path);
    const task = uploadBytesResumable(storageRef, file);

    task.on(
      'state_changed',
      (snapshot) => {
        const pct = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
        onProgress?.(pct);
      },
      reject,
      async () => {
        const url = await getDownloadURL(task.snapshot.ref);
        resolve(url);
      },
    );
  });
}
