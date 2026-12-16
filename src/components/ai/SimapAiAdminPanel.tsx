import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Database,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { auth } from '../../lib/firebase';
import { cn } from '../../lib/utils';
import {
  DEFAULT_AI_SETTINGS_CONFIG,
  SIMAP_AI_MODELS,
  SIMAP_MODULE_AUDIT_LIST,
} from '../../lib/simapAiConstants';
import { useSimapAiAdminMonitoring, useSimapAiSettings } from '../../hooks/useSimapAi';
import { AiModelId, AiSettingsConfig, UserRole } from '../../types';
import { SectionCard } from '../common/DashboardUI';

const ROLE_ACCESS_OPTIONS: Array<{ role: UserRole; label: string; desc: string }> = [
  {
    role: 'super_admin',
    label: 'Super Admin',
    desc: 'Akses penuh seluruh data unit, WLA, FTK, TAD, dan administrasi.',
  },
  {
    role: 'admin',
    label: 'Admin SDM / Unit',
    desc: 'Akses analitik SDM, sertifikasi, WLA, FTK, administrasi & draft surat.',
  },
  {
    role: 'viewer',
    label: 'Viewer / Eksekutif',
    desc: 'Akses baca ringkasan manajemen, WLA/FTK, TAD, dan publikasi.',
  },
  {
    role: 'employee',
    label: 'Pegawai (Self-Service)',
    desc: 'Hanya data profil sendiri, SPPD/Surat/Kendaraan pribadi, dan Knowledge Base.',
  },
];

const KNOWLEDGE_SCOPE_OPTIONS: Array<{
  key: keyof AiSettingsConfig['knowledgeScopes'];
  label: string;
}> = [
  { key: 'sop', label: 'Data SOP' },
  { key: 'regulasi', label: 'Data Regulasi' },
  { key: 'perdir', label: 'Peraturan Direksi' },
  { key: 'publications', label: 'Berita & Agenda TJSL' },
  { key: 'ksf', label: 'Knowledge Sharing Forum' },
  { key: 'cop', label: 'Community Of Practice' },
  { key: 'inovasi', label: 'Inovasi Pegawai' },
];

