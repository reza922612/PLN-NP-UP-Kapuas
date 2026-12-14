import React, { useEffect, useMemo, useState } from 'react';
import { X, ShieldAlert, Save, Loader2 } from 'lucide-react';
import {
  SppdUnitWork,
  WlaMitigationCategory,
  WlaMitigationStatus,
  WlaRiskItem,
} from '../../types';
import {
  getAllBidangOptionsForUnit,
  getPlantsForWlaUnit,
  WLA_MITIGATION_CATEGORIES,
  WLA_MITIGATION_STATUS_OPTIONS,
  WLA_UNITS,
} from '../../data/wlaConstants';
import {
  computeRiskScoreAndLevel,
  normalizeWlaText,
  WlaJabatanEvaluation,
} from '../../lib/wlaEngine';
import { cn } from '../../lib/utils';

interface WlaRiskModalProps {
  open: boolean;
  editing: WlaRiskItem | null;
  defaultUnit: SppdUnitWork;
  nextNomorUrut: number;
  knownPositions: string[];
  jabatanEvaluations?: WlaJabatanEvaluation[];
  onClose: () => void;
  onSave: (
    input: Omit<
      WlaRiskItem,
      | 'id'
      | 'riskId'
      | 'studyId'
      | 'riskScore'
      | 'riskLevel'
      | 'createdByUid'
      | 'createdByName'
      | 'updatedByUid'
      | 'updatedByName'
      | 'createdAt'
      | 'updatedAt'
    >,
    existing?: WlaRiskItem | null
  ) => Promise<void>;
}

