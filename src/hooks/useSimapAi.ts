import { useCallback, useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { logActivity } from '../lib/activityLogger';
import { DEFAULT_AI_SETTINGS_CONFIG } from '../lib/simapAiConstants';
import {
  AiChatMessage,
  AiConversationRecord,
  AiFeedbackRecord,
  AiIntentType,
  AiSettingsConfig,
  AiUsageLogRecord,
  UserRole,
} from '../types';

function getKapuasDateKey(): string {
  const wibMs = Date.now() + 7 * 60 * 60 * 1000;
  return new Date(wibMs).toISOString().slice(0, 10);
}

export function useSimapAiSettings(enabled: boolean) {
  const [settings, setSettings] = useState<AiSettingsConfig>(DEFAULT_AI_SETTINGS_CONFIG);
  const [loadingSettings, setLoadingSettings] = useState<boolean>(enabled);

  useEffect(() => {
    if (!enabled) {
      setLoadingSettings(false);
      return;
    }

    const docRef = doc(db, 'ai_settings', 'config');
    const unsubscribe = onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as Partial<AiSettingsConfig>;
          setSettings({
            ...DEFAULT_AI_SETTINGS_CONFIG,
            ...d,
            allowedRoles: {
              ...DEFAULT_AI_SETTINGS_CONFIG.allowedRoles,
              ...(d.allowedRoles || {}),
            },
            knowledgeScopes: {
              ...DEFAULT_AI_SETTINGS_CONFIG.knowledgeScopes,
              ...(d.knowledgeScopes || {}),
            },
          });
        } else {
          setSettings(DEFAULT_AI_SETTINGS_CONFIG);
        }
        setLoadingSettings(false);
      },
      (err) => {
        console.warn('[SIMAP AI] Unable to listen to ai_settings/config:', err);
        setSettings(DEFAULT_AI_SETTINGS_CONFIG);
        setLoadingSettings(false);
      }
    );

    return () => unsubscribe();
  }, [enabled]);

  const saveSettings = useCallback(
    async (
      nextConfig: Omit<AiSettingsConfig, 'settingId' | 'updatedByUid' | 'updatedByName' | 'updatedAt'>,
      actorUid: string,
      actorName: string
    ) => {
      try {
        const payload = {
          settingId: 'config' as const,
          enabled: nextConfig.enabled,
          model: nextConfig.model,
          systemPrompt: String(nextConfig.systemPrompt || '').slice(0, 4000),
          allowedRoles: nextConfig.allowedRoles,
          knowledgeScopes: nextConfig.knowledgeScopes,
          dailyQuotaPerUser: Math.min(1000, Math.max(1, Number(nextConfig.dailyQuotaPerUser) || 60)),
          maxInputChars: Math.min(16000, Math.max(200, Number(nextConfig.maxInputChars) || 4000)),
          retentionDays: Math.min(365, Math.max(1, Number(nextConfig.retentionDays) || 30)),
          updatedByUid: actorUid,
          updatedByName: actorName.slice(0, 256),
          updatedAt: serverTimestamp(),
        };
        await setDoc(doc(db, 'ai_settings', 'config'), payload, { merge: true });
        await logActivity({
          action: 'UPDATE',
          entityType: 'ai_assistant',
          entityId: 'config',
          entityName: 'Pengaturan SIMAP AI Assistant',
          description: `Memperbarui konfigurasi AI Assistant (Status: ${payload.enabled ? 'Aktif' : 'Nonaktif'}, Model: ${payload.model}, Kuota/hari: ${payload.dailyQuotaPerUser})`,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'ai_settings/config');
        throw err;
      }
    },
    []
  );

  return { settings, loadingSettings, saveSettings };
}

