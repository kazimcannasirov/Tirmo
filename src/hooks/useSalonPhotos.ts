import {useFirebase} from '../context/FirebaseContext';
import { tx } from "../i18n/core";
import { useEffect, useState } from 'react';
import {
  getCachedSalonPhotos,
  loadSalonPhotos,
} from '../services/salonMediaService';

const EMPTY_PHOTOS: Record<string, string> = {};

function shallowEqualRecord(
  a: Record<string, string>,
  b: Record<string, string>
): boolean {
  if (a === b) return true;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  for (const key of aKeys) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

export function useSalonPhotos(salonId: string, full = false, enabled = true) {
  const {user}=useFirebase();
  const scope=user?.uid??'public';
  const [photos, setPhotos] = useState<Record<string, string>>(
    () => enabled ? getCachedSalonPhotos(salonId, full) ?? EMPTY_PHOTOS : EMPTY_PHOTOS
  );
  const [error, setError] = useState('');
  const requestKey = JSON.stringify([salonId, full, scope]);
  const [resolvedKey, setResolvedKey] = useState<string|null>(null);

  useEffect(() => {
    let live = true;
    let request = 0;

    const cached = enabled ? getCachedSalonPhotos(salonId, full) : undefined;
    setResolvedKey(cached ? requestKey : null);
    if (cached) {
      setPhotos((prev) => (shallowEqualRecord(prev, cached) ? prev : cached));
      setError('');
    } else {
      setPhotos((prev) => (shallowEqualRecord(prev, EMPTY_PHOTOS) ? prev : EMPTY_PHOTOS));
      setError('');
    }

    if (!enabled || !salonId) return;

    const load = () => {
      const current = ++request;
      return loadSalonPhotos(salonId, full)
        .then((p) => {
          if (live && current === request) {
            setPhotos((prev) => (shallowEqualRecord(prev, p) ? prev : p));
            setError('');
            setResolvedKey(requestKey);
          }
        })
        .catch(() => {
          if (live && current === request) {
            setError(tx("salon.m57c66f8d0f"));
          }
        });
    };

    if (!cached) {
      void load();
    }

    const changed = (event: Event) => {
      if ((event as CustomEvent).detail === salonId) void load();
    };
    window.addEventListener('salon-media-changed', changed);
    return () => {
      live = false;
      window.removeEventListener('salon-media-changed', changed);
    };
  }, [salonId, full, enabled, requestKey]);

  return { photos, error, ready: enabled && resolvedKey === requestKey && !error };
}
