import {tx} from '../i18n/core';
import {
  doc,
  collection,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db,auth } from '../firebase';
import {PhotoMemoryCache} from '../utils/photoMemoryCache';
import { validPhotoSource } from '../utils/salonPhoto';

const path = (salonId: string) => collection(db, 'salonMedia', salonId, 'photos');

const photoCache = new PhotoMemoryCache();
let revision=0;
const inflightCache = new Map<string, Promise<Record<string, string>>>();

function cacheKey(salonId: string, full: boolean): string {
  return `${auth.currentUser?.uid??'public'}:${salonId}:${full ? 'full' : 'cover'}`;
}

export function getCachedSalonPhotos(
  salonId: string,
  full = false
): Record<string, string> | undefined {
  if (!salonId) return undefined;
  const exact = photoCache.get(cacheKey(salonId, full));
  if (exact) return exact;
  if (!full) {
    const fullCached = photoCache.get(cacheKey(salonId, true));
    if (fullCached) {
      return fullCached.cover ? { cover: fullCached.cover } : {};
    }
  }
  return undefined;
}

export async function loadSalonPhotos(
  salonId: string,
  full = false
): Promise<Record<string, string>> {
  const key = cacheKey(salonId, full);
  const cached = getCachedSalonPhotos(salonId, full);
  if (cached) return cached;

  const existing = inflightCache.get(key);
  if (existing) return existing;

  const scope=auth.currentUser?.uid??'public';
  const requestRevision=revision;
  const request:Promise<Record<string,string>> = Promise.resolve().then(async () => {
    try {
      const docs = full
        ? (await getDocs(path(salonId))).docs
        : [await getDoc(doc(path(salonId), 'cover'))];
      if(scope!==(auth.currentUser?.uid??'public'))return {};
      if(requestRevision!==revision)return loadSalonPhotos(salonId,full);
      const result = Object.fromEntries(
        docs
          .filter((d) => d.exists() && validPhotoSource(d.data()?.src))
          .map((d) => [d.id, d.data()!.src])
      );
      photoCache.set(key, result);
      if (full) {
        photoCache.set(
          cacheKey(salonId, false),
          result.cover ? { cover: result.cover } : {}
        );
      }
      return result;
    } finally {
      if(inflightCache.get(key)===request)inflightCache.delete(key);
    }
  });

  inflightCache.set(key, request);
  return request;
}

export async function saveSalonPhoto(
  salonId: string,
  slot: string,
  src: string | null
) {
  if (src !== null && !validPhotoSource(src)) {
    throw Error(tx("salon.mda90c8750c"));
  }
  const coverKey=cacheKey(salonId,false),fullKey=cacheKey(salonId,true);
  const ref = doc(path(salonId), slot);
  if (src === null) await deleteDoc(ref);
  else await setDoc(ref, { src, updatedAt: serverTimestamp() });
  revision++;
  inflightCache.clear();
  photoCache.delete(coverKey);
  photoCache.delete(fullKey);
  window.dispatchEvent(
    new CustomEvent('salon-media-changed', { detail: salonId })
  );
}
