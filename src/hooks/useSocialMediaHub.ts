import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { logActivity } from '../lib/activityLogger';
import {
  DEFAULT_SOCIAL_ACCOUNTS,
  buildSafeEmbedUrl,
  isSafeExternalUrl,
} from '../data/socialMediaDefaults';
import {
  SocialMediaAccount,
  SocialMediaHistoricalPoint,
  SocialMediaMediaType,
  SocialMediaPlatform,
  SocialMediaPost,
  SocialMediaSourceType,
} from '../types';

export interface SocialEnvStatusMap {
  youtubeApiConfigured: boolean;
  youtubeRssSupported: boolean;
  instagramApiConfigured: boolean;
  facebookApiConfigured: boolean;
  xApiConfigured: boolean;
  tiktokApiConfigured: boolean;
  oembedSupported: boolean;
}

export interface ResolvedOembedPayload {
  resolved: boolean;
  platform?: SocialMediaPlatform;
  mediaType?: SocialMediaMediaType;
  title?: string;
  caption?: string;
  thumbnailUrl?: string | null;
  embedUrl?: string | null;
  externalPostId?: string | null;
  message?: string;
}

export interface SocialPostFormInput {
  postId?: string;
  accountId: string;
  platform: SocialMediaPlatform;
  mediaType: SocialMediaMediaType;
  title: string;
  caption: string;
  category?: string | null;
  postUrl: string;
  embedUrl?: string | null;
  thumbnailUrl?: string | null;
  durationLabel?: string | null;
  publishedAt: string;
  sourceType: SocialMediaSourceType;
  externalPostId?: string | null;
  likesCount?: number | null;
  viewsCount?: number | null;
  commentsCount?: number | null;
  isPublished: boolean;
  isFeatured?: boolean;
}

const clampStr = (val: string | null | undefined, max: number): string =>
  (val || '').trim().slice(0, max);

const clampNullable = (val: string | null | undefined, max: number): string | null => {
  const trimmed = (val || '').trim();
  return trimmed ? trimmed.slice(0, max) : null;
};

const sanitizeDocId = (raw: string): string =>
  raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);

const getActorMeta = () => {
  const user = auth.currentUser;
  const uid = user?.uid || '';
  const name =
    user?.displayName ||
    user?.email?.split('@')[0] ||
    'Administrator SIMAP';
  return { uid, name: clampStr(name, 256) };
};

const sortAccounts = (items: SocialMediaAccount[]): SocialMediaAccount[] =>
  [...items].sort((a, b) => (a.sortOrder || 99) - (b.sortOrder || 99));

const sortPostsNewest = (items: SocialMediaPost[]): SocialMediaPost[] =>
  [...items].sort((a, b) => {
    if (Boolean(b.isFeatured) !== Boolean(a.isFeatured)) {
      return b.isFeatured ? 1 : -1;
    }
    const pubDiff = (b.publishedAt || '').localeCompare(a.publishedAt || '');
    if (pubDiff !== 0) return pubDiff;
    const aSec = a.createdAt?.seconds || 0;
    const bSec = b.createdAt?.seconds || 0;
    return bSec - aSec;
  });

