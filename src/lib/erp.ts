import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { tryNormalizePhone } from "@/lib/phone";

// ============================================================
// Types
// ============================================================

export type ErpSsoPayload = {
  erpStudentId: string;
  name: string;
  phone: string;
  sessionToken: string;
  exp: number;
};

export type VerifySsoResult =
  | { ok: true; payload: ErpSsoPayload }
  | { ok: false; error: string };

export type WebhookSyncResult = {
  success: boolean;
  status: "NOT_APPLICABLE" | "PENDING" | "SYNCED" | "FAILED";
  error?: string;
};

// ============================================================
// Helper: Base64URL & Timing-Safe HMAC-SHA256
// ============================================================

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64").toString("utf-8");
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf-8");
  const bufB = Buffer.from(b, "utf-8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signHmacSha256Hex(payload: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

export function verifyErpBearerSecret(authHeader: string | null): {
  ok: boolean;
  statusCode?: number;
  error?: string;
} {
  const secret = process.env.ERP_SHARED_SECRET;
  if (!secret) {
    return {
      ok: false,
      statusCode: 503,
      error: "ERP_SHARED_SECRET belum dikonfigurasi di server.",
    };
  }

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return {
      ok: false,
      statusCode: 401,
      error: "Header Authorization Bearer diperlukan.",
    };
  }

  const provided = authHeader.slice("Bearer ".length).trim();
  if (!provided || !safeEqualString(provided, secret)) {
    return {
      ok: false,
      statusCode: 401,
      error: "Token otorisasi ERP tidak valid.",
    };
  }

  return { ok: true };
}

// ============================================================
// 1. Verifikasi Token SSO dari ERP (HS256 JWT atau HMAC 2-segmen)
// ============================================================

export function createErpSsoToken(
  payload: ErpSsoPayload,
  secret: string
): string {
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const sig = base64UrlEncode(
    crypto.createHmac("sha256", secret).update(signingInput).digest()
  );
  return `${signingInput}.${sig}`;
}

export function verifyErpSsoToken(rawToken: string): VerifySsoResult {
  const secret = process.env.ERP_SHARED_SECRET;
  if (!secret) {
    return {
      ok: false,
      error: "Integrasi SSO ERP belum dikonfigurasi (ERP_SHARED_SECRET kosong).",
    };
  }

  const token = rawToken.trim();
  if (!token) {
    return { ok: false, error: "Token SSO tidak ditemukan." };
  }

  const parts = token.split(".");
  let payloadJsonStr: string;

  try {
    if (parts.length === 3) {
      // Standard JWT HS256: header.payload.signature
      const [headerB64, payloadB64, sigB64] = parts;
      const header = JSON.parse(base64UrlDecode(headerB64)) as { alg?: string };
      if (header.alg && header.alg !== "HS256") {
        return { ok: false, error: "Algoritma token SSO tidak didukung." };
      }
      const signingInput = `${headerB64}.${payloadB64}`;
      const expectedSig = base64UrlEncode(
        crypto.createHmac("sha256", secret).update(signingInput).digest()
      );
      if (!safeEqualString(sigB64, expectedSig)) {
        return { ok: false, error: "Signature token SSO tidak valid." };
      }
      payloadJsonStr = base64UrlDecode(payloadB64);
    } else if (parts.length === 2) {
      // Lightweight HMAC token: payloadB64Url.signature (base64url atau hex)
      const [payloadB64, sig] = parts;
      const digest = crypto
        .createHmac("sha256", secret)
        .update(payloadB64)
        .digest();
      const expectedB64 = base64UrlEncode(digest);
      const expectedHex = digest.toString("hex");
      if (!safeEqualString(sig, expectedB64) && !safeEqualString(sig, expectedHex)) {
        return { ok: false, error: "Signature token SSO tidak valid." };
      }
      payloadJsonStr = base64UrlDecode(payloadB64);
    } else {
      return { ok: false, error: "Format token SSO tidak valid." };
    }
  } catch {
    return { ok: false, error: "Token SSO rusak atau tidak dapat didekode." };
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(payloadJsonStr) as Record<string, unknown>;
  } catch {
    return { ok: false, error: "Payload token SSO bukan JSON yang valid." };
  }

  const erpStudentId =
    typeof parsed.erpStudentId === "string" ? parsed.erpStudentId.trim() : "";
  const name = typeof parsed.name === "string" ? parsed.name.trim() : "";
  const rawPhone = typeof parsed.phone === "string" ? parsed.phone.trim() : "";
  const sessionToken =
    typeof parsed.sessionToken === "string"
      ? parsed.sessionToken.trim().toUpperCase()
      : "";
  const exp = typeof parsed.exp === "number" ? parsed.exp : Number(parsed.exp);

  if (!erpStudentId || !name || !rawPhone || !sessionToken) {
    return {
      ok: false,
      error:
        "Payload token SSO tidak lengkap (wajib: erpStudentId, name, phone, sessionToken).",
    };
  }

  if (!Number.isFinite(exp) || exp <= 0) {
    return { ok: false, error: "Masa berlaku (exp) token SSO tidak valid." };
  }

  // Dukung Unix timestamp dalam detik maupun milidetik
  const expMs = exp < 1_000_000_000_000 ? exp * 1000 : exp;
  if (Date.now() > expMs) {
    return {
      ok: false,
      error: "Tautan SSO sudah kedaluwarsa. Silakan klik ulang tombol Placement Test dari aplikasi ERP.",
    };
  }

  const phoneCheck = tryNormalizePhone(rawPhone);
  if (!phoneCheck.valid) {
    return {
      ok: false,
      error: phoneCheck.error || "Nomor WhatsApp pada token SSO tidak valid.",
    };
  }

  return {
    ok: true,
    payload: {
      erpStudentId,
      name,
      phone: phoneCheck.phone,
      sessionToken,
      exp: expMs,
    },
  };
}

