import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import {
  WlaFulfillmentRecommendation,
  WlaStudy,
  WlaWorkTimeParams,
} from '../types';
import { WLA_PLANT_LOCATIONS, WLA_UNIT_LAYANAN_LIST } from '../data/wlaConstants';
import { WlaAutoRecommendationDraft, WlaWorkspaceEvaluation } from './wlaEngine';
import { formatHeadcountModeLabel, formatWlaScopeLabel } from './wlaExport';

export type KajianVariantMode = 'all' | 'pln' | 'tad' | 'executive';

export interface KajianTableBlock {
  caption: string;
  columns: string[];
  rows: (string | number)[][];
}

export interface KajianChapter {
  chapterNo: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
  tables?: KajianTableBlock[];
}

export interface KajianDocumentModel {
  variant: KajianVariantMode;
  documentTitle: string;
  documentSubtitle: string;
  organizationName: string;
  studyTitle: string;
  studyVersion: string;
  studyStatus: string;
  scopeLabel: string;
  headcountModeLabel: string;
  generatedAtLabel: string;
  picPenyusun: string;
  reviewerName: string;
  approvedByName: string;
  disclaimerNote: string;
  chapters: KajianChapter[];
  mergedRecommendations: (WlaAutoRecommendationDraft & {
    statusUsulan: string;
    catatanReviewer?: string | null;
    isSavedOverride: boolean;
  })[];
}

const fmt = (val: number, decimals = 0): string =>
  val.toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

export const buildMergedWlaRecommendations = (
  evaluation: WlaWorkspaceEvaluation,
  studyId: string,
  persistedRecommendations: WlaFulfillmentRecommendation[] = []
): KajianDocumentModel['mergedRecommendations'] => {
  const savedByKey = new Map<string, WlaFulfillmentRecommendation>();
  persistedRecommendations
    .filter((r) => !studyId || r.studyId === studyId)
    .forEach((r) => {
      savedByKey.set(r.recommendationId, r);
    });

  return evaluation.autoRecommendations.map((auto) => {
    const saved = savedByKey.get(auto.recommendationId);
    if (!saved) {
      return {
        ...auto,
        statusUsulan: 'Usulan Analitik',
        catatanReviewer: null,
        isSavedOverride: false,
      };
    }
    return {
      ...auto,
      prioritas: saved.prioritas,
      strategiPemenuhan: saved.strategiPemenuhan,
      rekomendasiJumlahPln: saved.rekomendasiJumlahPln,
      rekomendasiJumlahTad: saved.rekomendasiJumlahTad,
      alasanKajian: saved.alasanKajian || auto.alasanKajian,
      statusUsulan: saved.statusUsulan,
      catatanReviewer: saved.catatanReviewer,
      isSavedOverride: true,
    };
  });
};

