import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { uploadFileSmart } from '../lib/fileStorage';
import { logActivity } from '../lib/activityLogger';
import {
  AtkAttachment,
  AtkBudget,
  AtkBudgetAuditEntry,
  AtkCategory,
  AtkItem,
  AtkItemStatus,
  AtkLedgerEntry,
  AtkPurchase,
  AtkPurchaseLineItem,
  AtkStockOpname,
  AtkTransfer,
  AtkUnitWork,
  AtkUsage,
} from '../types';
import {
  ATK_DEFAULT_CATEGORIES,
  ATK_UNIT_CODES,
  ATK_UNIT_OPTIONS,
  canUserManageAtkUnit,
  evaluateAtkStockHealth,
  generateAtkTransactionNumber,
  generateNextAtkCode,
  resolveAtkAccessProfile,
} from '../data/atkConstants';

export interface SaveAtkItemInput {
  unitKerja: AtkUnitWork;
  kodeAtk?: string;
  namaAtk: string;
  kategoriAtk: string;
  spesifikasi: string;
  satuan: string;
  stokAwal: number;
  stokMinimum: number;
  hargaSatuanTerakhir: number;
  lokasiPenyimpanan: string;
  status: AtkItemStatus;
}

export interface SubmitAtkPurchaseInput {
  unitKerja: AtkUnitWork;
  tanggalPembelian: string;
  namaToko: string;
  nomorNota: string;
  nomorPrkCoa?: string;
  sumberAnggaran: string;
  keterangan?: string;
  items: Array<{
    itemId: string;
    jumlah: number;
    hargaSatuan: number;
  }>;
  notaFile?: File | null;
}

export interface SubmitAtkUsageInput {
  unitKerja: AtkUnitWork;
  itemId: string;
  jumlah: number;
  employeeId?: string | null;
  namaPegawai: string;
  nip: string;
  bidang: string;
  tanggalPengambilan: string;
  keperluan: string;
}

export interface SubmitAtkTransferInput {
  unitAsal: AtkUnitWork;
  unitTujuan: AtkUnitWork;
  itemIdAsal: string;
  jumlah: number;
  tanggalTransfer: string;
  penanggungJawab: string;
  keterangan: string;
  buktiFile?: File | null;
}

export interface SubmitAtkOpnameInput {
  unitKerja: AtkUnitWork;
  tanggalOpname: string;
  itemId: string;
  stokFisik: number;
  keterangan: string;
  petugasPemeriksa: string;
  alasanPenyesuaian?: string;
}

export interface SaveAtkBudgetInput {
  unitKerja: AtkUnitWork;
  tahun: number;
  paguAnggaran: number;
  catatan?: string;
  reason?: string;
}

const clamp = (val: unknown, max: number, fallback = ''): string => {
  const s = String(val ?? '').trim();
  return (s || fallback).slice(0, max);
};

const getSortableTime = (val: any): number => {
  if (!val) return 0;
  if (typeof val.toMillis === 'function') return val.toMillis();
  if (val.seconds) return val.seconds * 1000;
  const parsed = Date.parse(String(val));
  return Number.isNaN(parsed) ? 0 : parsed;
};