// ============================================================
// 2. Evaluasi Jam Operasional WIB (dipakai oleh /sso)
// ============================================================

function parseHHMMToMinutes(hhmm: string): number | null {
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function getCurrentWibTimeInfo(now: Date = new Date()): {
  formatted: string;
  minutes: number;
} {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const hourStr = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minStr = parts.find((p) => p.type === "minute")?.value ?? "00";
  return {
    formatted: `${hourStr}:${minStr}`,
    minutes: Number(hourStr) * 60 + Number(minStr),
  };
}

export function isWithinDailyWibWindow(
  dailyWindowStart: string | null,
  dailyWindowEnd: string | null,
  now: Date = new Date()
): { within: boolean; currentWib: string } {
  const { formatted, minutes } = getCurrentWibTimeInfo(now);
  if (!dailyWindowStart || !dailyWindowEnd) {
    return { within: true, currentWib: formatted };
  }

  const startMin = parseHHMMToMinutes(dailyWindowStart);
  const endMin = parseHHMMToMinutes(dailyWindowEnd);
  if (startMin === null || endMin === null) {
    return { within: true, currentWib: formatted };
  }

  const within =
    startMin <= endMin
      ? minutes >= startMin && minutes <= endMin
      : minutes >= startMin || minutes <= endMin;

  return { within, currentWib: formatted };
}

// ============================================================
// 3. Pengiriman Webhook Hasil Tes ke ERP (Non-Throwing)
// ============================================================

export async function sendAttemptWebhookToErp(
  attemptId: string
): Promise<WebhookSyncResult> {
  try {
    const attempt = await prisma.testAttempt.findUnique({
      where: { id: attemptId },
      include: {
        user: {
          select: {
            name: true,
            phone: true,
          },
        },
        examSession: {
          select: {
            title: true,
            accessToken: true,
            questionPack: {
              select: {
                scoringType: true,
              },
            },
          },
        },
      },
    });

    if (!attempt || !attempt.erpStudentId) {
      return { success: true, status: "NOT_APPLICABLE" };
    }

    const webhookUrl = process.env.ERP_WEBHOOK_URL?.trim();
    if (!webhookUrl) {
      await prisma.testAttempt.update({
        where: { id: attemptId },
        data: { erpSyncStatus: "PENDING" },
      });
      return {
        success: false,
        status: "PENDING",
        error: "ERP_WEBHOOK_URL belum dikonfigurasi.",
      };
    }

    const payloadObject = {
      erpStudentId: attempt.erpStudentId,
      attemptId: attempt.id,
      phone: attempt.user.phone,
      name: attempt.user.name,
      sessionTitle: attempt.examSession.title,
      sessionToken: attempt.examSession.accessToken,
      scoringType: attempt.examSession.questionPack.scoringType,
      totalScore: attempt.totalScore,
      listeningScore: attempt.listeningScore,
      structureScore: attempt.structureScore,
      readingScore: attempt.readingScore,
      recommendedLevel: attempt.recommendedLevel,
      submittedAt:
        attempt.submittedAt?.toISOString() ?? new Date().toISOString(),
    };

    const rawBody = JSON.stringify(payloadObject);
    const secret = process.env.ERP_SHARED_SECRET ?? "";
    const signature = signHmacSha256Hex(rawBody, secret);

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-erp-signature": signature,
      },
      body: rawBody,
      signal: AbortSignal.timeout(8_000),
    });

    if (response.ok) {
      await prisma.testAttempt.update({
        where: { id: attemptId },
        data: { erpSyncStatus: "SYNCED" },
      });
      return { success: true, status: "SYNCED" };
    }

    const responseText = await response.text().catch(() => "");
    await prisma.testAttempt.update({
      where: { id: attemptId },
      data: { erpSyncStatus: "FAILED" },
    });

    return {
      success: false,
      status: "FAILED",
      error: `ERP Webhook menolak request (HTTP ${response.status})${
        responseText ? `: ${responseText.slice(0, 120)}` : ""
      }`,
    };
  } catch (error) {
    console.error("ERP webhook error:", error);
    try {
      await prisma.testAttempt.update({
        where: { id: attemptId },
        data: { erpSyncStatus: "FAILED" },
      });
    } catch {
      // Abaikan error sekunder
    }
    return {
      success: false,
      status: "FAILED",
      error:
        error instanceof Error
          ? error.message
          : "Gagal menghubungi ERP Webhook.",
    };
  }
}