const WlaRiskModal: React.FC<WlaRiskModalProps> = ({
  open,
  editing,
  defaultUnit,
  nextNomorUrut,
  knownPositions,
  jabatanEvaluations = [],
  onClose,
  onSave,
}) => {
  const [nomorUrut, setNomorUrut] = useState(nextNomorUrut);
  const [unitKerja, setUnitKerja] = useState<SppdUnitWork>(defaultUnit);
  const [bidang, setBidang] = useState('');
  const [lokasiPembangkit, setLokasiPembangkit] = useState('');
  const [namaJabatan, setNamaJabatan] = useState('');
  const [gapPersonel, setGapPersonel] = useState<string>('');
  const [risikoBebanKerja, setRisikoBebanKerja] = useState('');
  const [penyebabRisiko, setPenyebabRisiko] = useState('');
  const [dampak, setDampak] = useState('');
  const [mitigasi, setMitigasi] = useState('');
  const [rekomendasiTindakLanjut, setRekomendasiTindakLanjut] = useState('');
  const [kategoriMitigasi, setKategoriMitigasi] =
    useState<WlaMitigationCategory>('Redistribusi Beban Kerja');
  const [pic, setPic] = useState('');
  const [statusMitigasi, setStatusMitigasi] =
    useState<WlaMitigationStatus>('Belum Dimulai');
  const [likelihood, setLikelihood] = useState(3);
  const [impact, setImpact] = useState(3);
  const [keterangan, setKeterangan] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    if (editing) {
      setNomorUrut(editing.nomorUrut || nextNomorUrut);
      setUnitKerja(editing.unitKerja);
      setBidang(editing.bidang);
      setLokasiPembangkit(
        editing.lokasiPembangkit || getPlantsForWlaUnit(editing.unitKerja)[0] || ''
      );
      setNamaJabatan(editing.namaJabatan);
      setGapPersonel(
        typeof editing.gapPersonel === 'number' && Number.isFinite(editing.gapPersonel)
          ? String(editing.gapPersonel)
          : ''
      );
      setRisikoBebanKerja(editing.risikoBebanKerja);
      setPenyebabRisiko(editing.penyebabRisiko || '');
      setDampak(editing.dampak || '');
      setMitigasi(editing.mitigasi);
      setRekomendasiTindakLanjut(editing.rekomendasiTindakLanjut || '');
      setKategoriMitigasi(editing.kategoriMitigasi);
      setPic(editing.pic);
      setStatusMitigasi(editing.statusMitigasi);
      setLikelihood(editing.likelihood);
      setImpact(editing.impact);
      setKeterangan(editing.keterangan || '');
    } else {
      setNomorUrut(nextNomorUrut);
      setUnitKerja(defaultUnit);
      setBidang(getAllBidangOptionsForUnit(defaultUnit)[0] || 'Bidang Operasi');
      setLokasiPembangkit(getPlantsForWlaUnit(defaultUnit)[0] || '');
      setNamaJabatan('');
      setGapPersonel('');
      setRisikoBebanKerja('');
      setPenyebabRisiko('');
      setDampak('');
      setMitigasi('');
      setRekomendasiTindakLanjut('');
      setKategoriMitigasi('Redistribusi Beban Kerja');
      setPic('');
      setStatusMitigasi('Belum Dimulai');
      setLikelihood(3);
      setImpact(3);
      setKeterangan('');
    }
  }, [open, editing, defaultUnit, nextNomorUrut]);

  const bidangOptions = useMemo(() => {
    const opts = getAllBidangOptionsForUnit(unitKerja);
    if (bidang && !opts.includes(bidang)) return [bidang, ...opts];
    return opts;
  }, [unitKerja, bidang]);

  const plantOptions = useMemo(() => {
    const opts = getPlantsForWlaUnit(unitKerja);
    if (lokasiPembangkit && !opts.includes(lokasiPembangkit)) {
      return [lokasiPembangkit, ...opts];
    }
    return opts;
  }, [unitKerja, lokasiPembangkit]);

  useEffect(() => {
    if (!open || editing) return;
    const plants = getPlantsForWlaUnit(unitKerja);
    if (plants.length > 0 && !plants.includes(lokasiPembangkit)) {
      setLokasiPembangkit(plants[0]);
    }
  }, [unitKerja, open, editing, lokasiPembangkit]);

  const matchedJabatanEval = useMemo(() => {
    const jabNorm = normalizeWlaText(namaJabatan);
    if (!jabNorm) return null;
    return (
      jabatanEvaluations.find(
        (j) => j.unitKerja === unitKerja && normalizeWlaText(j.namaJabatan) === jabNorm
      ) || null
    );
  }, [jabatanEvaluations, unitKerja, namaJabatan]);

  useEffect(() => {
    if (!open || editing || !matchedJabatanEval) return;
    setGapPersonel(String(matchedJabatanEval.gapPersonel));
    if (matchedJabatanEval.lokasiPembangkit && matchedJabatanEval.lokasiPembangkit !== '-') {
      setLokasiPembangkit(matchedJabatanEval.lokasiPembangkit);
    }
  }, [open, editing, matchedJabatanEval]);

  const riskPreview = useMemo(
    () => computeRiskScoreAndLevel(likelihood, impact),
    [likelihood, impact]
  );

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaJabatan.trim() || !risikoBebanKerja.trim() || !mitigasi.trim() || !pic.trim()) {
      setErrorMsg('Jabatan, Risiko Beban Kerja, Mitigasi, dan PIC wajib diisi.');
      return;
    }

    const parsedGap =
      gapPersonel.trim() !== '' && Number.isFinite(Number(gapPersonel))
        ? Number(gapPersonel)
        : null;

    setSaving(true);
    setErrorMsg('');
    try {
      await onSave(
        {
          nomorUrut,
          unitKerja,
          bidang: bidang.trim() || 'Bidang Operasi',
          lokasiPembangkit: lokasiPembangkit.trim() || null,
          namaJabatan: namaJabatan.trim(),
          gapPersonel: parsedGap,
          risikoBebanKerja: risikoBebanKerja.trim(),
          penyebabRisiko: penyebabRisiko.trim() || '-',
          dampak: dampak.trim() || '-',
          mitigasi: mitigasi.trim(),
          rekomendasiTindakLanjut: rekomendasiTindakLanjut.trim() || null,
          kategoriMitigasi,
          pic: pic.trim(),
          statusMitigasi,
          likelihood,
          impact,
          keterangan: keterangan.trim() || null,
        },
        editing
      );
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan risiko beban kerja.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#071120]/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-[#0E1A2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-3xl w-full overflow-hidden my-6">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-[#F8FBFD] dark:bg-[#11223B]">
          <div className="flex items-center gap-2.5">
            <ShieldAlert size={18} className="text-[#0072BC] dark:text-[#72C8F1]" />
            <div>
              <h3 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
                {editing ? 'Edit Analisis Risiko Beban Kerja' : 'Tambah Analisis Risiko Beban Kerja'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Kaji risiko operasional, GAP personel terkait, lokasi pembangkit, serta strategi mitigasi &amp; tindak lanjut.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 max-h-[78vh] overflow-y-auto space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Live Risk Score Strip */}
          <div className="p-4 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">
                Skor Risiko Otomatis (Likelihood × Impact)
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                Kemungkinan ({likelihood}) × Dampak ({impact}) = <strong>{riskPreview.score}</strong>
              </p>
            </div>
            <span
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-extrabold tabular-nums',
                riskPreview.level === 'Ekstrem'
                  ? 'bg-red-600 text-white'
                  : riskPreview.level === 'Tinggi'
                  ? 'bg-orange-600 text-white'
                  : riskPreview.level === 'Sedang'
                  ? 'bg-amber-500 text-white'
                  : 'bg-emerald-600 text-white'
              )}
            >
              Level {riskPreview.level} (Skor {riskPreview.score})
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Unit Kerja *
              </label>
              <select
                value={unitKerja}
                onChange={(e) => setUnitKerja(e.target.value as SppdUnitWork)}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              >
                {WLA_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Bidang *
              </label>
              <select
                value={bidang}
                onChange={(e) => setBidang(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              >
                {bidangOptions.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Lokasi Pembangkit
              </label>
              <select
                value={lokasiPembangkit}
                onChange={(e) => setLokasiPembangkit(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              >
                <option value="">-- Pilih Lokasi --</option>
                {plantOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Jabatan Terdampak *
              </label>
              <input
                type="text"
                list="wla-risk-positions"
                value={namaJabatan}
                onChange={(e) => setNamaJabatan(e.target.value)}
                placeholder="Pilih atau ketik jabatan"
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              />
              <datalist id="wla-risk-positions">
                {knownPositions.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[10px] font-bold uppercase text-slate-500">
                  GAP Personel (Keb−Eks)
                </label>
                {matchedJabatanEval && (
                  <button
                    type="button"
                    onClick={() => setGapPersonel(String(matchedJabatanEval.gapPersonel))}
                    className="text-[9.5px] font-extrabold text-[#0072BC] hover:underline"
                  >
                    Ambil WLA ({matchedJabatanEval.gapPersonel > 0 ? `+${matchedJabatanEval.gapPersonel}` : matchedJabatanEval.gapPersonel})
                  </button>
                )}
              </div>
              <input
                type="number"
                value={gapPersonel}
                onChange={(e) => setGapPersonel(e.target.value)}
                placeholder="Opsional (+ kekurangan)"
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Risiko Beban Kerja *
              </label>
              <input
                type="text"
                value={risikoBebanKerja}
                onChange={(e) => setRisikoBebanKerja(e.target.value)}
                placeholder="Contoh: Kelelahan shift dan tingginya jam lembur pada operasi 24 jam"
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Penyebab Risiko
                </label>
                <textarea
                  rows={2}
                  value={penyebabRisiko}
                  onChange={(e) => setPenyebabRisiko(e.target.value)}
                  placeholder="Akar penyebab timbulnya beban kerja berlebih..."
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs text-[#173B65] dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Dampak Operasional &amp; K3
                </label>
                <textarea
                  rows={2}
                  value={dampak}
                  onChange={(e) => setDampak(e.target.value)}
                  placeholder="Konsekuensi terhadap keandalan pembangkit, SLA, atau keselamatan..."
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs text-[#173B65] dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Kategori Mitigasi *
              </label>
              <select
                value={kategoriMitigasi}
                onChange={(e) => setKategoriMitigasi(e.target.value as WlaMitigationCategory)}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              >
                {WLA_MITIGATION_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Likelihood (1–5)
              </label>
              <select
                value={likelihood}
                onChange={(e) => setLikelihood(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
              >
                <option value={1}>1 — Sangat Jarang</option>
                <option value={2}>2 — Jarang</option>
                <option value={3}>3 — Mungkin Terjadi</option>
                <option value={4}>4 — Sering</option>
                <option value={5}>5 — Hampir Pasti</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Impact (1–5)
              </label>
              <select
                value={impact}
                onChange={(e) => setImpact(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 tabular-nums"
              >
                <option value={1}>1 — Tidak Signifikan</option>
                <option value={2}>2 — Ringan</option>
                <option value={3}>3 — Sedang</option>
                <option value={4}>4 — Berat</option>
                <option value={5}>5 — Katastropik / Kritis</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Rencana / Tindakan Mitigasi *
              </label>
              <textarea
                rows={2}
                value={mitigasi}
                onChange={(e) => setMitigasi(e.target.value)}
                placeholder="Contoh: Digitalisasi workflow, penjadwalan rotasi shift, atau pemenuhan personel..."
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs text-[#173B65] dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Rekomendasi Tindak Lanjut (Usulan SDM / Organisasi)
              </label>
              <textarea
                rows={2}
                value={rekomendasiTindakLanjut}
                onChange={(e) => setRekomendasiTindakLanjut(e.target.value)}
                placeholder="Contoh: Usulkan penambahan 2 operator TAD pada PLTD Sei Raya atau cross-training teknisi..."
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs text-[#173B65] dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                PIC Mitigasi *
              </label>
              <input
                type="text"
                value={pic}
                onChange={(e) => setPic(e.target.value)}
                placeholder="Contoh: Asman Operasi / Team Leader"
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Status Mitigasi *
              </label>
              <select
                value={statusMitigasi}
                onChange={(e) => setStatusMitigasi(e.target.value as WlaMitigationStatus)}
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100"
              >
                {WLA_MITIGATION_STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Keterangan
              </label>
              <input
                type="text"
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Opsional"
                className="w-full px-3 py-2 rounded-xl bg-[#F4F8FB] dark:bg-[#091426] border border-slate-200 dark:border-slate-700 text-xs text-[#173B65] dark:text-slate-100"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0072BC] hover:bg-[#173B65] text-white text-xs font-bold disabled:opacity-50"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              {editing ? 'Simpan Perubahan' : 'Simpan Risiko'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default WlaRiskModal;