export const SimapAiAdminPanel: React.FC = () => {
  const { user, profile } = useAuth();
  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';
  const { settings, loadingSettings, saveSettings } = useSimapAiSettings(isAdmin);
  const { usageLogs, feedbacks, loading: loadingLogs, refresh } = useSimapAiAdminMonitoring(isAdmin);

  const [enabled, setEnabled] = useState(settings.enabled);
  const [model, setModel] = useState<AiModelId>(settings.model);
  const [systemPrompt, setSystemPrompt] = useState(settings.systemPrompt);
  const [allowedRoles, setAllowedRoles] = useState(settings.allowedRoles);
  const [knowledgeScopes, setKnowledgeScopes] = useState(settings.knowledgeScopes);
  const [dailyQuotaPerUser, setDailyQuotaPerUser] = useState<number>(settings.dailyQuotaPerUser);
  const [maxInputChars, setMaxInputChars] = useState<number>(settings.maxInputChars);
  const [retentionDays, setRetentionDays] = useState<number>(settings.retentionDays);

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [serverStatus, setServerStatus] = useState<{
    checked: boolean;
    configured: boolean;
    message?: string;
  }>({ checked: false, configured: false });
  const [checkingServer, setCheckingServer] = useState(false);
  const [monitorTab, setMonitorTab] = useState<'logs' | 'feedback' | 'audit'>('logs');

  useEffect(() => {
    setEnabled(settings.enabled);
    setModel(settings.model);
    setSystemPrompt(settings.systemPrompt || '');
    setAllowedRoles(settings.allowedRoles);
    setKnowledgeScopes(settings.knowledgeScopes);
    setDailyQuotaPerUser(settings.dailyQuotaPerUser);
    setMaxInputChars(settings.maxInputChars);
    setRetentionDays(settings.retentionDays);
  }, [settings]);

  const checkBackendStatus = async () => {
    if (!isAdmin) return;
    setCheckingServer(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        setServerStatus({ checked: true, configured: false, message: 'Sesi token tidak tersedia.' });
        return;
      }
      const res = await fetch('/api/ai/status', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!res.ok) {
        setServerStatus({
          checked: true,
          configured: false,
          message: 'Server status belum merespons.',
        });
        return;
      }
      const data = await res.json();
      setServerStatus({
        checked: true,
        configured: Boolean(data?.configured),
        message: data?.configured
          ? 'Layanan SIMAP AI server siap melayani permintaan.'
          : 'Kunci server AI belum dikonfigurasi pada environment server.',
      });
    } catch {
      setServerStatus({
        checked: true,
        configured: false,
        message: 'Tidak dapat menghubungi endpoint /api/ai/status.',
      });
    } finally {
      setCheckingServer(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      void checkBackendStatus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  const stats = useMemo(() => {
    const total = usageLogs.length;
    const success = usageLogs.filter((l) => l.status === 'success').length;
    const failedOrBlocked = total - success;
    const avgLatency =
      total > 0
        ? Math.round(usageLogs.reduce((acc, item) => acc + (item.latencyMs || 0), 0) / total)
        : 0;
    const helpful = feedbacks.filter((f) => f.rating === 'helpful').length;
    const notHelpful = feedbacks.filter((f) => f.rating === 'not_helpful').length;
    return { total, success, failedOrBlocked, avgLatency, helpful, notHelpful };
  }, [usageLogs, feedbacks]);

  if (!isAdmin) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setNotice(null);
    try {
      await saveSettings(
        {
          enabled,
          model,
          systemPrompt,
          allowedRoles,
          knowledgeScopes,
          dailyQuotaPerUser,
          maxInputChars,
          retentionDays,
        },
        user.uid,
        profile?.displayName || user.email || 'Admin SIMAP'
      );
      setNotice({
        type: 'success',
        text: 'Konfigurasi SIMAP AI Assistant berhasil disimpan dan langsung berlaku.',
      });
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || 'Gagal menyimpan konfigurasi AI Assistant.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = () => {
    setEnabled(DEFAULT_AI_SETTINGS_CONFIG.enabled);
    setModel(DEFAULT_AI_SETTINGS_CONFIG.model);
    setSystemPrompt(DEFAULT_AI_SETTINGS_CONFIG.systemPrompt);
    setAllowedRoles(DEFAULT_AI_SETTINGS_CONFIG.allowedRoles);
    setKnowledgeScopes(DEFAULT_AI_SETTINGS_CONFIG.knowledgeScopes);
    setDailyQuotaPerUser(DEFAULT_AI_SETTINGS_CONFIG.dailyQuotaPerUser);
    setMaxInputChars(DEFAULT_AI_SETTINGS_CONFIG.maxInputChars);
    setRetentionDays(DEFAULT_AI_SETTINGS_CONFIG.retentionDays);
    setNotice({
      type: 'success',
      text: 'Form dikembalikan ke pengaturan default. Tekan "Simpan Konfigurasi AI" untuk menerapkan.',
    });
  };

  return (
    <div className="space-y-6">
      <SectionCard
        title="SIMAP AI Assistant — Konfigurasi & Tata Kelola"
        subtitle="Pengaturan aktivasi, model penalaran, instruksi tambahan, hak akses role, cakupan knowledge base, dan batasan kuota."
        icon={Bot}
        action={
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border',
                serverStatus.configured
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
              )}
            >
              {serverStatus.configured ? (
                <CheckCircle2 size={13} />
              ) : (
                <AlertTriangle size={13} />
              )}
              {serverStatus.checked
                ? serverStatus.configured
                  ? 'Server AI Aktif'
                  : 'Server AI Belum Siap'
                : 'Memeriksa Server...'}
            </span>
            <button
              type="button"
              onClick={checkBackendStatus}
              disabled={checkingServer}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#0072BC] dark:hover:text-[#72C8F1] transition-colors"
              title="Periksa ulang status server AI"
            >
              <RefreshCw size={14} className={checkingServer ? 'animate-spin' : ''} />
            </button>
          </div>
        }
      >
        {loadingSettings ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 size={16} className="animate-spin text-[#0072BC]" />
            Memuat konfigurasi AI...
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-6">
            {notice && (
              <div
                className={cn(
                  'p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2',
                  notice.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                    : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800/60 text-red-700 dark:text-red-300'
                )}
              >
                {notice.type === 'success' ? (
                  <CheckCircle2 size={15} className="shrink-0" />
                ) : (
                  <XCircle size={15} className="shrink-0" />
                )}
                <span>{notice.text}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Toggle Aktif & Model */}
              <div className="space-y-4">
                <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#0B172A]/70 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                      Status Layanan SIMAP AI Assistant
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Menampilkan atau menonaktifkan tombol & akses AI bagi seluruh pengguna SIMAP.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEnabled((v) => !v)}
                    className={cn(
                      'px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-colors shrink-0',
                      enabled
                        ? 'bg-[#0072BC] text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    )}
                  >
                    {enabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#173B65] dark:text-slate-200 mb-2">
                    Model Penalaran AI (Server-Side)
                  </label>
                  <div className="space-y-2">
                    {SIMAP_AI_MODELS.map((m) => (
                      <label
                        key={m.id}
                        className={cn(
                          'flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all',
                          model === m.id
                            ? 'border-[#0072BC] bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        )}
                      >
                        <input
                          type="radio"
                          name="simap-ai-model"
                          checked={model === m.id}
                          onChange={() => setModel(m.id)}
                          className="mt-0.5 accent-[#0072BC]"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                            {m.label}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed mt-0.5">
                            {m.description}
                          </p>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {/* Batasan & Custom System Prompt */}
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Kuota / Hari / User
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={dailyQuotaPerUser}
                      onChange={(e) => setDailyQuotaPerUser(Number(e.target.value) || 60)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Maks Karakter Input
                    </label>
                    <input
                      type="number"
                      min={200}
                      max={16000}
                      step={100}
                      value={maxInputChars}
                      onChange={(e) => setMaxInputChars(Number(e.target.value) || 4000)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Retensi Chat (Hari)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={retentionDays}
                      onChange={(e) => setRetentionDays(Number(e.target.value) || 30)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-[#173B65] dark:text-slate-200">
                      Instruksi Sistem Tambahan (Opsional)
                    </label>
                    <span className="text-[10px] font-semibold text-slate-400">
                      {systemPrompt.length}/4000
                    </span>
                  </div>
                  <textarea
                    rows={5}
                    maxLength={4000}
                    value={systemPrompt}
                    onChange={(e) => setSystemPrompt(e.target.value)}
                    placeholder="Contoh: Prioritaskan penyebutan nomor dokumen SOP/Perdir UP Kapuas jika relevan, gunakan gaya bahasa tata naskah dinas PT PLN Nusantara Power..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B172A] text-xs text-slate-700 dark:text-slate-200 leading-relaxed outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Aturan RBAC, integritas data, dan larangan mengarang angka tetap dikunci di server.
                  </p>
                </div>
              </div>
            </div>

            {/* Role Access & Knowledge Scope */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="space-y-2.5">
                <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
                  Hak Akses Chatbot per Role
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ROLE_ACCESS_OPTIONS.map((item) => {
                    const checked = allowedRoles[item.role] !== false;
                    return (
                      <label
                        key={item.role}
                        className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0B172A]/60 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setAllowedRoles((prev) => ({
                              ...prev,
                              [item.role]: e.target.checked,
                            }))
                          }
                          className="mt-0.5 accent-[#0072BC]"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#173B65] dark:text-slate-100">
                            {item.label}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                            {item.desc}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 flex items-center gap-1.5">
                  <Database size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
                  Cakupan Knowledge Base &amp; Dokumen Internal
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {KNOWLEDGE_SCOPE_OPTIONS.map((scope) => {
                    const checked = knowledgeScopes[scope.key] !== false;
                    return (
                      <label
                        key={scope.key}
                        className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0B172A]/60 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setKnowledgeScopes((prev) => ({
                              ...prev,
                              [scope.key]: e.target.checked,
                            }))
                          }
                          className="accent-[#0072BC]"
                        />
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {scope.label}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={handleResetDefault}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <RotateCcw size={14} />
                Reset Default
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-extrabold shadow-sm transition-colors disabled:opacity-60"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                Simpan Konfigurasi AI
              </button>
            </div>
          </form>
        )}
      </SectionCard>

      {/* Monitoring & Audit Integrasi SIMAP AI */}
      <SectionCard
        title="Monitoring Penggunaan, Umpan Balik & Audit Integrasi Modul"
        subtitle="Pantau aktivitas kueri, tingkat keberhasilan, masukan pengguna, dan status keterhubungan modul SIMAP."
        icon={Activity}
        action={
          <button
            type="button"
            onClick={refresh}
            disabled={loadingLogs}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-xs font-bold hover:brightness-95 transition-all"
          >
            <RefreshCw size={13} className={loadingLogs ? 'animate-spin' : ''} />
            Muat Ulang Log
          </button>
        }
      >
        <div className="space-y-5">
          {/* Metric Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#0B172A]/70">
              <p className="text-[11px] font-bold text-slate-400 uppercase">Total Kueri (60 Terkini)</p>
              <p className="text-xl font-extrabold text-[#173B65] dark:text-slate-100 mt-1">
                {stats.total}
              </p>
            </div>
            <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#0B172A]/70">
              <p className="text-[11px] font-bold text-slate-400 uppercase">Sukses</p>
              <p className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                {stats.success}
              </p>
            </div>
            <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#0B172A]/70">
              <p className="text-[11px] font-bold text-slate-400 uppercase">Gagal / Dibatasi</p>
              <p className="text-xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
                {stats.failedOrBlocked}
              </p>
            </div>
            <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#0B172A]/70">
              <p className="text-[11px] font-bold text-slate-400 uppercase">Rata-rata Latensi</p>
              <p className="text-xl font-extrabold text-[#0072BC] dark:text-[#72C8F1] mt-1">
                {stats.avgLatency} ms
              </p>
            </div>
            <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#0B172A]/70">
              <p className="text-[11px] font-bold text-slate-400 uppercase">Umpan Balik</p>
              <div className="flex items-center gap-3 mt-1.5 text-xs font-extrabold">
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <ThumbsUp size={13} /> {stats.helpful}
                </span>
                <span className="inline-flex items-center gap-1 text-red-500">
                  <ThumbsDown size={13} /> {stats.notHelpful}
                </span>
              </div>
            </div>
          </div>

          {/* Subtabs */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <button
              type="button"
              onClick={() => setMonitorTab('logs')}
              className={cn(
                'px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors',
                monitorTab === 'logs'
                  ? 'bg-[#0072BC] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              )}
            >
              Riwayat Kueri &amp; Error ({usageLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setMonitorTab('feedback')}
              className={cn(
                'px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors',
                monitorTab === 'feedback'
                  ? 'bg-[#0072BC] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              )}
            >
              Feedback Pengguna ({feedbacks.length})
            </button>
            <button
              type="button"
              onClick={() => setMonitorTab('audit')}
              className={cn(
                'px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1.5',
                monitorTab === 'audit'
                  ? 'bg-[#0072BC] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              )}
            >
              <Sparkles size={13} />
              Audit Modul SIMAP ({SIMAP_MODULE_AUDIT_LIST.length})
            </button>
          </div>

          {monitorTab === 'logs' && (
            <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8FBFD] dark:bg-[#11223B] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <th className="px-4 py-2.5 font-bold">Pengguna</th>
                    <th className="px-4 py-2.5 font-bold">Kategori &amp; Intent</th>
                    <th className="px-4 py-2.5 font-bold">Model</th>
                    <th className="px-4 py-2.5 font-bold">Status</th>
                    <th className="px-4 py-2.5 font-bold text-right">Latensi</th>
                    <th className="px-4 py-2.5 font-bold">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {usageLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        Belum ada aktivitas kueri SIMAP AI Assistant yang tercatat.
                      </td>
                    </tr>
                  ) : (
                    usageLogs.map((log) => (
                      <tr key={log.logId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5">
                          <p className="font-bold text-[#173B65] dark:text-slate-100">
                            {log.actorName}
                          </p>
                          <p className="text-[10px] uppercase text-slate-400 font-semibold">
                            {log.actorRole} · {log.dateKey}
                          </p>
                        </td>
                        <td className="px-4 py-2.5">
                          <p className="font-semibold text-slate-700 dark:text-slate-200">
                            {log.category}
                          </p>
                          <p className="text-[10px] text-slate-400">{log.intent}</p>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          {log.model}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase',
                              log.status === 'success'
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                : log.status === 'blocked'
                                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                                : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                            )}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-slate-600 dark:text-slate-300">
                          {log.latencyMs} ms
                        </td>
                        <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400 max-w-xs truncate">
                          {log.errorMessage || 'OK'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {monitorTab === 'feedback' && (
            <div className="space-y-2.5">
              {feedbacks.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  Belum ada umpan balik pengguna terhadap respons SIMAP AI.
                </div>
              ) : (
                feedbacks.map((fb) => (
                  <div
                    key={fb.feedbackId}
                    className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#0B172A]/60 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#173B65] dark:text-slate-100">
                        {fb.actorName}{' '}
                        <span className="text-[10px] font-semibold uppercase text-slate-400">
                          ({fb.actorRole})
                        </span>
                      </span>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold',
                          fb.rating === 'helpful'
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                            : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                        )}
                      >
                        {fb.rating === 'helpful' ? (
                          <>
                            <ThumbsUp size={11} /> Membantu
                          </>
                        ) : (
                          <>
                            <ThumbsDown size={11} /> Perlu Perbaikan
                          </>
                        )}
                      </span>
                    </div>
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Pertanyaan: {fb.userPromptSnippet}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                      Ringkas Jawaban: {fb.assistantResponseSnippet}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}

          {monitorTab === 'audit' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {SIMAP_MODULE_AUDIT_LIST.map((mod) => (
                <div
                  key={mod.moduleName}
                  className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0B172A]/60 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
                      {mod.moduleName}
                    </p>
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase shrink-0',
                        mod.status === 'active'
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                          : mod.status === 'restricted'
                          ? 'bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1]'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      )}
                    >
                      {mod.status === 'active'
                        ? 'Aktif'
                        : mod.status === 'restricted'
                        ? 'RBAC Terbatas'
                        : 'Belum Tersedia'}
                    </span>
                  </div>
                  <p className="text-[10px] font-mono text-slate-400">{mod.collectionOrRoute}</p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {mod.aiScopeNote}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </SectionCard>
    </div>
  );
};
