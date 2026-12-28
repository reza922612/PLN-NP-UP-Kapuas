import React, { useEffect, useMemo, useState } from 'react';
import {
  Sun,
  Moon,
  User,
  ShieldCheck,
  CheckCircle2,
  Loader2,
  Sparkles,
  Eye,
  Mail,
  Building2,
  Settings,
  Users,
  Lock,
  MessageSquare,
  Phone,
  RefreshCw,
  UserPlus,
  X,
  EyeOff,
  AlertCircle,
  Film,
  Upload,
  RotateCcw,
  Video,
  Image as ImageIcon,
  Link2,
  Unlink,
  Search,
  Pencil,
  Save,
  Trash2,
} from 'lucide-react';
import { deleteApp, getApps, initializeApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, signOut, updateProfile } from 'firebase/auth';
import { collection, deleteDoc, doc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import firebaseConfig from '../../../firebase-applet-config.json';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { logActivity } from '../../lib/activityLogger';
import { formatFileSize, MAX_UPLOAD_SIZE_BYTES, MAX_UPLOAD_SIZE_MB, uploadFileSmart } from '../../lib/fileStorage';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useEmployees } from '../../hooks/useEmployees';
import { useCompanyProfileVideo } from '../../hooks/useCompanyProfileVideo';
import {
  DEFAULT_COMPANY_PROFILE_VIDEO,
  isSafeMediaUrl,
  parseVideoSource,
} from '../../data/companyProfileVideo';
import { cn } from '../../lib/utils';
import { AtkRole, Employee, ThemeMode, UserProfile, UserRole } from '../../types';
import { ATK_UNIT_OPTIONS } from '../../data/atkConstants';
import { PageHeader, SectionCard } from '../common/DashboardUI';
import BiometricSettingsCard from '../common/BiometricSettingsCard';
import CompanyProfileVideoPlayer from '../common/CompanyProfileVideoPlayer';
import { SimapAiAdminPanel } from '../ai/SimapAiAdminPanel';
import BulkRegisterEmployeesModal from './BulkRegisterEmployeesModal';
import {
  SIMAP_WHATSAPP_DISPLAY,
  SIMAP_WHATSAPP_NUMBER_LOCAL,
  WhatsAppGatewayStatus,
  fetchWhatsAppGatewayStatus,
} from '../../data/whatsappConstants';

const ROLE_LABELS: Record<UserRole, { name: string; desc: string; color: string }> = {
  super_admin: {
    name: 'Super Admin',
    desc: 'Akses penuh seluruh modul, Data Pembangkit, hapus data, dan pengaturan peran akun.',
    color: 'bg-[#F9D423]/20 text-amber-800 dark:text-[#F9D423]',
  },
  admin: {
    name: 'Admin SDM / Unit',
    desc: 'Tambah dan perbarui data pegawai, sertifikasi, scan dokumen, dan lihat daftar pengguna.',
    color: 'bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1]',
  },
  viewer: {
    name: 'Viewer / Eksekutif',
    desc: 'Akses baca seluruh dashboard, laporan analitik, struktur organisasi, dan ekspor laporan.',
    color: 'bg-slate-100 dark:bg-slate-800 text-[#173B65] dark:text-slate-200',
  },
  employee: {
    name: 'Pegawai (Self-Service)',
    desc: 'Akses portal mandiri pegawai untuk melihat & memperbarui informasi kontak/dokumen pribadi.',
    color: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300',
  },
};

interface SettingsViewProps {
  employees?: Employee[];
  employeesLoading?: boolean;
  employeesError?: string | null;
  onUpdateEmployee?: (id: string, data: Partial<Employee>) => Promise<void>;
}

const getEmployeeEmail = (emp: Employee): string => {
  const raw = emp.emailKorporat || (emp as { email?: string }).email || '';
  return raw.trim().toLowerCase();
};

