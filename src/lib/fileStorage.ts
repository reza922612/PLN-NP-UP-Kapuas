import { doc, getDoc, serverTimestamp, setDoc, deleteDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes, uploadBytesResumable, UploadTask } from 'firebase/storage';
import imageCompression from 'browser-image-compression';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, db, storage } from './firebase';

export const MAX_UPLOAD_SIZE_MB = 50;
export const MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_MB * 1024 * 1024;
export const STORED_FILE_PREFIX = 'stored-file://';

export type FileCategory =
  | 'photo'
  | 'dossier'
  | 'training_cert'
  | 'certification_cert'
  | 'scan_doc'
  | 'unit_photo'
  | 'sppd_attachment'
  | 'ksf_evidence'
  | 'cop_evidence'
  | 'inovasi_doc'
  | 'sop_doc'
  | 'regulasi_doc'
  | 'perdir_doc'
  | 'publication_media'
  | 'mutation_doc'
  | 'atk_nota'
  | 'atk_transfer'
  | 'company_profile_media'
  | 'tad_photo'
  | 'tad_vendor_logo'
  | 'tad_cert'
  | 'land_cert'
  | 'land_legal'
  | 'land_support'
  | 'land_scan'
  | 'emp_education_doc'
  | 'emp_training_cert'
  | 'emp_evaluation_doc'
  | 'emp_position_sk'
  | 'emp_grade_sk';

export interface UploadFileSmartOptions {
  file: File | Blob;
  fileName?: string;
  storagePath: string;
  category: FileCategory;
  label?: string;
  onProgress?: (percent: number, stage?: 'optimizing' | 'uploading') => void;
  signal?: AbortSignal;
}

export interface ResolvedStoredFile {
  blobUrl: string;
  fileName: string;
  mimeType: string;
}

const INLINE_THRESHOLD_BYTES = 540 * 1024; // ~720 KB base64 -> fits safely under 750 KB rule limit
const CHUNK_SIZE_BYTES = 500 * 1024; // ~667 KB base64 per chunk -> < 800 KB rule limit
const CHUNK_UPLOAD_CONCURRENCY = 4;
const CHUNK_DOWNLOAD_BATCH = 8;
const COMPRESSION_TIMEOUT_MS = 10000;
const STORAGE_STALL_TIMEOUT_MS = 5000;
const STORAGE_BUCKET_CACHE_KEY = 'simap_storage_bucket_ok_v2';
const BUCKET_UNAVAILABLE_TTL_MS = 24 * 60 * 60 * 1000; // 24h
const BUCKET_AVAILABLE_TTL_MS = 60 * 60 * 1000; // 1h

// Serialize CPU-bound canvas decode/encode so multi-photo uploads pipeline cleanly
// (photo N compresses while photos 1..N-1 upload to Firestore in parallel)
let compressionQueue: Promise<void> = Promise.resolve();
const runWithCompressionLock = <T,>(task: () => Promise<T>): Promise<T> => {
  const result = compressionQueue.then(task, task);
  compressionQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
};

const readCachedBucketAvailability = (): boolean | null => {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_BUCKET_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ok?: boolean; ts?: number };
    if (typeof parsed.ok !== 'boolean' || typeof parsed.ts !== 'number') return null;
    const ttl = parsed.ok ? BUCKET_AVAILABLE_TTL_MS : BUCKET_UNAVAILABLE_TTL_MS;
    if (Date.now() - parsed.ts > ttl) return null;
    return parsed.ok;
  } catch {
    return null;
  }
};

const writeCachedBucketAvailability = (exists: boolean): void => {
  bucketAvailableCache = exists;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(
        STORAGE_BUCKET_CACHE_KEY,
        JSON.stringify({ ok: exists, ts: Date.now() })
      );
    }
  } catch {
    // ignore storage quota errors
  }
};

let bucketAvailableCache: boolean | null = readCachedBucketAvailability();
let bucketCheckPromise: Promise<boolean> | null = null;

const resolvedFileCache = new Map<string, Promise<ResolvedStoredFile>>();

export const isStoredFileUrl = (url?: string | null): boolean =>
  typeof url === 'string' && url.startsWith(STORED_FILE_PREFIX);

export const extractStoredFileId = (url: string): string =>
  url.slice(STORED_FILE_PREFIX.length);

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const withTimeout = <T,>(promise: Promise<T>, ms: number, timeoutMessage: string): Promise<T> => {
  let timer: ReturnType<typeof setTimeout>;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(timeoutMessage)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
};

