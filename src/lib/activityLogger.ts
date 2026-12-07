import { addDoc, collection, doc, getDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { ActivityAction, ActivityEntityType } from '../types';

interface LogActivityInput {
  action: ActivityAction;
  entityType: ActivityEntityType;
  entityId: string;
  entityName: string;
  description: string;
}

const clamp = (value: string, max: number, fallback: string): string => {
  const trimmed = (value || '').trim();
  if (!trimmed) return fallback;
  return trimmed.length > max ? `${trimmed.slice(0, max - 3)}...` : trimmed;
};

interface CachedActor {
  uid: string;
  displayName?: string;
  role?: string;
}

let cachedActor: CachedActor | null = null;

export function setActivityActorCache(actor: CachedActor | null): void {
  cachedActor = actor;
}

export function logActivity(input: LogActivityInput): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) return Promise.resolve();

  const uid = currentUser.uid;
  const email = currentUser.email || 'unknown@plnnusantarapower.co.id';
  const fallbackName = currentUser.displayName || currentUser.email?.split('@')[0] || 'Administrator';

  void (async () => {
    try {
      let actorName = fallbackName;
      let actorRole: string | undefined;

      if (cachedActor && cachedActor.uid === uid) {
        if (cachedActor.displayName) actorName = cachedActor.displayName;
        if (cachedActor.role) actorRole = cachedActor.role;
      } else {
        try {
          const userSnap = await getDoc(doc(db, 'users', uid));
          if (userSnap.exists()) {
            const userData = userSnap.data();
            if (userData?.displayName) actorName = String(userData.displayName);
            if (userData?.role) actorRole = String(userData.role);
            cachedActor = {
              uid,
              displayName: actorName,
              role: actorRole,
            };
          }
        } catch {
          // Fall back to auth user info if profile lookup fails
        }
      }

      // Only admins/super_admins are allowed to create administrative audit logs
      if (actorRole && actorRole !== 'super_admin' && actorRole !== 'admin') {
        return;
      }

      const payload: Record<string, any> = {
        action: input.action,
        entityType: input.entityType,
        entityId: clamp(input.entityId, 128, 'unknown'),
        entityName: clamp(input.entityName, 256, 'Item'),
        description: clamp(input.description, 512, 'Aktivitas sistem tercatat'),
        actorUid: uid,
        actorEmail: clamp(email, 256, 'unknown@plnnusantarapower.co.id'),
        actorName: clamp(actorName, 256, 'Administrator'),
        createdAt: serverTimestamp(),
      };

      if (actorRole) {
        payload.actorRole = clamp(actorRole, 64, 'admin');
      }

      await addDoc(collection(db, 'activity_logs'), payload);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.CREATE, 'activity_logs');
      } catch (loggedErr) {
        // Keep primary mutation resilient if audit log fails (e.g. non-admin role)
        console.warn('Audit log skipped:', loggedErr);
      }
    }
  })();

  return Promise.resolve();
}
