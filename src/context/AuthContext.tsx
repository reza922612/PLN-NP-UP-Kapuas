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
  biometricEnrollmentActive: boolean;
  setBiometricEnrollmentActive: (active: boolean) => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  loading: true,
  updateUserProfile: async () => {},
  biometricEnrollmentActive: false,
  setBiometricEnrollmentActive: () => {},
});

export const useAuth = () => useContext(AuthContext);

const SUPER_ADMIN_EMAILS = ['rzardiansyah92@gmail.com'];
const DESIGNATED_ADMIN_EMAILS = [
  'hardiyanto@plnnpupks.co.id',
  'diah@plnnpupks.co.id',
];

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [biometricEnrollmentActive, setBiometricEnrollmentActive] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser && currentUser.email) {
        const normalizedEmail = currentUser.email.trim().toLowerCase();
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

        const lookupEmployeeId = async (): Promise<string | undefined> => {
          try {
            const empQuery = query(
              collection(db, 'employees'),
              where('emailKorporat', '==', currentUser.email)
            );
            const empSnap = await getDocs(empQuery);
            if (!empSnap.empty) {
              return empSnap.docs[0].id;
            }
          } catch (err) {
            console.error('Error searching for employee:', err);
          }
          return undefined;
        };

        if (docSnap && docSnap.exists()) {
          const profileData = docSnap.data() as UserProfile;
          const employeeId = await lookupEmployeeId();
          const updatedData: Partial<UserProfile> = {};

          // Auto-upgrade designated super_admin / admin emails if still viewer/employee
          if (isSuperAdminEmail && profileData.role === 'viewer') {
            updatedData.role = 'super_admin';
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

          // Persist allowed role upgrades (super_admin / designated admin) to Firestore
          if (Object.keys(updatedData).length > 0) {
            const updatedProfile = { ...profileData, ...updatedData };
            try {
              await setDoc(
                docRef,
                {
                  ...updatedData,
                  updatedAt: serverTimestamp(),
                },
                { merge: true }
              );
            } catch (err) {
              console.error('Failed to merge profile updates:', err);
            }
            setProfile(updatedProfile as UserProfile);
          } else if (
            employeeId &&
            (profileData.employeeId !== employeeId || profileData.role === 'viewer')
          ) {
            // Keep linked employee view in React state when email matches employee directory
            const linkedProfile: UserProfile = {
              ...profileData,
              employeeId,
              ...(profileData.role === 'viewer' && !isSuperAdminEmail && !isDesignatedAdminEmail
                ? { role: 'employee' }
                : {}),
            };
            setProfile(linkedProfile);
          } else {
            setProfile(profileData);
          }
        } else {
          // If profile doesn't exist yet, create the Firestore user doc first so isRegisteredUser() rules pass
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
            ...(isDesignatedAdminEmail ? { atkRole: 'admin_up' } : {}),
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

          const employeeId = await lookupEmployeeId();
          if (employeeId) {
            setProfile({
              ...initialProfile,
              employeeId,
              ...(!isSuperAdminEmail && !isDesignatedAdminEmail ? { role: 'employee' } : {}),
            });
          } else {
            setProfile(initialProfile);
          }
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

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
        biometricEnrollmentActive,
        setBiometricEnrollmentActive,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
