import dotenv from "dotenv";
import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { registerSimapAiRoutes } from "./server/aiRoutes.js";

dotenv.config();
if (fs.existsSync(path.join(process.cwd(), ".env.local"))) {
  dotenv.config({ path: path.join(process.cwd(), ".env.local"), override: true });
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseClientConfig {
  apiKey?: string;
  projectId?: string;
}

function loadFirebaseConfig(): FirebaseClientConfig {
  try {
    const configPath = path.join(process.cwd(), "firebase-applet-config.json");
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, "utf-8"));
    }
  } catch (err) {
    console.warn("Unable to read firebase-applet-config.json:", err);
  }
  return {};
}

async function verifyFirebaseIdToken(idToken: string): Promise<{ uid: string; email?: string } | null> {
  const cfg = loadFirebaseConfig();
  if (!cfg.apiKey || !idToken) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string }>;
    };
    const user = data?.users?.[0];
    if (!user?.localId) return null;
    return { uid: user.localId, email: user.email };
  } catch {
    return null;
  }
}

function isAllowedGatewayUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host === "169.254.169.254" ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function resolveSimapSender() {
  const raw = (process.env.WHATSAPP_SENDER_NUMBER || "085111320701").trim() || "085111320701";
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0")) {
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith("8")) {
    digits = `62${digits}`;
  }
  if (!/^62[0-9]{8,14}$/.test(digits)) {
    digits = "6285111320701";
  }
  const local = digits.startsWith("62") ? `0${digits.slice(2)}` : raw;
  return {
    local,
    digits,
    e164: `+${digits}`,
  };
}

function resolveWhatsAppConfig() {
  const explicitProvider = (process.env.WHATSAPP_PROVIDER || "").trim().toLowerCase();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim();
  const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN || "").trim();
  const apiVersion = (process.env.WHATSAPP_API_VERSION || "v21.0").trim();
  const gatewayUrl = (process.env.WHATSAPP_GATEWAY_URL || "").trim();
  const gatewayToken = (process.env.WHATSAPP_GATEWAY_TOKEN || "").trim();

  if (
    (explicitProvider === "meta" || (!explicitProvider && phoneNumberId && accessToken)) &&
    phoneNumberId &&
    accessToken
  ) {
    return {
      configured: true,
      provider: "meta",
      phoneNumberId,
      accessToken,
      apiVersion,
    } as const;
  }

  if (gatewayUrl && gatewayToken && isAllowedGatewayUrl(gatewayUrl)) {
    return {
      configured: true,
      provider: explicitProvider || "gateway",
      gatewayUrl,
      gatewayToken,
    } as const;
  }

  return {
    configured: false,
    provider: null,
  } as const;
}

function normalizeWaRecipient(rawPhone: string): string | null {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  let normalized = digits;
  if (normalized.startsWith("0")) {
    normalized = `62${normalized.slice(1)}`;
  } else if (normalized.startsWith("8")) {
    normalized = `62${normalized}`;
  }
  if (!/^62[0-9]{8,14}$/.test(normalized)) {
    return null;
  }
  return normalized;
}