const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
  const bytes = new Uint8Array(buffer);
  const len = bytes.length;
  const parts: string[] = [];
  const chunkSize = 0x4000;
  for (let i = 0; i < len; i += chunkSize) {
    const end = Math.min(len, i + chunkSize);
    let str = '';
    for (let j = i; j < end; j += 1) {
      str += String.fromCharCode(bytes[j]);
    }
    parts.push(str);
  }
  return btoa(parts.join(''));
};

const base64ToUint8Array = (base64: string): Uint8Array => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

const canvasToBlob = (
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> =>
  new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });

const decodeImageForCanvas = async (
  file: File | Blob
): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> => {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => {
          try {
            bitmap.close();
          } catch {
            // ignore
          }
        },
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Image decode failed'));
    };
    img.src = objectUrl;
  });
};

const compressImageNative = async (
  file: File | Blob,
  maxDimension: number,
  targetBytes: number,
  initialQuality: number
): Promise<Blob | null> => {
  let decoded: { source: CanvasImageSource; width: number; height: number; cleanup: () => void } | null = null;
  try {
    decoded = await decodeImageForCanvas(file);
    const { source, width, height } = decoded;
    if (!width || !height) return null;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const drawAndEncode = async (
      maxDim: number,
      quality: number,
      mime: 'image/webp' | 'image/jpeg'
    ): Promise<Blob | null> => {
      const scale = Math.min(1, maxDim / Math.max(width, height));
      const targetW = Math.max(1, Math.round(width * scale));
      const targetH = Math.max(1, Math.round(height * scale));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (mime === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
      } else {
        ctx.clearRect(0, 0, targetW, targetH);
      }
      ctx.drawImage(source, 0, 0, targetW, targetH);
      return canvasToBlob(canvas, mime, quality);
    };

    // Fast path: encode WebP once; fall back to JPEG if browser cannot emit WebP
    const preferredMime: 'image/webp' | 'image/jpeg' = 'image/webp';
    let blob = await drawAndEncode(maxDimension, initialQuality, preferredMime);
    let usedMime: 'image/webp' | 'image/jpeg' =
      blob && blob.type === 'image/webp' ? 'image/webp' : 'image/jpeg';

    if (usedMime === 'image/jpeg' || !blob) {
      blob = await drawAndEncode(maxDimension, initialQuality, 'image/jpeg');
    }
    if (!blob) return null;

    // Step down quality/resolution at most twice so photo lands in 1 Firestore doc (<540 KB)
    if (blob.size > targetBytes) {
      const second = await drawAndEncode(
        Math.min(maxDimension, 1440),
        0.72,
        usedMime
      );
      if (second && second.size < blob.size) blob = second;
    }
    if (blob.size > targetBytes) {
      const third = await drawAndEncode(
        Math.min(maxDimension, 1280),
        0.64,
        usedMime
      );
      if (third && third.size < blob.size) blob = third;
    }

    return blob;
  } finally {
    decoded?.cleanup();
  }
};

const isDocumentImageCategory = (category: FileCategory): boolean =>
  category === 'dossier' ||
  category === 'training_cert' ||
  category === 'certification_cert' ||
  category === 'scan_doc' ||
  category === 'sppd_attachment' ||
  category === 'mutation_doc' ||
  category === 'atk_nota' ||
  category === 'atk_transfer' ||
  category === 'land_cert' ||
  category === 'land_legal' ||
  category === 'land_support' ||
  category === 'land_scan' ||
  category === 'emp_education_doc' ||
  category === 'emp_training_cert' ||
  category === 'emp_evaluation_doc' ||
  category === 'emp_position_sk' ||
  category === 'emp_grade_sk' ||
  category === 'tad_cert' ||
  category === 'sop_doc' ||
  category === 'regulasi_doc' ||
  category === 'perdir_doc';

