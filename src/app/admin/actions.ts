"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import { filterRealQuestions } from "@/lib/question-utils";
import { revalidatePath } from "next/cache";
import crypto from "crypto";
import type { AudienceTypeValue } from "./session-constants";

// ============================================================
// Helper: Verifikasi admin session
// ============================================================

async function requireAdmin() {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    throw new Error("Unauthorized: Akses admin diperlukan.");
  }
  return session;
}

const VALID_AUDIENCE_TYPES = new Set<string>([
  "REGULAR_PLACEMENT",
  "NON_REGULAR_PARTNER",
]);

const HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

function parseExtraFieldsKeys(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const keys: string[] = [];
  for (const item of raw) {
    if (typeof item === "string" && item.trim()) {
      keys.push(item.trim());
    } else if (item && typeof item === "object" && "key" in item) {
      const k = (item as { key?: unknown }).key;
      if (typeof k === "string" && k.trim()) {
        keys.push(k.trim());
      }
    }
  }
  return keys;
}

// ============================================================
// Types
// ============================================================

export type QuestionPackOption = {
  id: string;
  name: string;
  category: string;
  scoringType: string;
  regularQuestionCount: number;
};

export type BatchWithStats = {
  id: string;
  title: string;
  accessToken: string;
  isActive: boolean;
  durationMinutes: number;
  startDate: Date | null;
  endDate: Date | null;
  audienceType: AudienceTypeValue;
  partnerName: string | null;
  dailyWindowStart: string | null;
  dailyWindowEnd: string | null;
  extraFieldsConfig: string[];
  questionPackId: string;
  questionPackName: string;
  questionPackCategory: string;
  attemptsCount: number;
  createdAt: Date;
};

export type ActionResult = {
  success: boolean;
  error?: string;
};

// ============================================================
// 1. Queries: ExamSessions & QuestionPack Options
// ============================================================

export async function getBatches(): Promise<BatchWithStats[]> {
  await requireAdmin();

  const sessions = await prisma.examSession.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      questionPack: {
        select: {
          id: true,
          name: true,
          category: true,
        },
      },
      _count: {
        select: {
          attempts: true,
        },
      },
    },
  });

  return sessions.map((s) => ({
    id: s.id,
    title: s.title,
    accessToken: s.accessToken,
    isActive: s.isActive,
    durationMinutes: s.durationMinutes,
    startDate: s.startDate,
    endDate: s.endDate,
    audienceType: s.audienceType,
    partnerName: s.partnerName,
    dailyWindowStart: s.dailyWindowStart,
    dailyWindowEnd: s.dailyWindowEnd,
    extraFieldsConfig: parseExtraFieldsKeys(s.extraFieldsConfig),
    questionPackId: s.questionPackId,
    questionPackName: s.questionPack.name,
    questionPackCategory: s.questionPack.category,
    attemptsCount: s._count.attempts,
    createdAt: s.createdAt,
  }));
}

export async function getQuestionPackOptions(): Promise<QuestionPackOption[]> {
  await requireAdmin();

  const packs = await prisma.questionPack.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      questions: {
        select: {
          isInstruction: true,
          optionA: true,
          correctAnswer: true,
        },
      },
    },
  });

  return packs.map((pack) => ({
    id: pack.id,
    name: pack.name,
    category: pack.category,
    scoringType: pack.scoringType,
    regularQuestionCount: filterRealQuestions(pack.questions).length,
  }));
}

// ============================================================
// 2. createBatch — Buat ExamSession baru (Opsi A & Regular Placement)
// ============================================================