export function useSimapAiConversations(
  enabled: boolean,
  userUid?: string,
  userEmail?: string,
  userRole?: UserRole,
  retentionDays = 30
) {
  const [conversations, setConversations] = useState<AiConversationRecord[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(false);

  const loadConversations = useCallback(async () => {
    if (!enabled || !userUid) return;
    setLoadingConversations(true);
    try {
      const q = query(
        collection(db, 'ai_conversations'),
        where('ownerUid', '==', userUid),
        limit(30)
      );
      const snap = await getDocs(q);
      const cutoffMs = Date.now() - Math.max(1, retentionDays) * 24 * 60 * 60 * 1000;
      const items: AiConversationRecord[] = [];
      for (const d of snap.docs) {
        const data = d.data() as AiConversationRecord;
        const updatedMs = data.updatedAt?.toMillis
          ? data.updatedAt.toMillis()
          : data.updatedAt?.seconds
          ? data.updatedAt.seconds * 1000
          : Date.now();
        if (updatedMs < cutoffMs) {
          // Prune expired conversation quietly
          void deleteDoc(doc(db, 'ai_conversations', d.id)).catch(() => undefined);
          continue;
        }
        items.push({ ...data, id: d.id });
      }
      items.sort((a, b) => {
        const am = a.updatedAt?.toMillis ? a.updatedAt.toMillis() : (a.updatedAt?.seconds || 0) * 1000;
        const bm = b.updatedAt?.toMillis ? b.updatedAt.toMillis() : (b.updatedAt?.seconds || 0) * 1000;
        return bm - am;
      });
      setConversations(items);
    } catch (err) {
      console.warn('[SIMAP AI] Unable to load conversation history:', err);
    } finally {
      setLoadingConversations(false);
    }
  }, [enabled, userUid, retentionDays]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  const saveConversation = useCallback(
    async (
      conversationId: string,
      title: string,
      messages: AiChatMessage[],
      isNew: boolean
    ) => {
      if (!userUid || !userEmail || !userRole || messages.length === 0) return;
      try {
        const serialized = JSON.stringify(messages).slice(0, 290000);
        const lastMsg = messages[messages.length - 1];
        const preview = String(lastMsg?.content || '').replace(/\s+/g, ' ').slice(0, 140);
        const docRef = doc(db, 'ai_conversations', conversationId);
        const payload = {
          conversationId,
          ownerUid: userUid,
          ownerEmail: userEmail.slice(0, 256),
          ownerRole: userRole,
          title: title.slice(0, 160),
          messageCount: messages.length,
          lastMessagePreview: preview,
          messagesJson: serialized,
          ...(isNew ? { createdAt: serverTimestamp() } : {}),
          updatedAt: serverTimestamp(),
        };
        await setDoc(docRef, payload, { merge: true });
        setConversations((prev) => {
          const existing = prev.find((c) => c.conversationId === conversationId);
          const updatedItem: AiConversationRecord = {
            ...existing,
            id: conversationId,
            conversationId,
            ownerUid: userUid,
            ownerEmail: userEmail,
            ownerRole: userRole,
            title: title.slice(0, 160),
            messageCount: messages.length,
            lastMessagePreview: preview,
            messagesJson: serialized,
            updatedAt: { toMillis: () => Date.now() },
          };
          return [updatedItem, ...prev.filter((c) => c.conversationId !== conversationId)].slice(0, 30);
        });
      } catch (err) {
        console.warn('[SIMAP AI] Save conversation skipped:', err);
      }
    },
    [userUid, userEmail, userRole]
  );

  const removeConversation = useCallback(async (conversationId: string) => {
    try {
      await deleteDoc(doc(db, 'ai_conversations', conversationId));
      setConversations((prev) => prev.filter((c) => c.conversationId !== conversationId));
    } catch (err) {
      console.warn('[SIMAP AI] Delete conversation error:', err);
    }
  }, []);

  return {
    conversations,
    loadingConversations,
    loadConversations,
    saveConversation,
    removeConversation,
  };
}

export async function recordAiUsageLog(params: {
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  model: string;
  category: string;
  intent: AiIntentType;
  status: 'success' | 'error' | 'blocked';
  latencyMs: number;
  estimatedTokens: number;
  errorMessage?: string | null;
}) {
  try {
    const logId = `ailog_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    await setDoc(doc(db, 'ai_usage_logs', logId), {
      logId,
      actorUid: params.actorUid,
      actorName: params.actorName.slice(0, 256),
      actorRole: params.actorRole,
      model: params.model.slice(0, 64),
      category: params.category.slice(0, 64),
      intent: params.intent,
      status: params.status,
      latencyMs: Math.max(0, Math.round(params.latencyMs)),
      estimatedTokens: Math.max(0, Math.round(params.estimatedTokens)),
      errorMessage: params.errorMessage ? params.errorMessage.slice(0, 300) : null,
      dateKey: getKapuasDateKey(),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('[SIMAP AI] Usage log skipped:', err);
  }
}

export async function recordAiFeedback(params: {
  conversationId: string;
  messageId: string;
  rating: 'helpful' | 'not_helpful';
  comment?: string | null;
  userPromptSnippet: string;
  assistantResponseSnippet: string;
  model: string;
  category: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
}) {
  try {
    const cleanMsgId = params.messageId.replace(/[^a-zA-Z0-9_-]/g, '');
    const feedbackId = `aifb_${params.actorUid.slice(0, 12)}_${cleanMsgId.slice(0, 36)}`;
    await setDoc(doc(db, 'ai_feedback', feedbackId), {
      feedbackId,
      conversationId: params.conversationId,
      messageId: params.messageId,
      rating: params.rating,
      comment: params.comment ? params.comment.slice(0, 500) : null,
      userPromptSnippet: params.userPromptSnippet.slice(0, 240),
      assistantResponseSnippet: params.assistantResponseSnippet.slice(0, 300),
      model: params.model.slice(0, 64),
      category: params.category.slice(0, 64),
      actorUid: params.actorUid,
      actorName: params.actorName.slice(0, 256),
      actorRole: params.actorRole,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('[SIMAP AI] Feedback write skipped:', err);
  }
}

export function useSimapAiAdminMonitoring(enabled: boolean) {
  const [usageLogs, setUsageLogs] = useState<AiUsageLogRecord[]>([]);
  const [feedbacks, setFeedbacks] = useState<AiFeedbackRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const [logsSnap, fbSnap] = await Promise.all([
        getDocs(query(collection(db, 'ai_usage_logs'), orderBy('createdAt', 'desc'), limit(60))),
        getDocs(query(collection(db, 'ai_feedback'), orderBy('createdAt', 'desc'), limit(40))),
      ]);
      setUsageLogs(logsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as AiUsageLogRecord)));
      setFeedbacks(fbSnap.docs.map((d) => ({ id: d.id, ...d.data() } as AiFeedbackRecord)));
    } catch (err) {
      console.warn('[SIMAP AI] Failed to fetch AI monitoring logs:', err);
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { usageLogs, feedbacks, loading, refresh };
}
