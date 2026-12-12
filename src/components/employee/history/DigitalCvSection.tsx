import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileDown,
  FileText,
  Loader2,
  Printer,
  RefreshCw,
  Shield,
  SlidersHorizontal,
  User as UserIcon,
} from 'lucide-react';
import { CV_PRESETS } from '../../../data/employeeHistoryConstants';
import { resolveEmployeeLifecycleStatus } from '../../../data/orgUnits';
import {
  buildCvFileName,
  downloadEmployeeCvPdf,
  downloadEmployeeCvWord,
  printEmployeeCv,
  resolveEmployeePhotoDataUrl,
} from '../../../lib/employeeCvExport';
import {
  buildProfessionalProfileSummary,
  computeEvaluationSummary,
  formatDateId,
  getCurrentGradeRecord,
  getHighestEducationRecord,
  hasTrainingCertificate,
  isTrainingPassed,
  sortEducationsChronological,
  sortEvaluationsChronological,
  sortGradesDesc,
  sortPositionsDesc,
  sortTrainingsDesc,
} from '../../../lib/employeeHistoryUtils';
import { calculateAge, calculatePositionTenure, calculateTenure, cn } from '../../../lib/utils';
import {
  CvPresetType,
  CvSectionConfig,
  Employee,
  EmployeeEducationHistory,
  EmployeeEvaluationHistory,
  EmployeeGradeHistory,
  EmployeePositionHistory,
  EmployeeTrainingHistory,
} from '../../../types';
import { StoredImage } from '../../common/StoredFileUI';

interface DigitalCvSectionProps {
  employee: Employee;
  educations: EmployeeEducationHistory[];
  trainings: EmployeeTrainingHistory[];
  evaluations: EmployeeEvaluationHistory[];
  positions: EmployeePositionHistory[];
  grades: EmployeeGradeHistory[];
  canViewEvaluations: boolean;
  onLogCvExport?: (employee: Employee, formatLabel: string, presetLabel: string) => Promise<void>;
}