const SettingsView: React.FC<SettingsViewProps> = ({
  employees: employeesProp,
  employeesLoading: employeesLoadingProp,
  employeesError: employeesErrorProp,
  onUpdateEmployee: onUpdateEmployeeProp,
}) => {
  const { user, profile, updateUserProfile } = useAuth();
  const { theme, setTheme, savingTheme } = useTheme();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';
  const isSuperAdmin = profile?.role === 'super_admin';
  const useLocalEmployees = employeesProp === undefined;
  const {
    employees: hookEmployees,
    loading: hookLoadingEmployees,
    error: hookEmployeesError,
    updateEmployee: hookUpdateEmployee,
  } = useEmployees(isAdmin && useLocalEmployees);
  const employees = employeesProp ?? hookEmployees;
  const loadingEmployees = employeesLoadingProp ?? hookLoadingEmployees;
  const employeesError = employeesErrorProp ?? hookEmployeesError;
  const updateEmployee = onUpdateEmployeeProp ?? hookUpdateEmployee;

  const [fallbackEmployees, setFallbackEmployees] = useState<Employee[]>([]);
  const [loadingFallbackEmployees, setLoadingFallbackEmployees] = useState(false);
  const [employeesLoadError, setEmployeesLoadError] = useState<string | null>(null);

  const loadEmployeesFallback = async () => {
    if (!isAdmin) return;
    setLoadingFallbackEmployees(true);
    setEmployeesLoadError(null);
    try {
      const snap = await getDocs(collection(db, 'employees'));
      const fetched = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Employee, 'id'>),
      }));
      setFallbackEmployees(fetched);
      if (fetched.length === 0) {
        setEmployeesLoadError(
          'Koleksi Data Pegawai di Firestore saat ini kosong (0 dokumen ditemukan).'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'resource-exhausted' ||
        msg.includes('resource-exhausted') ||
        msg.includes('Quota limit exceeded')
      ) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('firestore-quota-exceeded'));
        }
        setEmployeesLoadError(
          'Kuota harian Firestore tercapai sehingga Data Pegawai belum dapat dimuat.'
        );
      } else if (code === 'permission-denied' || msg.includes('permissions')) {
        setEmployeesLoadError(
          'Akses baca Data Pegawai ditolak (permission-denied). Pastikan peran akun Anda di database sudah Super Admin/Admin.'
        );
      } else {
        setEmployeesLoadError(`Gagal memuat Data Pegawai: ${msg}`);
      }
      console.error('Fallback employee fetch failed:', err);
    } finally {
      setLoadingFallbackEmployees(false);
    }
  };

  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    displayName: string;
    role: UserRole;
    atkRole: AtkRole;
    unitId: string;
    themePreference: ThemeMode;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleteTargetUser, setDeleteTargetUser] = useState<UserProfile | null>(null);
  const [deletingUid, setDeletingUid] = useState<string | null>(null);
  const [rowActionError, setRowActionError] = useState<string | null>(null);
  const [bulkSyncing, setBulkSyncing] = useState(false);
  const [isBulkRegisterOpen, setIsBulkRegisterOpen] = useState(false);
  const [linkingTargetUser, setLinkingTargetUser] = useState<UserProfile | null>(null);
  const [linkSearch, setLinkSearch] = useState('');
  const [syncEmailOnLink, setSyncEmailOnLink] = useState(true);
  const [isCreateUserOpen, setIsCreateUserOpen] = useState(false);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [showNewUserPassword, setShowNewUserPassword] = useState(false);
  const [newUserRole, setNewUserRole] = useState<UserRole>('admin');
  const [newUserAtkRole, setNewUserAtkRole] = useState<AtkRole>('admin_up');
  const [newUserUnit, setNewUserUnit] = useState<string>('UP Kapuas');
  const [newUserEmployeeId, setNewUserEmployeeId] = useState<string>('');
  const [manualNameInput, setManualNameInput] = useState(false);
  const [manualEmailInput, setManualEmailInput] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [createUserError, setCreateUserError] = useState<string | null>(null);

  const sortedEmployees = useMemo(() => {
    const byId = new Map<string, Employee>();
    for (const emp of fallbackEmployees) {
      if (emp.id) byId.set(emp.id, emp);
    }
    for (const emp of employees) {
      if (emp.id) byId.set(emp.id, emp);
    }
    const merged = Array.from(byId.values());
    return merged.sort((a, b) =>
      (a.fullName || a.nip || '').localeCompare(b.fullName || b.nip || '', 'id', {
        sensitivity: 'base',
      })
    );
  }, [employees, fallbackEmployees]);

  const isEmployeesLoading = loadingEmployees || loadingFallbackEmployees;
  const activeEmployeesError = sortedEmployees.length === 0 ? (employeesLoadError || employeesError) : null;

  const employeeEmailOptions = useMemo(() => {
    const registeredEmails = new Set(
      usersList.map((u) => (u.email || '').trim().toLowerCase()).filter(Boolean)
    );
    const seen = new Set<string>();
    const list: Array<{ emp: Employee; email: string; isRegistered: boolean }> = [];
    for (const emp of sortedEmployees) {
      const email = getEmployeeEmail(emp);
      if (!email || seen.has(email)) continue;
      seen.add(email);
      list.push({ emp, email, isRegistered: registeredEmails.has(email) });
    }
    return list.sort((a, b) => a.email.localeCompare(b.email));
  }, [sortedEmployees, usersList]);
  const [waGatewayStatus, setWaGatewayStatus] = useState<WhatsAppGatewayStatus>({
    configured: false,
    provider: null,
    senderNumber: SIMAP_WHATSAPP_NUMBER_LOCAL,
    senderE164: '+6285111320701',
    checked: false,
    backendAvailable: true,
  });
  const [checkingWaGateway, setCheckingWaGateway] = useState(false);

  // Company Profile Video Configuration State (Admin/Super Admin)
  const { config: companyVideoConfig, saveConfig: saveCompanyVideoConfig } = useCompanyProfileVideo();
  const [videoUrlInput, setVideoUrlInput] = useState(companyVideoConfig.videoUrl);
  const [thumbUrlInput, setThumbUrlInput] = useState(companyVideoConfig.thumbnailUrl || '');
  const [landingTitleInput, setLandingTitleInput] = useState(companyVideoConfig.landingTitle);
  const [landingSubtitleInput, setLandingSubtitleInput] = useState(companyVideoConfig.landingSubtitle);
  const [loginTitleInput, setLoginTitleInput] = useState(companyVideoConfig.loginTitle);
  const [loginDescInput, setLoginDescInput] = useState(companyVideoConfig.loginDescription);
  const [durationLabelInput, setDurationLabelInput] = useState(companyVideoConfig.durationLabel || '02:42');
  const [savingVideoConfig, setSavingVideoConfig] = useState(false);
  const [uploadingVideoAsset, setUploadingVideoAsset] = useState<string | null>(null);
  const [uploadVideoProgress, setUploadVideoProgress] = useState<number>(0);

  const handleCheckWaGateway = async () => {
    setCheckingWaGateway(true);
    try {
      const res = await fetchWhatsAppGatewayStatus();
      setWaGatewayStatus(res);
    } finally {
      setCheckingWaGateway(false);
    }
  };

  useEffect(() => {
    if (user) {
      handleCheckWaGateway();
    }
  }, [user?.uid]);

  useEffect(() => {
    setDisplayName(profile?.displayName || '');
  }, [profile?.displayName]);

  useEffect(() => {
    setVideoUrlInput(companyVideoConfig.videoUrl);
    setThumbUrlInput(companyVideoConfig.thumbnailUrl || '');
    setLandingTitleInput(companyVideoConfig.landingTitle);
    setLandingSubtitleInput(companyVideoConfig.landingSubtitle);
    setLoginTitleInput(companyVideoConfig.loginTitle);
    setLoginDescInput(companyVideoConfig.loginDescription);
    setDurationLabelInput(companyVideoConfig.durationLabel || '02:42');
  }, [companyVideoConfig]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    const loadUsers = async () => {
      setLoadingUsers(true);
      try {
        const snap = await getDocs(collection(db, 'users'));
        if (!active) return;
        const list = snap.docs.map((d) => ({ ...d.data(), uid: d.id } as UserProfile));
        list.sort((a, b) => (a.email || '').localeCompare(b.email || ''));
        setUsersList(list);
      } catch (err) {
        console.error('Failed to fetch users:', err);
      } finally {
        if (active) setLoadingUsers(false);
      }
    };
    loadUsers();
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const handleSelectTheme = async (mode: ThemeMode) => {
    setErrorMsg(null);
    await setTheme(mode);
    setSavedNotice(
      mode === 'dark'
        ? 'Mode Gelap diaktifkan dan disimpan ke pengaturan profil Anda.'
        : 'Mode Terang diaktifkan dan disimpan ke pengaturan profil Anda.'
    );
    setTimeout(() => setSavedNotice(null), 3500);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setErrorMsg('Nama tampilan tidak boleh kosong.');
      return;
    }
    setErrorMsg(null);
    setSavingProfile(true);
    try {
      await updateUserProfile({ displayName: displayName.trim() });
      setSavedNotice('Profil pengguna berhasil diperbarui.');
      setTimeout(() => setSavedNotice(null), 3500);
    } catch {
      setErrorMsg('Gagal menyimpan perubahan profil. Silakan coba lagi.');
    } finally {
      setSavingProfile(false);
    }
  };

  const resolveAtkRoleForUserRole = (role: UserRole, preferredAtkRole?: AtkRole): AtkRole => {
    if (role === 'super_admin') return 'super_admin';
    if (role === 'admin') return preferredAtkRole === 'admin_unit' ? 'admin_unit' : 'admin_up';
    if (role === 'viewer') return 'manager';
    return 'pegawai';
  };

  const formatUserActionError = (err: unknown, fallbackMessage: string): string => {
    const msg = err instanceof Error ? err.message : String(err);
    const code = (err as { code?: string })?.code || '';
    if (
      code === 'resource-exhausted' ||
      msg.includes('resource-exhausted') ||
      msg.includes('Quota limit exceeded')
    ) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('firestore-quota-exceeded'));
      }
      return 'Kuota harian Firestore tercapai sehingga perubahan belum dapat disimpan.';
    }
    if (code === 'permission-denied' || msg.includes('permissions')) {
      return 'Akses ditolak oleh izin Firestore. Pastikan akun Anda terdaftar sebagai Super Admin di database.';
    }
    return fallbackMessage;
  };

  const startEditUser = (targetUser: UserProfile) => {
    if (!isSuperAdmin) return;
    setRowActionError(null);
    setErrorMsg(null);
    setEditingUid(targetUser.uid);
    setEditDraft({
      displayName: targetUser.displayName || '',
      role: targetUser.role,
      atkRole: resolveAtkRoleForUserRole(targetUser.role, targetUser.atkRole),
      unitId: targetUser.unitId || 'UP Kapuas',
      themePreference: targetUser.themePreference === 'dark' ? 'dark' : 'light',
    });
  };

  const cancelEditUser = () => {
    if (savingEdit) return;
    setEditingUid(null);
    setEditDraft(null);
    setRowActionError(null);
  };

  const saveEditUser = async (targetUser: UserProfile) => {
    if (!isSuperAdmin || !editDraft || editingUid !== targetUser.uid) return;
    const trimmedName = editDraft.displayName.trim().slice(0, 256);
    if (!trimmedName) {
      setRowActionError('Nama tampilan pengguna tidak boleh kosong.');
      return;
    }

    const isSelf = targetUser.uid === user?.uid;
    const nextRole: UserRole = isSelf ? targetUser.role : editDraft.role;
    const nextAtkRole: AtkRole = isSelf
      ? resolveAtkRoleForUserRole(targetUser.role, targetUser.atkRole)
      : resolveAtkRoleForUserRole(nextRole, editDraft.atkRole);
    const nextUnitId = (editDraft.unitId || 'UP Kapuas').trim().slice(0, 128) || 'UP Kapuas';
    const nextTheme: ThemeMode = editDraft.themePreference === 'dark' ? 'dark' : 'light';

    const patch: Record<string, unknown> = {};
    const changedFields: string[] = [];

    if (trimmedName !== (targetUser.displayName || '')) {
      patch.displayName = trimmedName;
      changedFields.push('nama');
    }
    if (nextTheme !== (targetUser.themePreference || 'light')) {
      patch.themePreference = nextTheme;
      changedFields.push('tema');
    }
    if (!isSelf) {
      if (nextRole !== targetUser.role) {
        patch.role = nextRole;
        changedFields.push('peran');
      }
      if (nextAtkRole !== targetUser.atkRole) {
        patch.atkRole = nextAtkRole;
        changedFields.push('scope ATK');
      }
      if (nextUnitId !== (targetUser.unitId || 'UP Kapuas')) {
        patch.unitId = nextUnitId;
        changedFields.push('unit');
      }
    }

    if (changedFields.length === 0) {
      setEditingUid(null);
      setEditDraft(null);
      setRowActionError(null);
      setSavedNotice(`Tidak ada perubahan pada akun ${targetUser.email}.`);
      setTimeout(() => setSavedNotice(null), 3000);
      return;
    }

    setSavingEdit(true);
    setUpdatingUid(targetUser.uid);
    setRowActionError(null);
    setErrorMsg(null);
    try {
      if (isSelf) {
        if (patch.displayName !== undefined) {
          await updateUserProfile({ displayName: trimmedName });
        }
        if (patch.themePreference !== undefined) {
          await setTheme(nextTheme);
        }
      } else {
        await updateDoc(doc(db, 'users', targetUser.uid), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
      }

      await logActivity({
        action: 'UPDATE',
        entityType: 'system',
        entityId: targetUser.uid,
        entityName: targetUser.email,
        description: `Memperbarui profil akun ${targetUser.email} (${changedFields.join(', ')})`,
      });

      setUsersList((prev) =>
        prev.map((u) =>
          u.uid === targetUser.uid
            ? {
                ...u,
                displayName: trimmedName,
                themePreference: nextTheme,
                ...(isSelf ? {} : { role: nextRole, atkRole: nextAtkRole, unitId: nextUnitId }),
              }
            : u
        )
      );
      setEditingUid(null);
      setEditDraft(null);
      setSavedNotice(`Perubahan akun ${targetUser.email} berhasil disimpan.`);
      setTimeout(() => setSavedNotice(null), 4000);
    } catch (err) {
      const message = formatUserActionError(err, 'Gagal menyimpan perubahan akun pengguna.');
      setRowActionError(message);
      setErrorMsg(message);
    } finally {
      setSavingEdit(false);
      setUpdatingUid(null);
    }
  };

  const confirmDeleteUser = async () => {
    if (!isSuperAdmin || !deleteTargetUser) return;
    if (deleteTargetUser.uid === user?.uid) {
      setRowActionError('Akun Super Admin yang sedang aktif tidak dapat dihapus.');
      setDeleteTargetUser(null);
      return;
    }

    const target = deleteTargetUser;
    setDeletingUid(target.uid);
    setRowActionError(null);
    setErrorMsg(null);
    try {
      await deleteDoc(doc(db, 'users', target.uid));
      await logActivity({
        action: 'DELETE',
        entityType: 'system',
        entityId: target.uid,
        entityName: target.email,
        description: `Menghapus profil akun SIMAP ${target.email} (peran sebelumnya: ${target.role.replace('_', ' ')})`,
      });
      setUsersList((prev) => prev.filter((u) => u.uid !== target.uid));
      if (editingUid === target.uid) {
        setEditingUid(null);
        setEditDraft(null);
      }
      setDeleteTargetUser(null);
      setSavedNotice(
        `Profil akun ${target.email} berhasil dihapus dari SIMAP dan akses portal dicabut.`
      );
      setTimeout(() => setSavedNotice(null), 5000);
    } catch (err) {
      const message = formatUserActionError(err, 'Gagal menghapus akun pengguna dari Firestore.');
      setRowActionError(message);
      setErrorMsg(message);
    } finally {
      setDeletingUid(null);
    }
  };

  const handleCreateUserAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setCreateUserError(null);

    const emailTrimmed = newUserEmail.trim().toLowerCase();
    const nameTrimmed = newUserName.trim() || emailTrimmed.split('@')[0] || 'Admin SIMAP';
    if (!emailTrimmed) {
      setCreateUserError('Email akun wajib diisi.');
      return;
    }
    if (newUserPassword.length < 6) {
      setCreateUserError('Password minimal 6 karakter.');
      return;
    }

    setCreatingUser(true);
    const secondaryAppName = `simap-provisioner-${Date.now()}`;
    const existingApp = getApps().find((a) => a.name === secondaryAppName);
    const secondaryApp = existingApp || initializeApp(firebaseConfig, secondaryAppName);
    const secondaryAuth = getAuth(secondaryApp);

    try {
      const cred = await createUserWithEmailAndPassword(secondaryAuth, emailTrimmed, newUserPassword);
      await updateProfile(cred.user, { displayName: nameTrimmed });
      const newUid = cred.user.uid;

      const resolvedAtkRole: AtkRole =
        newUserRole === 'super_admin'
          ? 'super_admin'
          : newUserRole === 'admin'
          ? newUserAtkRole
          : newUserRole === 'viewer'
          ? 'manager'
          : 'pegawai';

      const resolvedEmployeeId = newUserEmployeeId.trim() || null;

      await setDoc(doc(db, 'users', newUid), {
        uid: newUid,
        email: emailTrimmed,
        displayName: nameTrimmed,
        role: newUserRole,
        atkRole: resolvedAtkRole,
        unitId: newUserUnit || 'UP Kapuas',
        ...(resolvedEmployeeId ? { employeeId: resolvedEmployeeId } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (resolvedEmployeeId) {
        const linkedEmp = sortedEmployees.find((emp) => emp.id === resolvedEmployeeId);
        if (
          linkedEmp &&
          getEmployeeEmail(linkedEmp) !== emailTrimmed
        ) {
          try {
            await updateEmployee(resolvedEmployeeId, { emailKorporat: emailTrimmed });
          } catch (syncErr) {
            console.warn('Email korporat sync skipped during user creation:', syncErr);
          }
        }
      }

      await logActivity({
        action: 'CREATE',
        entityType: 'system',
        entityId: newUid,
        entityName: emailTrimmed,
        description: `Membuat akun pengguna baru ${emailTrimmed} dengan peran ${newUserRole.replace('_', ' ')} (${newUserUnit})`,
      });

      setUsersList((prev) => {
        const next: UserProfile[] = [
          ...prev.filter((u) => u.uid !== newUid),
          {
            uid: newUid,
            email: emailTrimmed,
            displayName: nameTrimmed,
            role: newUserRole,
            atkRole: resolvedAtkRole,
            unitId: newUserUnit || 'UP Kapuas',
            ...(resolvedEmployeeId ? { employeeId: resolvedEmployeeId } : {}),
            createdAt: new Date(),
          },
        ];
        return next.sort((a, b) => (a.email || '').localeCompare(b.email || ''));
      });

      setIsCreateUserOpen(false);
      setNewUserEmail('');
      setNewUserName('');
      setNewUserPassword('');
      setNewUserRole('admin');
      setNewUserAtkRole('admin_up');
      setNewUserUnit('UP Kapuas');
      setNewUserEmployeeId('');
      setManualNameInput(false);
      setManualEmailInput(false);
      setSavedNotice(`Akun ${emailTrimmed} berhasil dibuat dengan peran ${ROLE_LABELS[newUserRole].name}.`);
      setTimeout(() => setSavedNotice(null), 5000);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/email-already-in-use') {
        setCreateUserError('Email tersebut sudah terdaftar di Firebase Authentication.');
      } else if (code === 'auth/invalid-email') {
        setCreateUserError('Format email tidak valid.');
      } else if (code === 'auth/weak-password') {
        setCreateUserError('Password terlalu lemah (minimal 6 karakter).');
      } else {
        setCreateUserError(err?.message || 'Gagal membuat akun pengguna baru.');
      }
    } finally {
      try {
        await signOut(secondaryAuth);
      } catch {
        // ignore secondary signOut error
      }
      try {
        await deleteApp(secondaryApp);
      } catch {
        // ignore deleteApp error
      }
      setCreatingUser(false);
    }
  };

  const findSuggestedEmployeeForUser = (targetUser: UserProfile): Employee | null => {
    const emailLower = (targetUser.email || '').trim().toLowerCase();
    if (!emailLower || employees.length === 0) return null;

    // 1. Exact email match
    const exactEmailMatch = employees.find(
      (e) => (e.emailKorporat || '').trim().toLowerCase() === emailLower
    );
    if (exactEmailMatch) return exactEmailMatch;

    // 2. Local-part match against employee emailKorporat (handles different domain e.g. @plnnpupks vs @plnnusantarapower)
    const localPart = emailLower.split('@')[0] || '';
    if (localPart.length >= 3) {
      const localEmailMatches = employees.filter((e) => {
        const empEmail = (e.emailKorporat || '').trim().toLowerCase();
        return empEmail && empEmail.split('@')[0] === localPart;
      });
      if (localEmailMatches.length === 1) return localEmailMatches[0];

      // 3. Unique name match (e.g. "riansyah@..." matching "Riansyah" or normalized displayName)
      const normLocal = localPart.replace(/[^a-z0-9]/g, '');
      const displayNorm = (targetUser.displayName || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      const nameMatches = employees.filter((e) => {
        const empNorm = (e.fullName || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
        if (!empNorm) return false;
        return empNorm === normLocal || (displayNorm.length >= 4 && empNorm === displayNorm);
      });
      if (nameMatches.length === 1) return nameMatches[0];
    }

    return null;
  };

  const handleLinkUserEmployee = async (
    targetUser: UserProfile,
    emp: Employee | null,
    alsoSyncEmail = true
  ) => {
    if (!isAdmin) return;
    setUpdatingUid(targetUser.uid);
    setErrorMsg(null);
    try {
      const nextEmployeeId = emp?.id ? emp.id : null;
      const nextUnitId = emp?.unitPelaksana || targetUser.unitId || 'UP Kapuas';
      await updateDoc(doc(db, 'users', targetUser.uid), {
        employeeId: nextEmployeeId,
        unitId: nextUnitId,
        updatedAt: serverTimestamp(),
      });

      if (
        emp?.id &&
        alsoSyncEmail &&
        targetUser.email &&
        (emp.emailKorporat || '').trim().toLowerCase() !== targetUser.email.trim().toLowerCase()
      ) {
        await updateEmployee(emp.id, {
          emailKorporat: targetUser.email.trim().toLowerCase(),
        });
      }

      await logActivity({
        action: 'UPDATE',
        entityType: 'system',
        entityId: targetUser.uid,
        entityName: targetUser.email,
        description: emp
          ? `Menautkan akun ${targetUser.email} dengan data pegawai ${emp.fullName} (NIP ${emp.nip})`
          : `Memutus tautan data pegawai dari akun ${targetUser.email}`,
      });

      setUsersList((prev) =>
        prev.map((u) =>
          u.uid === targetUser.uid
            ? { ...u, employeeId: nextEmployeeId || undefined, unitId: nextUnitId }
            : u
        )
      );
      setLinkingTargetUser(null);
      setLinkSearch('');
      setSavedNotice(
        emp
          ? `Akun ${targetUser.email} berhasil disinkronkan dengan pegawai ${emp.fullName} (NIP ${emp.nip}).`
          : `Tautan pegawai pada akun ${targetUser.email} telah dilepas.`
      );
      setTimeout(() => setSavedNotice(null), 4000);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
      setErrorMsg('Gagal menautkan akun pengguna dengan data pegawai.');
    } finally {
      setUpdatingUid(null);
    }
  };

  const handleAutoSyncAllEmployees = async () => {
    if (!isAdmin || employees.length === 0) return;
    setBulkSyncing(true);
    setErrorMsg(null);
    let syncedCount = 0;

    try {
      for (const u of usersList) {
        const currentLinked = u.employeeId
          ? employees.find((e) => e.id === u.employeeId)
          : undefined;
        if (currentLinked) continue;

        const candidate = findSuggestedEmployeeForUser(u);
        if (!candidate?.id) continue;

        const nextUnitId = candidate.unitPelaksana || u.unitId || 'UP Kapuas';
        await updateDoc(doc(db, 'users', u.uid), {
          employeeId: candidate.id,
          unitId: nextUnitId,
          updatedAt: serverTimestamp(),
        });

        if (
          u.email &&
          (candidate.emailKorporat || '').trim().toLowerCase() !== u.email.trim().toLowerCase()
        ) {
          await updateEmployee(candidate.id, {
            emailKorporat: u.email.trim().toLowerCase(),
          });
        }

        setUsersList((prev) =>
          prev.map((item) =>
            item.uid === u.uid
              ? { ...item, employeeId: candidate.id, unitId: nextUnitId }
              : item
          )
        );
        syncedCount += 1;
      }

      if (syncedCount > 0) {
        setSavedNotice(`Berhasil menyinkronkan ${syncedCount} akun ke Data Pegawai SIMAP.`);
      } else {
        setSavedNotice(
          'Tidak ada akun baru yang cocok otomatis. Gunakan tombol "Pilih Pegawai" pada baris akun untuk menautkan manual.'
        );
      }
      setTimeout(() => setSavedNotice(null), 5000);
    } catch (err) {
      console.error('Bulk employee sync failed:', err);
      setErrorMsg('Sebagian sinkronisasi akun gagal. Silakan tautkan langsung per akun.');
    } finally {
      setBulkSyncing(false);
    }
  };

  const handleUploadCompanyProfileMedia = async (
    file: File,
    mediaKind: 'video' | 'thumbnail'
  ) => {
    if (!isAdmin) return;
    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      setErrorMsg(
        `Ukuran file (${formatFileSize(file.size)}) melebihi batas unggahan ${MAX_UPLOAD_SIZE_MB} MB. Gunakan URL YouTube/Vimeo atau kompres video terlebih dahulu.`
      );
      return;
    }

    setErrorMsg(null);
    setUploadingVideoAsset(mediaKind);
    setUploadVideoProgress(0);
    try {
      const uploadedUrl = await uploadFileSmart({
        file,
        fileName: file.name,
        storagePath: 'company_profile_media',
        category: 'company_profile_media',
        label: mediaKind === 'video' ? 'Video Company Profile' : 'Thumbnail Company Profile',
        onProgress: (pct) => setUploadVideoProgress(pct),
      });
      if (mediaKind === 'video') {
        setVideoUrlInput(uploadedUrl);
        setSavedNotice('File video berhasil diunggah. Klik "Simpan Konfigurasi Video" untuk menerapkannya.');
      } else {
        setThumbUrlInput(uploadedUrl);
        setSavedNotice('Gambar thumbnail berhasil diunggah. Klik "Simpan Konfigurasi Video" untuk menerapkannya.');
      }
      setTimeout(() => setSavedNotice(null), 4000);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengunggah media Company Profile.'
      );
    } finally {
      setUploadingVideoAsset(null);
      setUploadVideoProgress(0);
    }
  };

  const handleSaveCompanyProfileVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !user) return;
    if (!isSafeMediaUrl(videoUrlInput)) {
      setErrorMsg(
        'URL video tidak valid. Gunakan link YouTube, Vimeo, path aset lokal (/assets/...), atau HTTPS.'
      );
      return;
    }
    if (thumbUrlInput.trim() && !isSafeMediaUrl(thumbUrlInput)) {
      setErrorMsg('URL thumbnail tidak valid. Gunakan path aset lokal atau HTTPS.');
      return;
    }
    if (!landingTitleInput.trim() || !landingSubtitleInput.trim() || !loginTitleInput.trim() || !loginDescInput.trim()) {
      setErrorMsg('Judul dan deskripsi Landing Page serta Halaman Login wajib diisi.');
      return;
    }

    setErrorMsg(null);
    setSavingVideoConfig(true);
    try {
      await saveCompanyVideoConfig(
        {
          videoUrl: videoUrlInput.trim(),
          thumbnailUrl: thumbUrlInput.trim(),
          landingTitle: landingTitleInput.trim(),
          landingSubtitle: landingSubtitleInput.trim(),
          loginTitle: loginTitleInput.trim(),
          loginDescription: loginDescInput.trim(),
          durationLabel: durationLabelInput.trim(),
          updatedByUid: user.uid,
          updatedByName: profile?.displayName || user.email || 'Admin SIMAP',
        },
        user.uid,
        profile?.displayName || user.email || 'Admin SIMAP'
      );

      await logActivity({
        action: 'UPDATE',
        entityType: 'system',
        entityId: 'company_profile_video',
        entityName: 'Video Company Profile',
        description: `Memperbarui konfigurasi Video Company Profile (${parseVideoSource(videoUrlInput).provider})`,
      });

      setSavedNotice(
        'Konfigurasi Video Company Profile berhasil disimpan dan diterapkan di Landing Page & Halaman Login.'
      );
      setTimeout(() => setSavedNotice(null), 4500);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'public_settings/company_profile_video');
      setErrorMsg('Gagal menyimpan konfigurasi Video Company Profile.');
    } finally {
      setSavingVideoConfig(false);
    }
  };

  const handleResetCompanyVideoDefaults = () => {
    setVideoUrlInput(DEFAULT_COMPANY_PROFILE_VIDEO.videoUrl);
    setThumbUrlInput(DEFAULT_COMPANY_PROFILE_VIDEO.thumbnailUrl || '');
    setLandingTitleInput(DEFAULT_COMPANY_PROFILE_VIDEO.landingTitle);
    setLandingSubtitleInput(DEFAULT_COMPANY_PROFILE_VIDEO.landingSubtitle);
    setLoginTitleInput(DEFAULT_COMPANY_PROFILE_VIDEO.loginTitle);
    setLoginDescInput(DEFAULT_COMPANY_PROFILE_VIDEO.loginDescription);
    setDurationLabelInput(DEFAULT_COMPANY_PROFILE_VIDEO.durationLabel || '02:42');
    setSavedNotice('Form diisi ulang dengan video & teks bawaan UP Kapuas. Klik Simpan untuk menerapkan.');
    setTimeout(() => setSavedNotice(null), 3500);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-20">
      <PageHeader
        title="Pengaturan Sistem &amp; Akun"
        subtitle="Kelola profil pengguna, preferensi tampilan antarmuka, hak akses, dan peran akun"
        icon={Settings}
        badge={profile?.role ? ROLE_LABELS[profile.role]?.name : 'Akun'}
      />

      {savedNotice && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 flex items-center gap-3 text-xs font-bold">
          <CheckCircle2 size={18} className="shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/60 text-red-600 dark:text-red-300 text-xs font-bold">
          {errorMsg}
        </div>
      )}

      {/* Theme Appearance Card */}
      <SectionCard
        title="Preferensi Tampilan &amp; Aksesibilitas"
        subtitle="Pilihan tema otomatis tersinkron ke akun Anda di semua perangkat"
        icon={Eye}
        action={
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1]">
            {savingTheme ? (
              <>
                <Loader2 size={12} className="animate-spin" /> Menyimpan...
              </>
            ) : (
              <>
                <Sparkles size={12} /> Tersinkron ke Profil
              </>
            )}
          </span>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <button
            type="button"
            onClick={() => handleSelectTheme('light')}
            aria-pressed={theme === 'light'}
            className={cn(
              'text-left p-5 rounded-2xl border-2 transition-all space-y-4',
              theme === 'light'
                ? 'border-[#0072BC] bg-[#EAF6FC]/40 dark:bg-[#0072BC]/15 shadow-sm'
                : 'border-slate-200 dark:border-slate-800 hover:border-[#72C8F1] bg-[#F8FBFD] dark:bg-[#091426]'
            )}
          >
            <div className="h-24 rounded-xl bg-[#F4F8FB] border border-slate-200 p-3 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0072BC]" />
                  <span className="h-2 w-16 rounded bg-slate-300" />
                </div>
                <Sun size={14} className="text-amber-500" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="h-8 rounded-lg bg-white border border-slate-200" />
                <div className="h-8 rounded-lg bg-white border border-slate-200" />
                <div className="h-8 rounded-lg bg-white border border-slate-200" />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 flex items-center gap-2">
                  <Sun size={15} className="text-amber-500" />
                  Mode Terang (Light)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Optimal untuk ruangan terang dan pembacaan laporan kerja.
                </p>
              </div>
              {theme === 'light' && (
                <span className="px-2.5 py-1 rounded-lg bg-[#0072BC] text-white text-[10px] font-bold uppercase">
                  Aktif
                </span>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTheme('dark')}
            aria-pressed={theme === 'dark'}
            className={cn(
              'text-left p-5 rounded-2xl border-2 transition-all space-y-4',
              theme === 'dark'
                ? 'border-[#72C8F1] bg-[#0B172A] shadow-sm'
                : 'border-slate-200 dark:border-slate-800 hover:border-[#72C8F1] bg-[#F8FBFD] dark:bg-[#091426]'
            )}
          >
            <div className="h-24 rounded-xl bg-[#071120] border border-slate-800 p-3 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#72C8F1]" />
                  <span className="h-2 w-16 rounded bg-slate-700" />
                </div>
                <Moon size={14} className="text-[#72C8F1]" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="h-8 rounded-lg bg-[#0E1A2E] border border-slate-800" />
                <div className="h-8 rounded-lg bg-[#0E1A2E] border border-slate-800" />
                <div className="h-8 rounded-lg bg-[#0E1A2E] border border-slate-800" />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 flex items-center gap-2">
                  <Moon size={15} className="text-[#72C8F1]" />
                  Mode Gelap (Dark)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Mengurangi silau layar di ruang kontrol dan pencahayaan rendah.
                </p>
              </div>
              {theme === 'dark' && (
                <span className="px-2.5 py-1 rounded-lg bg-[#72C8F1] text-[#173B65] text-[10px] font-bold uppercase">
                  Aktif
                </span>
              )}
            </div>
          </button>
        </div>
      </SectionCard>

      {/* Account Profile Card */}
      <SectionCard
        title="Profil Akun Pengguna"
        subtitle="Informasi akun dan identitas tampilan yang dicatat pada Activity Log"
        icon={User}
      >
        <form onSubmit={handleSaveProfile} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Nama Tampilan
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={256}
                placeholder="Nama lengkap admin / pengguna"
                className="w-full px-4 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Mail size={12} /> Email Akun
              </label>
              <input
                type="text"
                disabled
                value={user?.email || profile?.email || '-'}
                className="w-full px-4 py-2.5 bg-slate-100 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-500 dark:text-slate-400 cursor-not-allowed"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck size={12} /> Hak Akses (Role)
              </label>
              <div className="px-4 py-2.5 bg-[#EAF6FC] dark:bg-[#0072BC]/15 border border-[#72C8F1]/30 dark:border-slate-800 rounded-xl text-xs font-extrabold uppercase text-[#0072BC] dark:text-[#72C8F1]">
                {profile?.role ? ROLE_LABELS[profile.role]?.name : '-'}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Building2 size={12} /> Unit Kerja
              </label>
              <div className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300">
                {profile?.unitId || 'UP Kapuas'}
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#0072BC] text-white rounded-xl text-xs font-bold hover:bg-[#173B65] transition-colors disabled:opacity-50"
            >
              {savingProfile ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Menyimpan...
                </>
              ) : (
                'Simpan Profil'
              )}
            </button>
          </div>
        </form>
      </SectionCard>

      {/* Biometric Login & Device Security */}
      <BiometricSettingsCard />

      {/* Official SIMAP WhatsApp Service */}
      <SectionCard
        title="Layanan WhatsApp Resmi SIMAP"
        subtitle="Nomor pengirim resmi notifikasi status dan persetujuan layanan kepegawaian"
        icon={MessageSquare}
        action={
          <button
            type="button"
            disabled={checkingWaGateway}
            onClick={handleCheckWaGateway}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:brightness-95 disabled:opacity-50"
          >
            <RefreshCw size={12} className={checkingWaGateway ? 'animate-spin' : ''} />
            Periksa Status Gateway
          </button>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <Phone size={12} /> Nomor Pengirim WhatsApp SIMAP
              </span>
              <p className="text-base font-black font-mono text-[#173B65] dark:text-white">
                {SIMAP_WHATSAPP_NUMBER_LOCAL}
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Format internasional: <span className="font-mono font-bold">{SIMAP_WHATSAPP_DISPLAY}</span>
              </p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#0B172A] space-y-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Status Koneksi Gateway API
              </span>
              <p
                className={cn(
                  'text-sm font-extrabold',
                  waGatewayStatus.configured
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                )}
              >
                {waGatewayStatus.configured
                  ? `Terhubung (${waGatewayStatus.provider?.toUpperCase()})`
                  : !waGatewayStatus.backendAvailable
                  ? 'Mode Alternatif WhatsApp Web'
                  : 'Menunggu Token Gateway Server'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {waGatewayStatus.configured
                  ? 'Pengiriman pesan otomatis aktif langsung dari server.'
                  : 'Saat gateway otomatis belum aktif, admin & pengaju tetap dapat mengirim pesan 1-klik via WhatsApp Web.'}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Cakupan Penerima Notifikasi Otomatis
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {[
                {
                  title: 'Pengaju SPPD',
                  desc: 'Notifikasi saat pengajuan dikirim, ditinjau, disetujui, ditolak, maupun selesai.',
                },
                {
                  title: 'Pengaju Peminjam Kendaraan',
                  desc: 'Notifikasi pengajuan masuk, persetujuan/penolakan admin, dan penerbitan Perintah Jalan.',
                },
                {
                  title: 'Pengaju Nomor Surat & Berita Acara',
                  desc: 'Notifikasi nomor surat otomatis beserta detail klasifikasi dan unit penerbit.',
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#0B172A]"
                >
                  <p className="font-extrabold text-[#173B65] dark:text-slate-100 flex items-center gap-1.5">
                    <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                    {item.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </SectionCard>

      {/* Company Profile Video Management (Admin & Super Admin) */}
      {isAdmin && (
        <SectionCard
          title="Pengelolaan Video Company Profile"
          subtitle="Atur sumber video (YouTube, Vimeo, URL MP4, atau file unggahan server), thumbnail, judul, dan deskripsi Landing Page &amp; Login"
          icon={Film}
          action={
            <button
              type="button"
              onClick={handleResetCompanyVideoDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:brightness-95"
            >
              <RotateCcw size={12} />
              Reset ke Bawaan
            </button>
          }
        >
          <form onSubmit={handleSaveCompanyProfileVideo} className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Configuration Fields */}
              <div className="lg:col-span-7 space-y-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                      <Video size={12} /> Sumber Video (YouTube / Vimeo / URL / Unggahan)
                    </label>
                    <span className="px-2 py-0.5 rounded-md bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[10px] font-bold uppercase text-[#0072BC] dark:text-[#72C8F1]">
                      {(() => {
                        const prov = parseVideoSource(videoUrlInput).provider;
                        if (prov === 'youtube') return 'YouTube Embed';
                        if (prov === 'vimeo') return 'Vimeo Embed';
                        if (prov === 'stored') return 'File Video Server';
                        return 'Video Langsung (MP4)';
                      })()}
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      required
                      value={videoUrlInput}
                      onChange={(e) => setVideoUrlInput(e.target.value)}
                      maxLength={1024}
                      placeholder="https://www.youtube.com/watch?v=... atau /assets/..."
                      className="flex-1 px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none"
                    />
                    <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] hover:border-[#0072BC] cursor-pointer shrink-0 transition-colors">
                      <Upload size={14} />
                      <span>
                        {uploadingVideoAsset === 'video'
                          ? `Mengunggah ${uploadVideoProgress}%`
                          : 'Upload Video'}
                      </span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/ogg"
                        disabled={Boolean(uploadingVideoAsset)}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleUploadCompanyProfileMedia(file, 'video');
                          e.target.value = '';
                        }}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Mendukung link YouTube, Vimeo, URL file MP4/WebM eksternal, atau upload file video ke server (maks {MAX_UPLOAD_SIZE_MB} MB).
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="sm:col-span-2 space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                      <ImageIcon size={12} /> URL Thumbnail / Poster Video
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={thumbUrlInput}
                        onChange={(e) => setThumbUrlInput(e.target.value)}
                        maxLength={1024}
                        placeholder="/assets/company_profile_poster.jpg"
                        className="flex-1 px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none"
                      />
                      <label className="inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] hover:border-[#0072BC] cursor-pointer shrink-0">
                        <Upload size={13} />
                        <span>
                          {uploadingVideoAsset === 'thumbnail'
                            ? `${uploadVideoProgress}%`
                            : 'Poster'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={Boolean(uploadingVideoAsset)}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleUploadCompanyProfileMedia(file, 'thumbnail');
                            e.target.value = '';
                          }}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      Durasi Video
                    </label>
                    <input
                      type="text"
                      value={durationLabelInput}
                      onChange={(e) => setDurationLabelInput(e.target.value)}
                      maxLength={32}
                      placeholder="02:42"
                      className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      Judul Landing Page
                    </label>
                    <input
                      type="text"
                      required
                      value={landingTitleInput}
                      onChange={(e) => setLandingTitleInput(e.target.value)}
                      maxLength={200}
                      className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      Judul Halaman Login
                    </label>
                    <input
                      type="text"
                      required
                      value={loginTitleInput}
                      onChange={(e) => setLoginTitleInput(e.target.value)}
                      maxLength={200}
                      className="w-full px-3.5 py-2.5 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Subjudul Landing Page
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={landingSubtitleInput}
                    onChange={(e) => setLandingSubtitleInput(e.target.value)}
                    maxLength={600}
                    className="w-full px-3.5 py-2 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none resize-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Deskripsi Halaman Login
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={loginDescInput}
                    onChange={(e) => setLoginDescInput(e.target.value)}
                    maxLength={600}
                    className="w-full px-3.5 py-2 bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-[#173B65] dark:text-slate-100 focus:ring-2 focus:ring-[#0072BC] outline-none resize-none"
                  />
                </div>
              </div>

              {/* Live Preview Card */}
              <div className="lg:col-span-5 space-y-2.5">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Pratinjau Tampilan Video 16:9
                </p>
                <CompanyProfileVideoPlayer
                  variant="login-compact"
                  badgeLabel="Pratinjau Company Profile"
                  config={{
                    settingId: 'company_profile_video',
                    videoUrl: videoUrlInput || DEFAULT_COMPANY_PROFILE_VIDEO.videoUrl,
                    thumbnailUrl: thumbUrlInput,
                    landingTitle: landingTitleInput || DEFAULT_COMPANY_PROFILE_VIDEO.landingTitle,
                    landingSubtitle:
                      landingSubtitleInput || DEFAULT_COMPANY_PROFILE_VIDEO.landingSubtitle,
                    loginTitle: loginTitleInput || DEFAULT_COMPANY_PROFILE_VIDEO.loginTitle,
                    loginDescription:
                      loginDescInput || DEFAULT_COMPANY_PROFILE_VIDEO.loginDescription,
                    durationLabel: durationLabelInput,
                  }}
                />
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Video dimuat secara lazy hanya saat tombol Play ditekan sehingga tidak memperlambat akses Landing Page maupun Login.
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
              <button
                type="submit"
                disabled={savingVideoConfig || Boolean(uploadingVideoAsset)}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#0072BC] text-white rounded-xl text-xs font-bold hover:bg-[#173B65] transition-colors disabled:opacity-50"
              >
                {savingVideoConfig ? (
                  <>
                    <Loader2 size={14} className="animate-spin" /> Menyimpan...
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={14} /> Simpan Konfigurasi Video
                  </>
                )}
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      {/* Role & Permission Matrix */}
      <SectionCard
        title="Matriks Hak Akses &amp; Kewenangan Sistem"
        subtitle="Pembagian peran operasional sesuai kebijakan keamanan aplikasi SIMAP"
        icon={Lock}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {(Object.entries(ROLE_LABELS) as [UserRole, (typeof ROLE_LABELS)[UserRole]][]).map(
            ([key, info]) => (
              <div
                key={key}
                className={cn(
                  'p-4 rounded-xl border bg-[#F8FBFD] dark:bg-[#0B172A]',
                  profile?.role === key
                    ? 'border-[#0072BC] dark:border-[#72C8F1]'
                    : 'border-slate-200/80 dark:border-slate-800'
                )}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className={cn('px-2 py-0.5 rounded-md text-[11px] font-bold', info.color)}>
                    {info.name}
                  </span>
                  {profile?.role === key && (
                    <span className="text-[10px] font-bold text-[#0072BC] dark:text-[#72C8F1]">
                      Peran Anda
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {info.desc}
                </p>
              </div>
            )
          )}
        </div>
      </SectionCard>

      {/* Account & Role Management (visible for admin/super_admin, editable by super_admin) */}
      {isAdmin && (
        <SectionCard
          title="Manajemen Akun &amp; Peran Pengguna"
          subtitle={
            isSuperAdmin
              ? 'Kelola peran akses akun terdaftar di SIMAP UP Kapuas'
              : 'Daftar akun terdaftar (perubahan peran hanya tersedia untuk Super Admin)'
          }
          icon={Users}
          action={
            <div className="flex flex-wrap items-center gap-2">
              {sortedEmployees.length > 0 && (
                <button
                  type="button"
                  disabled={bulkSyncing || loadingUsers}
                  onClick={handleAutoSyncAllEmployees}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50"
                >
                  <RefreshCw size={13} className={bulkSyncing ? 'animate-spin' : ''} />
                  {bulkSyncing ? 'Menyinkronkan...' : 'Sinkronkan Otomatis'}
                </button>
              )}
              {isSuperAdmin && sortedEmployees.length > 0 && (
                <button
                  type="button"
                  disabled={loadingUsers}
                  onClick={() => setIsBulkRegisterOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#173B65] hover:bg-[#0F2A4A] text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50"
                >
                  <Users size={14} />
                  Daftarkan Semua Pegawai
                </button>
              )}
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setCreateUserError(null);
                    setNewUserName('');
                    setNewUserEmail('');
                    setNewUserEmployeeId('');
                    setManualNameInput(false);
                    setManualEmailInput(false);
                    setIsCreateUserOpen(true);
                    if (sortedEmployees.length === 0) {
                      void loadEmployeesFallback();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] hover:bg-[#005E9D] text-white text-xs font-bold shadow-xs transition-colors"
                >
                  <UserPlus size={14} />
                  Tambah Akun Admin / User
                </button>
              )}
            </div>
          }
        >
          {rowActionError && (
            <div className="mb-4 flex items-start justify-between gap-2.5 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-300">
              <div className="flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{rowActionError}</span>
              </div>
              <button
                type="button"
                onClick={() => setRowActionError(null)}
                className="p-0.5 rounded hover:bg-red-100 dark:hover:bg-red-900/50 shrink-0"
                aria-label="Tutup pesan error"
              >
                <X size={14} />
              </button>
            </div>
          )}
          {loadingUsers ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400 font-semibold">
              <Loader2 size={16} className="animate-spin text-[#0072BC]" />
              Memuat daftar pengguna...
            </div>
          ) : usersList.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">
              Belum ada akun pengguna terdaftar.
            </p>
          ) : (
            <div className="overflow-x-auto -mx-6 -my-6">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#F4F8FB] dark:bg-[#0B172A] border-b border-slate-100 dark:border-slate-800">
                  <tr className="text-[11px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                    <th className="px-3.5 sm:px-4 py-3.5">Pengguna</th>
                    <th className="px-3.5 sm:px-4 py-3.5">Data Pegawai Terhubung</th>
                    <th className="px-3.5 sm:px-4 py-3.5 whitespace-nowrap">Unit &amp; Scope ATK</th>
                    <th className="px-3.5 sm:px-4 py-3.5 whitespace-nowrap">Tema</th>
                    <th className="px-3.5 sm:px-4 py-3.5 whitespace-nowrap">Peran Akses</th>
                    {isSuperAdmin && (
                      <th className="px-3.5 sm:px-4 py-3.5 text-right whitespace-nowrap">Aksi</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {usersList.map((u) => {
                    const isSelf = u.uid === user?.uid;
                    const isEditing = editingUid === u.uid && editDraft !== null;
                    const isRowBusy = updatingUid === u.uid || deletingUid === u.uid;
                    const isOtherBusy =
                      (savingEdit && editingUid !== u.uid) ||
                      (deletingUid !== null && deletingUid !== u.uid);
                    const roleInfo = ROLE_LABELS[u.role] || ROLE_LABELS.viewer;
                    const linkedEmp = u.employeeId
                      ? sortedEmployees.find((e) => e.id === u.employeeId)
                      : undefined;
                    const suggestedEmp = !linkedEmp ? findSuggestedEmployeeForUser(u) : null;
                    const emailMismatch =
                      Boolean(linkedEmp) &&
                      (linkedEmp?.emailKorporat || '').trim().toLowerCase() !==
                        (u.email || '').trim().toLowerCase();
                    return (
                      <tr
                        key={u.uid}
                        className={cn(
                          'transition-colors',
                          isEditing
                            ? 'bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15'
                            : 'hover:bg-[#EAF6FC]/40 dark:hover:bg-[#0072BC]/10'
                        )}
                      >
                        <td className="px-3.5 sm:px-4 py-3 align-top">
                          {isEditing ? (
                            <div className="space-y-1 min-w-[170px]">
                              <input
                                type="text"
                                value={editDraft.displayName}
                                disabled={isRowBusy}
                                onChange={(e) =>
                                  setEditDraft((prev) =>
                                    prev ? { ...prev, displayName: e.target.value } : prev
                                  )
                                }
                                placeholder="Nama tampilan"
                                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0B172A] border border-[#0072BC]/60 dark:border-[#72C8F1]/50 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                              />
                              <p className="text-[11px] text-slate-400 truncate">{u.email}</p>
                            </div>
                          ) : (
                            <>
                              <p className="font-bold text-[#173B65] dark:text-slate-100">
                                {u.displayName || 'Tanpa Nama'}{' '}
                                {isSelf && (
                                  <span className="text-[10px] font-bold text-[#0072BC] dark:text-[#72C8F1]">
                                    (Anda)
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-slate-400">{u.email}</p>
                            </>
                          )}
                        </td>
                        <td className="px-3.5 sm:px-4 py-3 align-top">
                          {linkedEmp ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold uppercase">
                                  Tersinkron
                                </span>
                                <span className="font-bold text-[#173B65] dark:text-slate-100">
                                  {linkedEmp.fullName}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 font-mono">
                                NIP {linkedEmp.nip} · {linkedEmp.unitPelaksana}
                              </p>
                              {emailMismatch && (
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={() => handleLinkUserEmployee(u, linkedEmp, true)}
                                  className="text-[10px] font-bold text-amber-600 dark:text-amber-400 hover:underline block"
                                >
                                  Samakan Email Korporat Pegawai → {u.email}
                                </button>
                              )}
                              <div className="flex items-center gap-2 pt-0.5">
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={() => {
                                    setLinkingTargetUser(u);
                                    setLinkSearch(u.displayName || u.email.split('@')[0] || '');
                                    setSyncEmailOnLink(true);
                                  }}
                                  className="text-[10px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
                                >
                                  Ganti
                                </button>
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={() => handleLinkUserEmployee(u, null, false)}
                                  className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-500 hover:underline"
                                >
                                  <Unlink size={10} /> Lepas
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1.5">
                              {u.role === 'employee' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 text-[10px] font-extrabold uppercase">
                                  <AlertCircle size={11} />
                                  Belum Terlink
                                </span>
                              ) : (
                                <span className="text-[11px] text-slate-400 font-medium block">
                                  Belum ditautkan
                                </span>
                              )}
                              <div className="flex flex-wrap items-center gap-1.5">
                                {suggestedEmp && (
                                  <button
                                    type="button"
                                    disabled={isRowBusy}
                                    onClick={() => handleLinkUserEmployee(u, suggestedEmp, true)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold transition-colors disabled:opacity-50"
                                  >
                                    <Link2 size={11} />
                                    Tautkan: {suggestedEmp.fullName}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={isRowBusy || sortedEmployees.length === 0}
                                  onClick={() => {
                                    setLinkingTargetUser(u);
                                    setLinkSearch(
                                      suggestedEmp?.fullName ||
                                        u.email.split('@')[0]?.replace(/[._]/g, ' ') ||
                                        ''
                                    );
                                    setSyncEmailOnLink(true);
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] border border-[#72C8F1]/40 text-[10px] font-bold hover:brightness-95 transition-colors disabled:opacity-50"
                                >
                                  <Link2 size={11} />
                                  Pilih Pegawai
                                </button>
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="px-3.5 sm:px-4 py-3 align-top text-slate-600 dark:text-slate-300 font-medium">
                          {isEditing && !isSelf ? (
                            <div className="flex flex-col gap-1.5 min-w-[145px]">
                              <select
                                value={editDraft.unitId}
                                disabled={isRowBusy}
                                onChange={(e) =>
                                  setEditDraft((prev) =>
                                    prev ? { ...prev, unitId: e.target.value } : prev
                                  )
                                }
                                className="px-2 py-1 bg-white dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                              >
                                {ATK_UNIT_OPTIONS.map((unitName) => (
                                  <option key={unitName} value={unitName}>
                                    {unitName}
                                  </option>
                                ))}
                              </select>
                              {editDraft.role === 'admin' && (
                                <select
                                  value={editDraft.atkRole === 'admin_unit' ? 'admin_unit' : 'admin_up'}
                                  disabled={isRowBusy}
                                  onChange={(e) =>
                                    setEditDraft((prev) =>
                                      prev ? { ...prev, atkRole: e.target.value as AtkRole } : prev
                                    )
                                  }
                                  className="px-2 py-1 bg-white dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                                >
                                  <option value="admin_up">Admin UP (Semua)</option>
                                  <option value="admin_unit">Admin Unit</option>
                                </select>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-0.5 whitespace-nowrap">
                              <span className="block">{u.unitId || 'UP Kapuas'}</span>
                              {u.role === 'admin' && (
                                <span className="text-[10px] font-semibold text-slate-400 block">
                                  {u.atkRole === 'admin_unit' ? 'Admin Unit Layanan' : 'Admin UP (Semua Unit)'}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-3.5 sm:px-4 py-3 align-top text-slate-500 dark:text-slate-400 capitalize whitespace-nowrap">
                          {isEditing ? (
                            <select
                              value={editDraft.themePreference}
                              disabled={isRowBusy}
                              onChange={(e) =>
                                setEditDraft((prev) =>
                                  prev
                                    ? { ...prev, themePreference: e.target.value as ThemeMode }
                                    : prev
                                )
                              }
                              className="px-2 py-1 bg-white dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                            >
                              <option value="light">Light</option>
                              <option value="dark">Dark</option>
                            </select>
                          ) : (
                            u.themePreference || 'light'
                          )}
                        </td>
                        <td className="px-3.5 sm:px-4 py-3 align-top whitespace-nowrap">
                          {isEditing && !isSelf ? (
                            <select
                              value={editDraft.role}
                              disabled={isRowBusy}
                              onChange={(e) => {
                                const nextRole = e.target.value as UserRole;
                                setEditDraft((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        role: nextRole,
                                        atkRole: resolveAtkRoleForUserRole(nextRole, prev.atkRole),
                                      }
                                    : prev
                                );
                              }}
                              className="px-2 py-1 bg-white dark:bg-[#0B172A] border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                            >
                              <option value="super_admin">Super Admin</option>
                              <option value="admin">Admin SDM</option>
                              <option value="viewer">Viewer</option>
                              <option value="employee">Pegawai</option>
                            </select>
                          ) : (
                            <span
                              className={cn(
                                'inline-flex px-2.5 py-1 rounded-md text-[11px] font-bold',
                                roleInfo.color
                              )}
                            >
                              {roleInfo.name}
                            </span>
                          )}
                        </td>
                        {isSuperAdmin && (
                          <td className="px-3.5 sm:px-4 py-3 align-top text-right whitespace-nowrap">
                            {isEditing ? (
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={() => void saveEditUser(u)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-xs transition-colors disabled:opacity-60"
                                >
                                  {savingEdit ? (
                                    <Loader2 size={12} className="animate-spin" />
                                  ) : (
                                    <Save size={12} />
                                  )}
                                  Simpan
                                </button>
                                <button
                                  type="button"
                                  disabled={isRowBusy}
                                  onClick={cancelEditUser}
                                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-bold transition-colors disabled:opacity-60"
                                >
                                  <X size={12} />
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={isRowBusy || isOtherBusy}
                                  onClick={() => startEditUser(u)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EAF6FC] hover:bg-[#D4ECFA] dark:bg-[#0072BC]/20 dark:hover:bg-[#0072BC]/35 text-[#0072BC] dark:text-[#72C8F1] border border-[#72C8F1]/40 text-[11px] font-bold transition-colors disabled:opacity-50"
                                  title="Edit akun pengguna"
                                >
                                  <Pencil size={12} />
                                  Edit
                                </button>
                                {!isSelf && (
                                  <button
                                    type="button"
                                    disabled={isRowBusy || isOtherBusy}
                                    onClick={() => {
                                      setRowActionError(null);
                                      setDeleteTargetUser(u);
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-300 border border-rose-200/80 dark:border-rose-800/60 text-[11px] font-bold transition-colors disabled:opacity-50"
                                    title="Hapus profil akun pengguna"
                                  >
                                    <Trash2 size={12} />
                                    Hapus
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      {isAdmin && <SimapAiAdminPanel />}

      {/* Modal Konfirmasi Hapus Akun Pengguna (Super Admin only) */}
      {isSuperAdmin && deleteTargetUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => {
            if (!deletingUid) setDeleteTargetUser(null);
          }}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-rose-700 to-rose-600 border-b-4 border-[#F9D423] px-6 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center text-white shrink-0">
                  <Trash2 size={18} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-white truncate">
                    Hapus Profil Akun SIMAP
                  </h3>
                  <p className="text-[11px] text-rose-100/90 truncate">
                    Tindakan ini akan mencabut hak akses pengguna
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={Boolean(deletingUid)}
                onClick={() => setDeleteTargetUser(null)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="p-3.5 rounded-xl bg-[#F4F8FB] dark:bg-[#0B172A] border border-slate-200/80 dark:border-slate-800 space-y-1 text-xs">
                <p className="font-extrabold text-[#173B65] dark:text-slate-100">
                  {deleteTargetUser.displayName || 'Tanpa Nama'}
                </p>
                <p className="text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                  {deleteTargetUser.email}
                </p>
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 pt-1">
                  Peran saat ini:{' '}
                  <span className="font-extrabold">
                    {(ROLE_LABELS[deleteTargetUser.role] || ROLE_LABELS.viewer).name}
                  </span>{' '}
                  · {deleteTargetUser.unitId || 'UP Kapuas'}
                </p>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Yakin ingin menghapus profil akun ini dari daftar pengguna SIMAP? Kredensial login di
                <strong> Firebase Authentication</strong> tetap perlu dihapus dari Firebase Console
                jika ingin memblokir email secara permanen.
              </p>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={Boolean(deletingUid)}
                  onClick={() => setDeleteTargetUser(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={Boolean(deletingUid)}
                  onClick={() => void confirmDeleteUser()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-60"
                >
                  {deletingUid === deleteTargetUser.uid ? (
                    <>
                      <Loader2 size={13} className="animate-spin" /> Menghapus...
                    </>
                  ) : (
                    <>
                      <Trash2 size={13} /> Ya, Hapus Akun
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tautkan Akun dengan Data Pegawai */}
      {isAdmin && linkingTargetUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => {
            if (!updatingUid) setLinkingTargetUser(null);
          }}
        >
          <div
            className="w-full max-w-xl bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-[#173B65] to-[#0072BC] border-b-4 border-[#F9D423] px-6 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center text-[#F9D423] shrink-0">
                  <Link2 size={18} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-white truncate">
                    Tautkan Akun ke Data Pegawai SIMAP
                  </h3>
                  <p className="text-[11px] text-sky-100/90 truncate">
                    Akun: {linkingTargetUser.displayName} ({linkingTargetUser.email})
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={Boolean(updatingUid)}
                onClick={() => setLinkingTargetUser(null)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="relative">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={linkSearch}
                  onChange={(e) => setLinkSearch(e.target.value)}
                  placeholder="Cari nama pegawai, NIP, email korporat, atau unit..."
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                />
              </div>

              <label className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#EAF6FC]/70 dark:bg-[#0072BC]/15 border border-[#72C8F1]/40 text-xs font-semibold text-[#173B65] dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncEmailOnLink}
                  onChange={(e) => setSyncEmailOnLink(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#0072BC] focus:ring-[#0072BC]"
                />
                <span>
                  Perbarui juga Email Korporat pada Data Pegawai menjadi{' '}
                  <strong className="font-mono">{linkingTargetUser.email}</strong>
                </span>
              </label>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {employees
                  .filter((emp) => {
                    const q = linkSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      emp.fullName.toLowerCase().includes(q) ||
                      (emp.nip || '').toLowerCase().includes(q) ||
                      (emp.emailKorporat || '').toLowerCase().includes(q) ||
                      (emp.unitPelaksana || '').toLowerCase().includes(q) ||
                      (emp.jabatanLengkap || '').toLowerCase().includes(q)
                    );
                  })
                  .slice(0, 30)
                  .map((emp) => {
                    const isCurrentlyLinked = linkingTargetUser.employeeId === emp.id;
                    return (
                      <div
                        key={emp.id}
                        className="p-3 flex items-center justify-between gap-3 hover:bg-[#EAF6FC]/50 dark:hover:bg-slate-800/60"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 truncate">
                            {emp.fullName}{' '}
                            <span className="font-mono text-[11px] font-semibold text-slate-400">
                              · {emp.nip}
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {emp.jabatanLengkap || '-'} · {emp.unitPelaksana}
                          </p>
                          <p className="text-[10px] font-mono text-slate-400 truncate">
                            Email di Data Pegawai: {emp.emailKorporat || '(Belum diisi)'}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={updatingUid === linkingTargetUser.uid}
                          onClick={() => handleLinkUserEmployee(linkingTargetUser, emp, syncEmailOnLink)}
                          className={cn(
                            'px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0 transition-colors disabled:opacity-50',
                            isCurrentlyLinked
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#0072BC] hover:bg-[#173B65] text-white'
                          )}
                        >
                          {isCurrentlyLinked ? 'Terhubung' : 'Pilih & Sinkronkan'}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah Akun Pengguna (Super Admin only) */}
      {isSuperAdmin && isCreateUserOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => {
            if (!creatingUser) setIsCreateUserOpen(false);
          }}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-[#173B65] to-[#0072BC] border-b-4 border-[#F9D423] px-6 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center text-[#F9D423]">
                  <UserPlus size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-white">Tambah Akun Pengguna SIMAP</h3>
                  <p className="text-[11px] text-sky-100/90">
                    Buat akun login baru dan tentukan hak aksesnya
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={creatingUser}
                onClick={() => setIsCreateUserOpen(false)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateUserAccount} className="p-6 space-y-4">
              {createUserError && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-300">
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span>{createUserError}</span>
                </div>
              )}

              {activeEmployeesError && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                  <AlertCircle size={14} className="shrink-0 mt-0.5" />
                  <span>{activeEmployeesError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Nama Pegawai / Tampilan <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-2.5">
                    {!manualNameInput && sortedEmployees.length === 0 && (
                      <button
                        type="button"
                        disabled={isEmployeesLoading}
                        onClick={() => void loadEmployeesFallback()}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 hover:underline disabled:opacity-50"
                      >
                        <RefreshCw size={10} className={isEmployeesLoading ? 'animate-spin' : ''} />
                        {isEmployeesLoading ? 'Memuat...' : 'Muat Ulang'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const nextManual = !manualNameInput;
                        setManualNameInput(nextManual);
                        if (nextManual) {
                          setNewUserEmployeeId('');
                        }
                      }}
                      className="text-[10px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
                    >
                      {manualNameInput ? 'Pilih dari Data Pegawai' : 'Input Manual'}
                    </button>
                  </div>
                </div>
                {!manualNameInput ? (
                  <select
                    required
                    value={newUserEmployeeId}
                    onChange={(e) => {
                      const empId = e.target.value;
                      if (empId === '__manual__') {
                        setManualNameInput(true);
                        setNewUserEmployeeId('');
                        return;
                      }
                      setNewUserEmployeeId(empId);
                      const chosen = sortedEmployees.find((emp) => emp.id === empId);
                      if (chosen) {
                        setNewUserName(chosen.fullName || '');
                        const empEmail = getEmployeeEmail(chosen);
                        if (empEmail) {
                          setNewUserEmail(empEmail);
                          setManualEmailInput(false);
                        } else {
                          setNewUserEmail('');
                          setManualEmailInput(true);
                        }
                        if (chosen.unitPelaksana) setNewUserUnit(chosen.unitPelaksana);
                      } else {
                        setNewUserName('');
                      }
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                  >
                    <option value="">
                      {isEmployeesLoading
                        ? '— Memuat Data Pegawai... —'
                        : sortedEmployees.length === 0
                        ? '— Belum ada Data Pegawai (klik Muat Ulang atau Input Manual) —'
                        : `— Pilih Nama Pegawai dari Data Pegawai (${sortedEmployees.length}) —`}
                    </option>
                    {sortedEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.fullName} — NIP {emp.nip} ({emp.unitPelaksana || 'UP Kapuas'})
                      </option>
                    ))}
                    <option value="__manual__">+ Input Nama Manual (Di Luar Data Pegawai)</option>
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="Contoh: Hardiyanto"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Email Pegawai (Login) <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-2.5">
                    {!manualEmailInput && employeeEmailOptions.length === 0 && (
                      <button
                        type="button"
                        disabled={isEmployeesLoading}
                        onClick={() => void loadEmployeesFallback()}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 hover:underline disabled:opacity-50"
                      >
                        <RefreshCw size={10} className={isEmployeesLoading ? 'animate-spin' : ''} />
                        {isEmployeesLoading ? 'Memuat...' : 'Muat Ulang'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setManualEmailInput((prev) => !prev)}
                      className="text-[10px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline"
                    >
                      {manualEmailInput ? 'Pilih dari Data Pegawai' : 'Input Manual'}
                    </button>
                  </div>
                </div>
                {!manualEmailInput ? (
                  <select
                    required
                    value={
                      employeeEmailOptions.some((opt) => opt.email === newUserEmail.trim().toLowerCase())
                        ? newUserEmail.trim().toLowerCase()
                        : ''
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__manual__') {
                        setManualEmailInput(true);
                        return;
                      }
                      setNewUserEmail(val);
                      const match = employeeEmailOptions.find((opt) => opt.email === val);
                      if (match) {
                        setNewUserEmployeeId(match.emp.id || '');
                        setNewUserName(match.emp.fullName || '');
                        setManualNameInput(false);
                        if (match.emp.unitPelaksana) setNewUserUnit(match.emp.unitPelaksana);
                      }
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                  >
                    <option value="">
                      {isEmployeesLoading
                        ? '— Memuat Email Pegawai... —'
                        : employeeEmailOptions.length === 0
                        ? '— Belum ada email di Data Pegawai (pilih Input Manual) —'
                        : `— Pilih Email Pegawai dari Data Pegawai (${employeeEmailOptions.length}) —`}
                    </option>
                    {employeeEmailOptions.map(({ emp, email, isRegistered }) => (
                      <option key={email} value={email}>
                        {email} — {emp.fullName}
                        {isRegistered ? ' (Sudah Terdaftar)' : ''}
                      </option>
                    ))}
                    <option value="__manual__">+ Input Email Manual</option>
                  </select>
                ) : (
                  <input
                    type="email"
                    required
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder="nama@plnnpupks.co.id"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Password <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showNewUserPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewUserPassword((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                    aria-label="Toggle password"
                  >
                    {showNewUserPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Peran Sistem
                  </label>
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                  >
                    <option value="admin">Admin SDM / Input Data</option>
                    <option value="viewer">Viewer / Eksekutif</option>
                    <option value="employee">Pegawai</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Unit Kerja
                  </label>
                  <select
                    value={newUserUnit}
                    onChange={(e) => setNewUserUnit(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                  >
                    {ATK_UNIT_OPTIONS.map((unitName) => (
                      <option key={unitName} value={unitName}>
                        {unitName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {newUserEmployeeId && (() => {
                const linked = sortedEmployees.find((emp) => emp.id === newUserEmployeeId);
                if (!linked) return null;
                return (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/50 text-[11px] text-emerald-800 dark:text-emerald-200 font-semibold">
                    <CheckCircle2 size={14} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span className="truncate">
                      Tertaut otomatis ke Data Pegawai: <strong>{linked.fullName}</strong> (NIP {linked.nip})
                    </span>
                  </div>
                );
              })()}

              {newUserRole === 'admin' && (
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Cakupan Pengelolaan ATK
                  </label>
                  <select
                    value={newUserAtkRole}
                    onChange={(e) => setNewUserAtkRole(e.target.value as AtkRole)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
                  >
                    <option value="admin_up">Admin UP Kapuas (Semua Unit)</option>
                    <option value="admin_unit">Admin Unit Layanan ({newUserUnit})</option>
                  </select>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={creatingUser}
                  onClick={() => setIsCreateUserOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#005E9D] text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-60"
                >
                  {creatingUser ? (
                    <>
                      <Loader2 size={14} className="animate-spin" /> Membuat Akun...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={14} /> Buat Akun
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {isSuperAdmin && (
        <BulkRegisterEmployeesModal
          isOpen={isBulkRegisterOpen}
          onClose={() => setIsBulkRegisterOpen(false)}
          employees={sortedEmployees}
          usersList={usersList}
          onAccountsCreated={(newUsers, updatedLinks) => {
            setUsersList((prev) => {
              const linkMap = new Map<
                string,
                { uid: string; employeeId: string; unitId: string }
              >(updatedLinks.map((l) => [l.uid, l]));
              const updatedExisting = prev.map((u) => {
                const link = linkMap.get(u.uid);
                return link
                  ? { ...u, employeeId: link.employeeId, unitId: link.unitId }
                  : u;
              });
              const existingUids = new Set(updatedExisting.map((u) => u.uid));
              const merged = [
                ...updatedExisting,
                ...newUsers.filter((nu) => !existingUids.has(nu.uid)),
              ];
              return merged.sort((a, b) => (a.email || '').localeCompare(b.email || ''));
            });
            if (newUsers.length > 0 || updatedLinks.length > 0) {
              setSavedNotice(
                `Registrasi massal selesai: ${newUsers.length} akun pegawai baru dibuat, ${updatedLinks.length} akun ditautkan.`
              );
              setTimeout(() => setSavedNotice(null), 6000);
            }
          }}
        />
      )}
    </div>
  );
};

export default SettingsView;
