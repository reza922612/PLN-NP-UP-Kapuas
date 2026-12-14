import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import {
  WlaFulfillmentRecommendation,
  WlaHeadcountMode,
  WlaRoundingMode,
  WlaStudy,
  WlaWorkTimeParams,
} from '../types';
import {
  DEFAULT_WLA_WORKTIME_PARAMS,
  WLA_REPORT_PRESETS,
  WlaReportPresetId,
} from '../data/wlaConstants';
import { WlaWorkspaceEvaluation } from './wlaEngine';

export interface WlaReportDocument {
  presetId: WlaReportPresetId;
  title: string;
  subtitle: string;
  unitScopeLabel: string;
  headcountModeLabel: string;
  studyTitle: string;
  studyMeta: string;
  generatedAtLabel: string;
  kpis: { label: string; value: string }[];
  columns: string[];
  rows: (string | number)[][];
  picPenyusun?: string;
  reviewerName?: string;
  approvedByName?: string;
}

const formatNumberId = (val: number, decimals = 0): string =>
  val.toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

export const formatWlaScopeLabel = (scope: WlaWorkspaceEvaluation['unitScope']): string => {
  if (scope === 'ALL') return 'Konsolidasi UP Kapuas (Kantor UP + 4 Unit Layanan)';
  if (scope === 'KANTOR_UP') return 'Kantor UP Kapuas';
  return scope;
};

export const formatHeadcountModeLabel = (mode: WlaHeadcountMode): string => {
  if (mode === 'pln') return 'Pegawai PLN';
  if (mode === 'tad') return 'Tenaga Alih Daya (TAD)';
  return 'Gabungan (PLN + TAD)';
};