export const buildWlaKajianDocument = (params: {
  evaluation: WlaWorkspaceEvaluation;
  study?: WlaStudy | null;
  workTimeParams?: WlaWorkTimeParams | null;
  persistedRecommendations?: WlaFulfillmentRecommendation[];
  variant?: KajianVariantMode;
}): KajianDocumentModel => {
  const {
    evaluation,
    study,
    workTimeParams,
    persistedRecommendations = [],
    variant = 'all',
  } = params;

  const studyId = study?.studyId || '';
  const mergedRecommendations = buildMergedWlaRecommendations(
    evaluation,
    studyId,
    persistedRecommendations
  );

  const k = evaluation.kpis;
  const ewt = evaluation.effectiveWorkTime;
  const scopeLabel = formatWlaScopeLabel(evaluation.unitScope);
  const headcountModeLabel = formatHeadcountModeLabel(evaluation.headcountMode);
  const generatedAtLabel = format(new Date(), 'dd MMMM yyyy', { locale: idLocale });

  const documentTitle =
    variant === 'pln'
      ? 'KAJIAN KEBUTUHAN PEGAWAI ORGANIK PLN'
      : variant === 'tad'
      ? 'KAJIAN KEBUTUHAN TENAGA ALIH DAYA (TAD)'
      : variant === 'executive'
      ? 'EXECUTIVE SUMMARY KAJIAN KEBUTUHAN PERSONEL WLA'
      : 'KAJIAN KEBUTUHAN PEGAWAI DAN TENAGA ALIH DAYA (TAD)';

  const documentSubtitle = `Berdasarkan Work Load Analysis (WLA) dan Simulasi Waktu Kerja Efektif · Cakupan: ${scopeLabel}`;

  const totalRekomPln = mergedRecommendations.reduce((s, r) => s + r.rekomendasiJumlahPln, 0);
  const totalRekomTad = mergedRecommendations.reduce((s, r) => s + r.rekomendasiJumlahTad, 0);
  const totalTinggi = mergedRecommendations.filter((r) => r.prioritas === 'Tinggi').length;
  const totalMenengah = mergedRecommendations.filter((r) => r.prioritas === 'Menengah').length;
  const totalRendah = mergedRecommendations.filter((r) => r.prioritas === 'Rendah').length;

  const hasData = k.totalAktivitas > 0;
  const roundingLabel = (workTimeParams?.metodePembulatan || 'ceil').toUpperCase();

  // BAB I: Pendahuluan
  const bab1: KajianChapter = {
    chapterNo: 'BAB I',
    title: 'PENDAHULUAN',
    paragraphs: [
      `PT PLN Nusantara Power Unit Pembangkitan (UP) Kapuas mengoperasikan unit pembangkitan listrik yang tersebar pada Kantor UP Kapuas serta ${WLA_UNIT_LAYANAN_LIST.length} Unit Layanan (${WLA_UNIT_LAYANAN_LIST.join(', ')}). Keandalan operasi pembangkitan, kepatuhan K3L dan keamanan, efektivitas pemeliharaan, serta tata kelola administrasi menuntut ketersediaan sumber daya manusia yang terukur dan proporsional terhadap beban kerja aktual.`,
      `Kajian ini disusun menggunakan metodologi Work Load Analysis (WLA) terintegrasi dengan Data Pegawai Organik PLN, Data Tenaga Alih Daya (TAD), dan Formasi Tenaga Kerja (FTK) Ideal pada SIMAP. Cakupan evaluasi saat ini adalah "${scopeLabel}" dengan basis pembanding "${headcountModeLabel}" pada kajian "${study?.title || 'WLA UP Kapuas 2026'}" (${study?.versiKajian || 'v1.0'}, Status: ${study?.status || 'Draft'}).`,
      `Tujuan utama kajian ini adalah menghitung total beban kerja tahunan (manhour/menit), menetapkan waktu kerja efektif per pegawai, mengukur kebutuhan personel riil vs eksisting (GAP = Kebutuhan WLA − Existing), mengidentifikasi risiko operasional akibat kesenjangan beban kerja, serta menyusun prioritas usulan pemenuhan Pegawai PLN maupun TAD secara objektif.`,
    ],
    bullets: [
      `Total aktivitas yang dianalisis pada cakupan aktif: ${fmt(k.totalAktivitas)} aktivitas terstruktur di ${evaluation.jabatanEvaluations.length} jabatan.`,
      `Total beban kerja tahunan terhitung: ${fmt(k.totalWorkhourMenit)} menit (${fmt(k.totalWorkhourJam, 1)} jam kerja / tahun).`,
      `Basis waktu kerja efektif per pegawai: ${fmt(ewt.waktuKerjaEfektifMenit)} menit/tahun (${fmt(ewt.waktuKerjaEfektifJam, 1)} jam/tahun) dengan metode pembulatan ${roundingLabel}.`,
    ],
  };

  // BAB II: Gambaran Organisasi dan Kondisi Eksisting
  const unitRows = evaluation.byUnit.map((u, idx) => [
    idx + 1,
    u.label,
    u.label === 'UP Kapuas' ? 'Kantor UP Kapuas' : (WLA_PLANT_LOCATIONS[u.label as keyof typeof WLA_PLANT_LOCATIONS] || []).join(', '),
    u.jabatanCount,
    u.totalExistingPln,
    u.totalExistingTad,
    u.totalExistingGabungan,
    u.totalFtkIdeal,
  ]);
  const bab2: KajianChapter = {
    chapterNo: 'BAB II',
    title: 'GAMBARAN ORGANISASI DAN KONDISI EKSISTING SDM',
    paragraphs: [
      `Struktur organisasi dalam kajian WLA SIMAP mengacu langsung pada master Data Pegawai dan Unit Kerja UP Kapuas tanpa duplikasi master organisasi terpisah. Kantor UP Kapuas membawahi fungsi manajerial serta Bidang Operasi, Pemeliharaan, Engineering, Business Support, K3 & Keamanan, dan Lingkungan, sedangkan Unit Layanan mengelola lokasi pembangkit PLTD/PLTG di wilayah kerja masing-masing.`,
      hasData
        ? `Berdasarkan sinkronisasi data SIMAP pada cakupan "${scopeLabel}", jumlah personel eksisting yang terpetakan pada jabatan WLA tercatat sebanyak ${k.totalExistingPln} Pegawai PLN dan ${k.totalExistingTad} Tenaga Alih Daya (total gabungan ${k.totalExistingGabungan} personel), dibandingkan dengan formasi FTK Ideal pembanding sebanyak ${k.totalFtkIdeal} formasi.`
        : `Belum terdapat aktivitas WLA yang tercatat pada cakupan aktif untuk memetakan sebaran organisasi. Silakan lengkapi atau impor REKAP AKTIVITAS terlebih dahulu.`,
    ],
    tables:
      unitRows.length > 0
        ? [
            {
              caption: 'Tabel 2.1 Sebaran Unit Kerja, Pembangkit, Existing PLN & TAD, dan FTK Ideal',
              columns: [
                'No',
                'Unit Kerja',
                'Lokasi / Site Pembangkit',
                'Jabatan WLA',
                'Existing PLN',
                'Existing TAD',
                'Total Existing',
                'FTK Ideal',
              ],
              rows: unitRows,
            },
          ]
        : undefined,
  };

  // BAB III: Analisis Beban Kerja (Work Load Analysis)
  const bidangRows = evaluation.byBidang.map((b, idx) => [
    idx + 1,
    b.label,
    b.jabatanCount,
    b.activityCount,
    fmt(b.totalWorkhourMenit),
    fmt(b.totalWorkhourJam, 1),
    fmt(b.fteMentahTotal, 2),
    b.totalKebutuhanWla,
    `${b.tingkatUtilisasiPct}%`,
  ]);
  const catRows = evaluation.byKategoriAktivitas.map((c, idx) => [
    idx + 1,
    c.kategori,
    c.activityCount,
    fmt(c.totalWorkhourJam, 1),
    `${c.pctOfTotal}%`,
  ]);
  const bab3: KajianChapter = {
    chapterNo: 'BAB III',
    title: 'ANALISIS BEBAN KERJA DAN SIMULASI WAKTU KERJA EFEKTIF',
    paragraphs: [
      `Perhitungan beban kerja dilakukan pada tingkat aktivitas menggunakan formula standar: Workhour (Menit) = Frekuensi/Tahun × Waktu Menit per Satuan Tugas × Jumlah Personil yang Dibutuhkan. Selanjutnya akumulasi Workhour per jabatan dibagi dengan Waktu Kerja Efektif tahunan untuk memperoleh FTE Mentah dan Kebutuhan Personel WLA.`,
      `Pada simulasi waktu kerja efektif saat ini (${workTimeParams?.skenarioLabel || `${ewt.jamKerjaPerHari} Jam Kerja/Hari`}), dari ${ewt.hariKerjaPertahun} hari kerja normal dikurangi ${ewt.totalHariPengurang} hari tidak efektif (cuti, libur nasional, estimasi SPPD, upacara, dan kegiatan rutin), diperoleh ${ewt.hariKerjaEfektif} hari kerja efektif bersih. Dengan durasi ${ewt.jamKerjaPerHari} jam/hari (${ewt.menitKerjaPerHari} menit/hari) dan potongan allowance ${workTimeParams?.kelonggaranPribadiPct ?? 5}% (${fmt(ewt.potonganAllowanceMenit)} menit), waktu kerja efektif per pegawai adalah ${fmt(ewt.waktuKerjaEfektifMenit)} menit/tahun (${fmt(ewt.waktuKerjaEfektifJam, 1)} jam/tahun atau ${ewt.persentaseWaktuEfektif}% dari waktu normal).`,
      k.bidangBebanTertinggi
        ? `Bidang dengan beban kerja tertinggi adalah ${k.bidangBebanTertinggi.label} sebesar ${fmt(k.bidangBebanTertinggi.jam, 1)} jam/tahun (${k.bidangBebanTertinggi.kebutuhanWla} personel WLA). ${k.aktivitasTerbesar ? `Aktivitas dengan kontribusi jam kerja terbesar adalah "${k.aktivitasTerbesar.namaAktivitas}" (${k.aktivitasTerbesar.namaJabatan}, ${k.aktivitasTerbesar.unitKerja}) sebesar ${fmt(k.aktivitasTerbesar.jam, 1)} jam/tahun.` : ''}`
        : 'Belum ada aktivitas untuk merangkum distribusi beban kerja per bidang.',
    ],
    tables: [
      ...(bidangRows.length > 0
        ? [
            {
              caption: 'Tabel 3.1 Rekapitulasi Beban Kerja (Workhour) dan FTE per Bidang',
              columns: [
                'No',
                'Bidang',
                'Jabatan',
                'Aktivitas',
                'Workhour (Menit)',
                'Workhour (Jam)',
                'FTE Mentah',
                'Kebutuhan WLA',
                'Utilisasi',
              ],
              rows: bidangRows,
            },
          ]
        : []),
      ...(catRows.length > 0
        ? [
            {
              caption: 'Tabel 3.2 Komposisi Beban Kerja Berdasarkan Kategori Aktivitas',
              columns: ['No', 'Kategori Aktivitas', 'Jml Aktivitas', 'Total Workhour (Jam)', 'Proporsi'],
              rows: catRows,
            },
          ]
        : []),
    ],
  };

  // BAB IV: Analisis Kebutuhan Personel & GAP (Kebutuhan - Existing)
  const gapRows = [...evaluation.jabatanEvaluations]
    .sort((a, b) => b.gapPersonel - a.gapPersonel)
    .map((j, idx) => {
      const gapDisplay =
        variant === 'pln'
          ? j.kebutuhanPersonelWla - j.existingPln
          : variant === 'tad'
          ? j.gapGabungan
          : j.gapPersonel;
      const existingDisplay =
        variant === 'pln'
          ? j.existingPln
          : variant === 'tad'
          ? j.existingTad
          : j.pegawaiEksisting;
      const st =
        gapDisplay > 0
          ? 'Kekurangan Personel'
          : gapDisplay === 0
          ? 'Kebutuhan Terpenuhi'
          : 'Kelebihan / Surplus';
      return [
        idx + 1,
        j.unitKerja,
        j.bidang,
        j.lokasiPembangkit || '-',
        j.namaJabatan,
        j.kebutuhanPersonelWla,
        j.existingPln,
        j.existingTad,
        existingDisplay,
        gapDisplay > 0 ? `+${gapDisplay}` : gapDisplay,
        `${j.tingkatUtilisasiPct}%`,
        st,
      ];
    });
  const bab4: KajianChapter = {
    chapterNo: 'BAB IV',
    title: 'ANALISIS KEBUTUHAN PERSONEL, PEMENUHAN PLN & TAD, DAN GAP',
    paragraphs: [
      `Sesuai standar kajian WLA SIMAP, selisih kebutuhan dihitung dengan formula GAP = Kebutuhan Personel WLA − Existing Personel. Nilai GAP positif (> 0) menunjukkan kekurangan personel yang berpotensi menimbulkan overload/lembur, GAP nol (= 0) menandakan kebutuhan terpenuhi, sedangkan GAP negatif (< 0) menunjukkan indikasi kelebihan kapasitas / ruang redistribusi.`,
      `Pada cakupan "${scopeLabel}" dengan basis "${headcountModeLabel}", total Kebutuhan Personel WLA mencapai ${k.totalKebutuhanPersonelWla} orang dibandingkan ${k.totalPegawaiEksisting} personel eksisting, menghasilkan GAP neto sebesar ${k.totalGapPersonel > 0 ? `+${k.totalGapPersonel}` : k.totalGapPersonel} orang (akumulasi kekurangan pada jabatan defisit sebesar +${k.totalKekuranganPersonel} orang dan indikasi surplus sebesar ${k.totalSurplusPersonel} orang). Rata-rata tingkat utilisasi waktu kerja tercatat sebesar ${k.tingkatUtilisasiRataRata}%.`,
      k.unitGapTertinggi && k.unitGapTertinggi.kekurangan > 0
        ? `Unit dengan kekurangan personel terbesar adalah ${k.unitGapTertinggi.label} dengan GAP +${k.unitGapTertinggi.gapPersonel} personel. Sebanyak ${evaluation.deficitPositions.length} jabatan berada pada status kekurangan personel dan memerlukan langkah pemenuhan terstruktur.`
        : `Tidak ditemukan defisit agregat yang signifikan pada cakupan terpilih; fokus pengelolaan diarahkan pada penyeimbangan beban antar jabatan dengan utilisasi tinggi.`,
    ],
    tables:
      gapRows.length > 0
        ? [
            {
              caption: 'Tabel 4.1 Perbandingan Kebutuhan Personel WLA vs Existing PLN & TAD per Jabatan',
              columns: [
                'No',
                'Unit Kerja',
                'Bidang',
                'Lokasi',
                'Nama Jabatan',
                'Keb. WLA',
                'PLN',
                'TAD',
                'Eks. Aktif',
                'GAP',
                'Utilisasi',
                'Status',
              ],
              rows: gapRows,
            },
          ]
        : undefined,
  };

  // BAB V: Analisa Risiko Beban Kerja
  const riskRows = evaluation.filteredRisks.map((rk, idx) => [
    idx + 1,
    rk.unitKerja,
    rk.bidang,
    rk.namaJabatan,
    rk.risikoBebanKerja,
    rk.dampak,
    `${rk.likelihood}×${rk.impact} = ${rk.riskScore} (${rk.riskLevel})`,
    rk.rekomendasiTindakLanjut || rk.mitigasi,
    rk.statusMitigasi,
  ]);
  const bab5: KajianChapter = {
    chapterNo: 'BAB V',
    title: 'ANALISA RISIKO BEBAN KERJA DAN MITIGASI OPERASIONAL',
    paragraphs: [
      `Ketimpangan antara beban kerja operasional dengan ketersediaan personel berdampak langsung terhadap keandalan pembangkit, keselamatan kerja (K3), tingkat lembur, kelelahan operator shift, serta keterlambatan penyelesaian Work Order maupun pelaporan kepatuhan.`,
      `Dari Risk Register WLA pada cakupan "${scopeLabel}", teridentifikasi sebanyak ${k.riskTotalCount} item risiko beban kerja, dengan ${k.riskHighOrExtremeCount} risiko berada pada level Tinggi atau Ekstrem dan ${k.riskOpenCount} mitigasi masih dalam status aktif/pemantauan. Penanganan risiko diintegrasikan langsung dengan prioritas pemenuhan SDM pada jabatan yang mengalami defisit atau utilisasi di atas 105%.`,
    ],
    tables:
      riskRows.length > 0
        ? [
            {
              caption: 'Tabel 5.1 Matriks Risiko Beban Kerja dan Rencana Tindak Lanjut',
              columns: [
                'No',
                'Unit Kerja',
                'Bidang',
                'Jabatan',
                'Deskripsi Risiko',
                'Dampak',
                'Skor & Level',
                'Mitigasi / Tindak Lanjut',
                'Status',
              ],
              rows: riskRows,
            },
          ]
        : undefined,
  };

  // BAB VI: Rekomendasi Kebutuhan Personel & Strategi Pemenuhan
  const recRows = mergedRecommendations.map((r, idx) => [
    idx + 1,
    r.unitKerja,
    r.bidang,
    r.lokasiPembangkit || '-',
    r.namaJabatan,
    r.gapPersonel > 0 ? `+${r.gapPersonel}` : r.gapPersonel,
    `${r.utilisasiPct}%`,
    r.prioritas,
    r.strategiPemenuhan,
    r.rekomendasiJumlahPln,
    r.rekomendasiJumlahTad,
    r.statusUsulan,
  ]);
  const bab6: KajianChapter = {
    chapterNo: 'BAB VI',
    title: 'REKOMENDASI KEBUTUHAN PERSONEL & PRIORITAS USULAN (PLN / TAD)',
    paragraphs: [
      `Usulan pemenuhan kebutuhan personel disusun berdasarkan kombinasi besarnya GAP (Kebutuhan − Existing), tingkat utilisasi beban kerja (%), criticality operasional pembangkit, serta keterkaitan risiko Tinggi/Ekstrem. Seluruh usulan analitik di bawah ini disiapkan sebagai bahan pengusulan resmi setelah direview dan disetujui pejabat berwenang.`,
      `Rekapitulasi usulan pada cakupan "${scopeLabel}" mencakup ${mergedRecommendations.length} posisi prioritas (${totalTinggi} Prioritas Tinggi, ${totalMenengah} Prioritas Menengah, ${totalRendah} Prioritas Rendah) dengan proyeksi usulan pemenuhan sebanyak +${totalRekomPln} Pegawai PLN dan +${totalRekomTad} Tenaga Alih Daya (TAD), di samping langkah redistribusi internal dan digitalisasi proses kerja.`,
    ],
    tables:
      recRows.length > 0
        ? [
            {
              caption: 'Tabel 6.1 Matriks Prioritas Usulan & Strategi Pemenuhan Personel',
              columns: [
                'No',
                'Unit Kerja',
                'Bidang',
                'Lokasi',
                'Jabatan',
                'GAP',
                'Utilisasi',
                'Prioritas',
                'Strategi Pemenuhan',
                'Usulan PLN',
                'Usulan TAD',
                'Status Usulan',
              ],
              rows: recRows,
            },
          ]
        : undefined,
  };

  // BAB VII: Kesimpulan & Tindak Lanjut
  const bab7: KajianChapter = {
    chapterNo: 'BAB VII',
    title: 'KESIMPULAN DAN RENCANA TINDAK LANJUT',
    paragraphs: [
      `Berdasarkan hasil Work Load Analysis (WLA) PT PLN Nusantara Power UP Kapuas cakupan "${scopeLabel}", total beban kerja tahunan tercatat sebesar ${fmt(k.totalWorkhourJam, 1)} jam dengan kebutuhan personel sebesar ${k.totalKebutuhanPersonelWla} orang terhadap ${k.totalPegawaiEksisting} personel eksisting (${headcountModeLabel}), menghasilkan GAP neto ${k.totalGapPersonel > 0 ? `+${k.totalGapPersonel}` : k.totalGapPersonel} orang.`,
      `Untuk menjaga keandalan unit pembangkit dan menyeimbangkan beban kerja pegawai, direkomendasikan eksekusi bertahap sesuai matriks prioritas BAB VI serta pemantauan berkala atas parameter jam kerja efektif dan daftar risiko beban kerja pada modul SIMAP WLA.`,
    ],
    bullets: [
      `Validasi berjenjang hasil kajian dari status Draft → Dalam Validasi → Disetujui → Final oleh atasan bidang dan Manager UP Kapuas.`,
      `Prioritas pemenuhan jangka pendek difokuskan pada ${totalTinggi} jabatan Prioritas Tinggi (total proyeksi usulan +${totalRekomPln} Pegawai PLN dan +${totalRekomTad} TAD).`,
      `Sinkronisasi usulan final ke Master FTK Ideal SIMAP dan pengusulan kebutuhan tenaga kerja periode berjalan.`,
    ],
  };

  const chapters: KajianChapter[] =
    variant === 'executive'
      ? [bab1, bab4, bab6, bab7]
      : [bab1, bab2, bab3, bab4, bab5, bab6, bab7];

  return {
    variant,
    documentTitle,
    documentSubtitle,
    organizationName: 'PT PLN NUSANTARA POWER · UNIT PEMBANGKITAN KAPUAS',
    studyTitle: study?.title || 'Kajian WLA UP Kapuas 2026',
    studyVersion: `${study?.tahunKajian || 2026} · ${study?.versiKajian || 'v1.0'}`,
    studyStatus: study?.status || 'Draft',
    scopeLabel,
    headcountModeLabel,
    generatedAtLabel,
    picPenyusun: study?.picPenyusun || 'Tim SDM UP Kapuas',
    reviewerName: study?.reviewer || 'Assistant Manager Business Support',
    approvedByName: study?.approvedByName || 'Manager Unit Pembangkitan Kapuas',
    disclaimerNote:
      'Catatan Tata Kelola: Seluruh angka dihasilkan otomatis dari data aktivitas, parameter waktu kerja efektif, data pegawai PLN, TAD, dan FTK SIMAP. Status "Usulan Analitik" merupakan rekomendasi sistem dan memerlukan verifikasi/persetujuan manajemen sebelum pengusulan resmi.',
    chapters,
    mergedRecommendations,
  };
};

