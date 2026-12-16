import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Database,
  Eraser,
  History,
  Loader2,
  Maximize2,
  MessageSquarePlus,
  Minimize2,
  Paperclip,
  RotateCw,
  Send,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import { cn } from '../../lib/utils';
import {
  AI_QUICK_CATEGORIES,
  EMPLOYEE_SELF_SERVICE_PROMPTS,
} from '../../lib/simapAiConstants';
import {
  buildSimapRbacContext,
  extractTextFromAttachment,
} from '../../lib/simapAiContext';
import {
  recordAiFeedback,
  recordAiUsageLog,
  useSimapAiConversations,
  useSimapAiSettings,
} from '../../hooks/useSimapAi';
import {
  AiChatMessage,
  AiQuickCategory,
  Employee,
  Unit,
  UserRole,
} from '../../types';
import {
  AiChartView,
  AiDocumentDraftCard,
  AiSourcesDrawer,
  AiTableView,
  SafeMarkdownBlock,
} from './AiRichContent';

interface SimapAiAssistantProps {
  role: UserRole;
  userUid: string;
  userEmail: string;
  userName: string;
  employeeId?: string | null;
  employees: Employee[];
  units: Unit[];
  singleEmployeeData?: Employee | null;
  activeTab: string;
  onNavigateTab?: (tab: string) => void;
}