export function useAtk(enabled = true) {
  const { user, profile } = useAuth();
  const [categories, setCategories] = useState<AtkCategory[]>([]);
  const [items, setItems] = useState<AtkItem[]>([]);
  const [purchases, setPurchases] = useState<AtkPurchase[]>([]);
  const [usages, setUsages] = useState<AtkUsage[]>([]);
  const [transfers, setTransfers] = useState<AtkTransfer[]>([]);
  const [opnames, setOpnames] = useState<AtkStockOpname[]>([]);
  const [budgets, setBudgets] = useState<AtkBudget[]>([]);
  const [ledger, setLedger] = useState<AtkLedgerEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(enabled);

  const access = useMemo(() => resolveAtkAccessProfile(profile), [profile]);
  const isViewerOrAbove = !!profile && profile.role !== 'employee';

  useEffect(() => {
    if (!enabled || !user || !profile) {
      setCategories([]);
      setItems([]);
      setPurchases([]);
      setUsages([]);
      setTransfers([]);
      setOpnames([]);
      setBudgets([]);
      setLedger([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        collection(db, 'atk_categories'),
        (snap) => {
          const list = snap.docs.map(
            (d) => ({ id: d.id, ...d.data() } as AtkCategory)
          );
          list.sort(
            (a, b) =>
              (a.sortOrder ?? 99) - (b.sortOrder ?? 99) ||
              a.name.localeCompare(b.name)
          );
          setCategories(list);
        },
        (err) => console.warn('atk_categories listener:', err)
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'atk_items'),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AtkItem));
          list.sort(
            (a, b) =>
              a.unitKerja.localeCompare(b.unitKerja) ||
              a.namaAtk.localeCompare(b.namaAtk)
          );
          setItems(list);
          setLoading(false);
        },
        (err) => {
          console.error('atk_items listener error:', err);
          setLoading(false);
        }
      )
    );

    const usagesQuery = isViewerOrAbove
      ? query(collection(db, 'atk_usages'), orderBy('createdAt', 'desc'))
      : query(collection(db, 'atk_usages'), where('createdByUid', '==', user.uid));

    unsubs.push(
      onSnapshot(
        usagesQuery,
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AtkUsage));
          list.sort(
            (a, b) =>
              b.tanggalPengambilan.localeCompare(a.tanggalPengambilan) ||
              getSortableTime(b.createdAt) - getSortableTime(a.createdAt)
          );
          setUsages(list);
        },
        (err) => console.warn('atk_usages listener:', err)
      )
    );

    if (isViewerOrAbove) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'atk_purchases'), orderBy('createdAt', 'desc')),
          (snap) => {
            const list = snap.docs.map(
              (d) => ({ id: d.id, ...d.data() } as AtkPurchase)
            );
            list.sort(
              (a, b) =>
                b.tanggalPembelian.localeCompare(a.tanggalPembelian) ||
                getSortableTime(b.createdAt) - getSortableTime(a.createdAt)
            );
            setPurchases(list);
          },
          (err) => console.warn('atk_purchases listener:', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'atk_transfers'), orderBy('createdAt', 'desc')),
          (snap) => {
            const list = snap.docs.map(
              (d) => ({ id: d.id, ...d.data() } as AtkTransfer)
            );
            list.sort(
              (a, b) =>
                b.tanggalTransfer.localeCompare(a.tanggalTransfer) ||
                getSortableTime(b.createdAt) - getSortableTime(a.createdAt)
            );
            setTransfers(list);
          },
          (err) => console.warn('atk_transfers listener:', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'atk_opnames'), orderBy('createdAt', 'desc')),
          (snap) => {
            const list = snap.docs.map(
              (d) => ({ id: d.id, ...d.data() } as AtkStockOpname)
            );
            list.sort(
              (a, b) =>
                b.tanggalOpname.localeCompare(a.tanggalOpname) ||
                getSortableTime(b.createdAt) - getSortableTime(a.createdAt)
            );
            setOpnames(list);
          },
          (err) => console.warn('atk_opnames listener:', err)
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'atk_budgets'),
          (snap) => {
            const list = snap.docs.map(
              (d) => ({ id: d.id, ...d.data() } as AtkBudget)
            );
            list.sort(
              (a, b) => b.tahun - a.tahun || a.unitKerja.localeCompare(b.unitKerja)
            );
            setBudgets(list);
          },
          (err) => console.warn('atk_budgets listener:', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'atk_stock_ledger'), orderBy('createdAt', 'desc')),
          (snap) => {
            const list = snap.docs.map(
              (d) => ({ id: d.id, ...d.data() } as AtkLedgerEntry)
            );
            list.sort(
              (a, b) =>
                b.tanggalTransaksi.localeCompare(a.tanggalTransaksi) ||
                getSortableTime(b.createdAt) - getSortableTime(a.createdAt)
            );
            setLedger(list);
          },
          (err) => console.warn('atk_stock_ledger listener:', err)
        )
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [enabled, user, profile, isViewerOrAbove]);

  const activeCategoryNames = useMemo(() => {
    const dbActive = categories.filter((c) => c.isActive).map((c) => c.name);
    if (dbActive.length > 0) return dbActive;
    return ATK_DEFAULT_CATEGORIES;
  }, [categories]);

  // Seed default categories (admin up / super_admin only)
  const seedDefaultCategories = useCallback(async () => {
    if (!user || !access.canManageAllUnits) return;
    for (let idx = 0; idx < ATK_DEFAULT_CATEGORIES.length; idx += 1) {
      const name = ATK_DEFAULT_CATEGORIES[idx];
      const exists = categories.some(
        (c) => c.name.toLowerCase() === name.toLowerCase()
      );
      if (exists) continue;
      const catRef = doc(collection(db, 'atk_categories'));
      await setDoc(catRef, {
        categoryId: catRef.id,
        name,
        description: `Kategori standar ${name} SIMAP UP Kapuas`,
        isActive: true,
        sortOrder: idx + 1,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }, [user, access.canManageAllUnits, categories]);

  const saveCategory = useCallback(
    async (input: { name: string; description?: string; isActive?: boolean }, existing?: AtkCategory) => {
      if (!user || !access.canManageAllUnits) {
        throw new Error('Hanya Super Admin atau Admin UP Kapuas yang dapat mengelola kategori ATK.');
      }
      const cleanName = clamp(input.name, 128);
      if (!cleanName) throw new Error('Nama kategori wajib diisi.');

      const dup = categories.find(
        (c) => c.name.toLowerCase() === cleanName.toLowerCase() && c.id !== existing?.id
      );
      if (dup) throw new Error(`Kategori "${cleanName}" sudah terdaftar.`);

      try {
        if (existing?.id) {
          await updateDoc(doc(db, 'atk_categories', existing.id), {
            name: cleanName,
            description: clamp(input.description, 300) || null,
            isActive: input.isActive ?? existing.isActive,
            updatedAt: serverTimestamp(),
          });
          await logActivity({
            action: 'UPDATE',
            entityType: 'atk',
            entityId: existing.id,
            entityName: cleanName,
            description: `Memperbarui kategori ATK "${cleanName}".`,
          });
        } else {
          const catRef = doc(collection(db, 'atk_categories'));
          await setDoc(catRef, {
            categoryId: catRef.id,
            name: cleanName,
            description: clamp(input.description, 300) || null,
            isActive: input.isActive ?? true,
            sortOrder: categories.length + 1,
            createdByUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await logActivity({
            action: 'CREATE',
            entityType: 'atk',
            entityId: catRef.id,
            entityName: cleanName,
            description: `Menambahkan kategori ATK baru "${cleanName}".`,
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'atk_categories');
        throw err;
      }
    },
    [user, access.canManageAllUnits, categories]
  );

  // Master Data ATK CRUD
  const saveItem = useCallback(
    async (input: SaveAtkItemInput, existing?: AtkItem): Promise<string> => {
      if (!user || !profile) throw new Error('Sesi login tidak aktif.');
      if (!canUserManageAtkUnit(access, input.unitKerja)) {
        throw new Error(`Anda tidak memiliki kewenangan mengelola ATK untuk unit ${input.unitKerja}.`);
      }

      const namaAtk = clamp(input.namaAtk, 200);
      const kategoriAtk = clamp(input.kategoriAtk, 128);
      const satuan = clamp(input.satuan, 64);
      const lokasiPenyimpanan = clamp(input.lokasiPenyimpanan, 200, 'Gudang ATK Unit');
      if (!namaAtk || !kategoriAtk || !satuan) {
        throw new Error('Nama ATK, Kategori, dan Satuan wajib diisi.');
      }

      const stokAwal = Math.max(0, Number(input.stokAwal) || 0);
      const stokMinimum = Math.max(0, Number(input.stokMinimum) || 0);
      const hargaSatuanTerakhir = Math.max(0, Number(input.hargaSatuanTerakhir) || 0);

      const dupName = items.find(
        (i) =>
          i.unitKerja === input.unitKerja &&
          i.namaAtk.toLowerCase() === namaAtk.toLowerCase() &&
          i.satuan.toLowerCase() === satuan.toLowerCase() &&
          i.id !== existing?.id
      );
      if (dupName) {
        throw new Error(`ATK "${namaAtk} (${satuan})" sudah terdaftar di ${input.unitKerja}.`);
      }

      try {
        if (existing?.id) {
          if (!canUserManageAtkUnit(access, existing.unitKerja)) {
            throw new Error('Tidak memiliki kewenangan mengubah data unit ini.');
          }
          await updateDoc(doc(db, 'atk_items', existing.id), {
            namaAtk,
            kategoriAtk,
            spesifikasi: clamp(input.spesifikasi, 500),
            satuan,
            stokMinimum,
            hargaSatuanTerakhir,
            lokasiPenyimpanan,
            status: input.status,
            updatedAt: serverTimestamp(),
          });
          await logActivity({
            action: 'UPDATE',
            entityType: 'atk',
            entityId: existing.id,
            entityName: `${existing.kodeAtk} · ${namaAtk}`,
            description: `Memperbarui master ATK ${namaAtk} (${existing.unitKerja}).`,
          });
          return existing.id;
        }

        const itemRef = doc(collection(db, 'atk_items'));
        const existingUnitCodes = items
          .filter((i) => i.unitKerja === input.unitKerja)
          .map((i) => i.kodeAtk);
        const kodeAtk = clamp(
          input.kodeAtk || generateNextAtkCode(input.unitKerja, existingUnitCodes),
          64
        );
        const ledgerRef = doc(collection(db, 'atk_stock_ledger'));
        const todayStr = new Date().toISOString().slice(0, 10);

        await runTransaction(db, async (tx) => {
          tx.set(itemRef, {
            itemId: itemRef.id,
            kodeAtk,
            namaAtk,
            kategoriAtk,
            spesifikasi: clamp(input.spesifikasi, 500),
            satuan,
            stokAwal,
            currentStock: stokAwal,
            stokMinimum,
            hargaSatuanTerakhir,
            unitKerja: input.unitKerja,
            lokasiPenyimpanan,
            status: input.status,
            createdByUid: user.uid,
            createdByName: clamp(profile.displayName || user.email, 256, 'Admin'),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          tx.set(ledgerRef, {
            ledgerId: ledgerRef.id,
            tanggalTransaksi: todayStr,
            nomorTransaksi: `INIT-${kodeAtk}`,
            unitKerja: input.unitKerja,
            itemId: itemRef.id,
            kodeAtk,
            namaAtk,
            kategoriAtk,
            satuan,
            jenisTransaksi: 'Stok Awal',
            stokMasuk: stokAwal,
            stokKeluar: 0,
            saldoStok: stokAwal,
            keterangan: `Pencatatan stok awal master ATK (${lokasiPenyimpanan}).`,
            referenceId: itemRef.id,
            petugasUid: user.uid,
            petugasName: clamp(profile.displayName || user.email, 256, 'Admin'),
            createdAt: serverTimestamp(),
          });
        });

        await logActivity({
          action: 'CREATE',
          entityType: 'atk',
          entityId: itemRef.id,
          entityName: `${kodeAtk} · ${namaAtk}`,
          description: `Menambahkan master ATK baru ${namaAtk} (${stokAwal} ${satuan}) pada unit ${input.unitKerja}.`,
        });

        return itemRef.id;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'atk_items');
        throw err;
      }
    },
    [user, profile, access, items]
  );

  const toggleItemStatus = useCallback(
    async (item: AtkItem) => {
      if (!item.id || !canUserManageAtkUnit(access, item.unitKerja)) {
        throw new Error('Tidak memiliki kewenangan mengubah status item ATK ini.');
      }
      const nextStatus: AtkItemStatus = item.status === 'Aktif' ? 'Nonaktif' : 'Aktif';
      await updateDoc(doc(db, 'atk_items', item.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      await logActivity({
        action: 'UPDATE',
        entityType: 'atk',
        entityId: item.id,
        entityName: `${item.kodeAtk} · ${item.namaAtk}`,
        description: `Mengubah status ATK ${item.namaAtk} (${item.unitKerja}) menjadi ${nextStatus}.`,
      });
    },
    [access]
  );

  const deleteItemControlled = useCallback(
    async (item: AtkItem) => {
      if (!item.id) return;
      if (profile?.role !== 'super_admin') {
        throw new Error('Penghapusan permanen master ATK hanya diizinkan untuk Super Admin. Gunakan Nonaktifkan jika sudah tidak dipakai.');
      }
      const hasHistory =
        usages.some((u) => u.itemId === item.id) ||
        purchases.some((p) => p.items.some((li) => li.itemId === item.id)) ||
        transfers.some((t) => t.itemIdAsal === item.id || t.itemIdTujuan === item.id) ||
        opnames.some((o) => o.itemId === item.id);

      if (hasHistory) {
        throw new Error(
          'ATK ini sudah memiliki riwayat transaksi permanen dan tidak boleh dihapus. Ubah status menjadi Nonaktif untuk mengarsipkan.'
        );
      }

      await deleteDoc(doc(db, 'atk_items', item.id));
      await logActivity({
        action: 'DELETE',
        entityType: 'atk',
        entityId: item.id,
        entityName: `${item.kodeAtk} · ${item.namaAtk}`,
        description: `Menghapus master ATK tanpa transaksi: ${item.namaAtk} (${item.unitKerja}).`,
      });
    },
    [profile?.role, usages, purchases, transfers, opnames]
  );

  const importItemsFromExcel = useCallback(
    async (
      rows: Array<{
        namaAtk: string;
        kategoriAtk: string;
        spesifikasi?: string;
        satuan: string;
        stokAwal: number;
        stokMinimum: number;
        hargaSatuanTerakhir: number;
        unitKerja: AtkUnitWork;
        lokasiPenyimpanan?: string;
      }>
    ): Promise<{ inserted: number; skipped: number; errors: string[] }> => {
      if (!user || !profile) throw new Error('Sesi login tidak aktif.');
      let inserted = 0;
      let skipped = 0;
      const errors: string[] = [];
      const trackedCodesByUnit: Record<string, string[]> = {};
      ATK_UNIT_OPTIONS.forEach((u) => {
        trackedCodesByUnit[u] = items.filter((i) => i.unitKerja === u).map((i) => i.kodeAtk);
      });

      for (let idx = 0; idx < rows.length; idx += 1) {
        const row = rows[idx];
        const rowNum = idx + 2;
        if (!row.namaAtk || !row.satuan || !row.kategoriAtk) {
          errors.push(`Baris ${rowNum}: Nama ATK, Kategori, dan Satuan wajib diisi.`);
          skipped += 1;
          continue;
        }
        if (!canUserManageAtkUnit(access, row.unitKerja)) {
          errors.push(`Baris ${rowNum}: Tidak memiliki izin impor ke unit ${row.unitKerja}.`);
          skipped += 1;
          continue;
        }
        const alreadyExists = items.some(
          (i) =>
            i.unitKerja === row.unitKerja &&
            i.namaAtk.toLowerCase() === row.namaAtk.trim().toLowerCase() &&
            i.satuan.toLowerCase() === row.satuan.trim().toLowerCase()
        );
        if (alreadyExists) {
          skipped += 1;
          continue;
        }

        try {
          const nextCode = generateNextAtkCode(row.unitKerja, trackedCodesByUnit[row.unitKerja]);
          trackedCodesByUnit[row.unitKerja].push(nextCode);
          await saveItem({
            unitKerja: row.unitKerja,
            kodeAtk: nextCode,
            namaAtk: row.namaAtk,
            kategoriAtk: row.kategoriAtk,
            spesifikasi: row.spesifikasi || '',
            satuan: row.satuan,
            stokAwal: Math.max(0, Number(row.stokAwal) || 0),
            stokMinimum: Math.max(0, Number(row.stokMinimum) || 5),
            hargaSatuanTerakhir: Math.max(0, Number(row.hargaSatuanTerakhir) || 0),
            lokasiPenyimpanan: row.lokasiPenyimpanan || 'Gudang ATK Unit',
            status: 'Aktif',
          });
          inserted += 1;
        } catch (err: any) {
          errors.push(`Baris ${rowNum}: ${err?.message || 'Gagal disimpan'}`);
          skipped += 1;
        }
      }

      return { inserted, skipped, errors };
    },
    [user, profile, access, items, saveItem]
  );

  // 3. Input Pembelian ATK (Multi-item atomic transaction)
  const submitPurchase = useCallback(
    async (input: SubmitAtkPurchaseInput): Promise<AtkPurchase> => {
      if (!user || !profile) throw new Error('Sesi login tidak aktif.');
      if (!canUserManageAtkUnit(access, input.unitKerja)) {
        throw new Error(`Anda tidak memiliki kewenangan mencatat pembelian ATK untuk unit ${input.unitKerja}.`);
      }
      if (!input.items.length) {
        throw new Error('Minimal pilih 1 jenis ATK dalam transaksi pembelian.');
      }

      const nomorNota = clamp(input.nomorNota, 128);
      const namaToko = clamp(input.namaToko, 256);
      if (!nomorNota || !namaToko || !input.tanggalPembelian) {
        throw new Error('Tanggal pembelian, nama toko/penyedia, dan nomor nota wajib diisi.');
      }

      const dedupeKey = `${input.unitKerja}__${nomorNota.toLowerCase()}__${input.tanggalPembelian}`;
      const dupPurchase = purchases.find((p) => p.dedupeKey === dedupeKey);
      if (dupPurchase) {
        throw new Error(
          `Transaksi dengan Nomor Nota "${nomorNota}" pada tanggal ${input.tanggalPembelian} di unit ${input.unitKerja} sudah tercatat (${dupPurchase.nomorTransaksi}).`
        );
      }

      const purchaseRef = doc(collection(db, 'atk_purchases'));
      let dokumenBukti: AtkAttachment | null = null;
      if (input.notaFile) {
        const upUrl = await uploadFileSmart({
          file: input.notaFile,
          fileName: input.notaFile.name,
          storagePath: `atk/purchases/${purchaseRef.id}/${Date.now()}_${input.notaFile.name}`,
          category: 'atk_nota',
          label: `Nota Pembelian ATK ${nomorNota}`,
        });
        dokumenBukti = {
          name: input.notaFile.name,
          url: upUrl,
          size: input.notaFile.size,
          type: input.notaFile.type || 'application/octet-stream',
          uploadedAt: new Date().toISOString(),
        };
      }

      const nomorTransaksi = generateAtkTransactionNumber(
        'BELI',
        input.unitKerja,
        input.tanggalPembelian
      );
      const petugasName = clamp(profile.displayName || user.email, 256, 'Admin');

      // Consolidate duplicate line items if the same itemId was picked twice
      const consolidatedMap = new Map<string, { itemId: string; jumlah: number; hargaSatuan: number }>();
      input.items.forEach((li) => {
        const qty = Number(li.jumlah) || 0;
        const price = Math.max(0, Number(li.hargaSatuan) || 0);
        if (qty <= 0 || !li.itemId) return;
        const prev = consolidatedMap.get(li.itemId);
        if (prev) {
          prev.jumlah += qty;
          prev.hargaSatuan = price;
        } else {
          consolidatedMap.set(li.itemId, { itemId: li.itemId, jumlah: qty, hargaSatuan: price });
        }
      });

      const lineEntries = Array.from(consolidatedMap.values());
      if (lineEntries.length === 0) {
        throw new Error('Jumlah pembelian setiap ATK harus lebih dari 0.');
      }

      const createdRecord = await runTransaction(db, async (tx) => {
        // ALL READS FIRST
        const itemSnaps = await Promise.all(
          lineEntries.map((li) => tx.get(doc(db, 'atk_items', li.itemId)))
        );

        const resolvedLineItems: AtkPurchaseLineItem[] = [];
        const ledgerPayloads: Array<{
          ref: ReturnType<typeof doc>;
          data: Record<string, any>;
        }> = [];
        const itemUpdates: Array<{
          ref: ReturnType<typeof doc>;
          newStock: number;
          hargaSatuan: number;
        }> = [];

        let totalItemQty = 0;
        let totalBiaya = 0;

        itemSnaps.forEach((snap, idx) => {
          const li = lineEntries[idx];
          if (!snap.exists()) {
            throw new Error('Salah satu ATK yang dipilih tidak ditemukan di database.');
          }
          const itemData = snap.data() as AtkItem;
          if (itemData.unitKerja !== input.unitKerja) {
            throw new Error(
              `ATK "${itemData.namaAtk}" terdaftar pada ${itemData.unitKerja}, bukan ${input.unitKerja}.`
            );
          }
          if (itemData.status !== 'Aktif') {
            throw new Error(`ATK "${itemData.namaAtk}" berstatus Nonaktif.`);
          }

          const newStock = Number(itemData.currentStock || 0) + li.jumlah;
          const subtotal = li.jumlah * li.hargaSatuan;
          totalItemQty += li.jumlah;
          totalBiaya += subtotal;

          resolvedLineItems.push({
            itemId: snap.id,
            kodeAtk: itemData.kodeAtk,
            namaAtk: itemData.namaAtk,
            kategoriAtk: itemData.kategoriAtk,
            satuan: itemData.satuan,
            jumlah: li.jumlah,
            hargaSatuan: li.hargaSatuan,
            subtotal,
          });

          itemUpdates.push({
            ref: doc(db, 'atk_items', snap.id),
            newStock,
            hargaSatuan: li.hargaSatuan,
          });

          const ledgerRef = doc(collection(db, 'atk_stock_ledger'));
          ledgerPayloads.push({
            ref: ledgerRef,
            data: {
              ledgerId: ledgerRef.id,
              tanggalTransaksi: input.tanggalPembelian,
              nomorTransaksi,
              unitKerja: input.unitKerja,
              itemId: snap.id,
              kodeAtk: itemData.kodeAtk,
              namaAtk: itemData.namaAtk,
              kategoriAtk: itemData.kategoriAtk,
              satuan: itemData.satuan,
              jenisTransaksi: 'Pembelian',
              stokMasuk: li.jumlah,
              stokKeluar: 0,
              saldoStok: newStock,
              keterangan: clamp(
                `Pembelian dari ${namaToko} (Nota: ${nomorNota})${input.keterangan ? ` · ${input.keterangan}` : ''}`,
                500
              ),
              referenceId: purchaseRef.id,
              petugasUid: user.uid,
              petugasName,
              createdAt: serverTimestamp(),
            },
          });
        });

        // ALL WRITES SECOND
        itemUpdates.forEach((u) => {
          tx.update(u.ref, {
            currentStock: u.newStock,
            hargaSatuanTerakhir: u.hargaSatuan,
            updatedAt: serverTimestamp(),
          });
        });

        const purchaseData: Omit<AtkPurchase, 'id'> = {
          purchaseId: purchaseRef.id,
          nomorTransaksi,
          dedupeKey,
          unitKerja: input.unitKerja,
          tanggalPembelian: input.tanggalPembelian,
          items: resolvedLineItems,
          totalItemQty,
          totalBiaya,
          namaToko,
          nomorNota,
          nomorPrkCoa: clamp(input.nomorPrkCoa, 128) || null,
          sumberAnggaran: clamp(input.sumberAnggaran, 128, 'Anggaran Operasi (AO)'),
          dokumenBukti,
          keterangan: clamp(input.keterangan, 500) || null,
          createdByUid: user.uid,
          createdByName: petugasName,
          createdByEmail: clamp(user.email, 256),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        tx.set(purchaseRef, purchaseData);
        ledgerPayloads.forEach((lp) => tx.set(lp.ref, lp.data));

        return { id: purchaseRef.id, ...purchaseData };
      });

      await logActivity({
        action: 'CREATE',
        entityType: 'atk',
        entityId: purchaseRef.id,
        entityName: `${nomorTransaksi} · ${namaToko}`,
        description: `Pembelian ${createdRecord.items.length} jenis ATK (${createdRecord.totalItemQty} item, Rp ${createdRecord.totalBiaya.toLocaleString('id-ID')}) di ${input.unitKerja}.`,
      });

      return createdRecord;
    },
    [user, profile, access, purchases]
  );

  // 4. Input Pemakaian / Pengambilan ATK
  const submitUsage = useCallback(
    async (input: SubmitAtkUsageInput): Promise<AtkUsage> => {
      if (!user || !profile) throw new Error('Sesi login tidak aktif.');
      const isManager = canUserManageAtkUnit(access, input.unitKerja);
      const isSelfEmployee = profile.role === 'employee';
      if (!isManager && !isSelfEmployee) {
        throw new Error(`Anda tidak memiliki kewenangan mencatat pemakaian ATK untuk ${input.unitKerja}.`);
      }

      const jumlah = Number(input.jumlah) || 0;
      if (jumlah <= 0) throw new Error('Jumlah pengambilan harus lebih dari 0.');
      const keperluan = clamp(input.keperluan, 500);
      if (!keperluan || !input.namaPegawai || !input.nip) {
        throw new Error('Nama pegawai, NIP, dan keperluan pengambilan wajib diisi.');
      }

      const usageRef = doc(collection(db, 'atk_usages'));
      const nomorTransaksi = generateAtkTransactionNumber(
        'PAKAI',
        input.unitKerja,
        input.tanggalPengambilan
      );
      const dedupeKey = `${input.unitKerja}__${input.itemId}__${input.nip}__${input.tanggalPengambilan}__${Date.now()}`;
      const petugasName = clamp(profile.displayName || user.email, 256, 'User');

      const record = await runTransaction(db, async (tx) => {
        const itemRef = doc(db, 'atk_items', input.itemId);
        const itemSnap = await tx.get(itemRef);
        if (!itemSnap.exists()) {
          throw new Error('Data ATK tidak ditemukan.');
        }
        const itemData = itemSnap.data() as AtkItem;
        if (itemData.unitKerja !== input.unitKerja) {
          throw new Error('Unit kerja item ATK tidak sesuai dengan unit pengambilan.');
        }
        if (itemData.status !== 'Aktif') {
          throw new Error(`ATK "${itemData.namaAtk}" sedang Nonaktif.`);
        }

        const stokSebelum = Number(itemData.currentStock || 0);
        if (jumlah > stokSebelum) {
          throw new Error(
            `Stok tidak mencukupi! Stok tersedia untuk ${itemData.namaAtk}: ${stokSebelum} ${itemData.satuan}.`
          );
        }

        if (isManager) {
          const stokSesudah = stokSebelum - jumlah;
          tx.update(itemRef, {
            currentStock: stokSesudah,
            updatedAt: serverTimestamp(),
          });

          const usagePayload: Omit<AtkUsage, 'id'> = {
            usageId: usageRef.id,
            nomorTransaksi,
            dedupeKey,
            unitKerja: input.unitKerja,
            itemId: itemSnap.id,
            kodeAtk: itemData.kodeAtk,
            namaAtk: itemData.namaAtk,
            kategoriAtk: itemData.kategoriAtk,
            satuan: itemData.satuan,
            jumlah,
            stokSebelum,
            stokSesudah,
            employeeId: input.employeeId || null,
            namaPegawai: clamp(input.namaPegawai, 256),
            nip: clamp(input.nip, 64),
            bidang: clamp(input.bidang, 256, 'UP Kapuas'),
            tanggalPengambilan: input.tanggalPengambilan,
            keperluan,
            status: 'Selesai',
            approvedByUid: user.uid,
            approvedByName: petugasName,
            approvedAt: new Date().toISOString(),
            rejectionReason: null,
            createdByUid: user.uid,
            createdByName: petugasName,
            createdByEmail: clamp(user.email, 256),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          tx.set(usageRef, usagePayload);

          const ledgerRef = doc(collection(db, 'atk_stock_ledger'));
          tx.set(ledgerRef, {
            ledgerId: ledgerRef.id,
            tanggalTransaksi: input.tanggalPengambilan,
            nomorTransaksi,
            unitKerja: input.unitKerja,
            itemId: itemSnap.id,
            kodeAtk: itemData.kodeAtk,
            namaAtk: itemData.namaAtk,
            kategoriAtk: itemData.kategoriAtk,
            satuan: itemData.satuan,
            jenisTransaksi: 'Pemakaian',
            stokMasuk: 0,
            stokKeluar: jumlah,
            saldoStok: stokSesudah,
            keterangan: clamp(
              `Pengambilan oleh ${input.namaPegawai} (${input.bidang}) · ${keperluan}`,
              500
            ),
            referenceId: usageRef.id,
            petugasUid: user.uid,
            petugasName,
            createdAt: serverTimestamp(),
          });

          return { id: usageRef.id, ...usagePayload };
        }

        // Pegawai self-service submits Menunggu Persetujuan without altering stock yet
        const requestPayload: Omit<AtkUsage, 'id'> = {
          usageId: usageRef.id,
          nomorTransaksi,
          dedupeKey,
          unitKerja: input.unitKerja,
          itemId: itemSnap.id,
          kodeAtk: itemData.kodeAtk,
          namaAtk: itemData.namaAtk,
          kategoriAtk: itemData.kategoriAtk,
          satuan: itemData.satuan,
          jumlah,
          stokSebelum,
          stokSesudah: stokSebelum,
          employeeId: input.employeeId || profile.employeeId || null,
          namaPegawai: clamp(input.namaPegawai, 256),
          nip: clamp(input.nip, 64),
          bidang: clamp(input.bidang, 256, 'UP Kapuas'),
          tanggalPengambilan: input.tanggalPengambilan,
          keperluan,
          status: 'Menunggu Persetujuan',
          approvedByUid: null,
          approvedByName: null,
          approvedAt: null,
          rejectionReason: null,
          createdByUid: user.uid,
          createdByName: petugasName,
          createdByEmail: clamp(user.email, 256),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        tx.set(usageRef, requestPayload);
        return { id: usageRef.id, ...requestPayload };
      });

      if (isManager) {
        await logActivity({
          action: 'CREATE',
          entityType: 'atk',
          entityId: usageRef.id,
          entityName: `${nomorTransaksi} · ${record.namaAtk}`,
          description: `Pengambilan ${jumlah} ${record.satuan} ${record.namaAtk} oleh ${record.namaPegawai} (${record.unitKerja}). Sisa stok: ${record.stokSesudah}.`,
        });
      }

      return record;
    },
    [user, profile, access]
  );

  const approveOrRejectUsage = useCallback(
    async (usage: AtkUsage, decision: 'Selesai' | 'Ditolak', rejectionReason?: string) => {
      if (!user || !profile || !usage.id) return;
      if (!canUserManageAtkUnit(access, usage.unitKerja)) {
        throw new Error(`Anda tidak berwenang memproses pengambilan ATK unit ${usage.unitKerja}.`);
      }

      const petugasName = clamp(profile.displayName || user.email, 256, 'Admin');
      const nowIso = new Date().toISOString();

      if (decision === 'Ditolak') {
        const reason = clamp(rejectionReason, 500);
        if (!reason) throw new Error('Alasan penolakan wajib diisi.');
        await updateDoc(doc(db, 'atk_usages', usage.id), {
          status: 'Ditolak',
          approvedByUid: user.uid,
          approvedByName: petugasName,
          approvedAt: nowIso,
          rejectionReason: reason,
          updatedAt: serverTimestamp(),
        });
        await logActivity({
          action: 'UPDATE',
          entityType: 'atk',
          entityId: usage.id,
          entityName: `${usage.nomorTransaksi} · ${usage.namaAtk}`,
          description: `Menolak pengajuan pengambilan ATK oleh ${usage.namaPegawai}: ${reason}`,
        });
        return;
      }

      await runTransaction(db, async (tx) => {
        const uRef = doc(db, 'atk_usages', usage.id!);
        const uSnap = await tx.get(uRef);
        if (!uSnap.exists()) throw new Error('Data pengajuan pengambilan tidak ditemukan.');
        const freshUsage = uSnap.data() as AtkUsage;
        if (freshUsage.status !== 'Menunggu Persetujuan') {
          throw new Error('Pengajuan ini sudah diproses sebelumnya.');
        }

        const itemRef = doc(db, 'atk_items', freshUsage.itemId);
        const itemSnap = await tx.get(itemRef);
        if (!itemSnap.exists()) throw new Error('Data master ATK tidak ditemukan.');
        const itemData = itemSnap.data() as AtkItem;

        const stokSebelum = Number(itemData.currentStock || 0);
        if (freshUsage.jumlah > stokSebelum) {
          throw new Error(
            `Stok tidak mencukupi untuk menyetujui pengambilan! Tersedia: ${stokSebelum} ${itemData.satuan}.`
          );
        }
        const stokSesudah = stokSebelum - freshUsage.jumlah;

        tx.update(itemRef, {
          currentStock: stokSesudah,
          updatedAt: serverTimestamp(),
        });
        tx.update(uRef, {
          status: 'Selesai',
          stokSebelum,
          stokSesudah,
          approvedByUid: user.uid,
          approvedByName: petugasName,
          approvedAt: nowIso,
          rejectionReason: null,
          updatedAt: serverTimestamp(),
        });

        const ledgerRef = doc(collection(db, 'atk_stock_ledger'));
        tx.set(ledgerRef, {
          ledgerId: ledgerRef.id,
          tanggalTransaksi: freshUsage.tanggalPengambilan,
          nomorTransaksi: freshUsage.nomorTransaksi,
          unitKerja: freshUsage.unitKerja,
          itemId: itemSnap.id,
          kodeAtk: itemData.kodeAtk,
          namaAtk: itemData.namaAtk,
          kategoriAtk: itemData.kategoriAtk,
          satuan: itemData.satuan,
          jenisTransaksi: 'Pemakaian',
          stokMasuk: 0,
          stokKeluar: freshUsage.jumlah,
          saldoStok: stokSesudah,
          keterangan: clamp(
            `Pengambilan (disetujui) oleh ${freshUsage.namaPegawai} (${freshUsage.bidang}) · ${freshUsage.keperluan}`,
            500
          ),
          referenceId: usage.id!,
          petugasUid: user.uid,
          petugasName,
          createdAt: serverTimestamp(),
        });
      });

      await logActivity({
        action: 'UPDATE',
        entityType: 'atk',
        entityId: usage.id,
        entityName: `${usage.nomorTransaksi} · ${usage.namaAtk}`,
        description: `Menyetujui pengambilan ${usage.jumlah} ${usage.satuan} ${usage.namaAtk} oleh ${usage.namaPegawai}.`,
      });
    },
    [user, profile, access]
  );

  // 9. Mutasi Stok Antarunit
  const submitTransfer = useCallback(
    async (input: SubmitAtkTransferInput): Promise<AtkTransfer> => {
      if (!user || !profile) throw new Error('Sesi login tidak aktif.');
      if (!canUserManageAtkUnit(access, input.unitAsal)) {
        throw new Error(`Anda tidak memiliki kewenangan mengirim mutasi stok dari unit ${input.unitAsal}.`);
      }
      if (input.unitAsal === input.unitTujuan) {
        throw new Error('Unit Asal dan Unit Tujuan tidak boleh sama.');
      }
      const jumlah = Number(input.jumlah) || 0;
      if (jumlah <= 0) throw new Error('Jumlah transfer harus lebih dari 0.');

      const srcItem = items.find((i) => i.id === input.itemIdAsal);
      if (!srcItem || srcItem.unitKerja !== input.unitAsal) {
        throw new Error('ATK sumber tidak valid untuk unit asal yang dipilih.');
      }
      if (jumlah > srcItem.currentStock) {
        throw new Error(
          `Stok unit asal tidak mencukupi! Tersedia: ${srcItem.currentStock} ${srcItem.satuan}.`
        );
      }

      const trfRef = doc(collection(db, 'atk_transfers'));
      let buktiSerahTerima: AtkAttachment | null = null;
      if (input.buktiFile) {
        const upUrl = await uploadFileSmart({
          file: input.buktiFile,
          fileName: input.buktiFile.name,
          storagePath: `atk/transfers/${trfRef.id}/${Date.now()}_${input.buktiFile.name}`,
          category: 'atk_transfer',
          label: `Bukti Serah Terima Mutasi ATK`,
        });
        buktiSerahTerima = {
          name: input.buktiFile.name,
          url: upUrl,
          size: input.buktiFile.size,
          type: input.buktiFile.type || 'application/octet-stream',
          uploadedAt: new Date().toISOString(),
        };
      }

      const nomorTransaksi = generateAtkTransactionNumber(
        'TRF',
        input.unitAsal,
        input.tanggalTransfer
      );
      const petugasName = clamp(profile.displayName || user.email, 256, 'Admin');
      const payload: Omit<AtkTransfer, 'id'> = {
        transferId: trfRef.id,
        nomorTransaksi,
        dedupeKey: `${input.unitAsal}__${input.unitTujuan}__${srcItem.id}__${input.tanggalTransfer}__${Date.now()}`,
        unitAsal: input.unitAsal,
        unitTujuan: input.unitTujuan,
        itemIdAsal: srcItem.id!,
        itemIdTujuan: null,
        kodeAtk: srcItem.kodeAtk,
        namaAtk: srcItem.namaAtk,
        kategoriAtk: srcItem.kategoriAtk,
        satuan: srcItem.satuan,
        jumlah,
        tanggalTransfer: input.tanggalTransfer,
        penanggungJawab: clamp(input.penanggungJawab, 256, petugasName),
        keterangan: clamp(input.keterangan, 500, 'Transfer stok antarunit SIMAP'),
        buktiSerahTerima,
        status: 'Menunggu Konfirmasi',
        confirmedByUid: null,
        confirmedByName: null,
        confirmedAt: null,
        rejectionReason: null,
        createdByUid: user.uid,
        createdByName: petugasName,
        createdByEmail: clamp(user.email, 256),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(trfRef, payload);
      await logActivity({
        action: 'CREATE',
        entityType: 'atk',
        entityId: trfRef.id,
        entityName: `${nomorTransaksi} · ${srcItem.namaAtk}`,
        description: `Mengajukan mutasi ${jumlah} ${srcItem.satuan} ${srcItem.namaAtk} dari ${input.unitAsal} ke ${input.unitTujuan} (Menunggu Konfirmasi).`,
      });

      return { id: trfRef.id, ...payload };
    },
    [user, profile, access, items]
  );

  const confirmOrRejectTransfer = useCallback(
    async (transfer: AtkTransfer, decision: 'Selesai' | 'Ditolak', rejectionReason?: string) => {
      if (!user || !profile || !transfer.id) return;
      const canConfirm =
        canUserManageAtkUnit(access, transfer.unitAsal) ||
        canUserManageAtkUnit(access, transfer.unitTujuan);
      if (!canConfirm) {
        throw new Error('Anda tidak memiliki kewenangan mengonfirmasi mutasi antarunit ini.');
      }

      const petugasName = clamp(profile.displayName || user.email, 256, 'Admin');
      const nowIso = new Date().toISOString();

      if (decision === 'Ditolak') {
        const reason = clamp(rejectionReason, 500);
        if (!reason) throw new Error('Alasan penolakan transfer wajib diisi.');
        await updateDoc(doc(db, 'atk_transfers', transfer.id), {
          status: 'Ditolak',
          confirmedByUid: user.uid,
          confirmedByName: petugasName,
          confirmedAt: nowIso,
          rejectionReason: reason,
          updatedAt: serverTimestamp(),
        });
        await logActivity({
          action: 'UPDATE',
          entityType: 'atk',
          entityId: transfer.id,
          entityName: `${transfer.nomorTransaksi} · ${transfer.namaAtk}`,
          description: `Menolak mutasi stok antarunit ${transfer.unitAsal} -> ${transfer.unitTujuan}: ${reason}`,
        });
        return;
      }

      // Look up potential destination item outside tx; verify inside tx
      const matchedDest = items.find(
        (i) =>
          i.unitKerja === transfer.unitTujuan &&
          i.namaAtk.toLowerCase() === transfer.namaAtk.toLowerCase() &&
          i.satuan.toLowerCase() === transfer.satuan.toLowerCase()
      );
      const existingUnitCodesDest = items
        .filter((i) => i.unitKerja === transfer.unitTujuan)
        .map((i) => i.kodeAtk);

      await runTransaction(db, async (tx) => {
        const trfRef = doc(db, 'atk_transfers', transfer.id!);
        const trfSnap = await tx.get(trfRef);
        if (!trfSnap.exists()) throw new Error('Data transfer tidak ditemukan.');
        const freshTrf = trfSnap.data() as AtkTransfer;
        if (freshTrf.status !== 'Menunggu Konfirmasi') {
          throw new Error('Mutasi stok ini sudah dikonfirmasi atau ditolak sebelumnya.');
        }

        const srcRef = doc(db, 'atk_items', freshTrf.itemIdAsal);
        const srcSnap = await tx.get(srcRef);
        if (!srcSnap.exists()) throw new Error('ATK pada unit asal tidak ditemukan.');
        const srcItem = srcSnap.data() as AtkItem;

        if (freshTrf.jumlah > srcItem.currentStock) {
          throw new Error(
            `Stok unit asal (${srcItem.currentStock} ${srcItem.satuan}) tidak mencukupi untuk transfer ${freshTrf.jumlah}.`
          );
        }

        let destSnap = null;
        if (matchedDest?.id) {
          destSnap = await tx.get(doc(db, 'atk_items', matchedDest.id));
        }

        const newSrcStock = Number(srcItem.currentStock || 0) - freshTrf.jumlah;
        let destItemId = '';
        let newDestStock = freshTrf.jumlah;
        let destKodeAtk = '';

        tx.update(srcRef, {
          currentStock: newSrcStock,
          lastTransferRef: transfer.id!,
          updatedAt: serverTimestamp(),
        });

        if (destSnap && destSnap.exists()) {
          const destData = destSnap.data() as AtkItem;
          destItemId = destSnap.id;
          destKodeAtk = destData.kodeAtk;
          newDestStock = Number(destData.currentStock || 0) + freshTrf.jumlah;
          tx.update(doc(db, 'atk_items', destItemId), {
            currentStock: newDestStock,
            lastTransferRef: transfer.id!,
            updatedAt: serverTimestamp(),
          });
        } else {
          const newDestRef = doc(collection(db, 'atk_items'));
          destItemId = newDestRef.id;
          destKodeAtk = generateNextAtkCode(freshTrf.unitTujuan, existingUnitCodesDest);
          tx.set(newDestRef, {
            itemId: destItemId,
            kodeAtk: destKodeAtk,
            namaAtk: srcItem.namaAtk,
            kategoriAtk: srcItem.kategoriAtk,
            spesifikasi: srcItem.spesifikasi || '',
            satuan: srcItem.satuan,
            stokAwal: freshTrf.jumlah,
            currentStock: freshTrf.jumlah,
            stokMinimum: srcItem.stokMinimum || 5,
            hargaSatuanTerakhir: srcItem.hargaSatuanTerakhir || 0,
            unitKerja: freshTrf.unitTujuan,
            lokasiPenyimpanan: 'Gudang ATK Unit',
            status: 'Aktif',
            lastTransferRef: transfer.id!,
            createdByUid: user.uid,
            createdByName: petugasName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        tx.update(trfRef, {
          status: 'Selesai',
          itemIdTujuan: destItemId,
          confirmedByUid: user.uid,
          confirmedByName: petugasName,
          confirmedAt: nowIso,
          rejectionReason: null,
          updatedAt: serverTimestamp(),
        });

        const outLedgerRef = doc(collection(db, 'atk_stock_ledger'));
        tx.set(outLedgerRef, {
          ledgerId: outLedgerRef.id,
          tanggalTransaksi: freshTrf.tanggalTransfer,
          nomorTransaksi: freshTrf.nomorTransaksi,
          unitKerja: freshTrf.unitAsal,
          itemId: srcSnap.id,
          kodeAtk: srcItem.kodeAtk,
          namaAtk: srcItem.namaAtk,
          kategoriAtk: srcItem.kategoriAtk,
          satuan: srcItem.satuan,
          jenisTransaksi: 'Transfer Keluar',
          stokMasuk: 0,
          stokKeluar: freshTrf.jumlah,
          saldoStok: newSrcStock,
          keterangan: clamp(
            `Transfer keluar ke ${freshTrf.unitTujuan} (PJ: ${freshTrf.penanggungJawab}) · ${freshTrf.keterangan}`,
            500
          ),
          referenceId: transfer.id!,
          petugasUid: user.uid,
          petugasName,
          createdAt: serverTimestamp(),
        });

        const inLedgerRef = doc(collection(db, 'atk_stock_ledger'));
        tx.set(inLedgerRef, {
          ledgerId: inLedgerRef.id,
          tanggalTransaksi: freshTrf.tanggalTransfer,
          nomorTransaksi: freshTrf.nomorTransaksi,
          unitKerja: freshTrf.unitTujuan,
          itemId: destItemId,
          kodeAtk: destKodeAtk,
          namaAtk: srcItem.namaAtk,
          kategoriAtk: srcItem.kategoriAtk,
          satuan: srcItem.satuan,
          jenisTransaksi: 'Transfer Masuk',
          stokMasuk: freshTrf.jumlah,
          stokKeluar: 0,
          saldoStok: newDestStock,
          keterangan: clamp(
            `Transfer masuk dari ${freshTrf.unitAsal} (PJ: ${freshTrf.penanggungJawab}) · ${freshTrf.keterangan}`,
            500
          ),
          referenceId: transfer.id!,
          petugasUid: user.uid,
          petugasName,
          createdAt: serverTimestamp(),
        });
      });

      await logActivity({
        action: 'UPDATE',
        entityType: 'atk',
        entityId: transfer.id,
        entityName: `${transfer.nomorTransaksi} · ${transfer.namaAtk}`,
        description: `Konfirmasi transfer ${transfer.jumlah} ${transfer.satuan} ${transfer.namaAtk} dari ${transfer.unitAsal} ke ${transfer.unitTujuan} berhasil.`,
      });
    },
    [user, profile, access, items]
  );

  // 10. Stock Opname & Penyesuaian Stok
  const submitOpname = useCallback(
    async (input: SubmitAtkOpnameInput): Promise<AtkStockOpname> => {
      if (!user || !profile) throw new Error('Sesi login tidak aktif.');
      if (!canUserManageAtkUnit(access, input.unitKerja)) {
        throw new Error(`Anda tidak memiliki kewenangan mencatat Stock Opname unit ${input.unitKerja}.`);
      }

      const item = items.find((i) => i.id === input.itemId);
      if (!item || item.unitKerja !== input.unitKerja) {
        throw new Error('ATK tidak valid untuk unit kerja ini.');
      }

      const stokSistem = Number(item.currentStock || 0);
      const stokFisik = Math.max(0, Number(input.stokFisik) || 0);
      const selisih = stokFisik - stokSistem;

      if (selisih !== 0 && !clamp(input.alasanPenyesuaian, 500)) {
        throw new Error('Karena terdapat selisih stok, alasan penyesuaian wajib diisi.');
      }

      const opnameRef = doc(collection(db, 'atk_opnames'));
      const nomorTransaksi = generateAtkTransactionNumber(
        'OPN',
        input.unitKerja,
        input.tanggalOpname
      );
      const petugasName = clamp(profile.displayName || user.email, 256, 'Admin');
      const payload: Omit<AtkStockOpname, 'id'> = {
        opnameId: opnameRef.id,
        nomorTransaksi,
        dedupeKey: `${input.unitKerja}__${item.id}__${input.tanggalOpname}__${Date.now()}`,
        unitKerja: input.unitKerja,
        tanggalOpname: input.tanggalOpname,
        itemId: item.id!,
        kodeAtk: item.kodeAtk,
        namaAtk: item.namaAtk,
        kategoriAtk: item.kategoriAtk,
        satuan: item.satuan,
        stokSistem,
        stokFisik,
        selisih,
        keterangan: clamp(input.keterangan, 500, 'Stock Opname Periodik'),
        petugasPemeriksa: clamp(input.petugasPemeriksa, 256, petugasName),
        status: selisih === 0 ? 'Sesuai' : 'Menunggu Persetujuan',
        alasanPenyesuaian: selisih !== 0 ? clamp(input.alasanPenyesuaian, 500) : null,
        approvedByUid: selisih === 0 ? user.uid : null,
        approvedByName: selisih === 0 ? petugasName : null,
        approvedAt: selisih === 0 ? new Date().toISOString() : null,
        rejectionReason: null,
        createdByUid: user.uid,
        createdByName: petugasName,
        createdByEmail: clamp(user.email, 256),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(opnameRef, payload);
      await logActivity({
        action: 'CREATE',
        entityType: 'atk',
        entityId: opnameRef.id,
        entityName: `${nomorTransaksi} · ${item.namaAtk}`,
        description:
          selisih === 0
            ? `Stock Opname ${item.namaAtk} (${input.unitKerja}): Sesuai (${stokFisik} ${item.satuan}).`
            : `Stock Opname ${item.namaAtk} (${input.unitKerja}): Selisih ${selisih > 0 ? `+${selisih}` : selisih} ${item.satuan}, menunggu persetujuan penyesuaian.`,
      });

      return { id: opnameRef.id, ...payload };
    },
    [user, profile, access, items]
  );

  const approveOrRejectOpname = useCallback(
    async (opname: AtkStockOpname, decision: 'Disetujui' | 'Ditolak', rejectionReason?: string) => {
      if (!user || !profile || !opname.id) return;
      if (!canUserManageAtkUnit(access, opname.unitKerja)) {
        throw new Error(`Anda tidak memiliki kewenangan menyetujui Stock Opname unit ${opname.unitKerja}.`);
      }

      const petugasName = clamp(profile.displayName || user.email, 256, 'Admin');
      const nowIso = new Date().toISOString();

      if (decision === 'Ditolak') {
        const reason = clamp(rejectionReason, 500);
        if (!reason) throw new Error('Alasan penolakan penyesuaian wajib diisi.');
        await updateDoc(doc(db, 'atk_opnames', opname.id), {
          status: 'Ditolak',
          approvedByUid: user.uid,
          approvedByName: petugasName,
          approvedAt: nowIso,
          rejectionReason: reason,
          updatedAt: serverTimestamp(),
        });
        await logActivity({
          action: 'UPDATE',
          entityType: 'atk',
          entityId: opname.id,
          entityName: `${opname.nomorTransaksi} · ${opname.namaAtk}`,
          description: `Menolak penyesuaian Stock Opname ${opname.namaAtk}: ${reason}`,
        });
        return;
      }

      await runTransaction(db, async (tx) => {
        const opRef = doc(db, 'atk_opnames', opname.id!);
        const opSnap = await tx.get(opRef);
        if (!opSnap.exists()) throw new Error('Data Stock Opname tidak ditemukan.');
        const freshOp = opSnap.data() as AtkStockOpname;
        if (freshOp.status !== 'Menunggu Persetujuan') {
          throw new Error('Pengajuan penyesuaian ini sudah diproses sebelumnya.');
        }

        const itemRef = doc(db, 'atk_items', freshOp.itemId);
        const itemSnap = await tx.get(itemRef);
        if (!itemSnap.exists()) throw new Error('Data ATK tidak ditemukan.');
        const itemData = itemSnap.data() as AtkItem;

        const targetStock = Number(itemData.currentStock || 0) + freshOp.selisih;
        if (targetStock < 0) {
          throw new Error(
            `Penyesuaian gagal karena stok akhir akan bernilai minus (${targetStock}).`
          );
        }

        tx.update(itemRef, {
          currentStock: targetStock,
          updatedAt: serverTimestamp(),
        });
        tx.update(opRef, {
          status: 'Disetujui',
          approvedByUid: user.uid,
          approvedByName: petugasName,
          approvedAt: nowIso,
          rejectionReason: null,
          updatedAt: serverTimestamp(),
        });

        const ledgerRef = doc(collection(db, 'atk_stock_ledger'));
        tx.set(ledgerRef, {
          ledgerId: ledgerRef.id,
          tanggalTransaksi: freshOp.tanggalOpname,
          nomorTransaksi: freshOp.nomorTransaksi,
          unitKerja: freshOp.unitKerja,
          itemId: itemSnap.id,
          kodeAtk: itemData.kodeAtk,
          namaAtk: itemData.namaAtk,
          kategoriAtk: itemData.kategoriAtk,
          satuan: itemData.satuan,
          jenisTransaksi: 'Penyesuaian',
          stokMasuk: freshOp.selisih > 0 ? freshOp.selisih : 0,
          stokKeluar: freshOp.selisih < 0 ? Math.abs(freshOp.selisih) : 0,
          saldoStok: targetStock,
          keterangan: clamp(
            `Penyesuaian Stock Opname (${freshOp.alasanPenyesuaian || freshOp.keterangan})`,
            500
          ),
          referenceId: opname.id!,
          petugasUid: user.uid,
          petugasName,
          createdAt: serverTimestamp(),
        });
      });

      await logActivity({
        action: 'UPDATE',
        entityType: 'atk',
        entityId: opname.id,
        entityName: `${opname.nomorTransaksi} · ${opname.namaAtk}`,
        description: `Menyetujui penyesuaian Stock Opname ${opname.namaAtk} (selisih ${opname.selisih > 0 ? `+${opname.selisih}` : opname.selisih}).`,
      });
    },
    [user, profile, access]
  );

  // 7. Rekapitulasi Anggaran Pembelian ATK
  const saveBudget = useCallback(
    async (input: SaveAtkBudgetInput) => {
      if (!user || !profile) throw new Error('Sesi login tidak aktif.');
      if (!canUserManageAtkUnit(access, input.unitKerja)) {
        throw new Error(`Anda tidak memiliki kewenangan mengatur anggaran unit ${input.unitKerja}.`);
      }
      const pagu = Math.max(0, Number(input.paguAnggaran) || 0);
      const unitCode = ATK_UNIT_CODES[input.unitKerja] || 'UPKS';
      const budgetId = `${unitCode}_${input.tahun}`;
      const budgetRef = doc(db, 'atk_budgets', budgetId);
      const actorName = clamp(profile.displayName || user.email, 256, 'Admin');

      await runTransaction(db, async (tx) => {
        const snap = await tx.get(budgetRef);
        const nowIso = new Date().toISOString();
        if (snap.exists()) {
          const prev = snap.data() as AtkBudget;
          const nextEntry: AtkBudgetAuditEntry = {
            updatedAt: nowIso,
            updatedByUid: user.uid,
            updatedByName: actorName,
            previousPagu: Number(prev.paguAnggaran || 0),
            newPagu: pagu,
            reason: clamp(input.reason || input.catatan || 'Pembaruan Pagu Anggaran', 256),
          };
          const trail = [...(prev.auditTrail || []), nextEntry].slice(-50);
          tx.update(budgetRef, {
            paguAnggaran: pagu,
            catatan: clamp(input.catatan, 500) || null,
            auditTrail: trail,
            updatedByUid: user.uid,
            updatedByName: actorName,
            updatedAt: serverTimestamp(),
          });
        } else {
          const initialEntry: AtkBudgetAuditEntry = {
            updatedAt: nowIso,
            updatedByUid: user.uid,
            updatedByName: actorName,
            previousPagu: 0,
            newPagu: pagu,
            reason: clamp(input.reason || 'Penetapan Pagu Anggaran Awal', 256),
          };
          tx.set(budgetRef, {
            budgetId,
            unitKerja: input.unitKerja,
            tahun: input.tahun,
            paguAnggaran: pagu,
            catatan: clamp(input.catatan, 500) || null,
            auditTrail: [initialEntry],
            updatedByUid: user.uid,
            updatedByName: actorName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      });

      await logActivity({
        action: 'UPDATE',
        entityType: 'atk',
        entityId: budgetId,
        entityName: `Pagu ATK ${input.unitKerja} ${input.tahun}`,
        description: `Menetapkan pagu anggaran pembelian ATK ${input.unitKerja} tahun ${input.tahun} sebesar Rp ${pagu.toLocaleString('id-ID')}.`,
      });
    },
    [user, profile, access]
  );

  // Centralized Alarms & Health Inventory Summary
  const stockAlarms = useMemo(() => {
    const habis: AtkItem[] = [];
    const kritis: AtkItem[] = [];
    const menipis: AtkItem[] = [];
    const aman: AtkItem[] = [];

    items
      .filter((i) => i.status === 'Aktif')
      .forEach((item) => {
        const health = evaluateAtkStockHealth(item.currentStock, item.stokMinimum);
        if (health.status === 'Habis') habis.push(item);
        else if (health.status === 'Kritis') kritis.push(item);
        else if (health.status === 'Menipis') menipis.push(item);
        else aman.push(item);
      });

    return {
      habis,
      kritis,
      menipis,
      aman,
      totalAlerts: habis.length + kritis.length + menipis.length,
    };
  }, [items]);

  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().toISOString().slice(0, 7);

  const summaryKpis = useMemo(() => {
    const activeItems = items.filter((i) => i.status === 'Aktif');
    const totalJenis = activeItems.length;
    const totalStok = activeItems.reduce((acc, i) => acc + Number(i.currentStock || 0), 0);
    const totalNilaiStok = activeItems.reduce(
      (acc, i) => acc + Number(i.currentStock || 0) * Number(i.hargaSatuanTerakhir || 0),
      0
    );

    const monthPurchases = purchases.filter((p) => p.tanggalPembelian.startsWith(currentMonth));
    const totalPembelianBulanIni = monthPurchases.reduce(
      (acc, p) => acc + Number(p.totalBiaya || 0),
      0
    );

    const monthUsages = usages.filter(
      (u) => u.status === 'Selesai' && u.tanggalPengambilan.startsWith(currentMonth)
    );
    const totalPemakaianBulanIni = monthUsages.reduce(
      (acc, u) => acc + Number(u.jumlah || 0),
      0
    );

    const yearBudgets = budgets.filter((b) => b.tahun === currentYear);
    const totalPaguTahunIni = yearBudgets.reduce(
      (acc, b) => acc + Number(b.paguAnggaran || 0),
      0
    );
    const yearPurchases = purchases.filter(
      (p) => Number(p.tanggalPembelian.slice(0, 4)) === currentYear
    );
    const totalRealisasiTahunIni = yearPurchases.reduce(
      (acc, p) => acc + Number(p.totalBiaya || 0),
      0
    );
    const sisaAnggaranTahunIni = totalPaguTahunIni - totalRealisasiTahunIni;

    return {
      totalJenis,
      totalStok,
      totalNilaiStok,
      totalPembelianBulanIni,
      totalPembelianQtyBulanIni: monthPurchases.reduce(
        (acc, p) => acc + Number(p.totalItemQty || 0),
        0
      ),
      totalPemakaianBulanIni,
      totalPaguTahunIni,
      totalRealisasiTahunIni,
      sisaAnggaranTahunIni,
      menipisCount: stockAlarms.kritis.length + stockAlarms.menipis.length,
      habisCount: stockAlarms.habis.length,
      pendingUsageCount: usages.filter((u) => u.status === 'Menunggu Persetujuan').length,
      pendingTransferCount: transfers.filter((t) => t.status === 'Menunggu Konfirmasi').length,
      pendingOpnameCount: opnames.filter((o) => o.status === 'Menunggu Persetujuan').length,
    };
  }, [items, purchases, usages, budgets, stockAlarms, transfers, opnames, currentYear, currentMonth]);

  return {
    access,
    loading,
    categories,
    activeCategoryNames,
    items,
    purchases,
    usages,
    transfers,
    opnames,
    budgets,
    ledger,
    stockAlarms,
    summaryKpis,
    seedDefaultCategories,
    saveCategory,
    saveItem,
    toggleItemStatus,
    deleteItemControlled,
    importItemsFromExcel,
    submitPurchase,
    submitUsage,
    approveOrRejectUsage,
    submitTransfer,
    confirmOrRejectTransfer,
    submitOpname,
    approveOrRejectOpname,
    saveBudget,
  };
}
