import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  getDocs,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { setActivityActorCache } from '../lib/activityLogger';
import { ThemeMode, UserProfile } from '../types';

export type EditableProfileFields = Partial<Pick<UserProfile, 'displayName' | 'themePreference'>>;

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  updateUserProfile: (updates: EditableProfileFields) => Promise<void>;
  refreshProfile: () => Promise<UserProfile | null>;
  biometricEnrollmentActive: boolean;
  setBiometricEnrollmentActive: (active: boolean) => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  loading: true,
  updateUserProfile: async () => {},
  refreshProfile: async () => null,
  biometricEnrollmentActive: false,
  setBiometricEnrollmentActive: () => {},
});

export const useAuth = () => useContext(AuthContext);

const SUPER_ADMIN_EMAILS = [
  'rzardiansyah92@gmail.com',
  'reza.ardiansyah2@plnnusantarapower.co.id',
];
const DESIGNATED_ADMIN_EMAILS = [
  'hardiyanto@plnnpupks.co.id',
  'diah@plnnpupks.co.id',
];

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [biometricEnrollmentActive, setBiometricEnrollmentActive] = useState(false);

  const resolveAndSyncUserProfile = useCallback(async (currentUser: User | null): Promise<UserProfile | null> => {
    if (!currentUser || !currentUser.email) {
      setProfile(null);
      return null;
    }

    const rawEmail = currentUser.email.trim();
    const normalizedEmail = rawEmail.toLowerCase();
    const isSuperAdminEmail = SUPER_ADMIN_EMAILS.includes(normalizedEmail);
    const isDesignatedAdminEmail = DESIGNATED_ADMIN_EMAILS.includes(normalizedEmail);

    const docRef = doc(db, 'users', currentUser.uid);
    let docSnap: Awaited<ReturnType<typeof getDoc>> | null = null;
    let docFetchFailed = false;
    try {
      docSnap = await getDoc(docRef);
    } catch (err) {
      docFetchFailed = true;
      console.error('Error fetching user profile:', err);
    }

    const lookupEmployeeId = async (canFullScan: boolean): Promise<string | undefined> => {
      try {
        const candidates = Array.from(new Set([rawEmail, normalizedEmail].filter(Boolean)));
        for (const candidateEmail of candidates) {
          const empQuery = query(
            collection(db, 'employees'),
            where('emailKorporat', '==', candidateEmail)
          );
          const empSnap = await getDocs(empQuery);
          if (!empSnap.empty) {
            return empSnap.docs[0].id;
          }
        }

        if (canFullScan) {
          const allSnap = await getDocs(collection(db, 'employees'));
          const matchedDoc = allSnap.docs.find((d) => {
            const empEmail = String(d.data()?.emailKorporat || '').trim().toLowerCase();
            return empEmail !== '' && empEmail === normalizedEmail;
          });
          if (matchedDoc) {
            return matchedDoc.id;
          }
        }
      } catch (err) {
        console.error('Error searching for employee:', err);
      }
      return undefined;
    };

    if (docSnap && docSnap.exists()) {
      const profileData = docSnap.data() as UserProfile;
      const updatedData: Partial<UserProfile> = {};

      // Auto-upgrade designated super_admin / admin emails if not yet at target role
      if (isSuperAdminEmail && profileData.role !== 'super_admin') {
        updatedData.role = 'super_admin';
        updatedData.atkRole = 'super_admin';
      } else if (
        isDesignatedAdminEmail &&
        (profileData.role === 'viewer' || profileData.role === 'employee')
      ) {
        updatedData.role = 'admin';
        if (!profileData.atkRole) {
          updatedData.atkRole = 'admin_up';
        }
        if (!profileData.unitId) {
          updatedData.unitId = 'UP Kapuas';
        }
      }

      // Check existing employeeId or look up matching employee by corporate email
      let resolvedEmployeeId = profileData.employeeId || undefined;
      if (resolvedEmployeeId) {
        try {
          const linkedEmpSnap = await getDoc(doc(db, 'employees', resolvedEmployeeId));
          if (!linkedEmpSnap.exists()) {
            resolvedEmployeeId = undefined;
          }
        } catch {
          // Keep existing employeeId if fetch had a transient issue
        }
      }

      const canFullScan = profileData.role !== 'employee';
      if (!resolvedEmployeeId) {
        resolvedEmployeeId = await lookupEmployeeId(canFullScan);
      }

      // Persist self-link employeeId (and viewer -> employee role transition) to Firestore
      if (
        resolvedEmployeeId &&
        !isSuperAdminEmail &&
        !isDesignatedAdminEmail &&
        profileData.employeeId !== resolvedEmployeeId
      ) {
        updatedData.employeeId = resolvedEmployeeId;
        if (profileData.role === 'viewer') {
          updatedData.role = 'employee';
          updatedData.atkRole = 'pegawai';
        }
      } else if (
        resolvedEmployeeId &&
        profileData.role === 'viewer' &&
        !isSuperAdminEmail &&
        !isDesignatedAdminEmail
      ) {
        updatedData.role = 'employee';
        updatedData.atkRole = 'pegawai';
      }

      if (Object.keys(updatedData).length > 0) {
        const updatedProfile = { ...profileData, ...updatedData } as UserProfile;
        try {
          await updateDoc(docRef, {
            ...updatedData,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.error('Failed to persist profile sync updates:', err);
        }
        setProfile(updatedProfile);
        return updatedProfile;
      }

      setProfile(profileData);
      return profileData;
    }

    // Profile doc doesn't exist yet: create Firestore user doc first so isRegisteredUser() rules pass
    const savedLocalTheme =
      typeof window !== 'undefined'
        ? (localStorage.getItem('simap_theme_preference') as ThemeMode | null)
        : null;

    const baseRole = isSuperAdminEmail
      ? 'super_admin'
      : isDesignatedAdminEmail
      ? 'admin'
      : 'viewer';

    const initialProfile: UserProfile = {
      uid: currentUser.uid,
      email: currentUser.email || '',
      displayName: (currentUser.displayName || currentUser.email?.split('@')[0] || 'User').slice(0, 256),
      role: baseRole,
      ...(isSuperAdminEmail
        ? { atkRole: 'super_admin' }
        : isDesignatedAdminEmail
        ? { atkRole: 'admin_up' }
        : {}),
      unitId: 'UP Kapuas',
      ...(savedLocalTheme === 'light' || savedLocalTheme === 'dark'
        ? { themePreference: savedLocalTheme }
        : {}),
      createdAt: new Date(),
    };

    if (!docFetchFailed) {
      try {
        await setDoc(docRef, {
          uid: initialProfile.uid,
          email: initialProfile.email,
          displayName: initialProfile.displayName,
          role: initialProfile.role,
          ...(initialProfile.atkRole ? { atkRole: initialProfile.atkRole } : {}),
          unitId: initialProfile.unitId,
          ...(initialProfile.themePreference
            ? { themePreference: initialProfile.themePreference }
            : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        console.error('Failed to create user profile:', error);
      }
    }

    const employeeId = await lookupEmployeeId(true);
    if (employeeId) {
      const linkedProfile: UserProfile = {
        ...initialProfile,
        employeeId,
        ...(!isSuperAdminEmail && !isDesignatedAdminEmail
          ? { role: 'employee', atkRole: 'pegawai' }
          : {}),
      };
      if (!docFetchFailed) {
        try {
          await updateDoc(docRef, {
            employeeId,
            ...(!isSuperAdminEmail && !isDesignatedAdminEmail
              ? { role: 'employee', atkRole: 'pegawai' }
              : {}),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.error('Failed to persist auto-linked employeeId:', err);
        }
      }
      setProfile(linkedProfile);
      return linkedProfile;
    }

    setProfile(initialProfile);
    return initialProfile;
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      await resolveAndSyncUserProfile(currentUser);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [resolveAndSyncUserProfile]);

  const refreshProfile = useCallback(async () => {
    const current = auth.currentUser;
    return resolveAndSyncUserProfile(current);
  }, [resolveAndSyncUserProfile]);

  useEffect(() => {
    if (user && profile) {
      setActivityActorCache({
        uid: user.uid,
        displayName: profile.displayName,
        role: profile.role,
      });
    } else if (!user) {
      setActivityActorCache(null);
    }
  }, [user, profile]);

  const updateUserProfile = useCallback(
    async (updates: EditableProfileFields) => {
      if (!user) return;
      const cleanUpdates: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (updates.displayName !== undefined) {
        cleanUpdates.displayName = updates.displayName.trim();
      }
      if (updates.themePreference !== undefined) {
        cleanUpdates.themePreference = updates.themePreference;
      }

      setProfile((prev) => (prev ? { ...prev, ...updates } : prev));

      try {
        await updateDoc(doc(db, 'users', user.uid), cleanUpdates);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
      }
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        updateUserProfile,
        refreshProfile,
        biometricEnrollmentActive,
        setBiometricEnrollmentActive,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