export const buildWlaReportDocument = (
  presetId: WlaReportPresetId,
  evalData: WlaWorkspaceEvaluation,
  study?: WlaStudy | null,
  persistedRecommendations: WlaFulfillmentRecommendation[] = []
): WlaReportDocument => {
  const preset =
    WLA_REPORT_PRESETS.find((p) => p.id === presetId) || WLA_REPORT_PRESETS[0];
  const unitScopeLabel = formatWlaScopeLabel(evalData.unitScope);
  const headcountModeLabel = formatHeadcountModeLabel(evalData.headcountMode);
  const studyTitle = study
    ? `${study.title} (${study.tahunKajian} · ${study.versiKajian})`
    : 'Kajian WLA UP Kapuas 2026 (v1.0)';
  const studyMeta = study
    ? `Status: ${study.status} | PIC: ${study.picPenyusun || 'Tim SDM UP Kapuas'}`
    : 'Status: Draft';
  const generatedAtLabel = format(new Date(), 'dd MMMM yyyy, HH:mm', {
    locale: idLocale,
  });

  const k = evalData.kpis;
  const ewt = evalData.effectiveWorkTime;
  const gapSign = k.totalGapPersonel > 0 ? `+${k.totalGapPersonel}` : `${k.totalGapPersonel}`;
  const kpis = [
    { label: 'Total Aktivitas', value: `${k.totalAktivitas} Aktivitas` },
    { label: 'Total Workhour', value: `${formatNumberId(k.totalWorkhourJam, 1)} Jam` },
    { label: 'Kebutuhan WLA', value: `${k.totalKebutuhanPersonelWla} Org` },
    { label: `Existing (${headcountModeLabel})`, value: `${k.totalPegawaiEksisting} Org` },
    {
      label: 'GAP (Kebutuhan - Existing)',
      value: `${gapSign} Org`,
    },
    { label: 'PLN / TAD', value: `${k.totalExistingPln} / ${k.totalExistingTad} Org` },
    { label: 'Utilisasi Rata-rata', value: `${k.tingkatUtilisasiRataRata}%` },
    { label: 'Jam Efektif/Pegawai', value: `${formatNumberId(ewt.waktuKerjaEfektifJam, 1)} Jam/Thn` },
  ];

  let columns: string[] = [];
  let rows: (string | number)[][] = [];

  const mergedRecs = evalData.autoRecommendations.map((auto) => {
    const saved = persistedRecommendations.find(
      (r) => r.recommendationId === auto.recommendationId && r.studyId === study?.studyId
    );
    return {
      ...auto,
      prioritas: saved?.prioritas || auto.prioritas,
      strategiPemenuhan: saved?.strategiPemenuhan || auto.strategiPemenuhan,
      rekomendasiJumlahPln:
        saved !== undefined ? saved.rekomendasiJumlahPln : auto.rekomendasiJumlahPln,
      rekomendasiJumlahTad:
        saved !== undefined ? saved.rekomendasiJumlahTad : auto.rekomendasiJumlahTad,
      statusUsulan: saved?.statusUsulan || 'Usulan Analitik',
      alasanKajian: saved?.alasanKajian || auto.alasanKajian,
    };
  });

  switch (presetId) {
    case 'kajian-kebutuhan-sdm':
    case 'kebutuhan-personel': {
      columns = [
        'No',
        'Unit Kerja',
        'Bidang',
        'Lokasi Pembangkit',
        'Nama Jabatan',
        'Kebutuhan WLA',
        'Existing PLN',
        'Existing TAD',
        'GAP (Keb - Eks)',
        'Prioritas',
        'Strategi Pemenuhan',
        'Usulan PLN',
        'Usulan TAD',
        'Status Usulan',
      ];
      rows = mergedRecs.map((rec, i) => [
        i + 1,
        rec.unitKerja,
        rec.bidang,
        rec.lokasiPembangkit || '-',
        rec.namaJabatan,
        rec.kebutuhanWla,
        rec.existingPln,
        rec.existingTad,
        rec.gapPersonel,
        rec.prioritas,
        rec.strategiPemenuhan,
        rec.rekomendasiJumlahPln,
        rec.rekomendasiJumlahTad,
        rec.statusUsulan,
      ]);
      break;
    }

    case 'kajian-pln': {
      columns = [
        'No',
        'Unit Kerja',
        'Bidang',
        'Nama Jabatan',
        'Grade',
        'Workhour (Jam)',
        'Kebutuhan WLA',
        'Existing PLN',
        'GAP PLN (Keb - PLN)',
        'FTK Ideal',
        'Utilisasi (%)',
        'Status',
      ];
      rows = evalData.jabatanEvaluations.map((j, i) => {
        const gapPln = j.kebutuhanPersonelWla - j.existingPln;
        const st =
          gapPln > 0
            ? 'Kekurangan Pegawai PLN'
            : gapPln === 0
            ? 'Terpenuhi PLN'
            : 'Surplus PLN';
        return [
          i + 1,
          j.unitKerja,
          j.bidang,
          j.namaJabatan,
          j.positionGrade || '-',
          j.totalWorkhourJam,
          j.kebutuhanPersonelWla,
          j.existingPln,
          gapPln,
          j.ftkIdeal,
          `${j.tingkatUtilisasiPct}%`,
          st,
        ];
      });
      break;
    }

    case 'kajian-tad': {
      columns = [
        'No',
        'Unit Kerja',
        'Bidang',
        'Lokasi Pembangkit',
        'Nama Jabatan',
        'Workhour (Jam)',
        'Kebutuhan WLA',
        'Existing PLN',
        'Existing TAD',
        'Total Existing',
        'GAP Gabungan',
        'Potensi Kebutuhan TAD',
      ];
      rows = evalData.jabatanEvaluations.map((j, i) => {
        const rec = mergedRecs.find(
          (r) =>
            r.unitKerja === j.unitKerja &&
            r.namaJabatan.toLowerCase() === j.namaJabatan.toLowerCase()
        );
        return [
          i + 1,
          j.unitKerja,
          j.bidang,
          j.lokasiPembangkit || '-',
          j.namaJabatan,
          j.totalWorkhourJam,
          j.kebutuhanPersonelWla,
          j.existingPln,
          j.existingTad,
          j.existingGabungan,
          j.gapGabungan,
          rec?.rekomendasiJumlahTad ?? Math.max(0, j.gapGabungan),
        ];
      });
      break;
    }

    case 'ringkasan-eksekutif': {
      columns = [
        'No',
        'Unit Kerja',
        'Jml Jabatan',
        'Total Workhour (Jam)',
        'Kebutuhan WLA',
        'Existing PLN',
        'Existing TAD',
        'Total Existing',
        'GAP (Keb - Eks)',
        'FTK Ideal',
        'Pemenuhan (%)',
        'Utilisasi (%)',
      ];
      rows = evalData.byUnit.map((u, i) => [
        i + 1,
        u.label,
        u.jabatanCount,
        u.totalWorkhourJam,
        u.totalKebutuhanWla,
        u.totalExistingPln,
        u.totalExistingTad,
        u.totalExistingGabungan,
        u.totalGapPersonel,
        u.totalFtkIdeal,
        `${u.persentasePemenuhan}%`,
        `${u.tingkatUtilisasiPct}%`,
      ]);
      break;
    }

    case 'wla-kantor-up': {
      columns = [
        'No',
        'Bidang Kantor UP Kapuas',
        'Jml Jabatan',
        'Jml Aktivitas',
        'Total Workhour (Jam)',
        'FTE Mentah',
        'Kebutuhan WLA',
        'Existing PLN',
        'Existing TAD',
        'GAP (Keb - Eks)',
        'Pemenuhan (%)',
        'Utilisasi (%)',
      ];
      rows = evalData.byKantorUp.map((b, i) => [
        i + 1,
        b.label,
        b.jabatanCount,
        b.activityCount,
        b.totalWorkhourJam,
        b.fteMentahTotal,
        b.totalKebutuhanWla,
        b.totalExistingPln,
        b.totalExistingTad,
        b.totalGapPersonel,
        `${b.persentasePemenuhan}%`,
        `${b.tingkatUtilisasiPct}%`,
      ]);
      break;
    }

    case 'wla-up-kapuas': {
      columns = [
        'No',
        'Unit Kerja',
        'Bidang',
        'Lokasi Pembangkit',
        'Nama Jabatan',
        'Grade',
        'Aktivitas',
        'Workhour (Jam)',
        'FTE Mentah',
        'Kebutuhan WLA',
        'PLN',
        'TAD',
        'GAP (Keb - Eks)',
        'Utilisasi (%)',
        'Status',
      ];
      rows = evalData.jabatanEvaluations.map((j, i) => [
        i + 1,
        j.unitKerja,
        j.bidang,
        j.lokasiPembangkit || '-',
        j.namaJabatan,
        j.positionGrade || '-',
        j.activityCount,
        j.totalWorkhourJam,
        j.fteMentah,
        j.kebutuhanPersonelWla,
        j.existingPln,
        j.existingTad,
        j.gapPersonel,
        `${j.tingkatUtilisasiPct}%`,
        j.statusKebutuhan,
      ]);
      break;
    }

    case 'wla-per-bidang': {
      columns = [
        'No',
        'Bidang',
        'Jabatan',
        'Aktivitas',
        'Workhour (Menit)',
        'Workhour (Jam)',
        'FTE Mentah',
        'Kebutuhan WLA',
        'PLN',
        'TAD',
        'GAP (Keb - Eks)',
        'Pemenuhan (%)',
        'Utilisasi (%)',
      ];
      rows = evalData.byBidang.map((b, i) => [
        i + 1,
        b.label,
        b.jabatanCount,
        b.activityCount,
        Math.round(b.totalWorkhourMenit),
        b.totalWorkhourJam,
        b.fteMentahTotal,
        b.totalKebutuhanWla,
        b.totalExistingPln,
        b.totalExistingTad,
        b.totalGapPersonel,
        `${b.persentasePemenuhan}%`,
        `${b.tingkatUtilisasiPct}%`,
      ]);
      break;
    }

    case 'wla-per-unit': {
      columns = [
        'No',
        'Unit Kerja',
        'Jml Jabatan',
        'Jml Aktivitas',
        'Workhour (Jam)',
        'FTE Mentah',
        'Kebutuhan WLA',
        'Existing PLN',
        'Existing TAD',
        'GAP (Keb - Eks)',
        'FTK Ideal',
        'Pemenuhan (%)',
        'Utilisasi (%)',
      ];
      rows = evalData.byUnit.map((u, i) => [
        i + 1,
        u.label,
        u.jabatanCount,
        u.activityCount,
        u.totalWorkhourJam,
        u.fteMentahTotal,
        u.totalKebutuhanWla,
        u.totalExistingPln,
        u.totalExistingTad,
        u.totalGapPersonel,
        u.totalFtkIdeal,
        `${u.persentasePemenuhan}%`,
        `${u.tingkatUtilisasiPct}%`,
      ]);
      break;
    }

    case 'wla-per-jabatan': {
      columns = [
        'No',
        'Unit Kerja',
        'Bidang',
        'Lokasi',
        'Nama Jabatan',
        'Grade',
        'Workhour (Jam)',
        'FTE Mentah',
        'Kebutuhan WLA',
        'PLN',
        'TAD',
        'GAP (Keb - Eks)',
        'Utilisasi (%)',
        'Aktivitas Dominan',
      ];
      rows = evalData.jabatanEvaluations.map((j, i) => [
        i + 1,
        j.unitKerja,
        j.bidang,
        j.lokasiPembangkit || '-',
        j.namaJabatan,
        j.positionGrade || '-',
        j.totalWorkhourJam,
        j.fteMentah,
        j.kebutuhanPersonelWla,
        j.existingPln,
        j.existingTad,
        j.gapPersonel,
        `${j.tingkatUtilisasiPct}%`,
        j.topActivityName,
      ]);
      break;
    }

    case 'wla-per-aktivitas': {
      columns = [
        'No',
        'Unit Kerja',
        'Bidang',
        'Lokasi Pembangkit',
        'Kategori',
        'Jabatan',
        'Aktivitas',
        'MUL / TL / Staff',
        'Frek/Thn',
        'Menit',
        'Personel',
        'Workhour (Menit)',
        'Workhour (Jam)',
      ];
      rows = evalData.evaluatedActivities.map((ev, i) => {
        const a = ev.activity;
        const roleChain = [a.roleMul, a.roleTeamLeader, a.roleStaff].filter(Boolean).join(' / ') || '-';
        return [
          i + 1,
          a.unitKerja,
          a.bidang,
          a.lokasiPembangkit || '-',
          a.kategoriAktivitas || 'Aktivitas Rutin',
          a.namaJabatan,
          a.namaAktivitas,
          roleChain,
          a.frekuensiPerTahun,
          a.waktuMenit,
          a.jumlahPersonelDibutuhkan,
          ev.totalWorkhourMenit,
          ev.totalWorkhourJam,
        ];
      });
      break;
    }

    case 'simulasi-waktu-kerja': {
      columns = ['No', 'Komponen Waktu Kerja Efektif', 'Nilai', 'Satuan', 'Keterangan'];
      rows = [
        [1, 'Hari Kerja Normal per Tahun', ewt.hariKerjaPertahun, 'Hari', 'Baseline kalender kerja tahunan'],
        [2, 'Total Hari Pengurang (Cuti, Libur, SPPD, Upacara, Rutin)', ewt.totalHariPengurang, 'Hari', 'Akumulasi hari tidak efektif'],
        [3, 'Hari Kerja Efektif Bersih', ewt.hariKerjaEfektif, 'Hari', 'Hari kerja normal dikurangi hari pengurang'],
        [4, 'Jam Kerja Standar per Hari', ewt.jamKerjaPerHari, 'Jam/Hari', 'Durasi kerja harian'],
        [5, 'Menit Kerja Standar per Hari', ewt.menitKerjaPerHari, 'Menit/Hari', 'Konversi jam kerja harian ke menit'],
        [6, 'Waktu Kerja Normal per Tahun', ewt.waktuKerjaNormalMenit, 'Menit', `${ewt.waktuKerjaNormalJam} Jam/Tahun`],
        [7, 'Waktu Kerja Sebelum Personal Allowance', ewt.waktuSebelumAllowanceMenit, 'Menit', 'Hari kerja efektif × menit/hari'],
        [8, 'Potongan Personal Allowance', ewt.potonganAllowanceMenit, 'Menit', 'Kelonggaran pribadi, istirahat & fatigue'],
        [9, 'Waktu Kerja Efektif per Pegawai (Menit)', ewt.waktuKerjaEfektifMenit, 'Menit/Tahun', 'Pembagi utama kebutuhan personel WLA'],
        [10, 'Waktu Kerja Efektif per Pegawai (Jam)', ewt.waktuKerjaEfektifJam, 'Jam/Tahun', 'Setara manhour efektif per pegawai'],
        [11, 'Rasio Waktu Kerja Efektif vs Normal', `${ewt.persentaseWaktuEfektif}%`, '%', 'Efisiensi waktu kerja tersedia'],
      ];
      break;
    }

    case 'gap-personel': {
      columns = [
        'No',
        'Unit Kerja',
        'Bidang',
        'Lokasi Pembangkit',
        'Nama Jabatan',
        'Kebutuhan WLA',
        'Existing PLN',
        'Existing TAD',
        'Existing Aktif',
        'GAP (Keb - Eks)',
        'Status GAP',
        'Pemenuhan (%)',
        'Utilisasi (%)',
      ];
      rows = [...evalData.jabatanEvaluations]
        .sort((a, b) => b.gapPersonel - a.gapPersonel)
        .map((j, i) => [
          i + 1,
          j.unitKerja,
          j.bidang,
          j.lokasiPembangkit || '-',
          j.namaJabatan,
          j.kebutuhanPersonelWla,
          j.existingPln,
          j.existingTad,
          j.pegawaiEksisting,
          j.gapPersonel,
          j.statusKebutuhan,
          `${j.persentasePemenuhan}%`,
          `${j.tingkatUtilisasiPct}%`,
        ]);
      break;
    }

    case 'perbandingan-wla-ftk': {
      columns = [
        'No',
        'Unit Kerja',
        'Bidang',
        'Nama Jabatan',
        'Workhour (Jam)',
        'FTE Mentah',
        'Kebutuhan WLA',
        'FTK Ideal',
        'Existing PLN',
        'Existing TAD',
        'Selisih (WLA - FTK)',
        'GAP WLA (Keb - Eks)',
        'Keterangan Keselarasan',
      ];
      rows = evalData.jabatanEvaluations.map((j, i) => {
        const alignNote =
          j.ftkIdeal === 0
            ? 'Belum terpetakan di FTK Ideal'
            : j.selisihWlaVsFtk > 0
            ? `WLA lebih tinggi +${j.selisihWlaVsFtk} org dari FTK Ideal`
            : j.selisihWlaVsFtk < 0
            ? `WLA lebih hemat ${Math.abs(j.selisihWlaVsFtk)} org dari FTK Ideal`
            : 'Selaras dengan FTK Ideal';
        return [
          i + 1,
          j.unitKerja,
          j.bidang,
          j.namaJabatan,
          j.totalWorkhourJam,
          j.fteMentah,
          j.kebutuhanPersonelWla,
          j.ftkIdeal,
          j.existingPln,
          j.existingTad,
          j.selisihWlaVsFtk,
          j.gapPersonel,
          alignNote,
        ];
      });
      break;
    }

    case 'analisis-risiko': {
      columns = [
        'No',
        'Unit Kerja',
        'Bidang',
        'Lokasi',
        'Jabatan',
        'Risiko Beban Kerja',
        'Dampak',
        'Mitigasi & Tindak Lanjut',
        'PIC',
        'Status',
        'L',
        'I',
        'Skor',
        'Level',
      ];
      rows = evalData.filteredRisks.map((r, i) => [
        i + 1,
        r.unitKerja,
        r.bidang,
        r.lokasiPembangkit || '-',
        r.namaJabatan,
        r.risikoBebanKerja,
        r.dampak,
        r.rekomendasiTindakLanjut || r.mitigasi,
        r.pic,
        r.statusMitigasi,
        r.likelihood,
        r.impact,
        r.riskScore,
        r.riskLevel,
      ]);
      break;
    }
  }

  return {
    presetId,
    title: preset.title,
    subtitle: preset.subtitle,
    unitScopeLabel,
    headcountModeLabel,
    studyTitle,
    studyMeta,
    generatedAtLabel,
    kpis,
    columns,
    rows,
    picPenyusun: study?.picPenyusun || 'Tim SDM UP Kapuas',
    reviewerName: study?.reviewer || 'Assistant Manager Business Support',
    approvedByName: study?.approvedByName || 'Manager Unit Pembangkitan Kapuas',
  };
};