export const optimizeImageFast = async (
  file: File | Blob,
  category: FileCategory
): Promise<File | Blob> => {
  const mime = (file.type || '').toLowerCase();
  if (!mime.startsWith('image/') || mime === 'image/gif' || mime === 'image/svg+xml') {
    return file;
  }

  const isAvatar =
    category === 'photo' ||
    category === 'unit_photo' ||
    category === 'tad_photo' ||
    category === 'tad_vendor_logo';
  const isDocImage = isDocumentImageCategory(category);
  const minThreshold = isAvatar ? 110 * 1024 : isDocImage ? 320 * 1024 : 200 * 1024;
  if (file.size <= minThreshold) {
    return file;
  }

  // Pick smart first-pass dimensions & quality so most photos finish in a single encode pass
  const maxDimension = isAvatar
    ? 800
    : isDocImage
    ? 1800
    : file.size > 5 * 1024 * 1024
    ? 1440
    : 1600;
  // Target compact single-document WebP payloads (~160 KB avatar, ~280 KB gallery, ~490 KB doc)
  const targetBytes = isAvatar ? 160 * 1024 : isDocImage ? 490 * 1024 : 280 * 1024;
  const initialQuality = isAvatar ? 0.78 : isDocImage ? 0.8 : 0.76;

  return runWithCompressionLock(async () => {
    try {
      const nativeCompressed = await withTimeout(
        compressImageNative(file, maxDimension, targetBytes, initialQuality),
        COMPRESSION_TIMEOUT_MS,
        'Native image compression timeout'
      );
      if (nativeCompressed && nativeCompressed.size < file.size) {
        return nativeCompressed;
      }
      if (nativeCompressed && file.size <= INLINE_THRESHOLD_BYTES) {
        return file;
      }
    } catch (err) {
      // Only fall back to browser-image-compression on decode errors (not timeouts)
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('timeout')) {
        return file;
      }
    }

    if (file.size > 20 * 1024 * 1024) {
      return file;
    }

    try {
      const asFile =
        file instanceof File
          ? file
          : new File([file], `image_${Date.now()}.jpg`, { type: mime || 'image/jpeg' });

      const compressed = await withTimeout(
        imageCompression(asFile, {
          maxSizeMB: isAvatar ? 0.16 : isDocImage ? 0.48 : 0.28,
          maxWidthOrHeight: maxDimension,
          useWebWorker: false,
          initialQuality,
        }),
        COMPRESSION_TIMEOUT_MS,
        'Image compression timeout'
      );
      return compressed.size < file.size ? compressed : file;
    } catch {
      return file;
    }
  });
};

const isFirebaseStorageBucketAvailable = async (): Promise<boolean> => {
  if (bucketAvailableCache !== null) return bucketAvailableCache;
  if (bucketCheckPromise) return bucketCheckPromise;

  const bucket = (firebaseConfig as { storageBucket?: string }).storageBucket;
  if (!bucket) {
    writeCachedBucketAvailability(false);
    return false;
  }

  bucketCheckPromise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    try {
      const res = await fetch(
        `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o?maxResults=1`,
        { method: 'GET', signal: controller.signal }
      );
      // 404 means the Storage bucket does not exist on this Firebase project
      const exists = res.status !== 404;
      writeCachedBucketAvailability(exists);
      return exists;
    } catch {
      writeCachedBucketAvailability(false);
      return false;
    } finally {
      clearTimeout(timer);
      bucketCheckPromise = null;
    }
  })();

  return bucketCheckPromise;
};

const uploadToFirebaseStorage = async (
  fileToUpload: File | Blob,
  safeName: string,
  storagePath: string,
  label: string,
  onProgress?: (percent: number, stage?: 'optimizing' | 'uploading') => void,
  signal?: AbortSignal
): Promise<string> => {
  if (signal?.aborted) {
    throw new Error(`Unggahan ${label} dibatalkan.`);
  }

  const uniqueSuffix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const storageRef = ref(storage, `${storagePath}/${uniqueSuffix}_${safeName}`);
  const metadata = {
    contentType: fileToUpload.type || undefined,
    cacheControl: 'public,max-age=31536000',
  };

  if (fileToUpload.size <= 512 * 1024) {
    const snapshot = await withTimeout(
      uploadBytes(storageRef, fileToUpload, metadata),
      STORAGE_STALL_TIMEOUT_MS,
      `Waktu unggah ${label} habis.`
    );
    if (signal?.aborted) throw new Error(`Unggahan ${label} dibatalkan.`);
    onProgress?.(100, 'uploading');
    return getDownloadURL(snapshot.ref);
  }

  return new Promise<string>((resolve, reject) => {
    const task: UploadTask = uploadBytesResumable(storageRef, fileToUpload, metadata);
    let lastBytes = -1;
    let stallTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (stallTimer) {
        clearTimeout(stallTimer);
        stallTimer = null;
      }
      signal?.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      cleanup();
      try {
        task.cancel();
      } catch {
        // ignore
      }
      reject(new Error(`Unggahan ${label} dibatalkan.`));
    };

    const resetStall = () => {
      if (stallTimer) clearTimeout(stallTimer);
      stallTimer = setTimeout(() => {
        try {
          task.cancel();
        } catch {
          // ignore
        }
        cleanup();
        reject(new Error(`Unggahan ${label} terhenti terlalu lama.`));
      }, STORAGE_STALL_TIMEOUT_MS);
    };

    signal?.addEventListener('abort', onAbort, { once: true });
    resetStall();

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.bytesTransferred > lastBytes) {
          lastBytes = snapshot.bytesTransferred;
          resetStall();
        }
        const pct = snapshot.totalBytes
          ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
          : 0;
        onProgress?.(pct, 'uploading');
      },
      (err) => {
        cleanup();
        reject(err);
      },
      async () => {
        cleanup();
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          onProgress?.(100, 'uploading');
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
};

