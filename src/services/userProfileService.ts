import {displayLegacyProfileName} from '../config/brand';
import { DATA } from "../i18n/dataValues";
import { tx } from "../i18n/core";
import type { User } from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { CustomerProfile, UserRole } from '../types/salon';
import {
  buildCustomerProfileUpdatePayload,
  buildInitialCustomerProfilePayload,
  sanitizePhotoUrl,
  validateCustomerProfileInput,
} from '../utils/customerProfile';

function parseFirestoreTimestamp(value: unknown): Date | null {
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate();
  }
  return null;
}

function mapSnapshotToCustomerProfile(
  uid: string,
  data: Record<string, unknown>
): CustomerProfile {
  const rawRole = String(data.role ?? 'customer');
  const role: UserRole = rawRole === 'salon_owner' ? 'salon_owner' : 'customer';

  return {
    uid: String(data.uid ?? uid),
    displayName: String(data.displayName ?? displayLegacyProfileName(DATA.d20b5d7376c)),
    email: String(data.email ?? ''),
    photoURL: sanitizePhotoUrl(
      typeof data.photoURL === 'string' ? data.photoURL : ''
    ),
    phone: String(data.phone ?? ''),
    age: typeof data.age==='number'&&Number.isSafeInteger(data.age)&&data.age>=0?data.age:undefined,
    role,
    createdAt: parseFirestoreTimestamp(data.createdAt),
    updatedAt: parseFirestoreTimestamp(data.updatedAt),
  };
}

const inFlightProfileEnsures = new Map<string, Promise<CustomerProfile>>();

export async function ensureCustomerProfileDocument(
  user: User
): Promise<CustomerProfile> {
  const existingPromise = inFlightProfileEnsures.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async (): Promise<CustomerProfile> => {
    const path = `users/${user.uid}`;
    const userRef = doc(db, 'users', user.uid);

    let snap;
    try {
      snap = await getDoc(userRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }

    if (!snap.exists()) {
      const primaryProvider = user.providerData?.[0];
      const initial = buildInitialCustomerProfilePayload({
        uid: user.uid,
        displayName: user.displayName || primaryProvider?.displayName,
        email: user.email || primaryProvider?.email,
        photoURL: user.photoURL || primaryProvider?.photoURL,
      });

      try {
        await setDoc(userRef, {
          ...initial,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (writeError) {
        try {
          const concurrentSnap = await getDoc(userRef);
          if (concurrentSnap.exists()) {
            return mapSnapshotToCustomerProfile(
              user.uid,
              concurrentSnap.data() as Record<string, unknown>
            );
          }
        } catch {
          // Fall through to report the original CREATE error
        }
        handleFirestoreError(writeError, OperationType.CREATE, path);
      }

      try {
        const createdSnap = await getDoc(userRef);
        if (createdSnap.exists()) {
          return mapSnapshotToCustomerProfile(
            user.uid,
            createdSnap.data() as Record<string, unknown>
          );
        }
      } catch {
        // Return local initial snapshot below if immediate re-read fails
      }

      return {
        ...initial,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    }

    return mapSnapshotToCustomerProfile(
      user.uid,
      snap.data() as Record<string, unknown>
    );
  })();

  inFlightProfileEnsures.set(user.uid, task);
  try {
    return await task;
  } finally {
    inFlightProfileEnsures.delete(user.uid);
  }
}

export function subscribeToCustomerProfile(
  uid: string,
  onProfile: (profile: CustomerProfile | null) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  return onSnapshot(
    userRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onProfile(null);
        return;
      }
      onProfile(
        mapSnapshotToCustomerProfile(
          uid,
          snapshot.data() as Record<string, unknown>
        )
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    }
  );
}

export async function updateCustomerProfileDocument(
  uid: string,
  input: { displayName: string; phone: string; age?: number },
  currentPhotoURL: string
): Promise<void> {
  const validation = validateCustomerProfileInput(input);
  if (!validation.isValid) {
    const firstMsg =
      validation.errors.displayName ||
      validation.errors.phone ||
      tx("account.ma73323f2eb");
    throw new Error(firstMsg);
  }

  const path = `users/${uid}`;
  const payload = buildCustomerProfileUpdatePayload({
    displayName: input.displayName,
    phone: input.phone,
    photoURL: currentPhotoURL,
  });

  try {
    await updateDoc(doc(db, 'users', uid), {
      ...payload,
      ...(input.age===undefined?{}:{age:input.age}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