export async function createBatch(
  prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  try {
    await requireAdmin();

    const title = ((formData.get("title") as string) || "").trim();
    const questionPackId = ((formData.get("questionPackId") as string) || "").trim();
    const rawAccessToken = ((formData.get("accessToken") as string) || "")
      .trim()
      .toUpperCase();
    const durationMinutesStr = ((formData.get("durationMinutes") as string) || "").trim();
    const durationMinutes = durationMinutesStr
      ? parseInt(durationMinutesStr, 10)
      : 115;
    const isActive = formData.get("isActive") === "on" || formData.get("isActive") === "true";

    const startDateStr = ((formData.get("startDate") as string) || "").trim();
    const endDateStr = ((formData.get("endDate") as string) || "").trim();

    const audienceType = (
      (formData.get("audienceType") as string) || "NON_REGULAR_PARTNER"
    ).trim();
    const partnerName = ((formData.get("partnerName") as string) || "").trim();
    const dailyWindowStart = (
      (formData.get("dailyWindowStart") as string) || ""
    ).trim();
    const dailyWindowEnd = (
      (formData.get("dailyWindowEnd") as string) || ""
    ).trim();

    const extraFields = formData
      .getAll("extraFields")
      .map((v) => String(v).trim())
      .filter(Boolean);

    // Validasi wajib
    if (!title) {
      return { success: false, error: "Judul sesi ujian wajib diisi." };
    }
    if (!questionPackId) {
      return { success: false, error: "Pilih Paket Soal terlebih dahulu." };
    }
    if (Number.isNaN(durationMinutes) || durationMinutes < 1) {
      return { success: false, error: "Durasi ujian minimal 1 menit." };
    }
    if (!VALID_AUDIENCE_TYPES.has(audienceType)) {
      return { success: false, error: "Tipe audiens tidak valid." };
    }

    // Validasi tanggal opsional
    const startDate = startDateStr ? new Date(startDateStr) : null;
    const endDate = endDateStr ? new Date(endDateStr) : null;
    if (startDate && endDate && endDate <= startDate) {
      return {
        success: false,
        error: "Tanggal selesai harus setelah tanggal mulai.",
      };
    }

    // Validasi jam harian WIB (opsional, tapi harus berpasangan jika diisi)
    if ((dailyWindowStart && !dailyWindowEnd) || (!dailyWindowStart && dailyWindowEnd)) {
      return {
        success: false,
        error: "Isi kedua jam operasional WIB (mulai & selesai) atau kosongkan keduanya.",
      };
    }
    if (
      dailyWindowStart &&
      dailyWindowEnd &&
      (!HHMM_REGEX.test(dailyWindowStart) || !HHMM_REGEX.test(dailyWindowEnd))
    ) {
      return {
        success: false,
        error: "Format jam operasional WIB harus HH:mm (contoh: 16:30).",
      };
    }

    // Pastikan QuestionPack ada
    const packExists = await prisma.questionPack.findUnique({
      where: { id: questionPackId },
      select: { id: true },
    });
    if (!packExists) {
      return { success: false, error: "Paket soal yang dipilih tidak ditemukan." };
    }

    // Token: gunakan custom jika diketik, atau auto-generate
    const accessToken =
      rawAccessToken ||
      `TF-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    await prisma.examSession.create({
      data: {
        title,
        accessToken,
        isActive,
        durationMinutes,
        startDate,
        endDate,
        audienceType: audienceType as AudienceTypeValue,
        partnerName: partnerName || null,
        dailyWindowStart: dailyWindowStart || null,
        dailyWindowEnd: dailyWindowEnd || null,
        extraFieldsConfig:
          extraFields.length > 0 ? extraFields : Prisma.JsonNull,
        questionPackId,
      },
    });

    revalidatePath("/admin/dashboard");
    revalidatePath("/admin/packs");
    return { success: true };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        success: false,
        error: "Kode token tersebut sudah digunakan sesi lain. Gunakan kode yang berbeda.",
      };
    }
    console.error("Create ExamSession error:", error);
    return { success: false, error: "Gagal membuat sesi ujian. Silakan coba lagi." };
  }
}

// ============================================================
// 3. toggleBatchStatus — Toggle status aktif ExamSession
// ============================================================

export async function toggleBatchStatus(
  sessionId: string,
  isActive: boolean
): Promise<ActionResult> {
  try {
    await requireAdmin();

    await prisma.examSession.update({
      where: { id: sessionId },
      data: { isActive },
    });

    revalidatePath("/admin/dashboard");
    return { success: true };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "Gagal mengubah status sesi." };
  }
}

// ============================================================
// 4. deleteBatch — Hapus ExamSession
// ============================================================

export async function deleteBatch(sessionId: string): Promise<ActionResult> {
  try {
    await requireAdmin();
    await prisma.examSession.delete({ where: { id: sessionId } });
    revalidatePath("/admin/dashboard");
    revalidatePath("/admin/packs");
    return { success: true };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "Gagal menghapus sesi." };
  }
}

// ============================================================
// 5. regenerateBatchToken — Generate ulang accessToken
// ============================================================

export async function regenerateBatchToken(
  sessionId: string
): Promise<ActionResult> {
  try {
    await requireAdmin();
    const randomCode = crypto.randomBytes(3).toString("hex").toUpperCase();
    const accessToken = `TF-${randomCode}`;

    await prisma.examSession.update({
      where: { id: sessionId },
      data: { accessToken },
    });

    revalidatePath("/admin/dashboard");
    return { success: true };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "Gagal generate ulang kode akses." };
  }
}

// ============================================================
// 6. updateBatch — Update konfigurasi lengkap ExamSession
// ============================================================

export async function updateBatch(
  prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  try {
    await requireAdmin();

    const id = ((formData.get("id") as string) || "").trim();
    const title = ((formData.get("title") as string) || "").trim();
    const questionPackId = ((formData.get("questionPackId") as string) || "").trim();
    const accessToken = ((formData.get("accessToken") as string) || "")
      .trim()
      .toUpperCase();
    const durationMinutesStr = ((formData.get("durationMinutes") as string) || "").trim();
    const durationMinutes = durationMinutesStr
      ? parseInt(durationMinutesStr, 10)
      : 115;
    const isActive = formData.get("isActive") === "on" || formData.get("isActive") === "true";

    const startDateStr = ((formData.get("startDate") as string) || "").trim();
    const endDateStr = ((formData.get("endDate") as string) || "").trim();

    const audienceType = (
      (formData.get("audienceType") as string) || "NON_REGULAR_PARTNER"
    ).trim();
    const partnerName = ((formData.get("partnerName") as string) || "").trim();
    const dailyWindowStart = (
      (formData.get("dailyWindowStart") as string) || ""
    ).trim();
    const dailyWindowEnd = (
      (formData.get("dailyWindowEnd") as string) || ""
    ).trim();

    const extraFields = formData
      .getAll("extraFields")
      .map((v) => String(v).trim())
      .filter(Boolean);

    if (!id || !title || !questionPackId || !accessToken) {
      return {
        success: false,
        error: "Judul sesi, paket soal, dan kode token wajib diisi.",
      };
    }

    if (Number.isNaN(durationMinutes) || durationMinutes < 1) {
      return { success: false, error: "Durasi ujian minimal 1 menit." };
    }

    if (!VALID_AUDIENCE_TYPES.has(audienceType)) {
      return { success: false, error: "Tipe audiens tidak valid." };
    }

    const startDate = startDateStr ? new Date(startDateStr) : null;
    const endDate = endDateStr ? new Date(endDateStr) : null;
    if (startDate && endDate && endDate <= startDate) {
      return {
        success: false,
        error: "Tanggal selesai harus setelah tanggal mulai.",
      };
    }

    if ((dailyWindowStart && !dailyWindowEnd) || (!dailyWindowStart && dailyWindowEnd)) {
      return {
        success: false,
        error: "Isi kedua jam operasional WIB (mulai & selesai) atau kosongkan keduanya.",
      };
    }
    if (
      dailyWindowStart &&
      dailyWindowEnd &&
      (!HHMM_REGEX.test(dailyWindowStart) || !HHMM_REGEX.test(dailyWindowEnd))
    ) {
      return {
        success: false,
        error: "Format jam operasional WIB harus HH:mm (contoh: 16:30).",
      };
    }

    await prisma.examSession.update({
      where: { id },
      data: {
        title,
        accessToken,
        isActive,
        durationMinutes,
        startDate,
        endDate,
        audienceType: audienceType as AudienceTypeValue,
        partnerName: partnerName || null,
        dailyWindowStart: dailyWindowStart || null,
        dailyWindowEnd: dailyWindowEnd || null,
        extraFieldsConfig:
          extraFields.length > 0 ? extraFields : Prisma.JsonNull,
        questionPackId,
      },
    });

    revalidatePath("/admin/dashboard");
    revalidatePath("/admin/packs");
    return { success: true };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        success: false,
        error: "Kode token tersebut sudah digunakan sesi lain. Gunakan kode yang berbeda.",
      };
    }
    console.error("Update ExamSession error:", error);
    return { success: false, error: "Gagal memperbarui sesi." };
  }
}