const getExcelRoundingFormula = (fteCellRef: string, mode: WlaRoundingMode): string => {
  switch (mode) {
    case 'ceil':
      return `IF(${fteCellRef}<=0,0,ROUNDUP(${fteCellRef},0))`;
    case 'threshold_05':
      return `IF(${fteCellRef}<=0,0,MAX(1,INT(${fteCellRef})+IF(${fteCellRef}-INT(${fteCellRef})>=0.5,1,0)))`;
    case 'round':
      return `IF(${fteCellRef}<=0,0,MAX(1,ROUND(${fteCellRef},0)))`;
    case 'floor':
      return `IF(${fteCellRef}<=0,0,MAX(1,ROUNDDOWN(${fteCellRef},0)))`;
    default:
      return `IF(${fteCellRef}<=0,0,ROUNDUP(${fteCellRef},0))`;
  }
};

/**
 * Exports full multi-sheet WLA Workbook preserving live Excel formulas (=O*Q*R, =SUM(...), =ROUNDUP(...), GAP = Kebutuhan - Existing)
 */
export const exportWlaWorkbookWithFormulas = (params: {
  evaluation: WlaWorkspaceEvaluation;
  study?: WlaStudy | null;
  workTimeParams?: WlaWorkTimeParams | null;
  recommendations?: WlaFulfillmentRecommendation[];
}): XLSX.WorkBook => {
  const { evaluation, study, workTimeParams, recommendations = [] } = params;
  const p = { ...DEFAULT_WLA_WORKTIME_PARAMS, ...(workTimeParams || {}) };
  const roundingMode: WlaRoundingMode = p.metodePembulatan || 'ceil';
  const wb = XLSX.utils.book_new();

  const unitScopeLabel = formatWlaScopeLabel(evaluation.unitScope);
  const modeLabel = formatHeadcountModeLabel(evaluation.headcountMode);

  const actCount = evaluation.evaluatedActivities.length;
  const jabCount = evaluation.jabatanEvaluations.length;
  const actTotalRow = actCount + 2;
  const jabTotalRow = jabCount + 2;

  // 1. Sheet Ringkasan Eksekutif
  const summaryAoA: (string | number | { t: string; f: string })[][] = [
    ['PT PLN NUSANTARA POWER - UNIT PEMBANGKITAN KAPUAS'],
    ['WORK LOAD ANALYSIS (WLA) – ANALISIS BEBAN KERJA DAN KEBUTUHAN TENAGA KERJA'],
    ['Kajian Aktif', study ? `${study.title} (${study.tahunKajian} · ${study.versiKajian})` : 'Kajian WLA 2026'],
    ['Status Kajian', study?.status || 'Draft'],
    ['Cakupan Unit', unitScopeLabel],
    ['Mode Pembanding Existing', modeLabel],
    ['Tanggal Ekspor', format(new Date(), 'dd MMMM yyyy HH:mm', { locale: idLocale })],
    [],
    ['RINGKASAN EKSEKUTIF (OTOMATIS FORMULA)', 'NILAI', 'SATUAN'],
    [
      'Total Aktivitas Kerja',
      actCount > 0 ? { t: 'n', f: `COUNTA('REKAP AKTIVITAS'!M2:M${actCount + 1})` } : 0,
      'Aktivitas',
    ],
    [
      'Total Workhour (Menit/Tahun)',
      actCount > 0 ? { t: 'n', f: `'REKAP AKTIVITAS'!S${actTotalRow}` } : 0,
      'Menit/Thn',
    ],
    [
      'Total Workhour (Jam/Manhour)',
      actCount > 0 ? { t: 'n', f: `'REKAP AKTIVITAS'!T${actTotalRow}` } : 0,
      'Jam/Thn',
    ],
    ['Waktu Kerja Efektif per Pegawai', { t: 'n', f: 'SIMULASI!C19' }, 'Menit/Thn'],
    ['Waktu Kerja Efektif per Pegawai (Jam)', { t: 'n', f: 'SIMULASI!C20' }, 'Jam/Thn'],
    [
      'Total Kebutuhan Personel WLA',
      jabCount > 0 ? { t: 'n', f: `'Rekap per Jabatan & FTK'!M${jabTotalRow}` } : 0,
      'Orang',
    ],
    [
      'Total Existing Pegawai PLN',
      jabCount > 0 ? { t: 'n', f: `'Rekap per Jabatan & FTK'!N${jabTotalRow}` } : 0,
      'Orang',
    ],
    [
      'Total Existing Tenaga Alih Daya (TAD)',
      jabCount > 0 ? { t: 'n', f: `'Rekap per Jabatan & FTK'!O${jabTotalRow}` } : 0,
      'Orang',
    ],
    [
      `Total Existing Aktif (${modeLabel})`,
      jabCount > 0 ? { t: 'n', f: `'Rekap per Jabatan & FTK'!P${jabTotalRow}` } : 0,
      'Orang',
    ],
    [
      'Total GAP Personel (Kebutuhan - Existing)',
      jabCount > 0 ? { t: 'n', f: `'Rekap per Jabatan & FTK'!Q${jabTotalRow}` } : 0,
      'Orang',
    ],
    [
      'Total FTK Ideal Pembanding',
      jabCount > 0 ? { t: 'n', f: `'Rekap per Jabatan & FTK'!T${jabTotalRow}` } : 0,
      'Orang',
    ],
    ['Jumlah Risiko Beban Kerja Teridentifikasi', evaluation.filteredRisks.length, 'Risiko'],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryAoA);
  wsSummary['!cols'] = [{ wch: 46 }, { wch: 24 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan Eksekutif');

  // 2. Sheet SIMULASI (C19 is exact effective minutes/year)
  const simAoA: (string | number | { t: string; f: string })[][] = [
    ['SIMULASI WAKTU KERJA EFEKTIF PEGAWAI (SIMULASI)'],
    ['Kajian', study?.title || 'WLA UP Kapuas', 'Tahun', p.tahunKajian],
    ['No', 'Komponen Parameter', 'Nilai', 'Satuan', 'Keterangan Formula'],
    [1, 'Hari Kerja Normal per Tahun', p.hariKerjaPertahun, 'Hari', 'Input baseline kalender tahunan'],
    [2, 'Cuti Tahunan', p.cutiTahunan, 'Hari', 'Input hak cuti tahunan'],
    [3, 'Cuti Besar', p.cutiBesar, 'Hari', 'Input estimasi cuti besar'],
    [4, 'Hari Libur Nasional & Cuti Bersama', p.hariLiburNasional, 'Hari', 'Input kalender nasional'],
    [5, 'Estimasi SPPD / Dinas Luar', p.estimasiSppdDinasLuar, 'Hari', 'Input estimasi dinas luar'],
    [6, 'Upacara Nasional', p.upacaraNasional, 'Hari', 'Input hari upacara nasional'],
    [7, 'Kegiatan Rutin Perusahaan (Senam, Apel, dll)', p.kegiatanRutinPerusahaan, 'Hari', 'Input kegiatan rutin'],
    [8, 'Total Hari Pengurang', { t: 'n', f: 'SUM(C5:C10)' }, 'Hari', '=SUM(C5:C10)'],
    [9, 'Hari Kerja Efektif per Tahun', { t: 'n', f: 'MAX(1,C4-C11)' }, 'Hari', '=MAX(1,C4-C11)'],
    [10, 'Jam Kerja per Hari', p.jamKerjaPerHari, 'Jam/Hari', 'Input jam kerja efektif harian'],
    [11, 'Menit Kerja per Hari', { t: 'n', f: 'C13*60' }, 'Menit/Hari', '=C13*60'],
    [12, 'Waktu Kerja Normal per Tahun', { t: 'n', f: 'C4*C14' }, 'Menit/Thn', '=C4*C14'],
    [13, 'Waktu Kerja Sebelum Allowance', { t: 'n', f: 'C12*C14' }, 'Menit/Thn', '=C12*C14'],
    [14, 'Kelonggaran Pribadi / Allowance (%)', p.kelonggaranPribadiPct, '%', 'Input persentase kelonggaran pribadi'],
    [15, 'Potongan Kelonggaran Pribadi', { t: 'n', f: 'ROUND(C16*(C17/100),0)' }, 'Menit/Thn', '=ROUND(C16*(C17/100),0)'],
    [16, 'Waktu Kerja Efektif per Pegawai (Menit/Thn)', { t: 'n', f: 'MAX(60,C16-C18)' }, 'Menit/Thn', '=MAX(60,C16-C18)'],
    [17, 'Waktu Kerja Efektif per Pegawai (Jam/Thn)', { t: 'n', f: 'C19/60' }, 'Jam/Thn', '=C19/60'],
    [18, 'Persentase Waktu Efektif vs Normal', { t: 'n', f: 'ROUND((C19/C15)*100,1)' }, '%', '=ROUND((C19/C15)*100,1)'],
    [19, 'Metode Pembulatan Kebutuhan Personel', roundingMode.toUpperCase(), 'Mode', 'Diterapkan pada Rekap per Jabatan'],
  ];
  const wsSim = XLSX.utils.aoa_to_sheet(simAoA);
  wsSim['!cols'] = [{ wch: 6 }, { wch: 44 }, { wch: 16 }, { wch: 14 }, { wch: 36 }];
  XLSX.utils.book_append_sheet(wb, wsSim, 'SIMULASI');

  // 3. Sheet REKAP AKTIVITAS (21 cols matching Master Prompt §2 & §3 + =O*Q*R)
  const rekapHeaders = [
    'No',
    'Unit Kerja',
    'Bidang',
    'Subbidang',
    'Lokasi Pembangkit',
    'Kategori Aktivitas',
    'Jabatan',
    'Jenjang Jabatan',
    'Position Grade',
    'MUL',
    'Team Leader',
    'Staff',
    'Aktivitas',
    'Hasil Kerja',
    'Frekuensi/Tahun',
    'Satuan Pekerjaan',
    'Waktu Menit per Satuan Tugas',
    'Jumlah Personil yang Dibutuhkan',
    'Workhour Menit',
    'Workhour Jam',
    'Keterangan',
  ];
  const rekapRows: (string | number | { t: string; f: string })[][] =
    evaluation.evaluatedActivities.map((ev, idx) => {
      const r = idx + 2;
      const a = ev.activity;
      return [
        a.nomorUrut || idx + 1,
        a.unitKerja,
        a.bidang,
        a.subBidang || '-',
        a.lokasiPembangkit || '-',
        a.kategoriAktivitas || 'Aktivitas Rutin',
        a.namaJabatan,
        a.jenjangJabatan || '-',
        a.positionGrade || '-',
        a.roleMul || '-',
        a.roleTeamLeader || '-',
        a.roleStaff || '-',
        a.namaAktivitas,
        a.hasilKerjaOutput || '-',
        a.frekuensiPerTahun,
        a.satuanPekerjaan,
        a.waktuMenit,
        a.jumlahPersonelDibutuhkan,
        { t: 'n', f: `O${r}*Q${r}*R${r}` },
        { t: 'n', f: `S${r}/60` },
        a.keterangan || '-',
      ];
    });
  const rekapFooter: (string | number | { t: string; f: string })[] =
    actCount > 0
      ? [
          '',
          'TOTAL KESELURUHAN',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          `${actCount} Aktivitas`,
          '',
          '',
          '',
          '',
          '',
          { t: 'n', f: `SUM(S2:S${actCount + 1})` },
          { t: 'n', f: `SUM(T2:T${actCount + 1})` },
          '',
        ]
      : [];

  const wsRekap = XLSX.utils.aoa_to_sheet([
    rekapHeaders,
    ...rekapRows,
    ...(rekapFooter.length > 0 ? [rekapFooter] : []),
  ]);
  wsRekap['!cols'] = [
    { wch: 7 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 20 },
    { wch: 22 },
    { wch: 28 },
    { wch: 18 },
    { wch: 13 },
    { wch: 20 },
    { wch: 22 },
    { wch: 22 },
    { wch: 42 },
    { wch: 30 },
    { wch: 16 },
    { wch: 16 },
    { wch: 22 },
    { wch: 22 },
    { wch: 18 },
    { wch: 18 },
    { wch: 26 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRekap, 'REKAP AKTIVITAS');

  // 4. Sheet Rekap per Jabatan & FTK (21 cols A..U)
  const jabHeaders = [
    'No',
    'Unit Kerja',
    'Bidang',
    'Subbidang',
    'Lokasi Pembangkit',
    'Nama Jabatan',
    'Jenjang',
    'Position Grade',
    'Jml Aktivitas',
    'Total Workhour (Menit)',
    'Total Workhour (Jam)',
    'FTE Mentah',
    'Kebutuhan Personel WLA',
    'Existing PLN',
    'Existing TAD',
    `Existing Aktif (${modeLabel})`,
    'GAP Personel (Kebutuhan - Existing)',
    'Status Kebutuhan',
    'Utilisasi (%)',
    'FTK Ideal',
    'Selisih (WLA - FTK Ideal)',
  ];
  const jabRows: (string | number | { t: string; f: string })[][] =
    evaluation.jabatanEvaluations.map((j, idx) => {
      const r = idx + 2;
      return [
        idx + 1,
        j.unitKerja,
        j.bidang,
        j.subBidang || '-',
        j.lokasiPembangkit || '-',
        j.namaJabatan,
        j.jenjangJabatan,
        j.positionGrade || '-',
        j.activityCount,
        j.totalWorkhourMenit,
        { t: 'n', f: `J${r}/60` },
        { t: 'n', f: `J${r}/SIMULASI!$C$19` },
        { t: 'n', f: getExcelRoundingFormula(`L${r}`, roundingMode) },
        j.existingPln,
        j.existingTad,
        j.pegawaiEksisting,
        { t: 'n', f: `M${r}-P${r}` },
        {
          t: 's',
          f: `IF(Q${r}>0,"Kekurangan Personel",IF(Q${r}=0,"Kebutuhan Terpenuhi","Kelebihan Personel"))`,
        },
        {
          t: 'n',
          f: `IF(P${r}>0,ROUND((J${r}/(P${r}*SIMULASI!$C$19))*100,1),IF(J${r}>0,100,0))`,
        },
        j.ftkIdeal,
        { t: 'n', f: `M${r}-T${r}` },
      ];
    });
  const jabFooter: (string | number | { t: string; f: string })[] =
    jabCount > 0
      ? [
          '',
          'TOTAL',
          '',
          '',
          '',
          `${jabCount} Jabatan`,
          '',
          '',
          { t: 'n', f: `SUM(I2:I${jabCount + 1})` },
          { t: 'n', f: `SUM(J2:J${jabCount + 1})` },
          { t: 'n', f: `SUM(K2:K${jabCount + 1})` },
          { t: 'n', f: `SUM(L2:L${jabCount + 1})` },
          { t: 'n', f: `SUM(M2:M${jabCount + 1})` },
          { t: 'n', f: `SUM(N2:N${jabCount + 1})` },
          { t: 'n', f: `SUM(O2:O${jabCount + 1})` },
          { t: 'n', f: `SUM(P2:P${jabCount + 1})` },
          { t: 'n', f: `SUM(Q2:Q${jabCount + 1})` },
          '',
          {
            t: 'n',
            f: `IF(P${jabTotalRow}>0,ROUND((J${jabTotalRow}/(P${jabTotalRow}*SIMULASI!$C$19))*100,1),0)`,
          },
          { t: 'n', f: `SUM(T2:T${jabCount + 1})` },
          { t: 'n', f: `SUM(U2:U${jabCount + 1})` },
        ]
      : [];

  const wsJab = XLSX.utils.aoa_to_sheet([
    jabHeaders,
    ...jabRows,
    ...(jabFooter.length > 0 ? [jabFooter] : []),
  ]);
  wsJab['!cols'] = [
    { wch: 6 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 20 },
    { wch: 30 },
    { wch: 18 },
    { wch: 13 },
    { wch: 12 },
    { wch: 18 },
    { wch: 16 },
    { wch: 13 },
    { wch: 20 },
    { wch: 13 },
    { wch: 13 },
    { wch: 20 },
    { wch: 24 },
    { wch: 22 },
    { wch: 14 },
    { wch: 12 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsJab, 'Rekap per Jabatan & FTK');

  // 5. Helper builder for Aggregate sheets (Bidang, Unit, Kantor UP, Lokasi)
  const buildAggregateSheet = (
    firstColHeader: string,
    items: typeof evaluation.byBidang
  ): XLSX.WorkSheet => {
    const cnt = items.length;
    const rows: (string | number | { t: string; f: string })[][] = items.map((b, idx) => {
      const r = idx + 2;
      return [
        idx + 1,
        b.label,
        b.jabatanCount,
        b.activityCount,
        b.totalWorkhourMenit,
        { t: 'n', f: `E${r}/60` },
        b.fteMentahTotal,
        b.totalKebutuhanWla,
        b.totalExistingPln,
        b.totalExistingTad,
        b.totalEksisting,
        { t: 'n', f: `H${r}-K${r}` },
        { t: 'n', f: `IF(H${r}>0,ROUND((K${r}/H${r})*100,1),100)` },
        { t: 'n', f: `IF(K${r}>0,ROUND((E${r}/(K${r}*SIMULASI!$C$19))*100,1),100)` },
      ];
    });
    const ws = XLSX.utils.aoa_to_sheet([
      [
        'No',
        firstColHeader,
        'Jml Jabatan',
        'Jml Aktivitas',
        'Workhour (Menit)',
        'Workhour (Jam)',
        'FTE Mentah',
        'Kebutuhan WLA',
        'Existing PLN',
        'Existing TAD',
        `Existing (${modeLabel})`,
        'GAP (Kebutuhan - Existing)',
        'Pemenuhan (%)',
        'Utilisasi (%)',
      ],
      ...rows,
      ...(cnt > 0
        ? [
            [
              '',
              'TOTAL',
              { t: 'n', f: `SUM(C2:C${cnt + 1})` },
              { t: 'n', f: `SUM(D2:D${cnt + 1})` },
              { t: 'n', f: `SUM(E2:E${cnt + 1})` },
              { t: 'n', f: `SUM(F2:F${cnt + 1})` },
              { t: 'n', f: `SUM(G2:G${cnt + 1})` },
              { t: 'n', f: `SUM(H2:H${cnt + 1})` },
              { t: 'n', f: `SUM(I2:I${cnt + 1})` },
              { t: 'n', f: `SUM(J2:J${cnt + 1})` },
              { t: 'n', f: `SUM(K2:K${cnt + 1})` },
              { t: 'n', f: `SUM(L2:L${cnt + 1})` },
              '',
              '',
            ],
          ]
        : []),
    ]);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 30 },
      { wch: 12 },
      { wch: 12 },
      { wch: 18 },
      { wch: 16 },
      { wch: 13 },
      { wch: 15 },
      { wch: 13 },
      { wch: 13 },
      { wch: 18 },
      { wch: 22 },
      { wch: 14 },
      { wch: 14 },
    ];
    return ws;
  };

  XLSX.utils.book_append_sheet(
    wb,
    buildAggregateSheet('Bidang', evaluation.byBidang),
    'Rekap per Bidang'
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildAggregateSheet('Unit Kerja', evaluation.byUnit),
    'Rekap per Unit'
  );
  if (evaluation.byLokasiPembangkit.length > 0) {
    XLSX.utils.book_append_sheet(
      wb,
      buildAggregateSheet('Lokasi Pembangkit', evaluation.byLokasiPembangkit),
      'Rekap Lokasi Pembangkit'
    );
  }

  // 6. Sheet Rekomendasi & Prioritas Usulan
  const recRows = evaluation.autoRecommendations.map((auto, idx) => {
    const saved = recommendations.find(
      (r) => r.recommendationId === auto.recommendationId && r.studyId === study?.studyId
    );
    return [
      idx + 1,
      auto.unitKerja,
      auto.bidang,
      auto.lokasiPembangkit || '-',
      auto.namaJabatan,
      auto.kebutuhanWla,
      auto.existingPln,
      auto.existingTad,
      auto.gapPersonel,
      `${auto.utilisasiPct}%`,
      saved?.prioritas || auto.prioritas,
      saved?.strategiPemenuhan || auto.strategiPemenuhan,
      saved !== undefined ? saved.rekomendasiJumlahPln : auto.rekomendasiJumlahPln,
      saved !== undefined ? saved.rekomendasiJumlahTad : auto.rekomendasiJumlahTad,
      saved?.statusUsulan || 'Usulan Analitik',
      saved?.alasanKajian || auto.alasanKajian,
    ];
  });
  const wsRec = XLSX.utils.aoa_to_sheet([
    [
      'No',
      'Unit Kerja',
      'Bidang',
      'Lokasi Pembangkit',
      'Nama Jabatan',
      'Kebutuhan WLA',
      'Existing PLN',
      'Existing TAD',
      'GAP (Keb - Eks)',
      'Utilisasi',
      'Prioritas',
      'Strategi Pemenuhan',
      'Usulan PLN',
      'Usulan TAD',
      'Status Usulan',
      'Justifikasi Kajian',
    ],
    ...recRows,
  ]);
  wsRec['!cols'] = [
    { wch: 6 },
    { wch: 24 },
    { wch: 24 },
    { wch: 20 },
    { wch: 28 },
    { wch: 14 },
    { wch: 13 },
    { wch: 13 },
    { wch: 15 },
    { wch: 11 },
    { wch: 12 },
    { wch: 28 },
    { wch: 12 },
    { wch: 12 },
    { wch: 18 },
    { wch: 44 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRec, 'Prioritas Usulan SDM');

  // 7. Sheet Analisa Resiko (N = L, O = I, P = N*O, Q = Risk Level)
  const riskRows: (string | number | { t: string; f: string })[][] =
    evaluation.filteredRisks.map((rk, idx) => {
      const r = idx + 2;
      return [
        rk.nomorUrut || idx + 1,
        rk.unitKerja,
        rk.bidang,
        rk.lokasiPembangkit || '-',
        rk.namaJabatan,
        rk.gapPersonel ?? '-',
        rk.risikoBebanKerja,
        rk.penyebabRisiko,
        rk.dampak,
        rk.mitigasi,
        rk.rekomendasiTindakLanjut || '-',
        rk.kategoriMitigasi,
        rk.pic,
        rk.statusMitigasi,
        rk.likelihood,
        rk.impact,
        { t: 'n', f: `O${r}*P${r}` },
        {
          t: 's',
          f: `IF(Q${r}>=16,"Ekstrem",IF(Q${r}>=10,"Tinggi",IF(Q${r}>=5,"Sedang","Rendah")))`,
        },
        rk.keterangan || '-',
      ];
    });
  const wsRisk = XLSX.utils.aoa_to_sheet([
    [
      'Nomor',
      'Unit Kerja',
      'Bidang',
      'Lokasi Pembangkit',
      'Jabatan',
      'GAP Personel',
      'Risiko Beban Kerja',
      'Penyebab Risiko',
      'Dampak',
      'Mitigasi',
      'Rekomendasi Tindak Lanjut',
      'Kategori Mitigasi',
      'PIC',
      'Status Mitigasi',
      'Likelihood',
      'Impact',
      'Risk Score',
      'Risk Level',
      'Keterangan',
    ],
    ...riskRows,
  ]);
  wsRisk['!cols'] = [
    { wch: 7 },
    { wch: 24 },
    { wch: 24 },
    { wch: 20 },
    { wch: 26 },
    { wch: 12 },
    { wch: 36 },
    { wch: 34 },
    { wch: 32 },
    { wch: 36 },
    { wch: 34 },
    { wch: 24 },
    { wch: 22 },
    { wch: 18 },
    { wch: 10 },
    { wch: 10 },
    { wch: 11 },
    { wch: 12 },
    { wch: 26 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRisk, 'Analisa Resiko');

  return wb;
};

export const downloadWlaMasterWorkbook = (params: {
  evaluation: WlaWorkspaceEvaluation;
  study?: WlaStudy | null;
  workTimeParams?: WlaWorkTimeParams | null;
  recommendations?: WlaFulfillmentRecommendation[];
}): void => {
  const wb = exportWlaWorkbookWithFormulas(params);
  const datePart = format(new Date(), 'yyyyMMdd');
  const ver = (params.study?.versiKajian || 'v1').replace(/[^a-z0-9._-]/gi, '');
  XLSX.writeFile(wb, `SIMAP-WLA-UP-Kapuas-${ver}-${datePart}.xlsx`);
};

export const exportWlaReportToExcel = (docData: WlaReportDocument): void => {
  const wb = XLSX.utils.book_new();
  const summaryRows = [
    ['PT PLN NUSANTARA POWER - UNIT PEMBANGKITAN KAPUAS'],
    ['WORK LOAD ANALYSIS (WLA) – ANALISIS BEBAN KERJA & KEBUTUHAN TENAGA KERJA'],
    [docData.title.toUpperCase()],
    ['Kajian WLA', docData.studyTitle],
    ['Metadata Kajian', docData.studyMeta],
    ['Cakupan Unit', docData.unitScopeLabel],
    ['Mode Pembanding Existing', docData.headcountModeLabel],
    ['Tanggal Cetak', docData.generatedAtLabel],
    [],
    ['RINGKASAN KPI UTAMA', 'NILAI'],
    ...docData.kpis.map((k) => [k.label, k.value]),
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 42 }, { wch: 38 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan KPI');

  const wsData = XLSX.utils.aoa_to_sheet([docData.columns, ...docData.rows]);
  wsData['!cols'] = docData.columns.map((col) => ({
    wch: Math.max(12, Math.min(42, col.length + 10)),
  }));
  XLSX.utils.book_append_sheet(wb, wsData, 'Data Laporan WLA');

  const slug = docData.presetId.replace(/[^a-z0-9-]/gi, '-');
  const datePart = format(new Date(), 'yyyyMMdd');
  XLSX.writeFile(wb, `SIMAP-WLA-${slug}-${datePart}.xlsx`);
};

export const exportWlaReportToPdf = (docData: WlaReportDocument): void => {
  const isWide = docData.columns.length > 7;
  const pdf = new jsPDF({
    orientation: isWide ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = pdf.internal.pageSize.getWidth();

  pdf.setFillColor(23, 59, 101);
  pdf.rect(0, 0, pageW, 25, 'F');
  pdf.setFillColor(249, 212, 35);
  pdf.rect(0, 25, pageW, 1.5, 'F');

  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(11.5);
  pdf.setFont('helvetica', 'bold');
  pdf.text('PT PLN NUSANTARA POWER · UP KAPUAS', 12, 10);

  pdf.setFontSize(9.5);
  pdf.setFont('helvetica', 'normal');
  pdf.text(`WLA — ${docData.title}`, 12, 17);

  pdf.setFontSize(7.8);
  pdf.text(
    `Kajian: ${docData.studyTitle} | Cakupan: ${docData.unitScopeLabel}`,
    pageW - 12,
    10,
    { align: 'right' }
  );
  pdf.text(
    `${docData.studyMeta} · Mode: ${docData.headcountModeLabel} · ${docData.generatedAtLabel}`,
    pageW - 12,
    17,
    { align: 'right' }
  );

  const kpiPairs = docData.kpis.slice(0, 4);
  const boxW = (pageW - 24 - 9) / 4;
  kpiPairs.forEach((kpi, idx) => {
    const x = 12 + idx * (boxW + 3);
    pdf.setFillColor(244, 248, 251);
    pdf.setDrawColor(215, 226, 238);
    pdf.roundedRect(x, 30, boxW, 14, 2, 2, 'FD');

    pdf.setTextColor(90, 105, 125);
    pdf.setFontSize(6.6);
    pdf.setFont('helvetica', 'bold');
    pdf.text(kpi.label.toUpperCase(), x + 3, 35.5);

    pdf.setTextColor(23, 59, 101);
    pdf.setFontSize(9.5);
    pdf.text(kpi.value, x + 3, 41.5);
  });

  autoTable(pdf, {
    startY: 48,
    head: [docData.columns],
    body: docData.rows.map((r) => r.map((c) => String(c))),
    styles: {
      fontSize: isWide ? 6.4 : 7.6,
      cellPadding: 1.8,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [0, 114, 188],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: isWide ? 6.5 : 7.6,
    },
    alternateRowStyles: {
      fillColor: [248, 251, 253],
    },
    margin: { left: 12, right: 12, bottom: 16 },
    didDrawPage: (data) => {
      const pageCount = pdf.getNumberOfPages();
      pdf.setFontSize(7.5);
      pdf.setTextColor(120, 130, 145);
      pdf.text(
        `SIMAP Work Load Analysis (WLA) · Halaman ${data.pageNumber} dari ${pageCount}`,
        pageW / 2,
        pdf.internal.pageSize.getHeight() - 6,
        { align: 'center' }
      );
    },
  });

  // Signature block on final page if room remains
  const finalY = (pdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 120;
  const pageH = pdf.internal.pageSize.getHeight();
  let sigY = finalY + 12;
  if (sigY + 28 > pageH - 12) {
    pdf.addPage();
    sigY = 24;
  }
  const colW = (pageW - 24) / 3;
  const signers = [
    { role: 'Disusun oleh', name: docData.picPenyusun || 'Tim SDM UP Kapuas' },
    { role: 'Diperiksa oleh', name: docData.reviewerName || 'Assistant Manager Business Support' },
    { role: 'Disetujui oleh', name: docData.approvedByName || 'Manager Unit Pembangkitan Kapuas' },
  ];
  pdf.setFontSize(8);
  pdf.setTextColor(71, 85, 105);
  signers.forEach((s, i) => {
    const cx = 12 + colW * i + colW / 2;
    pdf.setFont('helvetica', 'normal');
    pdf.text(s.role, cx, sigY, { align: 'center' });
    pdf.line(12 + colW * i + 10, sigY + 16, 12 + colW * (i + 1) - 10, sigY + 16);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(23, 59, 101);
    pdf.text(s.name, cx, sigY + 21, { align: 'center' });
    pdf.setTextColor(71, 85, 105);
  });

  const slug = docData.presetId.replace(/[^a-z0-9-]/gi, '-');
  const datePart = format(new Date(), 'yyyyMMdd');
  pdf.save(`SIMAP-WLA-${slug}-${datePart}.pdf`);
};

export const printWlaReportDocument = (docData: WlaReportDocument): void => {
  const escapeHtml = (val: string | number): string =>
    String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(docData.title)}</title>
<style>
  @page { size: ${docData.columns.length > 7 ? 'A4 landscape' : 'A4 portrait'}; margin: 12mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; margin: 0; font-size: 11px; }
  .header { border-bottom: 3px solid #0072BC; padding-bottom: 10px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
  .brand { font-size: 10px; font-weight: 700; color: #0072BC; letter-spacing: 0.08em; text-transform: uppercase; }
  h1 { margin: 4px 0 2px; font-size: 16px; color: #173B65; }
  .sub { margin: 0; color: #64748b; font-size: 11px; }
  .meta { text-align: right; font-size: 10px; color: #475569; line-height: 1.5; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
  .kpi { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 10px; }
  .kpi-label { font-size: 9px; font-weight: 700; color: #64748b; text-transform: uppercase; }
  .kpi-val { font-size: 13px; font-weight: 800; color: #173B65; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th { background: #173B65; color: #fff; text-align: left; padding: 6px 7px; font-size: 9px; border: 1px solid #173B65; }
  td { padding: 5px 7px; border: 1px solid #e2e8f0; font-size: 9px; vertical-align: top; }
  tr:nth-child(even) td { background: #f8fbfd; }
  .signatures { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 28px; page-break-inside: avoid; }
  .sig-box { text-align: center; font-size: 10px; color: #475569; }
  .sig-line { margin: 46px 18px 6px; border-bottom: 1px solid #94a3b8; }
  .sig-name { font-weight: 700; color: #173B65; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">PT PLN Nusantara Power · Unit Pembangkitan Kapuas</div>
      <h1>${escapeHtml(docData.title)}</h1>
      <p class="sub">${escapeHtml(docData.subtitle)}</p>
    </div>
    <div class="meta">
      <div><strong>Kajian:</strong> ${escapeHtml(docData.studyTitle)}</div>
      <div><strong>Cakupan:</strong> ${escapeHtml(docData.unitScopeLabel)} (${escapeHtml(docData.headcountModeLabel)})</div>
      <div><strong>Dicetak:</strong> ${escapeHtml(docData.generatedAtLabel)}</div>
    </div>
  </div>
  <div class="kpis">
    ${docData.kpis
      .map(
        (k) => `<div class="kpi"><div class="kpi-label">${escapeHtml(k.label)}</div><div class="kpi-val">${escapeHtml(k.value)}</div></div>`
      )
      .join('')}
  </div>
  <table>
    <thead>
      <tr>${docData.columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr>
    </thead>
    <tbody>
      ${docData.rows
        .map(
          (row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`
        )
        .join('')}
    </tbody>
  </table>
  <div class="signatures">
    <div class="sig-box">
      <div>Disusun oleh</div>
      <div class="sig-line"></div>
      <div class="sig-name">${escapeHtml(docData.picPenyusun || 'Tim SDM UP Kapuas')}</div>
    </div>
    <div class="sig-box">
      <div>Diperiksa oleh</div>
      <div class="sig-line"></div>
      <div class="sig-name">${escapeHtml(docData.reviewerName || 'Assistant Manager Business Support')}</div>
    </div>
    <div class="sig-box">
      <div>Disetujui oleh</div>
      <div class="sig-line"></div>
      <div class="sig-name">${escapeHtml(docData.approvedByName || 'Manager Unit Pembangkitan Kapuas')}</div>
    </div>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) document.body.removeChild(iframe);
      }, 1000);
    }, 250);
  }
};