function createConvId() {
  return `conv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function createMsgId() {
  return `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export const SimapAiAssistant: React.FC<SimapAiAssistantProps> = ({
  role,
  userUid,
  userEmail,
  userName,
  employeeId,
  employees,
  units,
  singleEmployeeData,
  activeTab,
  onNavigateTab,
}) => {
  const { settings } = useSimapAiSettings(Boolean(userUid));
  const {
    conversations,
    loadingConversations,
    saveConversation,
    removeConversation,
  } = useSimapAiConversations(
    Boolean(userUid),
    userUid,
    userEmail,
    role,
    settings.retentionDays
  );

  const [isOpen, setIsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);

  const [conversationId, setConversationId] = useState<string>(createConvId);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<AiQuickCategory>('DATA_PEGAWAI');
  const [inputText, setInputText] = useState('');
  const [attachment, setAttachment] = useState<{ fileName: string; extractedText: string } | null>(
    null
  );
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [backendConfigured, setBackendConfigured] = useState<boolean | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [openSourcesByMsgId, setOpenSourcesByMsgId] = useState<Record<string, boolean>>({});

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isRoleAllowed = settings.enabled && settings.allowedRoles?.[role] !== false;

  const availableCategories = useMemo(
    () => AI_QUICK_CATEGORIES.filter((cat) => cat.allowedRoles.includes(role)),
    [role]
  );

  useEffect(() => {
    if (!availableCategories.some((c) => c.id === selectedCategory) && availableCategories[0]) {
      setSelectedCategory(availableCategories[0].id);
    }
  }, [availableCategories, selectedCategory]);

  useEffect(() => {
    if (!isOpen || backendConfigured !== null) return;
    let mounted = true;
    const checkStatus = async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) return;
        const resp = await fetch('/api/ai/status', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!mounted) return;
        if (resp.ok) {
          const data = await resp.json();
          setBackendConfigured(Boolean(data?.configured));
        } else {
          setBackendConfigured(false);
        }
      } catch {
        if (mounted) setBackendConfigured(false);
      }
    };
    void checkStatus();
    return () => {
      mounted = false;
    };
  }, [isOpen, backendConfigured]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, sending, isOpen]);

  if (!isRoleAllowed) {
    return null;
  }

  const activeCategoryDef =
    availableCategories.find((c) => c.id === selectedCategory) || availableCategories[0];

  const categoryPrompts =
    role === 'employee' && activeCategoryDef && EMPLOYEE_SELF_SERVICE_PROMPTS[activeCategoryDef.id]
      ? EMPLOYEE_SELF_SERVICE_PROMPTS[activeCategoryDef.id]
      : activeCategoryDef?.prompts || [];

  const handleNewConversation = () => {
    setConversationId(createConvId());
    setMessages([]);
    setShowHistoryDrawer(false);
    setOpenSourcesByMsgId({});
    setAttachment(null);
    setAttachmentError(null);
  };

  const handleSelectSavedConversation = (convId: string) => {
    const found = conversations.find((c) => c.conversationId === convId);
    if (!found) return;
    try {
      const parsed = JSON.parse(found.messagesJson) as AiChatMessage[];
      setConversationId(found.conversationId);
      setMessages(Array.isArray(parsed) ? parsed : []);
      setShowHistoryDrawer(false);
      setOpenSourcesByMsgId({});
    } catch {
      // ignore malformed history
    }
  };

  const handleAttachmentPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAttachmentError(null);
    try {
      const extracted = await extractTextFromAttachment(file);
      setAttachment(extracted);
    } catch (err: any) {
      setAttachmentError(err?.message || 'Gagal membaca lampiran.');
    }
  };

  const sendMessage = async (promptOverride?: string, existingMessagesOverride?: AiChatMessage[]) => {
    const rawPrompt = (promptOverride ?? inputText).trim();
    if (!rawPrompt || sending) return;
    if (rawPrompt.length > settings.maxInputChars) {
      setAttachmentError(`Pesan melebihi batas ${settings.maxInputChars} karakter.`);
      return;
    }

    setAttachmentError(null);
    const baseMessages = existingMessagesOverride ?? messages;
    const isFirstTurn = baseMessages.length === 0;
    const currentAttachment = attachment;

    const userMsg: AiChatMessage = {
      id: createMsgId(),
      role: 'user',
      content: rawPrompt,
      createdAtIso: new Date().toISOString(),
      category: selectedCategory,
      attachmentName: currentAttachment?.fileName,
    };

    const nextMessages = [...baseMessages, userMsg];
    setMessages(nextMessages);
    if (!promptOverride) setInputText('');
    setSending(true);

    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        throw new Error('Sesi login tidak ditemukan. Silakan login kembali.');
      }

      const contextSummary = await buildSimapRbacContext({
        userUid,
        role,
        employeeId,
        employees,
        units,
        singleEmployeeData,
        aiSettings: settings,
        queryText: rawPrompt,
      });

      const historyPayload = baseMessages.slice(-8).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const resp = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          prompt: rawPrompt,
          category: selectedCategory,
          activeTab,
          contextSummary,
          history: historyPayload,
          attachmentName: currentAttachment?.fileName || '',
          attachmentText: currentAttachment?.extractedText || '',
        }),
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.response) {
        const errMsg = data?.error || `Permintaan AI gagal (HTTP ${resp.status}).`;
        void recordAiUsageLog({
          actorUid: userUid,
          actorName: userName,
          actorRole: role,
          model: settings.model,
          category: selectedCategory,
          intent: 'qa',
          status: resp.status === 403 || resp.status === 429 ? 'blocked' : 'error',
          latencyMs: 0,
          estimatedTokens: 0,
          errorMessage: errMsg,
        });

        const errBubble: AiChatMessage = {
          id: createMsgId(),
          role: 'assistant',
          content: errMsg,
          createdAtIso: new Date().toISOString(),
          isError: true,
        };
        setMessages([...nextMessages, errBubble]);
        return;
      }

      const r = data.response;
      const assistantMsg: AiChatMessage = {
        id: createMsgId(),
        role: 'assistant',
        content: r.answerMarkdown,
        createdAtIso: new Date().toISOString(),
        category: selectedCategory,
        intent: r.intent,
        model: data.model || settings.model,
        chart: r.chart || null,
        table: r.table || null,
        sources: Array.isArray(r.sources) ? r.sources : [],
        documentDraft: r.documentDraft || null,
        followUpPrompts: Array.isArray(r.followUpPrompts) ? r.followUpPrompts : [],
        feedback: null,
      };

      const finalMessages = [...nextMessages, assistantMsg];
      setMessages(finalMessages);
      setAttachment(null);

      const convTitle =
        nextMessages.find((m) => m.role === 'user')?.content.slice(0, 70) ||
        'Percakapan SIMAP AI';
      void saveConversation(conversationId, convTitle, finalMessages, isFirstTurn);
      void recordAiUsageLog({
        actorUid: userUid,
        actorName: userName,
        actorRole: role,
        model: data.model || settings.model,
        category: selectedCategory,
        intent: r.intent || 'qa',
        status: 'success',
        latencyMs: Number(data.latencyMs) || 0,
        estimatedTokens: Number(data.estimatedTokens) || 0,
      });
    } catch (err: any) {
      const msg = err?.message || 'Gagal terhubung ke SIMAP AI Assistant.';
      const errBubble: AiChatMessage = {
        id: createMsgId(),
        role: 'assistant',
        content: msg,
        createdAtIso: new Date().toISOString(),
        isError: true,
      };
      setMessages([...nextMessages, errBubble]);
    } finally {
      setSending(false);
    }
  };

  const handleRegenerate = (assistantIdx: number) => {
    if (sending) return;
    // Find the preceding user message
    for (let i = assistantIdx - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        const userPrompt = messages[i].content;
        const truncatedBeforeUser = messages.slice(0, i);
        void sendMessage(userPrompt, truncatedBeforeUser);
        break;
      }
    }
  };

  const handleCopyMessage = async (msg: AiChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMsgId(msg.id);
      setTimeout(() => setCopiedMsgId(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleFeedback = (msgIndex: number, rating: 'helpful' | 'not_helpful') => {
    const targetMsg = messages[msgIndex];
    if (!targetMsg || targetMsg.role !== 'assistant') return;
    const prevUser = [...messages.slice(0, msgIndex)].reverse().find((m) => m.role === 'user');
    const updated = messages.map((m, idx) => (idx === msgIndex ? { ...m, feedback: rating } : m));
    setMessages(updated);
    const convTitle = prevUser?.content.slice(0, 70) || 'Percakapan SIMAP AI';
    void saveConversation(conversationId, convTitle, updated, false);
    void recordAiFeedback({
      conversationId,
      messageId: targetMsg.id,
      rating,
      userPromptSnippet: prevUser?.content || '',
      assistantResponseSnippet: targetMsg.content,
      model: targetMsg.model || settings.model,
      category: targetMsg.category || selectedCategory,
      actorUid: userUid,
      actorName: userName,
      actorRole: role,
    });
  };

  const handleNavigateFromSource = (tab: string) => {
    if (!onNavigateTab) return;
    onNavigateTab(tab);
    if (isFullscreen) {
      setIsFullscreen(false);
    }
  };

  return (
    <>
      {/* Floating Launch Button (always accessible without overlapping core layout) */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Buka SIMAP AI Assistant"
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 pl-3.5 pr-4 py-3 rounded-2xl bg-gradient-to-r from-[#0072BC] to-[#173B65] text-white shadow-lg shadow-[#0072BC]/30 border border-[#72C8F1]/40 hover:brightness-110 active:scale-[0.98] transition-all"
        >
          <span className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center">
            <Sparkles size={17} className="text-[#F9D423]" />
          </span>
          <span className="text-left leading-tight">
            <span className="block text-xs font-extrabold tracking-tight">SIMAP AI</span>
            <span className="hidden sm:block text-[10px] text-sky-100/90 font-medium">
              Smart Assistant UP Kapuas
            </span>
          </span>
        </button>
      )}

      {/* Assistant Panel (Right Slide-over or Fullscreen) */}
      {isOpen && (
        <div
          className={cn(
            'fixed z-50 flex flex-col bg-white dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden transition-all duration-200',
            isFullscreen
              ? 'inset-2 sm:inset-4 rounded-2xl'
              : 'bottom-2 right-2 left-2 sm:left-auto sm:bottom-4 sm:right-4 sm:w-[480px] lg:w-[540px] h-[calc(100dvh-1rem)] sm:h-[calc(100dvh-2rem)] sm:max-h-[820px] rounded-2xl'
          )}
        >
          {/* Corporate Header */}
          <div className="bg-gradient-to-r from-[#173B65] to-[#0072BC] px-4 py-3 text-white flex items-center justify-between gap-2 shrink-0 border-b-2 border-[#F9D423]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                <Bot size={19} className="text-[#F9D423]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-xs sm:text-sm font-extrabold tracking-tight truncate">
                    SIMAP AI ASSISTANT
                  </h2>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white/15 text-sky-100 shrink-0">
                    {backendConfigured === false ? 'Konfigurasi Server' : 'Aktif'}
                  </span>
                </div>
                <p className="text-[10px] text-sky-100/90 truncate">
                  Smart Assistant for Integrated Management UP Kapuas
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setShowHistoryDrawer((v) => !v)}
                title="Riwayat Percakapan"
                aria-label="Riwayat Percakapan"
                className={cn(
                  'p-2 rounded-lg transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center',
                  showHistoryDrawer ? 'bg-white/25' : 'hover:bg-white/15'
                )}
              >
                <History size={16} />
              </button>
              <button
                type="button"
                onClick={handleNewConversation}
                title="Percakapan Baru"
                aria-label="Percakapan Baru"
                className="p-2 rounded-lg hover:bg-white/15 transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center"
              >
                <MessageSquarePlus size={16} />
              </button>
              <button
                type="button"
                onClick={() => setIsFullscreen((v) => !v)}
                title={isFullscreen ? 'Kecilkan Panel' : 'Perbesar Fullscreen'}
                aria-label={isFullscreen ? 'Kecilkan Panel' : 'Perbesar Fullscreen'}
                className="p-2 rounded-lg hover:bg-white/15 transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center"
              >
                {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Tutup Panel"
                aria-label="Tutup Panel"
                className="p-2 rounded-lg hover:bg-white/15 transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center"
              >
                <X size={17} />
              </button>
            </div>
          </div>

          {/* Saved Conversation History Drawer */}
          {showHistoryDrawer && (
            <div className="bg-[#F4F8FB] dark:bg-[#0E1A2E] border-b border-slate-200 dark:border-slate-800 p-3 max-h-60 overflow-y-auto space-y-2 shrink-0">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#173B65] dark:text-slate-200">
                  Riwayat Percakapan Tersimpan ({conversations.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowHistoryDrawer(false)}
                  className="text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1]"
                >
                  Tutup
                </button>
              </div>
              {loadingConversations ? (
                <div className="py-4 text-center text-xs text-slate-400">Memuat riwayat...</div>
              ) : conversations.length === 0 ? (
                <div className="py-3 text-xs text-slate-500 dark:text-slate-400">
                  Belum ada riwayat percakapan tersimpan.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {conversations.map((conv) => (
                    <div
                      key={conv.conversationId}
                      className={cn(
                        'flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs transition-colors',
                        conv.conversationId === conversationId
                          ? 'bg-[#EAF6FC] dark:bg-[#0072BC]/20 border-[#0072BC]/50'
                          : 'bg-white dark:bg-[#0B172A] border-slate-200 dark:border-slate-800'
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectSavedConversation(conv.conversationId)}
                        className="text-left min-w-0 flex-1"
                      >
                        <p className="font-bold text-[#173B65] dark:text-slate-100 truncate">
                          {conv.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {conv.messageCount} pesan · {conv.lastMessagePreview || '-'}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeConversation(conv.conversationId)}
                        aria-label="Hapus riwayat"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Quick Access Category Tabs */}
          <div className="px-3 py-2 bg-[#F8FBFD] dark:bg-[#0E1A2E] border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto shrink-0">
            {availableCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={cn(
                  'px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all shrink-0',
                  selectedCategory === cat.id
                    ? 'bg-[#0072BC] text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-[#0072BC]'
                )}
              >
                {cat.shortLabel}
              </button>
            ))}
          </div>

          {/* Messages Viewport */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#F4F8FB] dark:bg-[#071120]">
            {backendConfigured === false && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300">
                Layanan AI pada server memerlukan konfigurasi <span className="font-mono font-bold">GEMINI_API_KEY</span> di environment server agar dapat memproses pertanyaan.
              </div>
            )}

            {messages.length === 0 ? (
              <div className="space-y-4">
                <div className="rounded-2xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-800 p-4 space-y-2 shadow-xs">
                  <p className="text-xs font-extrabold text-[#173B65] dark:text-white">
                    Halo, {userName}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Saya <strong className="text-[#0072BC] dark:text-[#72C8F1]">SIMAP AI Assistant</strong> untuk PT PLN Nusantara Power UP Kapuas. Saya membaca data sesuai hak akses akun Anda (<strong>{role.replace('_', ' ')}</strong>) untuk menjawab pertanyaan, menganalisis WLA/FTK, mencari SOP/Regulasi, dan menyusun draf surat/laporan.
                  </p>
                  <p className="text-[11px] text-slate-400">
                    One Platform. One Data. Smart Assistant. Better Decision.
                  </p>
                </div>

                {activeCategoryDef && (
                  <div className="space-y-2">
                    <div className="px-1">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Akses Cepat: {activeCategoryDef.label}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {activeCategoryDef.description}
                      </p>
                    </div>
                    <div className="space-y-2">
                      {categoryPrompts.map((p, idx) => (
                        <button
                          key={idx}
                          type="button"
                          disabled={sending}
                          onClick={() => void sendMessage(p)}
                          className="w-full text-left p-3 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-800 hover:border-[#0072BC] dark:hover:border-[#72C8F1] text-xs font-semibold text-[#173B65] dark:text-slate-100 transition-colors shadow-2xs"
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const sourcesOpen = Boolean(openSourcesByMsgId[msg.id]);

                return (
                  <div
                    key={msg.id}
                    className={cn('flex flex-col gap-1.5', isUser ? 'items-end' : 'items-start')}
                  >
                    <div
                      className={cn(
                        'max-w-[95%] rounded-2xl p-3.5 shadow-2xs space-y-3',
                        isUser
                          ? 'bg-gradient-to-br from-[#0072BC] to-[#173B65] text-white'
                          : msg.isError
                          ? 'bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-red-700 dark:text-red-300 w-full'
                          : 'bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-800 w-full'
                      )}
                    >
                      {isUser ? (
                        <div className="space-y-1.5">
                          {msg.attachmentName && (
                            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/15 text-[10px] font-semibold">
                              <Paperclip size={11} />
                              {msg.attachmentName}
                            </div>
                          )}
                          <p className="text-[13px] leading-relaxed whitespace-pre-wrap">
                            {msg.content}
                          </p>
                        </div>
                      ) : (
                        <>
                          <SafeMarkdownBlock text={msg.content} />
                          {msg.chart && <AiChartView chart={msg.chart} />}
                          {msg.table && <AiTableView table={msg.table} />}
                          {msg.documentDraft && (
                            <AiDocumentDraftCard draft={msg.documentDraft} table={msg.table} />
                          )}

                          {!msg.isError && (
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleCopyMessage(msg)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-slate-800/80 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-[#0072BC]"
                              >
                                {copiedMsgId === msg.id ? (
                                  <Check size={12} className="text-emerald-600" />
                                ) : (
                                  <Copy size={12} />
                                )}
                                {copiedMsgId === msg.id ? 'Tersalin' : 'Salin'}
                              </button>

                              <button
                                type="button"
                                disabled={sending}
                                onClick={() => handleRegenerate(idx)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F4F8FB] dark:bg-slate-800/80 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-[#0072BC] disabled:opacity-50"
                              >
                                <RotateCw size={12} />
                                Ulangi
                              </button>

                              {msg.sources && msg.sources.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenSourcesByMsgId((prev) => ({
                                      ...prev,
                                      [msg.id]: !prev[msg.id],
                                    }))
                                  }
                                  className={cn(
                                    'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors',
                                    sourcesOpen
                                      ? 'bg-[#0072BC] text-white'
                                      : 'bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1]'
                                  )}
                                >
                                  <Database size={12} />
                                  Lihat Sumber Data ({msg.sources.length})
                                </button>
                              )}

                              <div className="flex items-center gap-1 ml-auto">
                                <button
                                  type="button"
                                  onClick={() => handleFeedback(idx, 'helpful')}
                                  aria-label="Jawaban Membantu"
                                  className={cn(
                                    'p-1.5 rounded-lg transition-colors',
                                    msg.feedback === 'helpful'
                                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                      : 'text-slate-400 hover:text-emerald-600 hover:bg-slate-100 dark:hover:bg-slate-800'
                                  )}
                                >
                                  <ThumbsUp size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleFeedback(idx, 'not_helpful')}
                                  aria-label="Jawaban Kurang Tepat"
                                  className={cn(
                                    'p-1.5 rounded-lg transition-colors',
                                    msg.feedback === 'not_helpful'
                                      ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                                      : 'text-slate-400 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800'
                                  )}
                                >
                                  <ThumbsDown size={13} />
                                </button>
                              </div>
                            </div>
                          )}

                          {sourcesOpen && msg.sources && msg.sources.length > 0 && (
                            <AiSourcesDrawer
                              sources={msg.sources}
                              onNavigateTab={handleNavigateFromSource}
                            />
                          )}

                          {msg.followUpPrompts && msg.followUpPrompts.length > 0 && idx === messages.length - 1 && (
                            <div className="pt-1 flex flex-wrap gap-1.5">
                              {msg.followUpPrompts.map((fp, fIdx) => (
                                <button
                                  key={fIdx}
                                  type="button"
                                  disabled={sending}
                                  onClick={() => void sendMessage(fp)}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#EAF6FC]/80 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 text-[11px] font-semibold text-[#173B65] dark:text-[#72C8F1] hover:brightness-95 text-left"
                                >
                                  {fp}
                                </button>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {sending && (
              <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-800 text-xs font-semibold text-[#0072BC] dark:text-[#72C8F1] w-fit shadow-2xs">
                <Loader2 size={15} className="animate-spin" />
                <span>Menganalisis data SIMAP UP Kapuas...</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Dock */}
          <div className="p-3 bg-white dark:bg-[#0E1A2E] border-t border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
            {attachmentError && (
              <div className="px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-[11px] font-semibold text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
                <span>{attachmentError}</span>
                <button type="button" onClick={() => setAttachmentError(null)}>
                  <X size={13} />
                </button>
              </div>
            )}

            {attachment && (
              <div className="px-3 py-1.5 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 border border-[#72C8F1]/40 text-[11px] font-bold text-[#173B65] dark:text-[#72C8F1] flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Paperclip size={13} />
                  Lampiran siap dianalisis: {attachment.fileName}
                </span>
                <button
                  type="button"
                  onClick={() => setAttachment(null)}
                  className="p-0.5 rounded hover:bg-white/40"
                  aria-label="Hapus lampiran"
                >
                  <X size={13} />
                </button>
              </div>
            )}

            <div className="flex items-end gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.txt,.md,.json"
                onChange={handleAttachmentPick}
                className="sr-only"
              />
              <button
                type="button"
                disabled={sending}
                onClick={() => fileInputRef.current?.click()}
                title="Unggah file Excel/CSV/TXT untuk tanya jawab lampiran"
                aria-label="Unggah lampiran"
                className="p-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-[#0072BC] hover:border-[#0072BC] transition-colors shrink-0 min-h-[42px] min-w-[42px] flex items-center justify-center"
              >
                <Paperclip size={16} />
              </button>

              <div className="flex-1 relative">
                <textarea
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage();
                    }
                  }}
                  maxLength={settings.maxInputChars}
                  rows={2}
                  placeholder="Tanyakan data SDM, WLA, FTK, SPPD, SOP, atau minta buat draf surat/laporan..."
                  className="w-full px-3.5 py-2.5 pr-9 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC] resize-none"
                />
                {inputText && (
                  <button
                    type="button"
                    onClick={() => setInputText('')}
                    title="Bersihkan input"
                    aria-label="Bersihkan input"
                    className="absolute right-2 top-2 p-1 rounded-md text-slate-400 hover:text-slate-600"
                  >
                    <Eraser size={14} />
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={sending || !inputText.trim()}
                onClick={() => void sendMessage()}
                aria-label="Kirim pesan"
                className="px-3.5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white font-bold text-xs shadow-sm transition-colors disabled:opacity-50 shrink-0 min-h-[42px] inline-flex items-center gap-1.5"
              >
                <Send size={15} />
                <span className="hidden sm:inline">Kirim</span>
              </button>
            </div>

            <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
              <span>
                RBAC: {role.replace('_', ' ')} · Model: {settings.model}
              </span>
              <span>
                {inputText.length}/{settings.maxInputChars}
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default SimapAiAssistant;
