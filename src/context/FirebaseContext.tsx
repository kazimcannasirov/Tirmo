import { tx } from "../i18n/core";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signInWithGoogle, signOutUser } from '../firebase';
import {
  fetchApprovedSalons,
  subscribeToOwnerSalons,
} from '../services/salonService';
import {
  ensureCustomerProfileDocument,
  subscribeToCustomerProfile,
  updateCustomerProfileDocument,
} from '../services/userProfileService';
import type { CustomerProfile, Salon } from '../types/salon';
import { mapFirebaseAuthErrorAz } from '../utils/customerProfile';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  authActionLoading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  customerProfile: CustomerProfile | null;
  profileLoading: boolean;
  profileError: string | null;
  isAdmin: boolean;
  adminCheckLoading: boolean;
  approvedSalons: Salon[];
  approvedSalonsLoading: boolean;
  approvedSalonsError: string | null;
  ownerSalons: Salon[];
  ownerSalonsLoading: boolean;
  ownerSalonsError: string | null;
  signIn: () => Promise<User | null>;
  signOut: () => Promise<void>;
  updateProfile: (input: {
    displayName: string;
    phone: string;
  }) => Promise<boolean>;
  refreshApprovedSalons: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authActionLoading, setAuthActionLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [customerProfile, setCustomerProfile] =
    useState<CustomerProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [isAdmin, setIsAdmin] = useState(false);
  const [adminCheckLoading, setAdminCheckLoading] = useState(false);

  const [approvedSalons, setApprovedSalons] = useState<Salon[]>([]);
  const [approvedSalonsLoading, setApprovedSalonsLoading] = useState(true);
  const [approvedSalonsError, setApprovedSalonsError] = useState<string | null>(
    null
  );

  const [ownerSalons, setOwnerSalons] = useState<Salon[]>([]);
  const [ownerSalonsLoading, setOwnerSalonsLoading] = useState(false);
  const [ownerSalonsError, setOwnerSalonsError] = useState<string | null>(null);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const refreshApprovedSalons = useCallback(async () => {
    setApprovedSalonsLoading(true);
    setApprovedSalonsError(null);
    try {
      const list = await fetchApprovedSalons();
      setApprovedSalons(list);
    } catch {
      setApprovedSalons([]);
      setApprovedSalonsError(
        tx("auth.m360b2e4926")
      );
    } finally {
      setApprovedSalonsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshApprovedSalons();
  }, [refreshApprovedSalons]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        setProfileLoading(true);
        setProfileError(null);
        setAdminCheckLoading(true);

        const [profileOutcome, adminOutcome] = await Promise.allSettled([
          nextUser.emailVerified&&nextUser.providerData.some(provider=>provider.providerId==='google.com')?ensureCustomerProfileDocument(nextUser):Promise.resolve(null),
          import('../services/adminService').then(module => module.checkCurrentUserAdminStatus(nextUser.uid)),
        ]);

        if (profileOutcome.status === 'fulfilled') {
          if(profileOutcome.value)setCustomerProfile(profileOutcome.value);
        } else {
          setProfileError(
            tx("auth.mcc6ed068ff")
          );
        }
        setProfileLoading(false);

        setIsAdmin(
          adminOutcome.status === 'fulfilled' && adminOutcome.value === true
        );
        setAdminCheckLoading(false);
      } else {
        setCustomerProfile(null);
        setProfileLoading(false);
        setProfileError(null);
        setIsAdmin(false);
        setAdminCheckLoading(false);
        setOwnerSalons([]);
        setOwnerSalonsLoading(false);
        setOwnerSalonsError(null);
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;

    const unsubProfile = subscribeToCustomerProfile(
      user.uid,
      (profile) => {
        if (profile) {
          setCustomerProfile(profile);
          setProfileError(null);
        }
        setProfileLoading(false);
      },
      () => {
        setProfileError(
          tx("auth.m71344ab5f2")
        );
        setProfileLoading(false);
      }
    );

    setOwnerSalonsLoading(true);
    setOwnerSalonsError(null);
    const unsubOwnerSalons = subscribeToOwnerSalons(
      user.uid,
      (salons) => {
        setOwnerSalons(salons);
        setOwnerSalonsError(null);
        setOwnerSalonsLoading(false);
      },
      () => {
        setOwnerSalonsError(
          tx("auth.m6710c8629e")
        );
        setOwnerSalonsLoading(false);
      }
    );

    return () => {
      unsubProfile();
      unsubOwnerSalons();
    };
  }, [authReady, user]);

  const handleSignIn = useCallback(async (): Promise<User | null> => {
    setAuthError(null);
    setAuthActionLoading(true);
    try {
      const result = await signInWithGoogle();
      return result.user;
    } catch (err) {
      setAuthError(mapFirebaseAuthErrorAz(err));
      return null;
    } finally {
      setAuthActionLoading(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthError(null);
    setAuthActionLoading(true);
    try {
      await signOutUser();
      setCustomerProfile(null);
      setIsAdmin(false);
      setAdminCheckLoading(false);
      setOwnerSalons([]);
    } catch {
      setAuthError(
        tx("auth.m450bde36ad")
      );
    } finally {
      setAuthActionLoading(false);
    }
  }, []);

  const handleUpdateProfile = useCallback(
    async (input: { displayName: string; phone: string }): Promise<boolean> => {
      if (!user) return false;
      setProfileError(null);
      try {
        await updateCustomerProfileDocument(
          user.uid,
          input,
          customerProfile?.photoURL || user.photoURL || ''
        );
        return true;
      } catch {
        setProfileError(
          tx("auth.m7a294c205d")
        );
        return false;
      }
    },
    [user, customerProfile]
  );

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        authActionLoading,
        authError,
        clearAuthError,
        customerProfile,
        profileLoading,
        profileError,
        isAdmin,
        adminCheckLoading,
        approvedSalons,
        approvedSalonsLoading,
        approvedSalonsError,
        ownerSalons,
        ownerSalonsLoading,
        ownerSalonsError,
        signIn: handleSignIn,
        signOut: handleSignOut,
        updateProfile: handleUpdateProfile,
        refreshApprovedSalons,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