const DigitalCvSection: React.FC<DigitalCvSectionProps> = ({
  employee,
  educations,
  trainings,
  evaluations,
  positions,
  grades,
  canViewEvaluations,
  onLogCvExport,
}) => {
  const [config, setConfig] = useState<CvSectionConfig>(() => ({
    ...CV_PRESETS[0].config,
    includePenilaian: canViewEvaluations ? CV_PRESETS[0].config.includePenilaian : false,
  }));
  const manualEvalToggleRef = useRef(false);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'regen' | 'pdf' | 'word' | 'print' | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!canViewEvaluations) {
      setConfig((prev) => (prev.includePenilaian ? { ...prev, includePenilaian: false } : prev));
    } else if (!manualEvalToggleRef.current && config.preset === 'lengkap') {
      setConfig((prev) => (!prev.includePenilaian ? { ...prev, includePenilaian: true } : prev));
    }
  }, [canViewEvaluations, config.preset]);

  useEffect(() => {
    let active = true;
    resolveEmployeePhotoDataUrl(employee.photoUrl).then((url) => {
      if (active) setPhotoDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [employee.photoUrl]);

  const activePresetMeta = useMemo(
    () => CV_PRESETS.find((p) => p.id === config.preset) || CV_PRESETS[0],
    [config.preset]
  );

  const familyMembers = useMemo(
    () => (Array.isArray(employee.familyMembers) ? employee.familyMembers : []),
    [employee.familyMembers]
  );
  const sortedEdus = useMemo(() => sortEducationsChronological(educations), [educations]);
  const highestEdu = useMemo(() => getHighestEducationRecord(educations), [educations]);
  const sortedTrainingsAll = useMemo(() => sortTrainingsDesc(trainings), [trainings]);
  const visibleTrainings = useMemo(
    () =>
      config.maxTrainings && config.maxTrainings > 0
        ? sortedTrainingsAll.slice(0, config.maxTrainings)
        : sortedTrainingsAll,
    [sortedTrainingsAll, config.maxTrainings]
  );
  const trainingStats = useMemo(
    () => ({
      passed: sortedTrainingsAll.filter((t) => isTrainingPassed(t.kelulusan, t.statusRealisasi)).length,
      certified: sortedTrainingsAll.filter(hasTrainingCertificate).length,
    }),
    [sortedTrainingsAll]
  );

  const sortedPositions = useMemo(() => sortPositionsDesc(positions), [positions]);
  const sortedGrades = useMemo(() => sortGradesDesc(grades), [grades]);
  const currentGrade = useMemo(() => getCurrentGradeRecord(grades), [grades]);
  const sortedEvals = useMemo(
    () =>
      canViewEvaluations && config.includePenilaian
        ? sortEvaluationsChronological(evaluations, 'desc')
        : [],
    [canViewEvaluations, config.includePenilaian, evaluations]
  );
  const evalSummary = useMemo(() => computeEvaluationSummary(sortedEvals), [sortedEvals]);

  const profileSummary = useMemo(
    () =>
      buildProfessionalProfileSummary({
        employee,
        educations,
        trainings,
        positions,
        grades,
      }),
    [employee, educations, trainings, positions, grades]
  );

  const activeGradeDisplay =
    currentGrade?.gradeBaru || currentGrade?.grade || employee.personGrade || '-';
  const lifecycleStatus = resolveEmployeeLifecycleStatus(employee);
  const placementLabel =
    lifecycleStatus === 'Pensiun'
      ? 'Pensiun / Purna Tugas'
      : lifecycleStatus === 'Mutasi Keluar'
      ? `Mutasi Keluar${employee.externalEntity ? ` (${employee.externalEntity})` : ''}`
      : 'Aktif Bertugas';
  const employeeAge = calculateAge(employee.tanggalLahir);
  const tenureLabel = calculateTenure(employee.tanggalPengangkatan);
  const positionTenureLabel =
    calculatePositionTenure(employee.tanggalMulaiJabatan) || employee.masaJabatan || '-';

  const handleSelectPreset = (presetId: CvPresetType) => {
    const found = CV_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    manualEvalToggleRef.current = false;
    setConfig({
      ...found.config,
      includePenilaian: canViewEvaluations ? found.config.includePenilaian : false,
    });
  };

  const toggleField = (key: keyof CvSectionConfig) => {
    if (key === 'includePenilaian') {
      if (!canViewEvaluations) return;
      manualEvalToggleRef.current = true;
    }
    setConfig((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const ensurePhotoReady = async () => {
    if (!config.includePhoto || !employee.photoUrl) return null;
    if (photoDataUrl) return photoDataUrl;
    const resolved = await resolveEmployeePhotoDataUrl(employee.photoUrl);
    setPhotoDataUrl(resolved);
    return resolved;
  };

  const handleRegenerate = async () => {
    setBusyAction('regen');
    try {
      const url = await resolveEmployeePhotoDataUrl(employee.photoUrl);
      setPhotoDataUrl(url);
      setStatusMessage(
        `CV Digital disinkronkan dengan data terkini NIP ${employee.nip} (${activePresetMeta.label}).`
      );
      setTimeout(() => setStatusMessage(null), 4000);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadPdf = async () => {
    setBusyAction('pdf');
    try {
      const resolvedPhoto = await ensurePhotoReady();
      downloadEmployeeCvPdf({
        employee,
        educations,
        trainings,
        evaluations,
        positions,
        grades,
        config,
        canViewEvaluations,
        photoDataUrl: resolvedPhoto,
      });
      await onLogCvExport?.(employee, 'PDF', activePresetMeta.label);
      setStatusMessage(`Berhasil mengunduh ${buildCvFileName(employee, 'pdf')}`);
      setTimeout(() => setStatusMessage(null), 4000);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadWord = async () => {
    setBusyAction('word');
    try {
      const resolvedPhoto = await ensurePhotoReady();
      downloadEmployeeCvWord({
        employee,
        educations,
        trainings,
        evaluations,
        positions,
        grades,
        config,
        canViewEvaluations,
        photoDataUrl: resolvedPhoto,
      });
      await onLogCvExport?.(employee, 'Word (.doc)', activePresetMeta.label);
      setStatusMessage(`Berhasil mengunduh ${buildCvFileName(employee, 'doc')}`);
      setTimeout(() => setStatusMessage(null), 4000);
    } finally {
      setBusyAction(null);
    }
  };

  const handlePrint = async () => {
    setBusyAction('print');
    try {
      const resolvedPhoto = await ensurePhotoReady();
      printEmployeeCv({
        employee,
        educations,
        trainings,
        evaluations,
        positions,
        grades,
        config,
        canViewEvaluations,
        photoDataUrl: resolvedPhoto,
      });
      await onLogCvExport?.(employee, 'Cetak A4', activePresetMeta.label);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Toolbar */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#F8FBFD] dark:bg-slate-800/60 border border-[#D5EAF7] dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <FileText size={17} className="text-[#0072BC] dark:text-[#72C8F1]" />
            <h4 className="text-sm font-black text-[#173B65] dark:text-white">
              Generator CV / Daftar Riwayat Hidup Digital Lengkap
            </h4>
          </div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Format file PDF resmi:{' '}
            <span className="font-mono font-bold text-[#173B65] dark:text-slate-200">
              {buildCvFileName(employee, 'pdf')}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleRegenerate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-200 hover:border-[#0072BC] disabled:opacity-50"
          >
            {busyAction === 'regen' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            Generate Ulang CV
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleDownloadWord}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#0E1A2E] border border-[#0072BC]/40 text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] hover:bg-[#EAF6FC] disabled:opacity-50"
          >
            {busyAction === 'word' ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />}
            Download CV Word
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#173B65] hover:bg-[#0f2947] text-white text-xs font-bold disabled:opacity-50"
          >
            {busyAction === 'print' ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />}
            Cetak CV
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold shadow-xs disabled:opacity-50"
          >
            {busyAction === 'pdf' ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            Download CV PDF
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Template Selector + Section & Privacy Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-4 space-y-5">
          {/* 5 Preset Templates */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1A2E] space-y-3">
            <h5 className="text-xs font-extrabold uppercase tracking-wider text-[#173B65] dark:text-slate-100">
              1. Pilih Template CV
            </h5>
            <div className="space-y-2">
              {CV_PRESETS.map((preset) => {
                const selected = config.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    className={cn(
                      'w-full text-left p-3 rounded-xl border transition-all',
                      selected
                        ? 'bg-[#EAF6FC] dark:bg-[#0072BC]/20 border-[#0072BC] dark:border-[#72C8F1]'
                        : 'bg-[#F8FBFD] dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 hover:border-[#0072BC]/40'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#173B65] dark:text-white">
                        {preset.label}
                      </span>
                      {selected && (
                        <span className="px-2 py-0.5 rounded bg-[#0072BC] text-white text-[9px] font-black uppercase">
                          Aktif
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section & Privacy Controls */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1A2E] space-y-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal size={14} className="text-[#0072BC]" />
              <h5 className="text-xs font-extrabold uppercase tracking-wider text-[#173B65] dark:text-slate-100">
                2. Bagian &amp; Privasi Konten CV
              </h5>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2 text-xs">
              {(
                [
                  ['includePhoto', 'Tampilkan Foto Pegawai'],
                  ['includeProfilProfesional', 'Profil Profesional (Ringkasan)'],
                  ['includeDataPribadi', 'Data Pribadi Pegawai'],
                  ['includeDataKeluarga', `Data Keluarga (${familyMembers.length})`],
                  ['includeDataKepegawaian', 'Data Kepegawaian Lengkap'],
                  ['includePendidikan', `History Pendidikan (${educations.length})`],
                  ['includeJabatan', `History Jabatan (${positions.length})`],
                  ['includeGrade', `History Grade (${grades.length})`],
                  ['includePelatihan', `History Pelatihan (${trainings.length})`],
                  ['includeSertifikasi', `Sertifikasi Kompetensi (${employee.certifications?.length || 0})`],
                  ['includeIdentitasLegal', 'Identitas Legal (KTP, NPWP, BPJS, KPS)'],
                  ['includeKontakPribadi', 'Email Korporat & No. Telepon'],
                  ['includeAlamatTtl', 'Tanggal Lahir & Alamat Domisili'],
                ] as Array<[keyof CvSectionConfig, string]>
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/50 cursor-pointer hover:bg-[#EAF6FC]/60"
                >
                  <span className="font-semibold text-[#173B65] dark:text-slate-200">{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(config[key])}
                    onChange={() => toggleField(key)}
                    className="rounded border-slate-300 text-[#0072BC]"
                  />
                </label>
              ))}

              {canViewEvaluations && (
                <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 cursor-pointer">
                  <span className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <Shield size={13} />
                    History Penilaian Semester ({evaluations.length})
                  </span>
                  <input
                    type="checkbox"
                    checked={config.includePenilaian}
                    onChange={() => toggleField('includePenilaian')}
                    className="rounded border-amber-400 text-[#0072BC]"
                  />
                </label>
              )}
            </div>
          </div>
        </div>

        {/* Live A4 Document Preview */}
        <div className="xl:col-span-8">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/80 p-3 sm:p-5 overflow-x-auto">
            <div className="bg-white text-slate-900 rounded-xl shadow-lg border border-slate-200 p-5 sm:p-7 space-y-5 min-w-[600px]">
              {/* Header Banner */}
              <div className="rounded-xl bg-gradient-to-br from-[#173B65] to-[#0072BC] text-white p-5 border-b-4 border-[#F9D423] flex items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <p className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#F9D423]">
                    DAFTAR RIWAYAT HIDUP DIGITAL · PT PLN NUSANTARA POWER UP KAPUAS
                  </p>
                  <h3 className="text-xl font-black tracking-tight leading-tight">
                    {employee.fullName}
                  </h3>
                  <p className="text-xs font-semibold text-[#EAF6FC]">
                    {employee.jabatanLengkap || '-'} · {employee.unitPelaksana || '-'}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="px-2 py-0.5 rounded bg-white/15 text-[10px] font-bold">
                      NIP: {employee.nip}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white/15 text-[10px] font-bold">
                      {employee.status}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white/15 text-[10px] font-bold">
                      Person Grade: {activeGradeDisplay}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white/15 text-[10px] font-bold">
                      Masa Kerja: {tenureLabel}
                    </span>
                  </div>
                </div>

                {config.includePhoto && (
                  <div className="w-20 h-24 rounded-lg border-2 border-[#F9D423] bg-white overflow-hidden shrink-0 flex items-center justify-center">
                    {employee.photoUrl ? (
                      <StoredImage
                        src={employee.photoUrl}
                        alt={employee.fullName}
                        className="w-full h-full object-cover"
                        fallback={<UserIcon size={32} className="text-[#173B65]/40" />}
                      />
                    ) : (
                      <UserIcon size={32} className="text-[#173B65]/40" />
                    )}
                  </div>
                )}
              </div>

              {/* Profil Profesional */}
              {config.includeProfilProfesional && (
                <section className="space-y-2">
                  <div className="flex items-center gap-2 border-b border-[#D5EAF7] pb-1">
                    <span className="w-1.5 h-4 rounded-xs bg-[#0072BC]" />
                    <h4 className="text-xs font-black uppercase text-[#173B65] tracking-wider">
                      Profil Profesional
                    </h4>
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-700 bg-[#F8FBFD] border border-[#D5EAF7] border-l-4 border-l-[#0072BC] rounded-lg p-3">
                    {profileSummary}
                  </p>
                </section>
              )}

              {/* Data Pribadi */}
              {config.includeDataPribadi && (
                <section className="space-y-2">
                  <div className="flex items-center gap-2 border-b border-[#D5EAF7] pb-1">
                    <span className="w-1.5 h-4 rounded-xs bg-[#0072BC]" />
                    <h4 className="text-xs font-black uppercase text-[#173B65] tracking-wider">
                      Data Pribadi &amp; Identitas Legal
                    </h4>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] bg-slate-50/80 p-3 rounded-lg border border-slate-200">
                    <div><span className="text-slate-500 font-semibold">Nama Lengkap:</span> <strong>{employee.fullName || '-'}</strong></div>
                    <div><span className="text-slate-500 font-semibold">NIP:</span> <strong>{employee.nip || '-'}</strong></div>
                    <div><span className="text-slate-500 font-semibold">Jenis Kelamin:</span> <strong>{employee.jenisKelamin || '-'}</strong></div>
                    <div><span className="text-slate-500 font-semibold">Agama:</span> <strong>{employee.agama || '-'}</strong></div>
                    <div>
                      <span className="text-slate-500 font-semibold">Pendidikan Terakhir:</span>{' '}
                      <strong>{highestEdu ? `${highestEdu.jenjangPendidikan} ${highestEdu.jurusan || ''}` : employee.pendidikanTerakhir || '-'}</strong>
                    </div>
                    {config.includeAlamatTtl && (
                      <div>
                        <span className="text-slate-500 font-semibold">Tgl Lahir / Usia:</span>{' '}
                        <strong>
                          {formatDateId(employee.tanggalLahir)}
                          {employeeAge > 0 ? ` (${employeeAge} Thn)` : ''}
                        </strong>
                      </div>
                    )}
                    {config.includeKontakPribadi && (
                      <>
                        <div><span className="text-slate-500 font-semibold">Email Korporat:</span> <strong>{employee.emailKorporat || '-'}</strong></div>
                        <div><span className="text-slate-500 font-semibold">No. Telepon:</span> <strong>{employee.noTelepon || '-'}</strong></div>
                      </>
                    )}
                    {config.includeAlamatTtl && (
                      <div className="col-span-2">
                        <span className="text-slate-500 font-semibold">Alamat Domisili:</span> <strong>{employee.alamatLengkap || '-'}</strong>
                      </div>
                    )}
                    {config.includeIdentitasLegal && (
                      <>
                        <div><span className="text-slate-500 font-semibold">Nomor KTP (NIK):</span> <strong className="font-mono">{employee.noKTP || '-'}</strong></div>
                        <div><span className="text-slate-500 font-semibold">Nomor NPWP:</span> <strong className="font-mono">{employee.noNPWP || '-'}</strong></div>
                        <div><span className="text-slate-500 font-semibold">BPJS Kesehatan:</span> <strong className="font-mono">{employee.noBPJSKesehatan || '-'}</strong></div>
                        <div><span className="text-slate-500 font-semibold">BPJS Ketenagakerjaan:</span> <strong className="font-mono">{employee.noBPJSKetenagakerjaan || '-'}</strong></div>
                        <div><span className="text-slate-500 font-semibold">Nomor KPS Pegawai:</span> <strong className="font-mono">{employee.noKPS || '-'}</strong></div>
                      </>
                    )}
                  </div>
                </section>
              )}

              {/* Data Keluarga */}
              {config.includeDataKeluarga && (
                <section className="space-y-2">
                  <div className="flex items-center justify-between border-b border-[#D5EAF7] pb-1">
                    <div className="flex items-center gap-2">
                      <span className="w-1.5 h-4 rounded-xs bg-[#0072BC]" />
                      <h4 className="text-xs font-black uppercase text-[#173B65] tracking-wider">
                        Data Keluarga &amp; Jaminan Kesehatan
                      </h4>
                    </div>
                    <span className="text-[10px] font-bold text-[#0072BC] bg-[#EAF6FC] px-2 py-0.5 rounded-full">
                      {familyMembers.length} Anggota
                    </span>
                  </div>
                  {familyMembers.length === 0 ? (
                    <p className="text-[11px] text-slate-400 italic">Belum ada data anggota keluarga yang tercatat.</p>
                  ) : (
                    <table className="w-full text-[10.5px] border-collapse">
                      <thead>
                        <tr className="bg-[#173B65] text-white text-left">
                          <th className="p-1.5">No</th>
                          <th className="p-1.5">Nama Anggota Keluarga</th>
                          <th className="p-1.5">Hubungan</th>
                          <th className="p-1.5">Gender</th>
                          <th className="p-1.5">Tgl Lahir / Usia</th>
                          <th className="p-1.5">Jaminan</th>
                          <th className="p-1.5">No. KPS</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {familyMembers.map((m, idx) => {
                          const mAge = calculateAge(m.tanggalLahir);
                          return (
                            <tr key={m.id || idx}>
                              <td className="p-1.5">{idx + 1}</td>
                              <td className="p-1.5 font-bold">{m.nama}</td>
                              <td className="p-1.5">{m.hubunganKeluarga}</td>
                              <td className="p-1.5">{m.jenisKelamin}</td>
                              <td className="p-1.5">
                                {formatDateId(m.tanggalLahir)}
                                {mAge > 0 ? ` (${mAge} Thn)` : ''}
                              </td>
                              <td className="p-1.5">
                                <span
                                  className={cn(
                                    'px-1.5 py-0.5 rounded text-[9px] font-bold',
                                    m.jaminanKesehatan === 'Dijamin'
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : 'bg-slate-200 text-slate-600'
                                  )}
                                >
                                  {m.jaminanKesehatan}
                                </span>
                              </td>
                              <td className="p-1.5 font-mono">{m.noKPS || '-'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </section>
              )}

              {/* Data Kepegawaian */}
              {config.includeDataKepegawaian && (
                <section className="space-y-2">
                  <div className="flex items-center gap-2 border-b border-[#D5EAF7] pb-1">
                    <span className="w-1.5 h-4 rounded-xs bg-[#0072BC]" />
                    <h4 className="text-xs font-black uppercase text-[#173B65] tracking-wider">
                      Data Kepegawaian &amp; Organisasi
                    </h4>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] bg-slate-50/80 p-3 rounded-lg border border-slate-200">
                    <div><span className="text-slate-500 font-semibold">Perusahaan:</span> <strong>{employee.perusahaan || '-'}</strong></div>
                    <div><span className="text-slate-500 font-semibold">Status Pegawai:</span> <strong>{employee.status || '-'}</strong></div>
                    <div><span className="text-slate-500 font-semibold">Unit Pelaksana:</span> <strong>{employee.unitPelaksana || '-'}</strong></div>
                    <div><span className="text-slate-500 font-semibold">Bidang / Sub Unit:</span> <strong>{employee.bidang || employee.subUnit || '-'}</strong></div>
                    <div><span className="text-slate-500 font-semibold">Jabatan Saat Ini:</span> <strong>{employee.jabatanLengkap || '-'}</strong></div>
                    <div>
                      <span className="text-slate-500 font-semibold">Atasan Langsung:</span>{' '}
                      <strong>
                        {employee.atasanNama
                          ? employee.atasanJabatan
                            ? `${employee.atasanNama} (${employee.atasanJabatan})`
                            : employee.atasanNama
                          : '-'}
                      </strong>
                    </div>
                    <div><span className="text-slate-500 font-semibold">Person / Position Grade:</span> <strong>{activeGradeDisplay} / {employee.positionGrade || '-'}</strong></div>
                    <div><span className="text-slate-500 font-semibold">Status Penempatan:</span> <strong>{placementLabel}</strong></div>
                    <div><span className="text-slate-500 font-semibold">Tanggal Masuk:</span> <strong>{formatDateId(employee.tanggalMasuk)}</strong></div>
                    <div><span className="text-slate-500 font-semibold">Tanggal Calon Pegawai:</span> <strong>{formatDateId(employee.tanggalCalonPegawai)}</strong></div>
                    <div><span className="text-slate-500 font-semibold">Tanggal Pengangkatan:</span> <strong>{formatDateId(employee.tanggalPengangkatan)}</strong></div>
                    <div><span className="text-slate-500 font-semibold">Masa Kerja:</span> <strong>{tenureLabel}</strong></div>
                    <div><span className="text-slate-500 font-semibold">Mulai Jabatan:</span> <strong>{formatDateId(employee.tanggalMulaiJabatan)}</strong></div>
                    <div><span className="text-slate-500 font-semibold">Masa Jabatan:</span> <strong>{positionTenureLabel}</strong></div>
                    <div><span className="text-slate-500 font-semibold">Tgl Pensiun Normal:</span> <strong>{formatDateId(employee.tanggalPensiunNormal)}</strong></div>
                    <div><span className="text-slate-500 font-semibold">Tgl Berakhir Bekerja:</span> <strong>{formatDateId(employee.tanggalBerakhirBekerja)}</strong></div>
                  </div>
                </section>
              )}

              {/* Pendidikan */}
              {config.includePendidikan && (
                <section className="space-y-2">
                  <div className="flex items-center justify-between border-b border-[#D5EAF7] pb-1">
                    <div className="flex items-center gap-2">
                      <span className="w-1.5 h-4 rounded-xs bg-[#0072BC]" />
                      <h4 className="text-xs font-black uppercase text-[#173B65] tracking-wider">
                        History Pendidikan Formal
                      </h4>
                    </div>
                    <span className="text-[10px] font-bold text-[#0072BC] bg-[#EAF6FC] px-2 py-0.5 rounded-full">
                      {sortedEdus.length} Rekaman
                    </span>
                  </div>
                  {sortedEdus.length === 0 ? (
                    <p className="text-[11px] text-slate-400 italic">Belum ada history pendidikan formal tercatat.</p>
                  ) : (
                    <table className="w-full text-[10.5px] border-collapse">
                      <thead>
                        <tr className="bg-[#173B65] text-white text-left">
                          <th className="p-1.5">Jenjang</th>
                          <th className="p-1.5">Institusi &amp; Lokasi</th>
                          <th className="p-1.5">Jurusan</th>
                          <th className="p-1.5">Periode</th>
                          <th className="p-1.5">Gelar</th>
                          <th className="p-1.5">Status / No. Ijazah</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {sortedEdus.map((ed) => (
                          <tr key={ed.id || ed.recordId}>
                            <td className="p-1.5 font-bold">{ed.jenjangPendidikan}</td>
                            <td className="p-1.5">
                              <div className="font-semibold">{ed.namaInstitusi}</div>
                              {ed.kotaLokasi && <div className="text-[9.5px] text-slate-500">{ed.kotaLokasi}</div>}
                            </td>
                            <td className="p-1.5">{ed.jurusan || '-'}</td>
                            <td className="p-1.5">{ed.tahunMasuk}–{ed.tahunLulus || 'Sekarang'}</td>
                            <td className="p-1.5">{ed.gelarPendidikan || '-'}</td>
                            <td className="p-1.5">
                              <div className="font-semibold">{ed.statusPendidikan || 'Lulus'}</div>
                              {ed.nomorIjazah && <div className="text-[9.5px] font-mono text-slate-500">{ed.nomorIjazah}</div>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </section>
              )}

              {/* Jabatan */}
              {config.includeJabatan && (
                <section className="space-y-2">
                  <div className="flex items-center justify-between border-b border-[#D5EAF7] pb-1">
                    <div className="flex items-center gap-2">
                      <span className="w-1.5 h-4 rounded-xs bg-[#0072BC]" />
                      <h4 className="text-xs font-black uppercase text-[#173B65] tracking-wider">
                        History Jabatan &amp; Penugasan
                      </h4>
                    </div>
                    <span className="text-[10px] font-bold text-[#0072BC] bg-[#EAF6FC] px-2 py-0.5 rounded-full">
                      {sortedPositions.length} Jabatan
                    </span>
                  </div>
                  {sortedPositions.length === 0 ? (
                    <p className="text-[11px] text-slate-400 italic">Belum ada history jabatan tercatat.</p>
                  ) : (
                    <table className="w-full text-[10.5px] border-collapse">
                      <thead>
                        <tr className="bg-[#173B65] text-white text-left">
                          <th className="p-1.5">Jabatan</th>
                          <th className="p-1.5">Unit / Bidang / Lokasi</th>
                          <th className="p-1.5">Periode &amp; Atasan</th>
                          <th className="p-1.5">Perubahan</th>
                          <th className="p-1.5">No. &amp; Tgl SK</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {sortedPositions.map((p) => (
                          <tr key={p.id || p.recordId}>
                            <td className="p-1.5">
                              <div className="font-bold">
                                {p.jabatan}
                                {(p.isActivePosition || !p.tanggalSelesai) && (
                                  <span className="ml-1 px-1 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[9px]">AKTIF</span>
                                )}
                              </div>
                              {p.levelJabatan && <div className="text-[9.5px] text-slate-500">Level: {p.levelJabatan}</div>}
                            </td>
                            <td className="p-1.5">
                              <div>{p.unitKerja}</div>
                              {(p.bidang || p.subbidang) && (
                                <div className="text-[9.5px] text-slate-500">
                                  {[p.bidang, p.subbidang].filter(Boolean).join(' · ')}
                                </div>
                              )}
                              {p.lokasiPembangkit && <div className="text-[9.5px] text-slate-500">{p.lokasiPembangkit}</div>}
                            </td>
                            <td className="p-1.5">
                              <div>{formatDateId(p.tanggalMulai)} – {p.tanggalSelesai ? formatDateId(p.tanggalSelesai) : 'Sekarang'}</div>
                              {p.atasanLangsung && <div className="text-[9.5px] text-slate-500">Atasan: {p.atasanLangsung}</div>}
                            </td>
                            <td className="p-1.5">{p.jenisPerubahan}</td>
                            <td className="p-1.5">
                              <div className="font-mono text-[10px]">{p.nomorSk || '-'}</div>
                              {p.tanggalSk && <div className="text-[9.5px] text-slate-500">Tgl: {formatDateId(p.tanggalSk)}</div>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </section>
              )}

              {/* Grade */}
              {config.includeGrade && (
                <section className="space-y-2">
                  <div className="flex items-center justify-between border-b border-[#D5EAF7] pb-1">
                    <div className="flex items-center gap-2">
                      <span className="w-1.5 h-4 rounded-xs bg-[#0072BC]" />
                      <h4 className="text-xs font-black uppercase text-[#173B65] tracking-wider">
                        History Grade Pegawai
                      </h4>
                    </div>
                    <span className="text-[10px] font-bold text-[#0072BC] bg-[#EAF6FC] px-2 py-0.5 rounded-full">
                      {sortedGrades.length} Perubahan
                    </span>
                  </div>
                  {sortedGrades.length === 0 ? (
                    <p className="text-[11px] text-slate-400 italic">Belum ada history grade tercatat.</p>
                  ) : (
                    <table className="w-full text-[10.5px] border-collapse">
                      <thead>
                        <tr className="bg-[#173B65] text-white text-left">
                          <th className="p-1.5">Grade Baru</th>
                          <th className="p-1.5">Sebelumnya</th>
                          <th className="p-1.5">Efektif</th>
                          <th className="p-1.5">Jenis Perubahan</th>
                          <th className="p-1.5">No. SK &amp; Keterangan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {sortedGrades.map((g) => (
                          <tr key={g.id || g.recordId}>
                            <td className="p-1.5 font-bold">
                              {g.gradeBaru || g.grade}
                              {g.isCurrentGrade && (
                                <span className="ml-1 px-1 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[9px]">SAAT INI</span>
                              )}
                            </td>
                            <td className="p-1.5">{g.gradeSebelumnya || '-'}</td>
                            <td className="p-1.5">{formatDateId(g.tanggalEfektif)}</td>
                            <td className="p-1.5">{g.jenisPerubahan}</td>
                            <td className="p-1.5">
                              <div className="font-mono text-[10px]">{g.nomorSk || '-'}</div>
                              {g.keterangan && <div className="text-[9.5px] text-slate-500">{g.keterangan}</div>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </section>
              )}

              {/* Pelatihan */}
              {config.includePelatihan && (
                <section className="space-y-2">
                  <div className="flex items-center justify-between border-b border-[#D5EAF7] pb-1">
                    <div className="flex items-center gap-2">
                      <span className="w-1.5 h-4 rounded-xs bg-[#0072BC]" />
                      <h4 className="text-xs font-black uppercase text-[#173B65] tracking-wider">
                        History Pelatihan / Pembelajaran
                      </h4>
                    </div>
                    <span className="text-[10px] font-bold text-[#0072BC] bg-[#EAF6FC] px-2 py-0.5 rounded-full">
                      {sortedTrainingsAll.length} Program · {trainingStats.passed} Lulus · {trainingStats.certified} Bersertifikat
                    </span>
                  </div>
                  {visibleTrainings.length === 0 ? (
                    <p className="text-[11px] text-slate-400 italic">Belum ada history pelatihan tercatat.</p>
                  ) : (
                    <table className="w-full text-[10.5px] border-collapse">
                      <thead>
                        <tr className="bg-[#173B65] text-white text-left">
                          <th className="p-1.5">Kode</th>
                          <th className="p-1.5">Nama Judul &amp; Jenis</th>
                          <th className="p-1.5">UPDL / Penyelenggara</th>
                          <th className="p-1.5">Periode</th>
                          <th className="p-1.5">Hadir / Nilai</th>
                          <th className="p-1.5">Kelulusan &amp; Sertifikat</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {visibleTrainings.map((t) => (
                          <tr key={t.id || t.recordId}>
                            <td className="p-1.5 font-mono">{t.kodeJudul || '-'}</td>
                            <td className="p-1.5">
                              <div className="font-bold">{t.namaJudul}</div>
                              {t.jnspermintaandiklat && <div className="text-[9.5px] text-slate-500">{t.jnspermintaandiklat}</div>}
                            </td>
                            <td className="p-1.5">
                              <div>{t.updl || '-'}</div>
                              {t.jnspenyelenggaraandiklat && <div className="text-[9.5px] text-slate-500">{t.jnspenyelenggaraandiklat}</div>}
                            </td>
                            <td className="p-1.5">
                              <div>{formatDateId(t.rTglMulai || t.tglPenyelesaian)}</div>
                              {t.rTglSelesai && t.rTglSelesai !== t.rTglMulai && (
                                <div className="text-[9.5px] text-slate-500">s.d. {formatDateId(t.rTglSelesai)}</div>
                              )}
                            </td>
                            <td className="p-1.5">
                              {t.kehadiran && <div className="text-[9.5px] text-slate-500">Hadir: {t.kehadiran}</div>}
                              <div className="font-semibold">
                                {t.nilai || '-'}
                                {t.gradeNilai ? ` (${t.gradeNilai})` : ''}
                              </div>
                            </td>
                            <td className="p-1.5">
                              <div className="font-semibold">{t.kelulusan || t.statusRealisasi || '-'}</div>
                              {t.kodeSertifikat && <div className="text-[9.5px] font-mono text-[#0072BC]">{t.kodeSertifikat}</div>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </section>
              )}

              {/* Sertifikasi Kompetensi */}
              {config.includeSertifikasi && (employee.certifications?.length || 0) > 0 && (
                <section className="space-y-2">
                  <div className="flex items-center justify-between border-b border-[#D5EAF7] pb-1">
                    <div className="flex items-center gap-2">
                      <span className="w-1.5 h-4 rounded-xs bg-[#0072BC]" />
                      <h4 className="text-xs font-black uppercase text-[#173B65] tracking-wider">
                        Sertifikasi Kompetensi
                      </h4>
                    </div>
                    <span className="text-[10px] font-bold text-[#0072BC] bg-[#EAF6FC] px-2 py-0.5 rounded-full">
                      {employee.certifications?.length || 0} Sertifikat
                    </span>
                  </div>
                  <table className="w-full text-[10.5px] border-collapse">
                    <thead>
                      <tr className="bg-[#173B65] text-white text-left">
                        <th className="p-1.5">Nama Sertifikasi</th>
                        <th className="p-1.5">Unit / Lembaga</th>
                        <th className="p-1.5">Pelaksanaan</th>
                        <th className="p-1.5">Masa Berlaku</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {(employee.certifications || []).map((c, idx) => (
                        <tr key={c.id || idx}>
                          <td className="p-1.5 font-bold">{c.namaSertifikasi}</td>
                          <td className="p-1.5">{c.unit || '-'}</td>
                          <td className="p-1.5">{formatDateId(c.tanggalPelaksanaan)}</td>
                          <td className="p-1.5">{formatDateId(c.masaBerlaku)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )}

              {/* Penilaian Semester (RBAC) */}
              {canViewEvaluations && config.includePenilaian && (
                <section className="space-y-2">
                  <div className="flex items-center justify-between border-b border-[#D5EAF7] pb-1">
                    <div className="flex items-center gap-2">
                      <span className="w-1.5 h-4 rounded-xs bg-[#0072BC]" />
                      <h4 className="text-xs font-black uppercase text-[#173B65] tracking-wider">
                        History Penilaian Kinerja Semester
                      </h4>
                    </div>
                    <span className="text-[10px] font-bold text-[#0072BC] bg-[#EAF6FC] px-2 py-0.5 rounded-full">
                      {sortedEvals.length} Periode
                    </span>
                  </div>
                  {sortedEvals.length > 0 && (
                    <div className="grid grid-cols-4 gap-2 text-[10px]">
                      <div className="p-2 rounded-lg bg-[#F4F8FB] border border-[#D5EAF7]">
                        <div className="text-slate-500 font-bold uppercase text-[9px]">Total Periode</div>
                        <div className="font-black text-[#173B65] text-xs mt-0.5">{evalSummary.count}</div>
                      </div>
                      <div className="p-2 rounded-lg bg-[#F4F8FB] border border-[#D5EAF7]">
                        <div className="text-slate-500 font-bold uppercase text-[9px]">Rata-Rata Nilai</div>
                        <div className="font-black text-[#173B65] text-xs mt-0.5">{evalSummary.averageScore ?? '-'}</div>
                      </div>
                      <div className="p-2 rounded-lg bg-[#F4F8FB] border border-[#D5EAF7]">
                        <div className="text-slate-500 font-bold uppercase text-[9px]">Nilai Tertinggi</div>
                        <div className="font-black text-[#173B65] text-xs mt-0.5">{evalSummary.highestScore ?? '-'}</div>
                      </div>
                      <div className="p-2 rounded-lg bg-[#F4F8FB] border border-[#D5EAF7]">
                        <div className="text-slate-500 font-bold uppercase text-[9px]">Predikat Terakhir</div>
                        <div className="font-black text-[#173B65] text-xs mt-0.5 truncate">{evalSummary.latestRecord?.predikat || '-'}</div>
                      </div>
                    </div>
                  )}
                  {sortedEvals.length === 0 ? (
                    <p className="text-[11px] text-slate-400 italic">Belum ada history penilaian semester tercatat.</p>
                  ) : (
                    <table className="w-full text-[10.5px] border-collapse">
                      <thead>
                        <tr className="bg-[#173B65] text-white text-left">
                          <th className="p-1.5">Tahun / Semester</th>
                          <th className="p-1.5">Periode &amp; Tgl</th>
                          <th className="p-1.5">Nilai</th>
                          <th className="p-1.5">Predikat / Grade</th>
                          <th className="p-1.5">Status</th>
                          <th className="p-1.5">Penilai &amp; Catatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {sortedEvals.map((ev) => (
                          <tr key={ev.id || ev.recordId}>
                            <td className="p-1.5 font-bold">{ev.tahunPenilaian} · {ev.semester}</td>
                            <td className="p-1.5">
                              <div>{ev.periodePenilaian || '-'}</div>
                              {ev.tanggalPenilaian && <div className="text-[9.5px] text-slate-500">{formatDateId(ev.tanggalPenilaian)}</div>}
                            </td>
                            <td className="p-1.5 font-bold">{ev.nilaiPenilaian}</td>
                            <td className="p-1.5">
                              <div className="font-semibold">{ev.predikat}</div>
                              {ev.gradePenilaian && <div className="text-[9.5px] text-slate-500">Grade: {ev.gradePenilaian}</div>}
                            </td>
                            <td className="p-1.5">{ev.statusPenilaian || '-'}</td>
                            <td className="p-1.5">
                              <div>{ev.pejabatPenilai || '-'}</div>
                              {ev.atasanPenilai && <div className="text-[9.5px] text-slate-500">Atasan: {ev.atasanPenilai}</div>}
                              {ev.catatan && <div className="text-[9.5px] text-slate-500 italic">{ev.catatan}</div>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </section>
              )}

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500">
                <span>Dokumen CV Digital Resmi · SIMAP PT PLN Nusantara Power UP Kapuas</span>
                <span>Template: {activePresetMeta.label}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DigitalCvSection;
