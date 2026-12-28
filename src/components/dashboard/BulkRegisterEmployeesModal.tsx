import React, { useMemo, useRef, useState } from 'react';
import { deleteApp, getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  ShieldAlert,
  Square,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import firebaseConfig from '../../../firebase-applet-config.json';
import { db } from '../../lib/firebase';
import { logActivity } from '../../lib/activityLogger';
import { Employee, UserProfile } from '../../types';

interface BulkRegisterEmployeesModalProps {
  isOpen: boolean;
  onClose: () => void;
  employees: Employee[];
  usersList: UserProfile[];
  onAccountsCreated: (newUsers: UserProfile[], updatedLinks: Array<{ uid: string; employeeId: string; unitId: string }>) => void;
}

interface BatchResultItem {
  employeeId: string;
  fullName: string;
  nip: string;
  email: string;
  status: 'created' | 'linked' | 'skipped' | 'failed';
  message: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DELAY_BETWEEN_ACCOUNTS_MS = 250;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const BulkRegisterEmployeesModal: React.FC<BulkRegisterEmployeesModalProps> = ({
  isOpen,
  onClose,
  employees,
  usersList,
  onAccountsCreated,
}) => {
  const [initialPassword, setInitialPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [linkExistingUnlinked, setLinkExistingUnlinked] = useState(true);
  const [running, setRunning] = useState(false);
  const [progressCurrent, setProgressCurrent] = useState(0);
  const [progressTotal, setProgressTotal] = useState(0);
  const [currentName, setCurrentName] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [results, setResults] = useState<BatchResultItem[] | null>(null);
  const cancelRef = useRef(false);

  const plan = useMemo(() => {
    const userByEmail = new Map<string, UserProfile>();
    for (const u of usersList) {
      const normalized = (u.email || '').trim().toLowerCase();
      if (normalized) userByEmail.set(normalized, u);
    }

    const seenEmails = new Set<string>();
    const toCreate: Array<{ emp: Employee; email: string }> = [];
    const existingToLink: Array<{ emp: Employee; email: string; user: UserProfile }> = [];
    const alreadyRegistered: Array<{ emp: Employee; email: string; user: UserProfile }> = [];
    const duplicates: Array<{ emp: Employee; email: string }> = [];
    const invalidOrEmpty: Employee[] = [];

    for (const emp of employees) {
      const email = (emp.emailKorporat || '').trim().toLowerCase();
      if (!email || !EMAIL_REGEX.test(email)) {
        invalidOrEmpty.push(emp);
        continue;
      }
      if (seenEmails.has(email)) {
        duplicates.push({ emp, email });
        continue;
      }
      seenEmails.add(email);

      const existingUser = userByEmail.get(email);
      if (existingUser) {
        alreadyRegistered.push({ emp, email, user: existingUser });
        if (existingUser.role === 'employee' && !existingUser.employeeId && emp.id) {
          existingToLink.push({ emp, email, user: existingUser });
        }
        continue;
      }

      toCreate.push({ emp, email });
    }

    return {
      toCreate,
      existingToLink,
      alreadyRegistered,
      duplicates,
      invalidOrEmpty,
    };
  }, [employees, usersList]);

  if (!isOpen) return null;

  const handleClose = () => {
    if (running) return;
    setInitialPassword('');
    setShowPassword(false);
    setErrorMsg(null);
    setResults(null);
    setProgressCurrent(0);
    setProgressTotal(0);
    setCurrentName('');
    onClose();
  };

  const handleStop = () => {
    cancelRef.current = true;
  };

  const handleStartBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const passwordValue = initialPassword;
    if (plan.toCreate.length > 0 && passwordValue.length < 6) {
      setErrorMsg('Password awal wajib diisi (minimal 6 karakter sesuai kebijakan Firebase Auth).');
      return;
    }

    const totalOps =
      plan.toCreate.length + (linkExistingUnlinked ? plan.existingToLink.length : 0);
    if (totalOps === 0) {
      setErrorMsg('Tidak ada email pegawai baru yang perlu didaftarkan.');
      return;
    }

    setRunning(true);
    setResults(null);
    setProgressCurrent(0);
    setProgressTotal(totalOps);
    cancelRef.current = false;

    const batchResults: BatchResultItem[] = [];
    const createdUsers: UserProfile[] = [];
    const updatedLinks: Array<{ uid: string; employeeId: string; unitId: string }> = [];
    let completed = 0;

    // Step 1: Link existing unlinked employee-role accounts (never touch admin/super_admin/viewer roles)
    if (linkExistingUnlinked && plan.existingToLink.length > 0) {
      for (const item of plan.existingToLink) {
        if (cancelRef.current) break;
        const unitId = item.emp.unitPelaksana || item.user.unitId || 'UP Kapuas';
        setCurrentName(`Menautkan: ${item.emp.fullName}`);
        try {
          await updateDoc(doc(db, 'users', item.user.uid), {
            employeeId: item.emp.id!,
            unitId,
            updatedAt: serverTimestamp(),
          });
          updatedLinks.push({ uid: item.user.uid, employeeId: item.emp.id!, unitId });
          batchResults.push({
            employeeId: item.emp.id || '',
            fullName: item.emp.fullName,
            nip: item.emp.nip,
            email: item.email,
            status: 'linked',
            message: 'Akun Pegawai yang sudah ada berhasil ditautkan ke Data Pegawai.',
          });
        } catch (err: any) {
          batchResults.push({
            employeeId: item.emp.id || '',
            fullName: item.emp.fullName,
            nip: item.emp.nip,
            email: item.email,
            status: 'failed',
            message: err?.message || 'Gagal menautkan akun yang sudah ada.',
          });
        }
        completed += 1;
        setProgressCurrent(completed);
      }
    }

    // Step 2: Create new Firebase Auth accounts using a dedicated secondary app instance
    let secondaryApp: ReturnType<typeof initializeApp> | null = null;
    let secondaryAuth: ReturnType<typeof getAuth> | null = null;
    let fatalStopMessage: string | null = null;

    if (plan.toCreate.length > 0 && !cancelRef.current) {
      const secondaryAppName = `simap-bulk-provisioner-${Date.now()}`;
      const existingApp = getApps().find((a) => a.name === secondaryAppName);
      secondaryApp = existingApp || initializeApp(firebaseConfig, secondaryAppName);
      secondaryAuth = getAuth(secondaryApp);

      try {
        for (let i = 0; i < plan.toCreate.length; i += 1) {
          if (cancelRef.current) break;

          const { emp, email } = plan.toCreate[i];
          const displayName = (emp.fullName || email.split('@')[0] || 'Pegawai SIMAP')
            .trim()
            .slice(0, 256);
          const unitId = (emp.unitPelaksana || 'UP Kapuas').trim().slice(0, 128);
          setCurrentName(`Mendaftarkan: ${displayName} (${email})`);

          try {
            const cred = await createUserWithEmailAndPassword(
              secondaryAuth,
              email,
              passwordValue
            );
            try {
              await updateProfile(cred.user, { displayName });
            } catch {
              // displayName is also stored in Firestore user profile
            }

            const newUid = cred.user.uid;
            await setDoc(doc(db, 'users', newUid), {
              uid: newUid,
              email: email.slice(0, 256),
              displayName,
              role: 'employee',
              atkRole: 'pegawai',
              unitId,
              employeeId: emp.id || null,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });

            createdUsers.push({
              uid: newUid,
              email,
              displayName,
              role: 'employee',
              atkRole: 'pegawai',
              unitId,
              employeeId: emp.id || undefined,
              createdAt: new Date(),
            });

            batchResults.push({
              employeeId: emp.id || '',
              fullName: emp.fullName,
              nip: emp.nip,
              email,
              status: 'created',
              message: 'Berhasil didaftarkan sebagai Role Pegawai.',
            });
          } catch (err: any) {
            const code = String(err?.code || '');
            const msg = String(err?.message || '');

            if (code === 'auth/operation-not-allowed') {
              fatalStopMessage =
                'Provider Email/Password belum diaktifkan di Firebase Console (Authentication → Sign-in method → Email/Password). Aktifkan terlebih dahulu lalu ulangi proses ini.';
              batchResults.push({
                employeeId: emp.id || '',
                fullName: emp.fullName,
                nip: emp.nip,
                email,
                status: 'failed',
                message: 'Email/Password Sign-in belum aktif di Firebase Console.',
              });
              break;
            }

            if (code === 'auth/too-many-requests') {
              fatalStopMessage =
                'Firebase membatasi laju pembuatan akun sementara (too-many-requests). Tunggu beberapa menit lalu jalankan kembali—akun yang sudah selesai akan otomatis dilewati.';
              batchResults.push({
                employeeId: emp.id || '',
                fullName: emp.fullName,
                nip: emp.nip,
                email,
                status: 'failed',
                message: 'Terkena batas laju sementara Firebase.',
              });
              break;
            }

            if (msg.includes('resource-exhausted') || msg.includes('Quota limit exceeded')) {
              fatalStopMessage =
                'Kuota tulis harian Firestore telah tercapai. Jalankan ulang setelah kuota direset pukul 00:00 waktu Pasifik.';
              batchResults.push({
                employeeId: emp.id || '',
                fullName: emp.fullName,
                nip: emp.nip,
                email,
                status: 'failed',
                message: 'Kuota tulis Firestore tercapai.',
              });
              break;
            }

            if (code === 'auth/email-already-in-use') {
              batchResults.push({
                employeeId: emp.id || '',
                fullName: emp.fullName,
                nip: emp.nip,
                email,
                status: 'skipped',
                message: 'Email sudah terdaftar di Firebase Auth.',
              });
            } else if (code === 'auth/invalid-email') {
              batchResults.push({
                employeeId: emp.id || '',
                fullName: emp.fullName,
                nip: emp.nip,
                email,
                status: 'skipped',
                message: 'Format email tidak valid.',
              });
            } else if (code === 'auth/weak-password') {
              fatalStopMessage = 'Password awal ditolak karena terlalu lemah oleh kebijakan Firebase.';
              batchResults.push({
                employeeId: emp.id || '',
                fullName: emp.fullName,
                nip: emp.nip,
                email,
                status: 'failed',
                message: 'Password terlalu lemah.',
              });
              break;
            } else {
              batchResults.push({
                employeeId: emp.id || '',
                fullName: emp.fullName,
                nip: emp.nip,
                email,
                status: 'failed',
                message: msg || 'Gagal membuat akun.',
              });
            }
          } finally {
            try {
              await signOut(secondaryAuth);
            } catch {
              // ignore secondary signOut error
            }
          }

          completed += 1;
          setProgressCurrent(completed);

          if (i < plan.toCreate.length - 1 && !cancelRef.current) {
            await sleep(DELAY_BETWEEN_ACCOUNTS_MS);
          }
        }
      } finally {
        if (secondaryAuth) {
          try {
            await signOut(secondaryAuth);
          } catch {
            // ignore
          }
        }
        if (secondaryApp) {
          try {
            await deleteApp(secondaryApp);
          } catch {
            // ignore
          }
        }
      }
    }

    if (createdUsers.length > 0 || updatedLinks.length > 0) {
      onAccountsCreated(createdUsers, updatedLinks);
      try {
        await logActivity({
          action: 'CREATE',
          entityType: 'system',
          entityId: 'bulk-employee-accounts',
          entityName: 'Registrasi Massal Akun Pegawai',
          description: `Mendaftarkan ${createdUsers.length} akun pegawai baru dan menautkan ${updatedLinks.length} akun pegawai yang belum terlink (role: employee).`,
        });
      } catch {
        // ignore log write failure on quota issues
      }
    }

    if (fatalStopMessage) {
      setErrorMsg(fatalStopMessage);
    } else if (cancelRef.current) {
      setErrorMsg(
        'Proses dihentikan sementara. Akun yang sudah berhasil dibuat tetap tersimpan—Anda dapat menjalankan ulang untuk sisa pegawai.'
      );
    }

    // Clear password from memory immediately after run
    setInitialPassword('');
    setResults(batchResults);
    setCurrentName('');
    setRunning(false);
  };

  const createdCount = results?.filter((r) => r.status === 'created').length || 0;
  const linkedCount = results?.filter((r) => r.status === 'linked').length || 0;
  const skippedCount = results?.filter((r) => r.status === 'skipped').length || 0;
  const failedCount = results?.filter((r) => r.status === 'failed').length || 0;
  const pct = progressTotal > 0 ? Math.min(100, Math.round((progressCurrent / progressTotal) * 100)) : 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white dark:bg-[#0D1A2D] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#0F2A4A] via-[#173B65] to-[#0072BC] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
              <Users size={18} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold">
                Daftarkan Semua Pegawai sebagai User Pegawai
              </h3>
              <p className="text-[11px] text-sky-100/85">
                Registrasi massal email korporat dari Data Pegawai ke Role Pegawai (Self-Service)
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={handleClose}
            className="p-1.5 rounded-lg hover:bg-white/15 transition-colors disabled:opacity-40"
            aria-label="Tutup modal"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Summary counts */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/15 border border-[#72C8F1]/40">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#0072BC] dark:text-[#72C8F1]">
                Siap Didaftarkan
              </p>
              <p className="text-2xl font-extrabold text-[#173B65] dark:text-white tabular-nums mt-0.5">
                {plan.toCreate.length}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Sudah Terdaftar
              </p>
              <p className="text-2xl font-extrabold text-emerald-800 dark:text-emerald-200 tabular-nums mt-0.5">
                {plan.alreadyRegistered.length}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60">
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                Email Duplikat
              </p>
              <p className="text-2xl font-extrabold text-amber-800 dark:text-amber-200 tabular-nums mt-0.5">
                {plan.duplicates.length}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Kosong / Invalid
              </p>
              <p className="text-2xl font-extrabold text-slate-700 dark:text-slate-100 tabular-nums mt-0.5">
                {plan.invalidOrEmpty.length}
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-300">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Setup form */}
          {!results && (
            <form id="bulk-register-form" onSubmit={handleStartBatch} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Password Awal Akun Pegawai{' '}
                  {plan.toCreate.length > 0 && <span className="text-red-500">*</span>}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required={plan.toCreate.length > 0}
                    minLength={6}
                    disabled={running}
                    autoComplete="new-password"
                    value={initialPassword}
                    onChange={(e) => setInitialPassword(e.target.value)}
                    placeholder="Masukkan password awal (minimal 6 karakter)"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC] disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                    aria-label="Tampilkan atau sembunyikan password"
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1.5">
                  <ShieldAlert size={13} className="shrink-0 mt-0.5 text-amber-500" />
                  <span>
                    Password tidak disimpan di database aplikasi atau log aktivitas. Setelah login
                    pertama, sarankan pegawai mengganti password melalui fitur &ldquo;Lupa
                    Password&rdquo; di halaman login.
                  </span>
                </p>
              </div>

              {plan.existingToLink.length > 0 && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={linkExistingUnlinked}
                    disabled={running}
                    onChange={(e) => setLinkExistingUnlinked(e.target.checked)}
                    className="mt-0.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-xs text-emerald-900 dark:text-emerald-200">
                    <strong>Tautkan {plan.existingToLink.length} akun Pegawai yang belum terlink</strong>{' '}
                    ke Data Pegawai yang cocok. Akun Super Admin, Admin, dan Viewer tidak akan
                    diubah perannya.
                  </span>
                </label>
              )}

              {/* Preview list of candidates */}
              {plan.toCreate.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Pratinjau Pegawai yang Akan Didaftarkan ({plan.toCreate.length})
                  </p>
                  <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {plan.toCreate.map(({ emp, email }) => (
                      <div
                        key={emp.id || email}
                        className="px-3.5 py-2 flex items-center justify-between gap-3 bg-white dark:bg-[#0B172A]"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[#173B65] dark:text-slate-100 truncate">
                            {emp.fullName}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            NIP {emp.nip} · {emp.unitPelaksana || 'UP Kapuas'}
                          </p>
                        </div>
                        <span className="text-[11px] font-mono text-[#0072BC] dark:text-[#72C8F1] shrink-0">
                          {email}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(plan.duplicates.length > 0 || plan.invalidOrEmpty.length > 0) && (
                <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-800/40 text-[11px] text-amber-800 dark:text-amber-300 space-y-1">
                  {plan.duplicates.length > 0 && (
                    <p>
                      <strong>{plan.duplicates.length} email duplikat dilewati:</strong>{' '}
                      {plan.duplicates
                        .slice(0, 5)
                        .map((d) => `${d.emp.fullName} (${d.email})`)
                        .join(', ')}
                      {plan.duplicates.length > 5 ? '...' : ''}
                    </p>
                  )}
                  {plan.invalidOrEmpty.length > 0 && (
                    <p>
                      <strong>{plan.invalidOrEmpty.length} pegawai tanpa email valid dilewati:</strong>{' '}
                      {plan.invalidOrEmpty
                        .slice(0, 5)
                        .map((e) => e.fullName)
                        .join(', ')}
                      {plan.invalidOrEmpty.length > 5 ? '...' : ''}
                    </p>
                  )}
                </div>
              )}

              {running && (
                <div className="p-4 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[#0072BC] dark:text-[#72C8F1]">
                    <span className="inline-flex items-center gap-2 truncate">
                      <Loader2 size={14} className="animate-spin shrink-0" />
                      {currentName || 'Memproses akun pegawai...'}
                    </span>
                    <span className="tabular-nums shrink-0 ml-2">
                      {progressCurrent}/{progressTotal} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-white/80 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-[#0072BC] transition-all duration-200"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )}
            </form>
          )}

          {/* Results */}
          {results && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60">
                  <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                    Berhasil Dibuat
                  </p>
                  <p className="text-xl font-extrabold text-emerald-800 dark:text-emerald-200 tabular-nums">
                    {createdCount}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/15 border border-[#72C8F1]/40">
                  <p className="text-[10px] font-bold uppercase text-[#0072BC] dark:text-[#72C8F1]">
                    Ditautkan
                  </p>
                  <p className="text-xl font-extrabold text-[#173B65] dark:text-white tabular-nums">
                    {linkedCount}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60">
                  <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
                    Dilewati
                  </p>
                  <p className="text-xl font-extrabold text-amber-800 dark:text-amber-200 tabular-nums">
                    {skippedCount}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60">
                  <p className="text-[10px] font-bold uppercase text-rose-700 dark:text-rose-300">
                    Gagal
                  </p>
                  <p className="text-xl font-extrabold text-rose-800 dark:text-rose-200 tabular-nums">
                    {failedCount}
                  </p>
                </div>
              </div>

              <div className="max-h-60 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {results.map((r, idx) => (
                  <div
                    key={`${r.email}-${idx}`}
                    className="px-3.5 py-2.5 flex items-start justify-between gap-3 bg-white dark:bg-[#0B172A]"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#173B65] dark:text-slate-100 truncate">
                        {r.fullName}{' '}
                        <span className="text-[11px] font-normal text-slate-400">
                          ({r.email})
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {r.message}
                      </p>
                    </div>
                    <span
                      className={
                        r.status === 'created'
                          ? 'px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 shrink-0'
                          : r.status === 'linked'
                          ? 'px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] shrink-0'
                          : r.status === 'skipped'
                          ? 'px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 shrink-0'
                          : 'px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 shrink-0'
                      }
                    >
                      {r.status === 'created'
                        ? 'Dibuat'
                        : r.status === 'linked'
                        ? 'Ditautkan'
                        : r.status === 'skipped'
                        ? 'Dilewati'
                        : 'Gagal'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5 shrink-0">
          {running ? (
            <button
              type="button"
              onClick={handleStop}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors"
            >
              <Square size={12} fill="currentColor" />
              Hentikan
            </button>
          ) : results ? (
            <button
              type="button"
              onClick={handleClose}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#005E9D] text-white text-xs font-bold transition-colors"
            >
              <CheckCircle2 size={14} />
              Selesai
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Batal
              </button>
              <button
                type="submit"
                form="bulk-register-form"
                disabled={
                  plan.toCreate.length + (linkExistingUnlinked ? plan.existingToLink.length : 0) ===
                  0
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#005E9D] text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50"
              >
                <UserCheck size={14} />
                Mulai Daftarkan (
                {plan.toCreate.length + (linkExistingUnlinked ? plan.existingToLink.length : 0)})
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default BulkRegisterEmployeesModal;