function clampField(value: unknown, maxLen: number): string {
  return String(value ?? "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .trim()
    .slice(0, maxLen);
}

function buildLetterMessageText(body: Record<string, unknown>, senderLocal: string): string | null {
  const nomorSurat = clampField(body?.nomorSurat, 128);
  const namaPengaju = clampField(body?.namaPengaju, 200);
  const nip = clampField(body?.nip, 64);
  const bidang = clampField(body?.bidang, 128);
  const tanggalPengajuan = clampField(body?.tanggalPengajuan, 32);
  const unitLabel = clampField(body?.unitLabel, 128);

  if (!nomorSurat || !namaPengaju || !nip || !bidang || !tanggalPengajuan || !unitLabel) {
    return null;
  }

  return [
    `Yth. Bapak/Ibu ${namaPengaju},`,
    ``,
    `Pengajuan Nomor Surat/Berita Acara Anda telah berhasil diproses melalui SIMAP UP Kapuas.`,
    ``,
    `Berikut detail nomor yang telah diterbitkan:`,
    ``,
    `Nomor Surat:`,
    `*${nomorSurat}*`,
    ``,
    `Nama: ${namaPengaju}`,
    `NIP: ${nip}`,
    `Bidang: ${bidang}`,
    `Tanggal Pengajuan: ${tanggalPengajuan}`,
    `Unit: ${unitLabel}`,
    ``,
    `Terima kasih telah menggunakan layanan digital SIMAP UP Kapuas.`,
    ``,
    `PT PLN Nusantara Power`,
    `Unit Pembangkitan Kapuas`,
    `WhatsApp Resmi SIMAP: ${senderLocal}`,
  ].join("\n");
}

function buildSppdMessageText(body: Record<string, unknown>, senderLocal: string): string | null {
  const requestNumber = clampField(body?.requestNumber, 64);
  const namaPegawai = clampField(body?.namaPegawai, 200);
  const nip = clampField(body?.nip, 64);
  const unitKerja = clampField(body?.unitKerja, 128);
  const bidang = clampField(body?.bidang, 128);
  const jenisSppd = clampField(body?.jenisSppd, 64);
  const judulPerjalanan = clampField(body?.judulPerjalanan, 300);
  const kotaKeberangkatan = clampField(body?.kotaKeberangkatan, 128);
  const kotaTujuan = clampField(body?.kotaTujuan, 128);
  const tanggalKeberangkatan = clampField(body?.tanggalKeberangkatan, 32);
  const tanggalKembali = clampField(body?.tanggalKembali, 32);
  const jenisTransportasi = clampField(body?.jenisTransportasi, 128);
  const status = clampField(body?.status, 64);
  const approvalNotes = clampField(body?.approvalNotes, 512);

  if (!requestNumber || !namaPegawai || !judulPerjalanan || !status) {
    return null;
  }

  const headlines: Record<string, string> = {
    Draft: "Pengajuan SPPD Anda tersimpan sebagai Draft di SIMAP UP Kapuas.",
    Submitted: "Pengajuan SPPD Anda telah diterima oleh SIMAP UP Kapuas.",
    "Menunggu Approval":
      "Pengajuan SPPD Anda telah masuk dan sedang menunggu persetujuan Admin/Pejabat.",
    Approved: "Selamat, pengajuan SPPD Anda telah DISETUJUI.",
    Rejected: "Mohon perhatian, pengajuan SPPD Anda DITOLAK / perlu perbaikan.",
    Completed: "Perjalanan dinas (SPPD) Anda telah ditandai SELESAI.",
  };

  const lines = [
    `Yth. Bapak/Ibu ${namaPegawai},`,
    ``,
    headlines[status] || `Status pengajuan SPPD Anda: ${status}.`,
    ``,
    `Detail Pengajuan SPPD:`,
    `No. SPPD: *${requestNumber}*`,
    `Status: *${status}*`,
    `Nama / NIP: ${namaPegawai} (${nip || "-"})`,
    `Unit / Bidang: ${unitKerja || "-"} · ${bidang || "-"}`,
    `Jenis: ${jenisSppd || "-"}`,
    `Perihal: ${judulPerjalanan}`,
    `Rute: ${kotaKeberangkatan || "-"} → ${kotaTujuan || "-"}`,
    `Jadwal: ${tanggalKeberangkatan || "-"} s.d. ${tanggalKembali || "-"}`,
    `Transportasi: ${jenisTransportasi || "-"}`,
  ];

  if (approvalNotes) {
    lines.push(`Catatan Approval: ${approvalNotes}`);
  }

  lines.push(
    ``,
    `Terima kasih telah menggunakan layanan digital SIMAP UP Kapuas.`,
    ``,
    `PT PLN Nusantara Power`,
    `Unit Pembangkitan Kapuas`,
    `WhatsApp Resmi SIMAP: ${senderLocal}`
  );

  return lines.join("\n");
}

function buildVehicleLoanMessageText(body: Record<string, unknown>, senderLocal: string): string | null {
  const loanNumber = clampField(body?.loanNumber, 64);
  const pemohonNama = clampField(body?.pemohonNama || body?.nama, 200);
  const bidang = clampField(body?.bidang, 128);
  const tujuan = clampField(body?.tujuan, 300);
  const keperluan = clampField(body?.keperluan, 500);
  const tanggalDipergunakan = clampField(body?.tanggalDipergunakan, 32);
  const tanggalMulai = clampField(body?.tanggalMulai, 32);
  const tanggalAkhir = clampField(body?.tanggalAkhir, 32);
  const jamMulai = clampField(body?.jamMulai, 16);
  const jamSelesai = clampField(body?.jamSelesai, 16);
  const status = clampField(body?.status, 64);
  const rejectionReason = clampField(body?.rejectionReason, 512);
  const kendaraanNoPol = clampField(body?.kendaraanNoPol, 32);
  const kendaraanNama = clampField(body?.kendaraanNama, 150);
  const driverNama = clampField(body?.driverNama, 200);
  const berangkatJam = clampField(body?.berangkatJam, 16);

  if (!loanNumber || !pemohonNama || !tujuan || !status) {
    return null;
  }

  const jadwalText =
    tanggalMulai && tanggalAkhir
      ? `${tanggalMulai} s.d. ${tanggalAkhir}`
      : jamMulai && jamSelesai
      ? `${tanggalDipergunakan || "-"} (${jamMulai} – ${jamSelesai})`
      : tanggalDipergunakan || "-";

  const headlines: Record<string, string> = {
    "Menunggu Persetujuan":
      "Pengajuan Peminjaman Kendaraan Dinas Anda telah tercatat dan sedang menunggu persetujuan Admin.",
    Disetujui:
      "Pengajuan Peminjaman Kendaraan Dinas Anda telah DISETUJUI. Menunggu penerbitan Perintah Jalan oleh PIC.",
    "Perintah Jalan Terbit":
      "Perintah Jalan Kendaraan Dinas Anda telah TERBIT dan siap digunakan sesuai jadwal.",
    "Sedang Berpergian": "Status Peminjaman Kendaraan Dinas Anda saat ini: SEDANG BEPERGIAN.",
    Selesai: "Peminjaman Kendaraan Dinas Anda telah ditandai SELESAI.",
    Ditolak: "Mohon maaf, pengajuan Peminjaman Kendaraan Dinas Anda DITOLAK.",
  };

  const lines = [
    `Yth. Bapak/Ibu ${pemohonNama},`,
    ``,
    headlines[status] || `Status peminjaman kendaraan: ${status}.`,
    ``,
    `Detail Peminjaman Kendaraan:`,
    `No. Pengajuan: *${loanNumber}*`,
    `Status: *${status}*`,
    `Pemohon: ${pemohonNama}`,
    `Bidang: ${bidang || "-"}`,
    `Tujuan: ${tujuan}`,
    `Keperluan: ${keperluan || "-"}`,
    `Jadwal: ${jadwalText}`,
  ];

  if (kendaraanNoPol) {
    lines.push(
      ``,
      `Informasi Perintah Jalan:`,
      `Kendaraan: *${kendaraanNoPol}* (${kendaraanNama || "-"})`,
      `Pengemudi / Driver: ${driverNama || "-"}`,
      `Jam Berangkat: ${berangkatJam || "-"}`
    );
  }

  if (status === "Ditolak" && rejectionReason) {
    lines.push(`Alasan Penolakan: ${rejectionReason}`);
  }

  lines.push(
    ``,
    `Terima kasih telah menggunakan layanan digital SIMAP UP Kapuas.`,
    ``,
    `PT PLN Nusantara Power`,
    `Unit Pembangkitan Kapuas`,
    `WhatsApp Resmi SIMAP: ${senderLocal}`
  );

  return lines.join("\n");
}

function buildAtkStockAlertMessageText(
  body: Record<string, unknown>,
  senderLocal: string
): string | null {
  const recipientName = clampField(body?.recipientName || "Pengelola ATK", 200);
  const unitKerja = clampField(body?.unitKerja, 128);
  const itemsSummary = clampField(body?.itemsSummary, 1600);
  const totalCriticalCount = Number(body?.totalCriticalCount || 0);
  const tanggal = clampField(body?.tanggal, 32) || new Date().toISOString().slice(0, 10);

  if (!unitKerja || !itemsSummary) {
    return null;
  }

  return [
    `Yth. Bapak/Ibu ${recipientName},`,
    ``,
    `*PERINGATAN STOK ATK KRITIS / HABIS — SIMAP UP KAPUAS*`,
    `Unit Kerja: *${unitKerja}*`,
    `Tanggal Monitoring: ${tanggal}`,
    `Total Item Memerlukan Pengadaan Segera: *${totalCriticalCount} Jenis ATK*`,
    ``,
    `Daftar ATK yang mencapai batas minimum / habis:`,
    itemsSummary,
    ``,
    `Mohon segera ditindaklanjuti melalui menu Pengelolaan ATK di SIMAP UP Kapuas.`,
    ``,
    `PT PLN Nusantara Power`,
    `Unit Pembangkitan Kapuas`,
    `WhatsApp Resmi SIMAP: ${senderLocal}`,
  ].join("\n");
}

async function sendViaConfiguredGateway(recipient: string, messageText: string) {
  const sender = resolveSimapSender();
  const cfg = resolveWhatsAppConfig();

  if (!cfg.configured) {
    return {
      httpStatus: 503,
      body: {
        sent: false,
        configured: false,
        senderNumber: sender.local,
        status: "Gagal",
        error: `Integrasi WhatsApp Business API / Gateway untuk nomor pengirim SIMAP (${sender.local}) belum dikonfigurasi pada environment server (WHATSAPP_PHONE_NUMBER_ID & WHATSAPP_ACCESS_TOKEN atau WHATSAPP_GATEWAY_URL & WHATSAPP_GATEWAY_TOKEN). Gunakan tombol WhatsApp Web sebagai alternatif pengiriman langsung.`,
      },
    };
  }

  try {
    if (cfg.provider === "meta") {
      const metaUrl = `https://graph.facebook.com/${encodeURIComponent(
        cfg.apiVersion
      )}/${encodeURIComponent(cfg.phoneNumberId)}/messages`;
      const metaResp = await fetch(metaUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfg.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: recipient,
          type: "text",
          text: {
            preview_url: false,
            body: messageText,
          },
        }),
      });

      const metaJson = (await metaResp.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string };
      };

      if (!metaResp.ok || !metaJson?.messages?.[0]?.id) {
        return {
          httpStatus: 502,
          body: {
            sent: false,
            configured: true,
            provider: "meta",
            senderNumber: sender.local,
            status: "Gagal",
            error:
              metaResp.status === 404
                ? "Meta WhatsApp Cloud API mengembalikan HTTP 404. Periksa WHATSAPP_PHONE_NUMBER_ID dan WHATSAPP_API_VERSION di environment server."
                : metaJson?.error?.message ||
                  `WhatsApp Business API menolak permintaan (HTTP ${metaResp.status}).`,
          },
        };
      }

      return {
        httpStatus: 200,
        body: {
          sent: true,
          configured: true,
          provider: "meta",
          senderNumber: sender.local,
          status: "Terkirim",
          messageId: metaJson.messages[0].id,
        },
      };
    }

    // Generic / Fonnte / Wablas HTTPS Gateway
    const headers: Record<string, string> = {
      Authorization: cfg.provider === "fonnte" ? cfg.gatewayToken : `Bearer ${cfg.gatewayToken}`,
      "Content-Type": "application/json",
    };

    const payload =
      cfg.provider === "fonnte"
        ? { target: recipient, message: messageText, countryCode: "62", sender: sender.digits }
        : cfg.provider === "wablas"
        ? { phone: recipient, message: messageText, sender: sender.digits }
        : {
            to: `+${recipient}`,
            phone: recipient,
            from: sender.e164,
            sender: sender.digits,
            message: messageText,
          };

    const gwResp = await fetch(cfg.gatewayUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });

    const gwJson = (await gwResp.json().catch(() => ({}))) as Record<string, any>;
    const isConfirmed =
      gwResp.ok &&
      gwJson?.status !== false &&
      gwJson?.success !== false &&
      gwJson?.ok !== false;

    if (!isConfirmed) {
      return {
        httpStatus: 502,
        body: {
          sent: false,
          configured: true,
          provider: cfg.provider,
          senderNumber: sender.local,
          status: "Gagal",
          error:
            gwResp.status === 404
              ? `URL WhatsApp Gateway mengembalikan HTTP 404 (${cfg.gatewayUrl}). Periksa kembali konfigurasi WHATSAPP_GATEWAY_URL di environment server.`
              : String(gwJson?.reason || gwJson?.message || gwJson?.error || "") ||
                `WhatsApp Gateway gagal mengonfirmasi pengiriman (HTTP ${gwResp.status}).`,
        },
      };
    }

    const messageId = String(
      gwJson?.id || gwJson?.messageId || gwJson?.data?.id || gwJson?.data?.messages?.[0]?.id || ""
    ).slice(0, 200);

    return {
      httpStatus: 200,
      body: {
        sent: true,
        configured: true,
        provider: cfg.provider,
        senderNumber: sender.local,
        status: "Terkirim",
        messageId: messageId || `gw-${Date.now()}`,
      },
    };
  } catch (err: any) {
    return {
      httpStatus: 502,
      body: {
        sent: false,
        configured: true,
        provider: cfg.provider,
        senderNumber: sender.local,
        status: "Gagal",
        error: err?.message || "Gagal menghubungi WhatsApp Gateway.",
      },
    };
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // JSON parsing middleware (skip /api/ai/* which mounts its own 2mb parser)
  const defaultJsonParser = express.json({ limit: "64kb" });
  app.use((req, res, next) => {
    if (req.path.startsWith("/api/ai/") || req.path === "/api/ai") {
      next();
      return;
    }
    defaultJsonParser(req, res, next);
  });

  // Explicit CORS support for /api/* when frontend calls from an external or static host
  const configuredOrigins = (process.env.CORS_ALLOWED_ORIGIN || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  app.use("/api", (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && configuredOrigins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Authorization,Content-Type");
    }
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  // Explicitly allow WebAuthn platform authenticators in same-origin contexts
  app.use((req, res, next) => {
    res.setHeader(
      "Permissions-Policy",
      "publickey-credentials-get=(self), publickey-credentials-create=(self)"
    );
    next();
  });

  // Health check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", time: new Date().toISOString() });
  });

  registerSimapAiRoutes(app, verifyFirebaseIdToken);

  // WhatsApp Gateway readiness status (no secrets exposed)
  app.get("/api/whatsapp/status", async (req, res) => {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const verified = await verifyFirebaseIdToken(token);
    if (!verified) {
      res.status(401).json({ error: "Autentikasi pengguna tidak valid." });
      return;
    }

    const cfg = resolveWhatsAppConfig();
    const sender = resolveSimapSender();
    res.json({
      configured: cfg.configured,
      provider: cfg.provider,
      senderNumber: sender.local,
      senderE164: sender.e164,
    });
  });

  // Unified WhatsApp notification route (SPPD, Peminjaman Kendaraan, Nomor Surat & Berita Acara)
  app.post("/api/whatsapp/send-notification", async (req, res) => {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const verified = await verifyFirebaseIdToken(token);
    if (!verified) {
      res.status(401).json({
        sent: false,
        status: "Gagal",
        error: "Sesi pengguna tidak terautentikasi untuk mengirim notifikasi WhatsApp.",
      });
      return;
    }

    const sender = resolveSimapSender();
    const recipient = normalizeWaRecipient(String(req.body?.nomorWhatsapp || ""));
    if (!recipient) {
      res.status(400).json({
        sent: false,
        senderNumber: sender.local,
        status: "Gagal",
        error: "Format nomor WhatsApp tujuan tidak valid (gunakan format +62...).",
      });
      return;
    }

    const category = clampField(req.body?.category, 32);
    let messageText: string | null = null;

    if (category === "sppd") {
      messageText = buildSppdMessageText(req.body || {}, sender.local);
    } else if (category === "vehicle_loan") {
      messageText = buildVehicleLoanMessageText(req.body || {}, sender.local);
    } else if (category === "letter_number") {
      messageText = buildLetterMessageText(req.body || {}, sender.local);
    } else if (category === "atk_stock_alert") {
      messageText = buildAtkStockAlertMessageText(req.body || {}, sender.local);
    } else {
      res.status(400).json({
        sent: false,
        senderNumber: sender.local,
        status: "Gagal",
        error: "Kategori notifikasi WhatsApp tidak dikenali.",
      });
      return;
    }

    if (!messageText) {
      res.status(400).json({
        sent: false,
        senderNumber: sender.local,
        status: "Gagal",
        error: "Data pengajuan belum lengkap untuk dikirim via WhatsApp.",
      });
      return;
    }

    const result = await sendViaConfiguredGateway(recipient, messageText);
    res.status(result.httpStatus).json(result.body);
  });

  // Backward-compatible route for Letter Number Issuance notification
  app.post("/api/whatsapp/send-letter-notification", async (req, res) => {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const verified = await verifyFirebaseIdToken(token);
    if (!verified) {
      res.status(401).json({
        sent: false,
        status: "Gagal",
        error: "Sesi pengguna tidak terautentikasi untuk mengirim notifikasi WhatsApp.",
      });
      return;
    }

    const sender = resolveSimapSender();
    const recipient = normalizeWaRecipient(String(req.body?.nomorWhatsapp || ""));
    if (!recipient) {
      res.status(400).json({
        sent: false,
        senderNumber: sender.local,
        status: "Gagal",
        error: "Format nomor WhatsApp tujuan tidak valid (gunakan format +62...).",
      });
      return;
    }

    const messageText = buildLetterMessageText(req.body || {}, sender.local);
    if (!messageText) {
      res.status(400).json({
        sent: false,
        senderNumber: sender.local,
        status: "Gagal",
        error: "Data detail nomor surat belum lengkap untuk dikirim via WhatsApp.",
      });
      return;
    }

    const result = await sendViaConfiguredGateway(recipient, messageText);
    res.status(result.httpStatus).json(result.body);
  });

  // --- Social Media Integration Hub Routes (Official APIs & oEmbed, SSRF-protected) ---
  const SOCIAL_PUBLIC_CACHE: {
    updatedAtMs: number;
    byPlatform: Record<string, { posts: any[]; analytics: any; source: string; fetchedAt: string }>;
  } = {
    updatedAtMs: 0,
    byPlatform: {},
  };

  function resolveSocialEnvStatus() {
    return {
      youtubeApiConfigured: Boolean((process.env.YOUTUBE_API_KEY || "").trim()),
      youtubeRssSupported: true,
      instagramApiConfigured: Boolean((process.env.INSTAGRAM_ACCESS_TOKEN || "").trim()),
      facebookApiConfigured: Boolean((process.env.FACEBOOK_PAGE_ACCESS_TOKEN || "").trim()),
      xApiConfigured: Boolean((process.env.X_BEARER_TOKEN || "").trim()),
      tiktokApiConfigured: Boolean((process.env.TIKTOK_ACCESS_TOKEN || "").trim()),
      oembedSupported: true,
    };
  }

  function validateOfficialSocialUrl(
    rawUrl: string,
    platform?: string
  ): { valid: true; url: string; host: string } | { valid: false; error: string } {
    try {
      const parsed = new URL(String(rawUrl || "").trim());
      if (parsed.protocol !== "https:") {
        return { valid: false, error: "URL harus menggunakan protokol HTTPS." };
      }
      const host = parsed.hostname.toLowerCase();
      const allowedByPlatform: Record<string, string[]> = {
        YouTube: ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"],
        TikTok: ["tiktok.com", "www.tiktok.com", "vm.tiktok.com", "m.tiktok.com"],
        X: ["x.com", "www.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"],
        Instagram: ["instagram.com", "www.instagram.com"],
        Facebook: ["facebook.com", "www.facebook.com", "m.facebook.com", "fb.watch"],
      };
      const allAllowed = Object.values(allowedByPlatform).flat();
      const allowed = platform && allowedByPlatform[platform] ? allowedByPlatform[platform] : allAllowed;
      if (!allowed.includes(host)) {
        return {
          valid: false,
          error: `Domain URL (${host}) tidak termasuk domain resmi platform yang diizinkan.`,
        };
      }
      return { valid: true, url: parsed.toString(), host };
    } catch {
      return { valid: false, error: "Format URL postingan media sosial tidak valid." };
    }
  }

  function stripHtmlTags(raw: string): string {
    return String(raw || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, " ")
      .trim();
  }

  function parseYouTubeIsoDuration(iso?: string): string | null {
    if (!iso) return null;
    const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
    if (!match) return null;
    const h = Number(match[1] || 0);
    const m = Number(match[2] || 0);
    const s = Number(match[3] || 0);
    const pad = (n: number) => String(n).padStart(2, "0");
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  function parseYouTubeAtomFeed(xmlText: string, maxItems = 6) {
    const entries: any[] = [];
    const entryMatches = xmlText.match(/<entry>[\s\S]*?<\/entry>/g) || [];
    for (const block of entryMatches.slice(0, maxItems)) {
      const videoId = (block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/) || [])[1]?.trim() || "";
      const title = stripHtmlTags((block.match(/<title>([^<]*)<\/title>/) || [])[1] || "");
      const publishedAt = (block.match(/<published>([^<]+)<\/published>/) || [])[1]?.trim() || new Date().toISOString();
      const desc = stripHtmlTags((block.match(/<media:description>([\s\S]*?)<\/media:description>/) || [])[1] || "");
      const thumb = (block.match(/<media:thumbnail[^>]*url="([^"]+)"/) || [])[1]?.trim() || "";
      const viewsRaw = (block.match(/<media:statistics[^>]*views="(\d+)"/) || [])[1];
      if (!videoId || !title) continue;
      entries.push({
        postId: `yt_${videoId}`,
        externalPostId: `yt_${videoId}`,
        platform: "YouTube",
        mediaType: "video",
        title: title.slice(0, 280),
        caption: (desc || title).slice(0, 1800),
        postUrl: `https://www.youtube.com/watch?v=${videoId}`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`,
        thumbnailUrl: thumb || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        durationLabel: null,
        publishedAt,
        sourceType: "live",
        viewsCount: viewsRaw ? Number(viewsRaw) : null,
      });
    }
    return entries;
  }

  async function resolveYouTubeChannelId(
    platformId?: string,
    accountName?: string,
    accountUrl?: string
  ): Promise<string | null> {
    const candidates = [platformId, accountUrl, accountName]
      .map((s) => String(s || "").trim())
      .filter(Boolean);

    for (const cand of candidates) {
      if (/^UC[a-zA-Z0-9_-]{18,30}$/.test(cand)) return cand;
      const urlMatch = cand.match(/youtube\.com\/channel\/(UC[a-zA-Z0-9_-]{18,30})/i);
      if (urlMatch?.[1]) return urlMatch[1];
    }

    let handle = "";
    for (const cand of candidates) {
      if (/^@[a-zA-Z0-9_.-]{2,64}$/.test(cand)) {
        handle = cand;
        break;
      }
      const handleMatch = cand.match(/youtube\.com\/(@[a-zA-Z0-9_.-]{2,64})/i);
      if (handleMatch?.[1]) {
        handle = handleMatch[1];
        break;
      }
    }

    if (!handle) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const resp = await fetch(`https://www.youtube.com/${encodeURIComponent(handle)}`, {
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; SIMAPBot/1.0)",
          "Accept-Language": "en-US,en;q=0.9",
        },
      });
      if (!resp.ok) return null;
      const html = await resp.text();
      const chMatch =
        html.match(/channel_id=(UC[a-zA-Z0-9_-]{18,30})/) ||
        html.match(/"channelId"\s*:\s*"(UC[a-zA-Z0-9_-]{18,30})"/) ||
        html.match(/https:\/\/www\.youtube\.com\/channel\/(UC[a-zA-Z0-9_-]{18,30})/);
      return chMatch?.[1] || null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchJsonWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 4500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(url, { ...init, signal: controller.signal });
      const text = await resp.text();
      let data: any = null;
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
      return { ok: resp.ok, status: resp.status, data };
    } finally {
      clearTimeout(timer);
    }
  }

  async function syncSinglePlatform(account: {
    accountId: string;
    platform: string;
    platformId?: string;
    accountName?: string;
    accountUrl?: string;
    maxPosts?: number;
  }) {
    const maxPosts = Math.min(20, Math.max(1, Number(account.maxPosts) || 6));
    const platformId = clampField(account.platformId, 128);
    const nowIso = new Date().toISOString();

    if (account.platform === "YouTube") {
      const ytKey = (process.env.YOUTUBE_API_KEY || "").trim();
      if (ytKey) {
        const isChannelId = /^UC[a-zA-Z0-9_-]{18,30}$/.test(platformId);
        const handleClean = platformId.startsWith("@")
          ? platformId
          : account.accountName?.startsWith("@")
          ? account.accountName
          : "";
        const lookupParam = isChannelId
          ? `id=${encodeURIComponent(platformId)}`
          : handleClean
          ? `forHandle=${encodeURIComponent(handleClean)}`
          : "";
        if (!lookupParam) {
          return {
            status: "error",
            message: "Isi Channel ID (UC...) atau @handle YouTube pada konfigurasi akun.",
            posts: [],
            analytics: null,
          };
        }
        const chUrl = `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&${lookupParam}&key=${encodeURIComponent(ytKey)}`;
        const chRes = await fetchJsonWithTimeout(chUrl);
        const chItem = chRes.ok ? chRes.data?.items?.[0] : null;
        if (!chItem) {
          return {
            status: "error",
            message: "Channel YouTube tidak ditemukan melalui YouTube Data API v3.",
            posts: [],
            analytics: null,
          };
        }
        const uploadsId = chItem.contentDetails?.relatedPlaylists?.uploads;
        const posts: any[] = [];
        if (uploadsId) {
          const plUrl = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${encodeURIComponent(uploadsId)}&maxResults=${maxPosts}&key=${encodeURIComponent(ytKey)}`;
          const plRes = await fetchJsonWithTimeout(plUrl);
          const videoIds = (plRes.data?.items || [])
            .map((it: any) => it?.contentDetails?.videoId)
            .filter(Boolean);
          let detailMap: Record<string, any> = {};
          if (videoIds.length > 0) {
            const vidUrl = `https://www.googleapis.com/youtube/v3/videos?part=contentDetails,statistics&id=${encodeURIComponent(videoIds.join(","))}&key=${encodeURIComponent(ytKey)}`;
            const vidRes = await fetchJsonWithTimeout(vidUrl);
            if (vidRes.ok && Array.isArray(vidRes.data?.items)) {
              for (const v of vidRes.data.items) {
                detailMap[v.id] = v;
              }
            }
          }
          for (const item of plRes.data?.items || []) {
            const vid = item?.contentDetails?.videoId;
            const sn = item?.snippet;
            if (!vid || !sn) continue;
            const detail = detailMap[vid];
            posts.push({
              postId: `yt_${vid}`,
              externalPostId: `yt_${vid}`,
              platform: "YouTube",
              mediaType: "video",
              title: String(sn.title || "Video YouTube").slice(0, 280),
              caption: String(sn.description || sn.title || "").slice(0, 1800),
              postUrl: `https://www.youtube.com/watch?v=${vid}`,
              embedUrl: `https://www.youtube-nocookie.com/embed/${vid}?rel=0&modestbranding=1`,
              thumbnailUrl:
                sn.thumbnails?.maxres?.url ||
                sn.thumbnails?.high?.url ||
                sn.thumbnails?.medium?.url ||
                `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
              durationLabel: parseYouTubeIsoDuration(detail?.contentDetails?.duration),
              publishedAt: sn.publishedAt || nowIso,
              sourceType: "live",
              viewsCount: detail?.statistics?.viewCount ? Number(detail.statistics.viewCount) : null,
              likesCount: detail?.statistics?.likeCount ? Number(detail.statistics.likeCount) : null,
              commentsCount: detail?.statistics?.commentCount ? Number(detail.statistics.commentCount) : null,
            });
          }
        }
        const stats = chItem.statistics || {};
        return {
          status: "success",
          message: `Tersinkronisasi via YouTube Data API v3 (${posts.length} video).`,
          posts,
          analytics: {
            analyticsSource: "live",
            subscribersCount: stats.hiddenSubscriberCount ? null : Number(stats.subscriberCount ?? null),
            postsCount: Number(stats.videoCount ?? posts.length),
            totalViewsCount: Number(stats.viewCount ?? null),
          },
        };
      }

      const resolvedChannelId = await resolveYouTubeChannelId(
        platformId,
        account.accountName,
        account.accountUrl
      );
      if (resolvedChannelId) {
        const rssUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(resolvedChannelId)}`;
        const rssRes = await fetchJsonWithTimeout(rssUrl);
        if (rssRes.ok && typeof rssRes.data === "string") {
          const posts = parseYouTubeAtomFeed(rssRes.data, maxPosts);
          return {
            status: "success",
            message: `Tersinkronisasi via Feed Resmi YouTube (${posts.length} video terbaru).`,
            posts,
            analytics: null,
          };
        }
        return {
          status: "error",
          message: "Feed resmi YouTube tidak mengembalikan data untuk Channel ID tersebut.",
          posts: [],
          analytics: null,
        };
      }

      return {
        status: "unconfigured",
        message: "Masukkan Channel ID (UC...) untuk sync RSS resmi atau atur YOUTUBE_API_KEY di server.",
        posts: [],
        analytics: null,
      };
    }

    if (account.platform === "Instagram") {
      const igToken = (process.env.INSTAGRAM_ACCESS_TOKEN || "").trim();
      if (!igToken || !/^\d{5,30}$/.test(platformId)) {
        return {
          status: "unconfigured",
          message: !igToken
            ? "INSTAGRAM_ACCESS_TOKEN belum dikonfigurasi pada environment server."
            : "Isi Instagram Business User ID numerik pada konfigurasi akun.",
          posts: [],
          analytics: null,
        };
      }
      const profileRes = await fetchJsonWithTimeout(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(platformId)}?fields=followers_count,media_count&access_token=${encodeURIComponent(igToken)}`
      );
      const mediaRes = await fetchJsonWithTimeout(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(platformId)}/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count&limit=${maxPosts}&access_token=${encodeURIComponent(igToken)}`
      );
      if (!mediaRes.ok) {
        return {
          status: "error",
          message: mediaRes.data?.error?.message || "Instagram Graph API mengembalikan galat.",
          posts: [],
          analytics: null,
        };
      }
      const posts = (mediaRes.data?.data || []).map((m: any) => {
        const cap = String(m.caption || "Publikasi Instagram UP Kapuas");
        const firstLine = cap.split("\n")[0]?.trim() || "Publikasi Instagram";
        const typeMap: Record<string, string> = {
          CAROUSEL_ALBUM: "carousel",
          VIDEO: "reel",
          IMAGE: "image",
        };
        return {
          postId: `ig_${m.id}`,
          externalPostId: `ig_${m.id}`,
          platform: "Instagram",
          mediaType: typeMap[m.media_type] || "image",
          title: firstLine.slice(0, 200),
          caption: cap.slice(0, 1800),
          postUrl: m.permalink || "https://www.instagram.com/",
          embedUrl: null,
          thumbnailUrl: m.thumbnail_url || m.media_url || null,
          durationLabel: null,
          publishedAt: m.timestamp || nowIso,
          sourceType: "live",
          likesCount: typeof m.like_count === "number" ? m.like_count : null,
          commentsCount: typeof m.comments_count === "number" ? m.comments_count : null,
        };
      });
      const pr = profileRes.ok ? profileRes.data : null;
      return {
        status: "success",
        message: `Tersinkronisasi via Instagram Graph API (${posts.length} konten).`,
        posts,
        analytics: pr
          ? {
              analyticsSource: "live",
              followersCount: typeof pr.followers_count === "number" ? pr.followers_count : null,
              postsCount: typeof pr.media_count === "number" ? pr.media_count : posts.length,
            }
          : null,
      };
    }

    if (account.platform === "Facebook") {
      const fbToken = (process.env.FACEBOOK_PAGE_ACCESS_TOKEN || "").trim();
      if (!fbToken || !/^[a-zA-Z0-9_.-]{3,64}$/.test(platformId)) {
        return {
          status: "unconfigured",
          message: !fbToken
            ? "FACEBOOK_PAGE_ACCESS_TOKEN belum dikonfigurasi pada environment server."
            : "Isi Facebook Page ID pada konfigurasi akun.",
          posts: [],
          analytics: null,
        };
      }
      const pageRes = await fetchJsonWithTimeout(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(platformId)}?fields=followers_count,fan_count&access_token=${encodeURIComponent(fbToken)}`
      );
      const postsRes = await fetchJsonWithTimeout(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(platformId)}/posts?fields=id,message,created_time,permalink_url,full_picture&limit=${maxPosts}&access_token=${encodeURIComponent(fbToken)}`
      );
      if (!postsRes.ok) {
        return {
          status: "error",
          message: postsRes.data?.error?.message || "Facebook Graph API mengembalikan galat.",
          posts: [],
          analytics: null,
        };
      }
      const posts = (postsRes.data?.data || []).map((p: any) => {
        const msg = String(p.message || "Publikasi Facebook PLN Nusantara Power");
        return {
          postId: `fb_${p.id}`,
          externalPostId: `fb_${p.id}`,
          platform: "Facebook",
          mediaType: p.full_picture ? "image" : "text",
          title: msg.split("\n")[0].slice(0, 200) || "Publikasi Facebook",
          caption: msg.slice(0, 1800),
          postUrl: p.permalink_url || "https://www.facebook.com/",
          embedUrl: null,
          thumbnailUrl: p.full_picture || null,
          durationLabel: null,
          publishedAt: p.created_time || nowIso,
          sourceType: "live",
        };
      });
      const pg = pageRes.ok ? pageRes.data : null;
      return {
        status: "success",
        message: `Tersinkronisasi via Facebook Graph API (${posts.length} postingan).`,
        posts,
        analytics: pg
          ? {
              analyticsSource: "live",
              followersCount:
                typeof pg.followers_count === "number"
                  ? pg.followers_count
                  : typeof pg.fan_count === "number"
                  ? pg.fan_count
                  : null,
            }
          : null,
      };
    }

    if (account.platform === "X") {
      const xToken = (process.env.X_BEARER_TOKEN || "").trim();
      const username = platformId.replace(/^@/, "");
      if (!xToken || !/^[a-zA-Z0-9_]{1,20}$/.test(username)) {
        return {
          status: "unconfigured",
          message: !xToken
            ? "X_BEARER_TOKEN belum dikonfigurasi pada environment server."
            : "Username X tidak valid.",
          posts: [],
          analytics: null,
        };
      }
      const userRes = await fetchJsonWithTimeout(
        `https://api.twitter.com/2/users/by/username/${encodeURIComponent(username)}?user.fields=public_metrics`,
        { headers: { Authorization: `Bearer ${xToken}` } }
      );
      const userId = userRes.data?.data?.id;
      if (!userRes.ok || !userId) {
        return {
          status: "error",
          message: userRes.data?.detail || "Gagal mengambil profil akun X via API v2.",
          posts: [],
          analytics: null,
        };
      }
      const tweetsRes = await fetchJsonWithTimeout(
        `https://api.twitter.com/2/users/${encodeURIComponent(userId)}/tweets?max_results=${Math.min(10, Math.max(5, maxPosts))}&tweet.fields=created_at,public_metrics&expansions=attachments.media_keys&media.fields=url,preview_image_url,type`,
        { headers: { Authorization: `Bearer ${xToken}` } }
      );
      const mediaMap: Record<string, any> = {};
      for (const m of tweetsRes.data?.includes?.media || []) {
        mediaMap[m.media_key] = m;
      }
      const posts = (tweetsRes.data?.data || []).slice(0, maxPosts).map((t: any) => {
        const firstKey = t.attachments?.media_keys?.[0];
        const m = firstKey ? mediaMap[firstKey] : null;
        return {
          postId: `x_${t.id}`,
          externalPostId: `x_${t.id}`,
          platform: "X",
          mediaType: m?.type === "video" ? "video" : m ? "image" : "text",
          title: String(t.text || "").slice(0, 140),
          caption: String(t.text || "").slice(0, 1800),
          postUrl: `https://x.com/${username}/status/${t.id}`,
          embedUrl: null,
          thumbnailUrl: m?.url || m?.preview_image_url || null,
          durationLabel: null,
          publishedAt: t.created_at || nowIso,
          sourceType: "live",
          likesCount: t.public_metrics?.like_count ?? null,
          commentsCount: t.public_metrics?.reply_count ?? null,
        };
      });
      const pm = userRes.data?.data?.public_metrics;
      return {
        status: "success",
        message: `Tersinkronisasi via X API v2 (${posts.length} postingan).`,
        posts,
        analytics: pm
          ? {
              analyticsSource: "live",
              followersCount: pm.followers_count ?? null,
              postsCount: pm.tweet_count ?? posts.length,
            }
          : null,
      };
    }

    if (account.platform === "TikTok") {
      const ttToken = (process.env.TIKTOK_ACCESS_TOKEN || "").trim();
      if (!ttToken) {
        return {
          status: "unconfigured",
          message:
            "TIKTOK_ACCESS_TOKEN belum dikonfigurasi di server. Gunakan fitur Tambah via Link oEmbed TikTok.",
          posts: [],
          analytics: null,
        };
      }
      const userRes = await fetchJsonWithTimeout(
        "https://open.tiktokapis.com/v2/user/info/?fields=follower_count,likes_count,video_count",
        { headers: { Authorization: `Bearer ${ttToken}` } }
      );
      const vidRes = await fetchJsonWithTimeout(
        "https://open.tiktokapis.com/v2/video/list/?fields=id,title,video_description,cover_image_url,share_url,duration,create_time,view_count,like_count,comment_count",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${ttToken}`, "Content-Type": "application/json" },
          body: JSON.stringify({ max_count: maxPosts }),
        }
      );
      if (!vidRes.ok) {
        return {
          status: "error",
          message: vidRes.data?.error?.message || "TikTok Display API mengembalikan galat.",
          posts: [],
          analytics: null,
        };
      }
      const posts = (vidRes.data?.data?.videos || []).map((v: any) => ({
        postId: `tt_${v.id}`,
        externalPostId: `tt_${v.id}`,
        platform: "TikTok",
        mediaType: "reel",
        title: String(v.title || v.video_description || "Video TikTok UP Kapuas").slice(0, 220),
        caption: String(v.video_description || v.title || "").slice(0, 1800),
        postUrl: v.share_url || "https://www.tiktok.com/",
        embedUrl: v.id ? `https://www.tiktok.com/embed/v2/${v.id}` : null,
        thumbnailUrl: v.cover_image_url || null,
        durationLabel:
          typeof v.duration === "number"
            ? `${String(Math.floor(v.duration / 60)).padStart(2, "0")}:${String(v.duration % 60).padStart(2, "0")}`
            : null,
        publishedAt: v.create_time ? new Date(v.create_time * 1000).toISOString() : nowIso,
        sourceType: "live",
        viewsCount: typeof v.view_count === "number" ? v.view_count : null,
        likesCount: typeof v.like_count === "number" ? v.like_count : null,
        commentsCount: typeof v.comment_count === "number" ? v.comment_count : null,
      }));
      const u = userRes.data?.data?.user;
      return {
        status: "success",
        message: `Tersinkronisasi via TikTok Display API (${posts.length} video).`,
        posts,
        analytics: u
          ? {
              analyticsSource: "live",
              followersCount: u.follower_count ?? null,
              postsCount: u.video_count ?? posts.length,
              totalEngagementCount: u.likes_count ?? null,
            }
          : null,
      };
    }

    return { status: "unconfigured", message: "Platform tidak dikenali.", posts: [], analytics: null };
  }

  app.get("/api/social-media/status", async (req, res) => {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const verified = await verifyFirebaseIdToken(token);
    if (!verified) {
      res.status(401).json({ error: "Autentikasi pengguna tidak valid." });
      return;
    }
    res.json(resolveSocialEnvStatus());
  });

  app.post("/api/social-media/resolve-oembed", async (req, res) => {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const verified = await verifyFirebaseIdToken(token);
    if (!verified) {
      res.status(401).json({ error: "Autentikasi pengguna tidak valid." });
      return;
    }

    const platform = clampField(req.body?.platform, 32);
    const rawUrl = String(req.body?.postUrl || "").trim();
    const check = validateOfficialSocialUrl(rawUrl, platform || undefined);
    if (check.valid === false) {
      res.status(400).json({ error: check.error });
      return;
    }

    try {
      if (platform === "YouTube" || check.host.includes("youtu")) {
        const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(check.url)}&format=json`;
        const oe = await fetchJsonWithTimeout(oembedUrl);
        if (!oe.ok || !oe.data) {
          res.status(404).json({ error: "Metadata oEmbed YouTube tidak ditemukan untuk URL ini." });
          return;
        }
        const parsed = new URL(check.url);
        const videoId =
          parsed.hostname.toLowerCase() === "youtu.be"
            ? parsed.pathname.replace(/^\/+/, "").split("/")[0]
            : parsed.searchParams.get("v") ||
              parsed.pathname.split("/").filter(Boolean).pop() ||
              "";
        res.json({
          resolved: true,
          platform: "YouTube",
          mediaType: "video",
          title: String(oe.data.title || "").slice(0, 280),
          caption: `${oe.data.title || ""} — ${oe.data.author_name || "PLN Nusantara Power"}`.slice(0, 1800),
          thumbnailUrl: oe.data.thumbnail_url || (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null),
          embedUrl: videoId ? `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1` : null,
          externalPostId: videoId ? `yt_${videoId}` : null,
        });
        return;
      }

      if (platform === "TikTok" || check.host.includes("tiktok")) {
        const oembedUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(check.url)}`;
        const oe = await fetchJsonWithTimeout(oembedUrl);
        if (!oe.ok || !oe.data) {
          res.status(404).json({ error: "Metadata oEmbed TikTok tidak ditemukan untuk URL ini." });
          return;
        }
        const vidId = oe.data.embed_product_id || check.url.match(/\/video\/(\d+)/)?.[1] || "";
        res.json({
          resolved: true,
          platform: "TikTok",
          mediaType: "reel",
          title: String(oe.data.title || "Video TikTok").slice(0, 280),
          caption: String(oe.data.title || "").slice(0, 1800),
          thumbnailUrl: oe.data.thumbnail_url || null,
          embedUrl: vidId ? `https://www.tiktok.com/embed/v2/${vidId}` : null,
          externalPostId: vidId ? `tt_${vidId}` : null,
        });
        return;
      }

      if (platform === "X" || check.host.includes("x.com") || check.host.includes("twitter.com")) {
        const oembedUrl = `https://publish.twitter.com/oembed?url=${encodeURIComponent(check.url)}&omit_script=true`;
        const oe = await fetchJsonWithTimeout(oembedUrl);
        if (!oe.ok || !oe.data) {
          res.status(404).json({ error: "Metadata oEmbed X tidak ditemukan untuk URL ini." });
          return;
        }
        const cleanText = stripHtmlTags(oe.data.html || "");
        res.json({
          resolved: true,
          platform: "X",
          mediaType: "text",
          title: `${oe.data.author_name || "PLN Nusantara Power"} di X`.slice(0, 280),
          caption: cleanText.slice(0, 1800),
          thumbnailUrl: null,
          embedUrl: null,
          externalPostId: null,
        });
        return;
      }

      res.json({
        resolved: false,
        message:
          "URL tervalidasi aman. Meta (Instagram/Facebook) membatasi oEmbed tanpa App Token, silakan lengkapi judul/caption dan unggah thumbnail resmi secara manual atau melalui Graph API.",
      });
    } catch (err: any) {
      res.status(502).json({ error: err?.message || "Gagal mengambil metadata oEmbed resmi." });
    }
  });

  app.post("/api/social-media/sync", async (req, res) => {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const verified = await verifyFirebaseIdToken(token);
    if (!verified) {
      res.status(401).json({ error: "Autentikasi pengguna tidak valid." });
      return;
    }

    const accounts = Array.isArray(req.body?.accounts) ? req.body.accounts.slice(0, 5) : [];
    const results: Record<string, any> = {};
    for (const acc of accounts) {
      const accountId = clampField(acc?.accountId, 64);
      const platform = clampField(acc?.platform, 32);
      if (!accountId || !platform) continue;
      const syncRes = await syncSinglePlatform({
        accountId,
        platform,
        platformId: clampField(acc?.platformId, 128),
        accountName: clampField(acc?.accountName, 128),
        accountUrl: clampField(acc?.accountUrl, 256),
        maxPosts: Number(acc?.maxPosts) || 6,
      });
      results[accountId] = { ...syncRes, fetchedAt: new Date().toISOString() };
      if (syncRes.status === "success") {
        SOCIAL_PUBLIC_CACHE.byPlatform[accountId] = {
          posts: syncRes.posts,
          analytics: syncRes.analytics,
          source: "live",
          fetchedAt: results[accountId].fetchedAt,
        };
        SOCIAL_PUBLIC_CACHE.updatedAtMs = Date.now();
      }
    }

    res.json({
      syncedAt: new Date().toISOString(),
      results,
    });
  });

  app.get("/api/social-media/public-feed", async (req, res) => {
    const ttlMs = req.query?.force === "1" ? 60 * 1000 : 15 * 60 * 1000;
    const ytChannel = clampField(req.query?.youtubeChannelId, 64);
    const ytHandle = clampField(req.query?.youtubeHandle, 64);
    const igId = clampField(req.query?.igId, 64);
    const fbId = clampField(req.query?.fbId, 64);
    const xHandle = clampField(req.query?.xHandle, 64);
    const platformsParam = clampField(req.query?.platforms, 128);
    const enabledSet = platformsParam
      ? new Set(platformsParam.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean))
      : null;
    const isEnabled = (id: string) => !enabledSet || enabledSet.has(id);

    if (Date.now() - SOCIAL_PUBLIC_CACHE.updatedAtMs > ttlMs) {
      const envStatus = resolveSocialEnvStatus();
      const targets: Array<{
        accountId: string;
        platform: string;
        platformId?: string;
        accountName?: string;
        maxPosts?: number;
      }> = [];

      if (isEnabled("youtube")) {
        targets.push({
          accountId: "youtube",
          platform: "YouTube",
          platformId: ytChannel || ytHandle || "@PLNNusantaraPower",
          accountName: ytHandle || "@PLNNusantaraPower",
          maxPosts: 6,
        });
      }
      if (isEnabled("instagram") && envStatus.instagramApiConfigured && /^\d{5,30}$/.test(igId)) {
        targets.push({
          accountId: "instagram",
          platform: "Instagram",
          platformId: igId,
          maxPosts: 6,
        });
      }
      if (isEnabled("facebook") && envStatus.facebookApiConfigured && /^[a-zA-Z0-9_.-]{3,64}$/.test(fbId)) {
        targets.push({
          accountId: "facebook",
          platform: "Facebook",
          platformId: fbId,
          maxPosts: 6,
        });
      }
      if (isEnabled("x") && envStatus.xApiConfigured && xHandle) {
        targets.push({
          accountId: "x",
          platform: "X",
          platformId: xHandle,
          accountName: xHandle,
          maxPosts: 6,
        });
      }
      if (isEnabled("tiktok") && envStatus.tiktokApiConfigured) {
        targets.push({
          accountId: "tiktok",
          platform: "TikTok",
          maxPosts: 6,
        });
      }

      const settled = await Promise.allSettled(
        targets.map(async (target) => ({
          target,
          res: await syncSinglePlatform(target),
        }))
      );

      const fetchedAt = new Date().toISOString();
      for (const item of settled) {
        if (item.status === "fulfilled" && item.value.res.status === "success") {
          const { target, res: syncRes } = item.value;
          SOCIAL_PUBLIC_CACHE.byPlatform[target.accountId] = {
            posts: syncRes.posts,
            analytics: syncRes.analytics,
            source: "live",
            fetchedAt,
          };
        }
      }
      SOCIAL_PUBLIC_CACHE.updatedAtMs = Date.now();
    }

    res.json({
      cachedAt: SOCIAL_PUBLIC_CACHE.updatedAtMs
        ? new Date(SOCIAL_PUBLIC_CACHE.updatedAtMs).toISOString()
        : null,
      platforms: SOCIAL_PUBLIC_CACHE.byPlatform,
    });
  });

  // Ensure unmatched /api/* routes always return JSON instead of falling through to SPA HTML
  app.all("/api/*", (req, res) => {
    res.status(404).json({
      sent: false,
      status: "Gagal",
      error: `Endpoint API ${req.method} ${req.path} tidak ditemukan.`,
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