export const exportKajianToPdf = (model: KajianDocumentModel): void => {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 14;
  const maxW = pageW - margin * 2;

  // Header Banner
  pdf.setFillColor(23, 59, 101);
  pdf.rect(0, 0, pageW, 30, 'F');
  pdf.setFillColor(249, 212, 35);
  pdf.rect(0, 30, pageW, 1.5, 'F');

  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.5);
  pdf.text(model.organizationName, margin, 10);
  pdf.setFontSize(12);
  pdf.text(model.documentTitle, margin, 17.5);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.2);
  pdf.text(
    `${model.studyTitle} (${model.studyVersion}) · Status: ${model.studyStatus} · ${model.generatedAtLabel}`,
    margin,
    24.5
  );

  let cursorY = 39;

  const ensureSpace = (needed: number) => {
    if (cursorY + needed > pageH - 18) {
      pdf.addPage();
      cursorY = 16;
    }
  };

  model.chapters.forEach((chap) => {
    ensureSpace(18);
    pdf.setFillColor(240, 246, 252);
    pdf.rect(margin, cursorY - 4.5, maxW, 8.5, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10.5);
    pdf.setTextColor(23, 59, 101);
    pdf.text(`${chap.chapterNo} — ${chap.title}`, margin + 2.5, cursorY + 1);
    cursorY += 8;

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(30, 41, 59);
    chap.paragraphs.forEach((p) => {
      const lines = pdf.splitTextToSize(p, maxW);
      ensureSpace(lines.length * 4.3 + 3);
      pdf.text(lines, margin, cursorY);
      cursorY += lines.length * 4.3 + 2.5;
    });

    if (chap.bullets && chap.bullets.length > 0) {
      chap.bullets.forEach((b) => {
        const lines = pdf.splitTextToSize(`• ${b}`, maxW - 4);
        ensureSpace(lines.length * 4.2 + 2);
        pdf.text(lines, margin + 2, cursorY);
        cursorY += lines.length * 4.2 + 1.5;
      });
      cursorY += 2;
    }

    if (chap.tables) {
      chap.tables.forEach((tbl) => {
        ensureSpace(22);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8.5);
        pdf.setTextColor(0, 114, 188);
        pdf.text(tbl.caption, margin, cursorY);
        cursorY += 2.5;

        autoTable(pdf, {
          startY: cursorY,
          head: [tbl.columns],
          body: tbl.rows.map((r) => r.map((c) => String(c))),
          styles: {
            fontSize: tbl.columns.length > 9 ? 6.2 : 7.2,
            cellPadding: 1.6,
            textColor: [30, 41, 59],
            lineColor: [226, 232, 240],
            lineWidth: 0.2,
          },
          headStyles: {
            fillColor: [23, 59, 101],
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            fontSize: tbl.columns.length > 9 ? 6.3 : 7.3,
          },
          alternateRowStyles: { fillColor: [248, 251, 253] },
          margin: { left: margin, right: margin, bottom: 16 },
        });
        cursorY =
          ((pdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ||
            cursorY) + 7;
      });
    }
    cursorY += 3;
  });

  // Signature block
  ensureSpace(34);
  pdf.setFontSize(7.5);
  pdf.setFont('helvetica', 'italic');
  pdf.setTextColor(100, 116, 139);
  const discLines = pdf.splitTextToSize(model.disclaimerNote, maxW);
  pdf.text(discLines, margin, cursorY);
  cursorY += discLines.length * 3.8 + 8;

  ensureSpace(28);
  const colW = maxW / 3;
  const signers = [
    { role: 'Disusun oleh,', name: model.picPenyusun },
    { role: 'Diperiksa oleh,', name: model.reviewerName },
    { role: 'Disetujui oleh,', name: model.approvedByName },
  ];
  signers.forEach((s, i) => {
    const cx = margin + colW * i + colW / 2;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.2);
    pdf.setTextColor(71, 85, 105);
    pdf.text(s.role, cx, cursorY, { align: 'center' });
    pdf.line(margin + colW * i + 8, cursorY + 16, margin + colW * (i + 1) - 8, cursorY + 16);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(23, 59, 101);
    pdf.text(s.name, cx, cursorY + 21, { align: 'center' });
  });

  const totalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    pdf.setPage(p);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(120, 130, 145);
    pdf.text(
      `SIMAP PT PLN Nusantara Power UP Kapuas · Kajian WLA · Halaman ${p} dari ${totalPages}`,
      pageW / 2,
      pageH - 6,
      { align: 'center' }
    );
  }

  const datePart = format(new Date(), 'yyyyMMdd');
  pdf.save(`SIMAP-Kajian-WLA-${model.variant}-${datePart}.pdf`);
};