const uploadToFirestoreStorage = async (
  fileToUpload: File | Blob,
  originalName: string,
  category: FileCategory,
  label: string,
  onProgress?: (percent: number, stage?: 'optimizing' | 'uploading') => void,
  signal?: AbortSignal
): Promise<string> => {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Sesi pengguna tidak ditemukan. Silakan masuk ulang sebelum mengunggah.');
  }
  if (signal?.aborted) {
    throw new Error(`Unggahan ${label} dibatalkan.`);
  }

  const fileId = `file_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const cleanFileName = (originalName || 'dokumen').trim().slice(0, 256) || 'dokumen';
  const mimeType = (fileToUpload.type || 'application/octet-stream').slice(0, 128);
  const isPublic =
    category === 'photo' ||
    category === 'unit_photo' ||
    category === 'ksf_evidence' ||
    category === 'cop_evidence' ||
    category === 'inovasi_doc' ||
    category === 'publication_media' ||
    category === 'company_profile_media';

  // Fast single-document inline upload for files <= 450 KB
  if (fileToUpload.size <= INLINE_THRESHOLD_BYTES) {
    onProgress?.(25, 'uploading');
    const buffer = await fileToUpload.arrayBuffer();
    if (signal?.aborted) {
      throw new Error(`Unggahan ${label} dibatalkan.`);
    }
    const base64 = arrayBufferToBase64(buffer);
    onProgress?.(65, 'uploading');

    await setDoc(doc(db, 'stored_files', fileId), {
      fileId,
      fileName: cleanFileName,
      mimeType,
      sizeBytes: fileToUpload.size,
      category,
      isPublic,
      chunkCount: 0,
      inlineData: base64,
      uploadedByUid: uid,
      createdAt: serverTimestamp(),
    });

    onProgress?.(100, 'uploading');
    const storedUrl = `${STORED_FILE_PREFIX}${fileId}`;
    // Pre-warm cache so UI previews render instantly without re-downloading from Firestore
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      resolvedFileCache.set(
        storedUrl,
        Promise.resolve({
          blobUrl: URL.createObjectURL(fileToUpload),
          fileName: cleanFileName,
          mimeType,
        })
      );
    }
    return storedUrl;
  }

  // Parallel chunked upload for larger files up to 50 MB
  const chunkCount = Math.ceil(fileToUpload.size / CHUNK_SIZE_BYTES);
  onProgress?.(5, 'uploading');

  const metaRef = doc(db, 'stored_files', fileId);
  await setDoc(metaRef, {
    fileId,
    fileName: cleanFileName,
    mimeType,
    sizeBytes: fileToUpload.size,
    category,
    isPublic,
    chunkCount,
    inlineData: null,
    uploadedByUid: uid,
    createdAt: serverTimestamp(),
  });

  let nextChunkIndex = 0;
  let completedChunks = 0;

  const uploadNextChunk = async (): Promise<void> => {
    while (nextChunkIndex < chunkCount) {
      if (signal?.aborted) {
        throw new Error(`Unggahan ${label} dibatalkan.`);
      }
      const idx = nextChunkIndex;
      nextChunkIndex += 1;

      const start = idx * CHUNK_SIZE_BYTES;
      const end = Math.min(fileToUpload.size, start + CHUNK_SIZE_BYTES);
      const buffer = await fileToUpload.slice(start, end).arrayBuffer();
      if (signal?.aborted) {
        throw new Error(`Unggahan ${label} dibatalkan.`);
      }

      const data = arrayBufferToBase64(buffer);
      await setDoc(doc(db, 'stored_files', fileId, 'chunks', String(idx)), {
        fileId,
        index: idx,
        data,
        uploadedByUid: uid,
      });

      completedChunks += 1;
      const pct = Math.min(99, 5 + Math.round((completedChunks / chunkCount) * 94));
      onProgress?.(pct, 'uploading');
    }
  };

  try {
    const workerCount = Math.min(CHUNK_UPLOAD_CONCURRENCY, chunkCount);
    await Promise.all(Array.from({ length: workerCount }, () => uploadNextChunk()));
  } catch (err) {
    // Clean up orphaned metadata on failure/cancellation
    deleteDoc(metaRef).catch(() => {});
    throw err;
  }

  onProgress?.(100, 'uploading');
  const storedUrl = `${STORED_FILE_PREFIX}${fileId}`;
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    resolvedFileCache.set(
      storedUrl,
      Promise.resolve({
        blobUrl: URL.createObjectURL(fileToUpload),
        fileName: cleanFileName,
        mimeType,
      })
    );
  }
  return storedUrl;
};

export const uploadFileSmart = async (options: UploadFileSmartOptions): Promise<string> => {
  const {
    file,
    fileName,
    storagePath,
    category,
    label = 'Berkas',
    onProgress,
    signal,
  } = options;

  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    throw new Error(
      `Ukuran ${label} (${formatFileSize(file.size)}) melebihi batas maksimal ${MAX_UPLOAD_SIZE_MB} MB.`
    );
  }

  if (signal?.aborted) {
    throw new Error(`Unggahan ${label} dibatalkan.`);
  }

  const originalName =
    fileName || (file instanceof File ? file.name : `${category}_${Date.now()}`);
  const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');

  onProgress?.(2, 'optimizing');
  // Overlap bucket availability probe with compression to eliminate serial wait
  const [fileToUpload, hasBucket] = await Promise.all([
    optimizeImageFast(file, category),
    isFirebaseStorageBucketAvailable(),
  ]);

  if (signal?.aborted) {
    throw new Error(`Unggahan ${label} dibatalkan.`);
  }

  onProgress?.(15, 'uploading');
  if (hasBucket) {
    try {
      return await uploadToFirebaseStorage(
        fileToUpload,
        safeName,
        storagePath,
        label,
        onProgress,
        signal
      );
    } catch (err) {
      if (signal?.aborted) {
        throw err;
      }
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : '';
      const isStorageUnavailable =
        code.includes('storage/retry-limit-exceeded') ||
        code.includes('storage/bucket-not-found') ||
        code.includes('storage/unauthorized') ||
        code.includes('storage/unknown') ||
        msg.includes('terhenti') ||
        msg.includes('habis');

      if (!isStorageUnavailable) {
        throw err;
      }
      // Cache unavailability and transparently fall back to Firestore storage
      writeCachedBucketAvailability(false);
    }
  }

  return uploadToFirestoreStorage(
    fileToUpload,
    originalName,
    category,
    label,
    onProgress,
    signal
  );
};

export const resolveStoredFile = (url: string): Promise<ResolvedStoredFile> => {
  if (!isStoredFileUrl(url)) {
    return Promise.resolve({
      blobUrl: url,
      fileName: 'Dokumen',
      mimeType: '',
    });
  }

  const cached = resolvedFileCache.get(url);
  if (cached) return cached;

  const promise = (async () => {
    const fileId = extractStoredFileId(url);
    const metaSnap = await getDoc(doc(db, 'stored_files', fileId));
    if (!metaSnap.exists()) {
      throw new Error('Berkas tidak ditemukan di penyimpanan.');
    }

    const meta = metaSnap.data() as {
      fileName?: string;
      mimeType?: string;
      chunkCount?: number;
      inlineData?: string | null;
    };

    const mimeType = meta.mimeType || 'application/octet-stream';
    const fileName = meta.fileName || 'dokumen';

    if (typeof meta.inlineData === 'string') {
      const bytes = base64ToUint8Array(meta.inlineData);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mimeType });
      return {
        blobUrl: URL.createObjectURL(blob),
        fileName,
        mimeType,
      };
    }

    const chunkCount = meta.chunkCount || 0;
    const partBuffers: ArrayBuffer[] = new Array(chunkCount);

    for (let start = 0; start < chunkCount; start += CHUNK_DOWNLOAD_BATCH) {
      const indices: number[] = [];
      for (let i = start; i < Math.min(chunkCount, start + CHUNK_DOWNLOAD_BATCH); i += 1) {
        indices.push(i);
      }
      await Promise.all(
        indices.map(async (idx) => {
          const chunkSnap = await getDoc(doc(db, 'stored_files', fileId, 'chunks', String(idx)));
          if (!chunkSnap.exists()) {
            throw new Error(`Bagian berkas ke-${idx + 1} tidak ditemukan.`);
          }
          const chunkData = chunkSnap.data() as { data: string };
          partBuffers[idx] = base64ToUint8Array(chunkData.data).buffer as ArrayBuffer;
        })
      );
    }

    const blob = new Blob(partBuffers, { type: mimeType });
    return {
      blobUrl: URL.createObjectURL(blob),
      fileName,
      mimeType,
    };
  })().catch((err) => {
    resolvedFileCache.delete(url);
    throw err;
  });

  resolvedFileCache.set(url, promise);
  return promise;
};