export const useSocialMediaHub = (
  mode: 'public' | 'admin' = 'public',
  enabled = true
) => {
  const [firestoreAccounts, setFirestoreAccounts] = useState<SocialMediaAccount[]>([]);
  const [firestorePosts, setFirestorePosts] = useState<SocialMediaPost[]>([]);
  const [livePublicFeedPosts, setLivePublicFeedPosts] = useState<SocialMediaPost[]>([]);
  const [livePublicFeedAnalytics, setLivePublicFeedAnalytics] = useState<
    Record<string, { analytics: any; source: string; fetchedAt: string }>
  >({});
  const [publicFeedCachedAt, setPublicFeedCachedAt] = useState<string | null>(null);
  const [envStatus, setEnvStatus] = useState<SocialEnvStatusMap | null>(null);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [postsLoading, setPostsLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setAccountsLoading(false);
      setPostsLoading(false);
      return;
    }

    const accountsQuery =
      mode === 'public'
        ? query(
            collection(db, 'social_media_accounts'),
            where('isActive', '==', true),
            where('showOnLanding', '==', true),
            limit(10)
          )
        : query(collection(db, 'social_media_accounts'), limit(20));

    const postsQuery =
      mode === 'public'
        ? query(
            collection(db, 'social_media_posts'),
            where('isPublished', '==', true),
            limit(45)
          )
        : query(collection(db, 'social_media_posts'), limit(120));

    const unsubAccounts = onSnapshot(
      accountsQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        })) as SocialMediaAccount[];
        setFirestoreAccounts(sortAccounts(list));
        setAccountsLoading(false);
      },
      (err) => {
        if (mode === 'admin') {
          handleFirestoreError(err, OperationType.LIST, 'social_media_accounts');
        } else {
          console.warn('Gagal memuat akun media sosial:', err.message);
        }
        setAccountsLoading(false);
      }
    );

    const unsubPosts = onSnapshot(
      postsQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        })) as SocialMediaPost[];
        setFirestorePosts(sortPostsNewest(list));
        setPostsLoading(false);
      },
      (err) => {
        if (mode === 'admin') {
          handleFirestoreError(err, OperationType.LIST, 'social_media_posts');
        } else {
          console.warn('Gagal memuat feed media sosial:', err.message);
        }
        setPostsLoading(false);
      }
    );

    return () => {
      unsubAccounts();
      unsubPosts();
    };
  }, [enabled, mode]);

  const publicSourceAccountsRef = useRef<SocialMediaAccount[]>(DEFAULT_SOCIAL_ACCOUNTS);
  useEffect(() => {
    publicSourceAccountsRef.current =
      firestoreAccounts.length > 0 ? firestoreAccounts : DEFAULT_SOCIAL_ACCOUNTS;
  }, [firestoreAccounts]);

  // Fetch non-blocking cached public feed from backend proxy (YouTube RSS + any configured APIs)
  const refreshPublicFeedCache = useCallback(
    async (youtubeAccount?: SocialMediaAccount | null) => {
      try {
        const sourceAccounts = publicSourceAccountsRef.current;
        const activeAuto = sourceAccounts.filter(
          (a) => a.isActive && a.showOnLanding && a.contentMode !== 'manual_curated'
        );
        const byId = new Map<string, SocialMediaAccount>(
          activeAuto.map((a) => [a.accountId, a] as const)
        );
        const ytAcc = youtubeAccount || byId.get('youtube');
        const igAcc = byId.get('instagram');
        const fbAcc = byId.get('facebook');
        const xAcc = byId.get('x');

        const params = new URLSearchParams();
        if (activeAuto.length > 0) {
          params.set('platforms', activeAuto.map((a) => a.accountId).join(','));
        }
        if (ytAcc?.platformId?.trim()) {
          params.set('youtubeChannelId', ytAcc.platformId.trim());
        }
        if (ytAcc?.accountName?.trim()) {
          params.set('youtubeHandle', ytAcc.accountName.trim());
        }
        if (igAcc?.platformId?.trim()) {
          params.set('igId', igAcc.platformId.trim());
        }
        if (fbAcc?.platformId?.trim()) {
          params.set('fbId', fbAcc.platformId.trim());
        }
        if (xAcc?.platformId?.trim() || xAcc?.accountName?.trim()) {
          params.set('xHandle', (xAcc.platformId || xAcc.accountName || '').trim());
        }
        if (youtubeAccount) {
          params.set('force', '1');
        }

        const qs = params.toString();
        const res = await fetch(`/api/social-media/public-feed${qs ? `?${qs}` : ''}`);
        if (!res.ok) return;
        const data = await res.json();
        if (data?.cachedAt) {
          setPublicFeedCachedAt(data.cachedAt);
        }
        const byPlatform = data?.platforms || {};
        const mergedPosts: SocialMediaPost[] = [];
        const analyticsMap: Record<string, { analytics: any; source: string; fetchedAt: string }> = {};

        for (const [accId, entry] of Object.entries<any>(byPlatform)) {
          if (entry?.analytics) {
            analyticsMap[accId] = {
              analytics: entry.analytics,
              source: entry.source || 'cache',
              fetchedAt: entry.fetchedAt || '',
            };
          }
          if (Array.isArray(entry?.posts)) {
            for (const p of entry.posts) {
              const resolvedPostId = sanitizeDocId(p?.postId || p?.externalPostId || '');
              if (!resolvedPostId || !p?.postUrl || !isSafeExternalUrl(p.postUrl)) continue;
              mergedPosts.push({
                postId: resolvedPostId,
                accountId: accId,
                platform: p.platform,
                mediaType: p.mediaType || 'video',
                title: p.title || 'Publikasi Resmi',
                caption: p.caption || '',
                category: p.category || 'Publikasi Korporat',
                postUrl: p.postUrl,
                embedUrl: p.embedUrl || buildSafeEmbedUrl(p.platform, p.postUrl),
                thumbnailUrl: p.thumbnailUrl || null,
                durationLabel: p.durationLabel || null,
                publishedAt: p.publishedAt || new Date().toISOString(),
                sourceType: 'live',
                externalPostId: p.externalPostId || resolvedPostId,
                likesCount: typeof p.likesCount === 'number' ? p.likesCount : null,
                viewsCount: typeof p.viewsCount === 'number' ? p.viewsCount : null,
                commentsCount: typeof p.commentsCount === 'number' ? p.commentsCount : null,
                isPublished: true,
                isFeatured: false,
              });
            }
          }
        }

        setLivePublicFeedPosts(mergedPosts);
        setLivePublicFeedAnalytics(analyticsMap);
      } catch {
        // Silent graceful degradation to Firestore cache
      }
    },
    []
  );

  useEffect(() => {
    if (!enabled || mode !== 'public' || accountsLoading) return;
    void refreshPublicFeedCache();
    const timer = setInterval(() => {
      void refreshPublicFeedCache();
    }, 15 * 60 * 1000);
    return () => clearInterval(timer);
  }, [enabled, mode, accountsLoading, firestoreAccounts, refreshPublicFeedCache]);

  const fetchEnvStatus = useCallback(async () => {
    if (!enabled || mode !== 'admin' || !auth.currentUser) return null;
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/social-media/status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return null;
      const data = (await res.json()) as SocialEnvStatusMap;
      setEnvStatus(data);
      return data;
    } catch {
      return null;
    }
  }, [enabled, mode]);

  useEffect(() => {
    if (enabled && mode === 'admin') {
      void fetchEnvStatus();
    }
  }, [enabled, mode, fetchEnvStatus]);

  const accounts = useMemo<SocialMediaAccount[]>(() => {
    const baseAccounts =
      firestoreAccounts.length > 0
        ? firestoreAccounts
        : DEFAULT_SOCIAL_ACCOUNTS;

    if (mode === 'admin') {
      // Always display all 5 platform cards in Admin so unseeded platforms can be edited easily
      const byId = new Map<string, SocialMediaAccount>();
      DEFAULT_SOCIAL_ACCOUNTS.forEach((def) => byId.set(def.accountId, def));
      firestoreAccounts.forEach((acc) => byId.set(acc.accountId, acc));
      return sortAccounts(Array.from(byId.values()));
    }

    // Merge server public-feed live analytics only when Firestore doesn't already hold newer live analytics
    return sortAccounts(
      baseAccounts.map((acc) => {
        const srv = livePublicFeedAnalytics[acc.accountId];
        if (!srv?.analytics) return acc;
        if (acc.analyticsSource === 'live' && acc.lastSyncedAt) return acc;
        return {
          ...acc,
          analyticsSource: 'live',
          followersCount: srv.analytics.followersCount ?? acc.followersCount ?? null,
          subscribersCount: srv.analytics.subscribersCount ?? acc.subscribersCount ?? null,
          postsCount: srv.analytics.postsCount ?? acc.postsCount ?? null,
          totalViewsCount: srv.analytics.totalViewsCount ?? acc.totalViewsCount ?? null,
          totalEngagementCount:
            srv.analytics.totalEngagementCount ?? acc.totalEngagementCount ?? null,
          lastSyncedAt: acc.lastSyncedAt || srv.fetchedAt || null,
        };
      })
    );
  }, [firestoreAccounts, livePublicFeedAnalytics, mode]);

  const isSeededInFirestore = firestoreAccounts.length > 0;

  const posts = useMemo<SocialMediaPost[]>(() => {
    if (mode === 'admin') return firestorePosts;

    // Combine Firestore cached/curated posts with live public-feed posts (deduping by postId or postUrl)
    const seenIds = new Set<string>();
    const seenUrls = new Set<string>();
    const combined: SocialMediaPost[] = [];

    for (const p of firestorePosts) {
      if (!p.isPublished) continue;
      seenIds.add(p.postId);
      seenUrls.add(p.postUrl);
      combined.push(p);
    }

    for (const lp of livePublicFeedPosts) {
      if (seenIds.has(lp.postId) || seenUrls.has(lp.postUrl)) continue;
      const parentAccount = accounts.find((a) => a.accountId === lp.accountId);
      if (!parentAccount || !parentAccount.isActive || !parentAccount.showOnLanding) continue;
      if (parentAccount.contentMode === 'manual_curated') continue;
      combined.push(lp);
    }

    return sortPostsNewest(combined);
  }, [mode, firestorePosts, livePublicFeedPosts, accounts]);

  const seedDefaultAccounts = useCallback(async () => {
    const { uid, name } = getActorMeta();
    if (!uid) throw new Error('Sesi pengguna tidak ditemukan.');

    const existingIds = new Set(firestoreAccounts.map((a) => a.accountId));
    const missing = DEFAULT_SOCIAL_ACCOUNTS.filter((d) => !existingIds.has(d.accountId));
    if (missing.length === 0) return 0;

    const batch = writeBatch(db);
    for (const acc of missing) {
      const ref = doc(db, 'social_media_accounts', acc.accountId);
      batch.set(ref, {
        accountId: acc.accountId,
        platform: acc.platform,
        displayName: acc.displayName,
        accountName: acc.accountName,
        accountUrl: acc.accountUrl,
        platformId: acc.platformId || null,
        description: acc.description || null,
        isActive: acc.isActive,
        showOnLanding: acc.showOnLanding,
        sortOrder: acc.sortOrder,
        maxPosts: acc.maxPosts,
        displayMode: acc.displayMode || 'carousel',
        contentMode: acc.contentMode || 'auto_api',
        refreshFrequencyMinutes: acc.refreshFrequencyMinutes || 30,
        defaultCategory: acc.defaultCategory || 'Publikasi Korporat',
        analyticsSource: 'unavailable',
        followersCount: null,
        subscribersCount: null,
        postsCount: null,
        totalViewsCount: null,
        totalEngagementCount: null,
        historicalStats: [],
        lastSyncedAt: null,
        lastSyncStatus: 'idle',
        lastSyncMessage: null,
        updatedByUid: uid,
        updatedByName: name,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await logActivity({
      action: 'CREATE',
      entityType: 'social_media',
      entityId: 'default_accounts',
      entityName: '5 Kanal Media Sosial Resmi',
      description: `Menginisialisasi ${missing.length} akun media sosial resmi UP Kapuas.`,
    });
    return missing.length;
  }, [firestoreAccounts]);

  const saveAccount = useCallback(async (input: SocialMediaAccount) => {
    const { uid, name } = getActorMeta();
    if (!uid) throw new Error('Sesi pengguna tidak ditemukan.');
    if (!isSafeExternalUrl(input.accountUrl)) {
      throw new Error('URL akun harus menggunakan protokol https:// atau http:// yang valid.');
    }

    const accountId = sanitizeDocId(input.accountId || input.platform);
    const ref = doc(db, 'social_media_accounts', accountId);
    const existsInState = firestoreAccounts.some((a) => (a.id || a.accountId) === accountId);
    const exists = existsInState ? true : (await getDoc(ref)).exists();

    const payload: Record<string, any> = {
      accountId,
      platform: input.platform,
      displayName: clampStr(input.displayName, 128) || input.platform,
      accountName: clampStr(input.accountName, 128) || '@plnnusantarapower',
      accountUrl: clampStr(input.accountUrl, 512),
      platformId: clampNullable(input.platformId, 128),
      description: clampNullable(input.description, 400),
      isActive: Boolean(input.isActive),
      showOnLanding: Boolean(input.showOnLanding),
      sortOrder: Math.max(1, Math.min(20, Number(input.sortOrder) || 1)),
      maxPosts: Math.max(1, Math.min(20, Number(input.maxPosts) || 6)),
      displayMode: input.displayMode || 'carousel',
      contentMode: input.contentMode || 'auto_api',
      refreshFrequencyMinutes: Math.max(5, Math.min(1440, Number(input.refreshFrequencyMinutes) || 30)),
      defaultCategory: clampNullable(input.defaultCategory, 80),
      analyticsSource: input.analyticsSource || 'unavailable',
      followersCount: typeof input.followersCount === 'number' ? input.followersCount : null,
      subscribersCount: typeof input.subscribersCount === 'number' ? input.subscribersCount : null,
      postsCount: typeof input.postsCount === 'number' ? input.postsCount : null,
      totalViewsCount: typeof input.totalViewsCount === 'number' ? input.totalViewsCount : null,
      totalEngagementCount:
        typeof input.totalEngagementCount === 'number' ? input.totalEngagementCount : null,
      historicalStats: Array.isArray(input.historicalStats) ? input.historicalStats.slice(-14) : [],
      lastSyncedAt: input.lastSyncedAt || null,
      lastSyncStatus: input.lastSyncStatus || 'idle',
      lastSyncMessage: clampNullable(input.lastSyncMessage, 300),
      updatedByUid: uid,
      updatedByName: name,
      updatedAt: serverTimestamp(),
    };

    try {
      if (exists) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
      void logActivity({
        action: exists ? 'UPDATE' : 'CREATE',
        entityType: 'social_media',
        entityId: accountId,
        entityName: `${input.platform} (${payload.accountName})`,
        description: `Memperbarui konfigurasi kanal ${input.platform}: ${payload.accountName}`,
      });
    } catch (err) {
      handleFirestoreError(
        err,
        exists ? OperationType.UPDATE : OperationType.CREATE,
        `social_media_accounts/${accountId}`
      );
      throw err;
    }
  }, [firestoreAccounts]);

  const savePost = useCallback(async (input: SocialPostFormInput, editingId?: string) => {
    const { uid, name } = getActorMeta();
    if (!uid) throw new Error('Sesi pengguna tidak ditemukan.');
    if (!isSafeExternalUrl(input.postUrl)) {
      throw new Error('URL postingan harus menggunakan protokol https:// atau http:// yang valid.');
    }
    if (input.thumbnailUrl && !isSafeExternalUrl(input.thumbnailUrl)) {
      throw new Error('URL thumbnail tidak valid.');
    }

    const postId = sanitizeDocId(
      editingId ||
        input.postId ||
        `${input.accountId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
    );
    const ref = doc(db, 'social_media_posts', postId);
    const existsInState = Boolean(
      editingId && firestorePosts.some((p) => (p.id || p.postId) === editingId)
    );
    const exists = editingId ? (existsInState ? true : (await getDoc(ref)).exists()) : false;

    const safeEmbed = buildSafeEmbedUrl(input.platform, input.postUrl, input.embedUrl);
    const payload: Record<string, any> = {
      postId,
      accountId: sanitizeDocId(input.accountId || input.platform),
      platform: input.platform,
      mediaType: input.mediaType,
      title: clampStr(input.title, 300) || `Publikasi ${input.platform}`,
      caption: clampStr(input.caption, 2000),
      category: clampNullable(input.category, 80) || 'Publikasi Korporat',
      postUrl: clampStr(input.postUrl, 512),
      embedUrl: clampNullable(safeEmbed, 512),
      thumbnailUrl: clampNullable(input.thumbnailUrl, 1024),
      durationLabel: clampNullable(input.durationLabel, 32),
      publishedAt: clampStr(input.publishedAt, 64) || new Date().toISOString(),
      sourceType: input.sourceType || 'manual',
      externalPostId: clampNullable(input.externalPostId, 160),
      likesCount: typeof input.likesCount === 'number' ? Math.max(0, input.likesCount) : null,
      viewsCount: typeof input.viewsCount === 'number' ? Math.max(0, input.viewsCount) : null,
      commentsCount: typeof input.commentsCount === 'number' ? Math.max(0, input.commentsCount) : null,
      isPublished: Boolean(input.isPublished),
      isFeatured: Boolean(input.isFeatured),
      updatedByUid: uid,
      updatedByName: name,
      updatedAt: serverTimestamp(),
    };

    try {
      if (exists) {
        await updateDoc(ref, payload);
        void logActivity({
          action: 'UPDATE',
          entityType: 'social_media',
          entityId: postId,
          entityName: payload.title,
          description: `Memperbarui konten ${input.platform}: ${payload.title}`,
        });
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
        });
        void logActivity({
          action: 'CREATE',
          entityType: 'social_media',
          entityId: postId,
          entityName: payload.title,
          description: `Menambahkan konten ${input.platform}: ${payload.title}`,
        });
      }
      return postId;
    } catch (err) {
      handleFirestoreError(
        err,
        exists ? OperationType.UPDATE : OperationType.CREATE,
        `social_media_posts/${postId}`
      );
      throw err;
    }
  }, [firestorePosts]);

  const deletePost = useCallback(async (post: SocialMediaPost) => {
    const id = post.id || post.postId;
    if (!id) return;
    try {
      await deleteDoc(doc(db, 'social_media_posts', id));
      await logActivity({
        action: 'DELETE',
        entityType: 'social_media',
        entityId: id,
        entityName: post.title,
        description: `Menghapus konten ${post.platform}: ${post.title}`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `social_media_posts/${id}`);
      throw err;
    }
  }, []);

  const togglePostPublished = useCallback(async (post: SocialMediaPost) => {
    const { uid, name } = getActorMeta();
    const id = post.id || post.postId;
    if (!uid || !id) return;
    try {
      await updateDoc(doc(db, 'social_media_posts', id), {
        isPublished: !post.isPublished,
        updatedByUid: uid,
        updatedByName: name,
        updatedAt: serverTimestamp(),
      });
      await logActivity({
        action: 'UPDATE',
        entityType: 'social_media',
        entityId: id,
        entityName: post.title,
        description: `${!post.isPublished ? 'Menampilkan' : 'Menyembunyikan'} konten ${post.platform}: ${post.title}`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `social_media_posts/${id}`);
      throw err;
    }
  }, []);

  const resolveOembedUrl = useCallback(
    async (platform: SocialMediaPlatform, postUrl: string): Promise<ResolvedOembedPayload> => {
      if (!auth.currentUser) throw new Error('Pengguna belum login.');
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/social-media/resolve-oembed', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ platform, postUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Gagal mengambil metadata oEmbed resmi.');
      }
      return data as ResolvedOembedPayload;
    },
    []
  );

  const syncPlatformsNow = useCallback(
    async (targetAccountIds?: string[]) => {
      const { uid, name } = getActorMeta();
      if (!uid || !auth.currentUser) {
        throw new Error('Silakan login sebagai Admin untuk menyinkronkan feed.');
      }

      setSyncing(true);
      try {
        const token = await auth.currentUser.getIdToken();
        const selectedAccounts = accounts.filter((acc) => {
          if (targetAccountIds && targetAccountIds.length > 0) {
            return targetAccountIds.includes(acc.accountId);
          }
          return acc.isActive && acc.contentMode !== 'manual_curated';
        });

        if (selectedAccounts.length === 0) {
          return { syncedCount: 0, postUpserts: 0, details: {} as Record<string, any> };
        }

        const res = await fetch('/api/social-media/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            accounts: selectedAccounts.map((acc) => ({
              accountId: acc.accountId,
              platform: acc.platform,
              platformId: acc.platformId || '',
              accountName: acc.accountName,
              accountUrl: acc.accountUrl,
              maxPosts: acc.maxPosts || 6,
            })),
          }),
        });

        const payload = await res.json();
        if (!res.ok) {
          throw new Error(payload?.error || 'Sinkronisasi server gagal.');
        }

        const results: Record<string, any> = payload?.results || {};
        const existingAccountIds = new Set<string>(firestoreAccounts.map((a) => a.accountId));
        const existingPostsMap = new Map<string, SocialMediaPost>();
        firestorePosts.forEach((p) => {
          existingPostsMap.set(p.postId, p);
          if (p.externalPostId) {
            existingPostsMap.set(p.externalPostId, p);
          }
        });
        let postUpserts = 0;
        const todayIso = new Date().toISOString().slice(0, 10);

        for (const acc of selectedAccounts) {
          const r = results[acc.accountId];
          if (!r) continue;

          const accRef = doc(db, 'social_media_accounts', acc.accountId);
          const hasPreviousCache = firestorePosts.some((p) => p.accountId === acc.accountId);
          const syncSuccess = r.status === 'success';
          const nextAnalytics = r.analytics || null;

          // Update historical trend ONLY from real live analytics response
          let nextHistory: SocialMediaHistoricalPoint[] = Array.isArray(acc.historicalStats)
            ? [...acc.historicalStats]
            : [];
          if (syncSuccess && nextAnalytics) {
            const point: SocialMediaHistoricalPoint = {
              date: todayIso,
              followers:
                nextAnalytics.followersCount ??
                nextAnalytics.subscribersCount ??
                null,
              views: nextAnalytics.totalViewsCount ?? null,
              posts: nextAnalytics.postsCount ?? null,
            };
            const idx = nextHistory.findIndex((h) => h.date === todayIso);
            if (idx >= 0) {
              nextHistory[idx] = point;
            } else {
              nextHistory.push(point);
            }
            nextHistory = nextHistory.slice(-14);
          }

          const accountUpdate: Record<string, any> = {
            accountId: acc.accountId,
            platform: acc.platform,
            displayName: clampStr(acc.displayName, 128) || acc.platform,
            accountName: clampStr(acc.accountName, 128),
            accountUrl: clampStr(acc.accountUrl, 512),
            platformId: clampNullable(acc.platformId, 128),
            description: clampNullable(acc.description, 400),
            isActive: Boolean(acc.isActive),
            showOnLanding: Boolean(acc.showOnLanding),
            sortOrder: Math.max(1, Math.min(20, Number(acc.sortOrder) || 1)),
            maxPosts: Math.max(1, Math.min(20, Number(acc.maxPosts) || 6)),
            displayMode: acc.displayMode || 'carousel',
            contentMode: acc.contentMode || 'auto_api',
            refreshFrequencyMinutes: acc.refreshFrequencyMinutes || 30,
            defaultCategory: clampNullable(acc.defaultCategory, 80),
            analyticsSource:
              syncSuccess && nextAnalytics
                ? 'live'
                : acc.analyticsSource === 'live'
                ? 'cache'
                : acc.analyticsSource || 'unavailable',
            followersCount:
              nextAnalytics?.followersCount ?? acc.followersCount ?? null,
            subscribersCount:
              nextAnalytics?.subscribersCount ?? acc.subscribersCount ?? null,
            postsCount: nextAnalytics?.postsCount ?? acc.postsCount ?? null,
            totalViewsCount:
              nextAnalytics?.totalViewsCount ?? acc.totalViewsCount ?? null,
            totalEngagementCount:
              nextAnalytics?.totalEngagementCount ?? acc.totalEngagementCount ?? null,
            historicalStats: nextHistory,
            lastSyncedAt: syncSuccess ? r.fetchedAt || new Date().toISOString() : acc.lastSyncedAt || null,
            lastSyncStatus: syncSuccess
              ? 'success'
              : hasPreviousCache
              ? 'cached_fallback'
              : 'error',
            lastSyncMessage: clampNullable(r.message, 300),
            updatedByUid: uid,
            updatedByName: name,
            updatedAt: serverTimestamp(),
          };

          if (existingAccountIds.has(acc.accountId)) {
            await updateDoc(accRef, accountUpdate);
          } else {
            await setDoc(accRef, {
              ...accountUpdate,
              createdAt: serverTimestamp(),
            });
          }

          if (syncSuccess && Array.isArray(r.posts) && r.posts.length > 0) {
            const batch = writeBatch(db);
            for (let idx = 0; idx < r.posts.length; idx++) {
              const rawPost = r.posts[idx];
              const existingMatch =
                existingPostsMap.get(rawPost.postId || '') ||
                existingPostsMap.get(rawPost.externalPostId || '');
              const postId = sanitizeDocId(
                existingMatch?.postId ||
                  rawPost.postId ||
                  rawPost.externalPostId ||
                  `${acc.accountId}_${Date.now()}_${idx}`
              );
              if (!postId || !isSafeExternalUrl(rawPost.postUrl)) continue;
              const existingPost = existingMatch || existingPostsMap.get(postId);
              const postRef = doc(db, 'social_media_posts', postId);
              const postPayload: Record<string, any> = {
                postId,
                accountId: acc.accountId,
                platform: acc.platform,
                mediaType: rawPost.mediaType || 'image',
                title: clampStr(rawPost.title, 300) || `Publikasi ${acc.platform}`,
                caption: clampStr(rawPost.caption, 2000),
                category: acc.defaultCategory || 'Publikasi Korporat',
                postUrl: clampStr(rawPost.postUrl, 512),
                embedUrl: clampNullable(
                  rawPost.embedUrl || buildSafeEmbedUrl(acc.platform, rawPost.postUrl),
                  512
                ),
                thumbnailUrl: clampNullable(rawPost.thumbnailUrl, 1024),
                durationLabel: clampNullable(rawPost.durationLabel, 32),
                publishedAt: clampStr(rawPost.publishedAt, 64) || new Date().toISOString(),
                sourceType: 'live',
                externalPostId: clampNullable(rawPost.externalPostId || postId, 160),
                likesCount:
                  typeof rawPost.likesCount === 'number' ? rawPost.likesCount : null,
                viewsCount:
                  typeof rawPost.viewsCount === 'number' ? rawPost.viewsCount : null,
                commentsCount:
                  typeof rawPost.commentsCount === 'number' ? rawPost.commentsCount : null,
                isPublished: existingPost ? existingPost.isPublished : true,
                isFeatured: existingPost ? Boolean(existingPost.isFeatured) : false,
                updatedByUid: uid,
                updatedByName: name,
                updatedAt: serverTimestamp(),
              };

              if (existingPost) {
                batch.update(postRef, postPayload);
              } else {
                batch.set(postRef, {
                  ...postPayload,
                  createdAt: serverTimestamp(),
                });
              }
              postUpserts += 1;
            }
            await batch.commit();
          }
        }

        void logActivity({
          action: 'UPDATE',
          entityType: 'social_media',
          entityId: 'sync_feed',
          entityName: 'Sinkronisasi Social Media Hub',
          description: `Menjalankan sinkronisasi ${selectedAccounts.length} kanal media sosial (${postUpserts} konten diperbarui).`,
        });

        return {
          syncedCount: selectedAccounts.length,
          postUpserts,
          details: results,
        };
      } finally {
        setSyncing(false);
      }
    },
    [accounts, firestoreAccounts, firestorePosts]
  );

  return {
    accounts,
    posts,
    loading: accountsLoading || postsLoading,
    accountsLoading,
    postsLoading,
    isSeededInFirestore,
    publicFeedCachedAt,
    envStatus,
    syncing,
    fetchEnvStatus,
    refreshPublicFeedCache,
    seedDefaultAccounts,
    saveAccount,
    savePost,
    deletePost,
    togglePostPublished,
    resolveOembedUrl,
    syncPlatformsNow,
  };
};