export const exportKajianToWord = async (model: KajianDocumentModel): Promise<void> => {
  const children: (Paragraph | Table)[] = [];

  const borderStyle = {
    style: BorderStyle.SINGLE,
    size: 4,
    color: 'CBD5E1',
  };

  // Title Header Block
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: model.organizationName,
          bold: true,
          size: 22,
          color: '0072BC',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 100 },
      children: [
        new TextRun({
          text: model.documentTitle,
          bold: true,
          size: 30,
          color: '173B65',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: model.documentSubtitle,
          size: 20,
          color: '475569',
        }),
      ],
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        ['Nama Kajian', `${model.studyTitle} (${model.studyVersion})`],
        ['Status Dokumen', model.studyStatus],
        ['Cakupan Unit Kerja', model.scopeLabel],
        ['Mode Pembanding Existing', model.headcountModeLabel],
        ['Tanggal Penyusunan', model.generatedAtLabel],
      ].map(
        ([k, v]) =>
          new TableRow({
            children: [
              new TableCell({
                width: { size: 34, type: WidthType.PERCENTAGE },
                shading: { type: ShadingType.CLEAR, fill: 'F1F5F9', color: 'auto' },
                borders: { top: borderStyle, bottom: borderStyle, left: borderStyle, right: borderStyle },
                children: [
                  new Paragraph({
                    spacing: { before: 60, after: 60 },
                    children: [new TextRun({ text: k, bold: true, size: 18, color: '173B65' })],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 66, type: WidthType.PERCENTAGE },
                borders: { top: borderStyle, bottom: borderStyle, left: borderStyle, right: borderStyle },
                children: [
                  new Paragraph({
                    spacing: { before: 60, after: 60 },
                    children: [new TextRun({ text: v, size: 18, color: '1E293B' })],
                  }),
                ],
              }),
            ],
          })
      ),
    }),
    new Paragraph({ text: '', spacing: { after: 200 } })
  );

  // Chapters BAB I - VII
  model.chapters.forEach((chap) => {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 260, after: 120 },
        children: [
          new TextRun({
            text: `${chap.chapterNo} — ${chap.title}`,
            bold: true,
            size: 24,
            color: '173B65',
          }),
        ],
      })
    );

    chap.paragraphs.forEach((p) => {
      children.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { after: 120 },
          children: [new TextRun({ text: p, size: 20, color: '1E293B' })],
        })
      );
    });

    if (chap.bullets && chap.bullets.length > 0) {
      chap.bullets.forEach((b) => {
        children.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { after: 80 },
            children: [new TextRun({ text: b, size: 19, color: '1E293B' })],
          })
        );
      });
    }

    if (chap.tables) {
      chap.tables.forEach((tbl) => {
        children.push(
          new Paragraph({
            spacing: { before: 140, after: 80 },
            children: [
              new TextRun({
                text: tbl.caption,
                bold: true,
                size: 18,
                color: '0072BC',
              }),
            ],
          })
        );

        const headerRow = new TableRow({
          tableHeader: true,
          children: tbl.columns.map(
            (col) =>
              new TableCell({
                shading: { type: ShadingType.CLEAR, fill: '173B65', color: 'auto' },
                borders: { top: borderStyle, bottom: borderStyle, left: borderStyle, right: borderStyle },
                children: [
                  new Paragraph({
                    spacing: { before: 50, after: 50 },
                    children: [
                      new TextRun({
                        text: col,
                        bold: true,
                        size: 16,
                        color: 'FFFFFF',
                      }),
                    ],
                  }),
                ],
              })
          ),
        });

        const dataRows = tbl.rows.map(
          (row, rIdx) =>
            new TableRow({
              children: row.map(
                (cell) =>
                  new TableCell({
                    shading:
                      rIdx % 2 === 1
                        ? { type: ShadingType.CLEAR, fill: 'F8FAFC', color: 'auto' }
                        : undefined,
                    borders: {
                      top: borderStyle,
                      bottom: borderStyle,
                      left: borderStyle,
                      right: borderStyle,
                    },
                    children: [
                      new Paragraph({
                        spacing: { before: 40, after: 40 },
                        children: [
                          new TextRun({
                            text: String(cell),
                            size: 16,
                            color: '1E293B',
                          }),
                        ],
                      }),
                    ],
                  })
              ),
            })
        );

        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [headerRow, ...dataRows],
          }),
          new Paragraph({ text: '', spacing: { after: 140 } })
        );
      });
    }
  });

  // Disclaimer & Signature Table
  children.push(
    new Paragraph({
      spacing: { before: 200, after: 200 },
      children: [
        new TextRun({
          text: model.disclaimerNote,
          italics: true,
          size: 17,
          color: '64748B',
        }),
      ],
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            { role: 'Disusun oleh,', name: model.picPenyusun },
            { role: 'Diperiksa oleh,', name: model.reviewerName },
            { role: 'Disetujui oleh,', name: model.approvedByName },
          ].map(
            (s) =>
              new TableCell({
                width: { size: 33, type: WidthType.PERCENTAGE },
                borders: {
                  top: { style: BorderStyle.NONE, size: 0, color: 'auto' },
                  bottom: { style: BorderStyle.NONE, size: 0, color: 'auto' },
                  left: { style: BorderStyle.NONE, size: 0, color: 'auto' },
                  right: { style: BorderStyle.NONE, size: 0, color: 'auto' },
                },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 560 },
                    children: [new TextRun({ text: s.role, size: 18, color: '475569' })],
                  }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [
                      new TextRun({
                        text: s.name,
                        bold: true,
                        underline: {},
                        size: 19,
                        color: '173B65',
                      }),
                    ],
                  }),
                ],
              })
          ),
        }),
      ],
    })
  );

  const doc = new Document({
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const datePart = format(new Date(), 'yyyyMMdd');
  a.href = url;
  a.download = `SIMAP-Kajian-WLA-${model.variant}-${datePart}.docx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export const printWlaKajianDocument = (model: KajianDocumentModel): void => {
  const esc = (val: string | number): string =>
    String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const chaptersHtml = model.chapters
    .map(
      (ch) => `
      <section class="chapter">
        <h2>${esc(ch.chapterNo)} — ${esc(ch.title)}</h2>
        ${ch.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}
        ${
          ch.bullets && ch.bullets.length > 0
            ? `<ul>${ch.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`
            : ''
        }
        ${
          ch.tables
            ? ch.tables
                .map(
                  (t) => `
              <div class="table-caption">${esc(t.caption)}</div>
              <table>
                <thead><tr>${t.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
                <tbody>${t.rows
                  .map(
                    (row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`
                  )
                  .join('')}</tbody>
              </table>`
                )
                .join('')
            : ''
        }
      </section>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>${esc(model.documentTitle)}</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; font-size: 10.5px; line-height: 1.5; margin: 0; }
  .cover { border-bottom: 3px solid #0072BC; padding-bottom: 12px; margin-bottom: 16px; }
  .org { font-size: 10px; font-weight: 700; color: #0072BC; letter-spacing: 0.06em; }
  h1 { margin: 4px 0; font-size: 16px; color: #173B65; }
  .sub { color: #64748b; margin: 0 0 8px; }
  .meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; background: #f8fafc; border: 1px solid #e2e8f0; padding: 8px 10px; border-radius: 6px; font-size: 9.5px; }
  .chapter { margin-bottom: 18px; }
  h2 { background: #f1f5f9; border-left: 3px solid #0072BC; padding: 5px 8px; font-size: 12px; color: #173B65; margin: 14px 0 8px; }
  p { margin: 0 0 7px; text-align: justify; }
  ul { margin: 4px 0 8px 18px; padding: 0; }
  li { margin-bottom: 3px; }
  .table-caption { font-weight: 700; color: #0072BC; font-size: 9.5px; margin: 10px 0 4px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
  th { background: #173B65; color: #fff; padding: 4px 6px; font-size: 8.5px; text-align: left; border: 1px solid #173B65; }
  td { padding: 4px 6px; font-size: 8.5px; border: 1px solid #e2e8f0; vertical-align: top; }
  tr:nth-child(even) td { background: #f8fbfd; }
  .disclaimer { font-style: italic; color: #64748b; font-size: 9px; margin-top: 14px; }
  .signatures { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-top: 24px; page-break-inside: avoid; }
  .sig-box { text-align: center; font-size: 10px; }
  .sig-line { margin: 42px 16px 6px; border-bottom: 1px solid #94a3b8; }
</style>
</head>
<body>
  <div class="cover">
    <div class="org">${esc(model.organizationName)}</div>
    <h1>${esc(model.documentTitle)}</h1>
    <p class="sub">${esc(model.documentSubtitle)}</p>
    <div class="meta-grid">
      <div><strong>Kajian:</strong> ${esc(model.studyTitle)} (${esc(model.studyVersion)})</div>
      <div><strong>Status:</strong> ${esc(model.studyStatus)}</div>
      <div><strong>Cakupan:</strong> ${esc(model.scopeLabel)}</div>
      <div><strong>Pembanding:</strong> ${esc(model.headcountModeLabel)} · ${esc(model.generatedAtLabel)}</div>
    </div>
  </div>
  ${chaptersHtml}
  <p class="disclaimer">${esc(model.disclaimerNote)}</p>
  <div class="signatures">
    <div class="sig-box"><div>Disusun oleh,</div><div class="sig-line"></div><strong>${esc(model.picPenyusun)}</strong></div>
    <div class="sig-box"><div>Diperiksa oleh,</div><div class="sig-line"></div><strong>${esc(model.reviewerName)}</strong></div>
    <div class="sig-box"><div>Disetujui oleh,</div><div class="sig-line"></div><strong>${esc(model.approvedByName)}</strong></div>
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
