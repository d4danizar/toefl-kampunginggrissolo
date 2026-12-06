"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";

// ============================================================
// Helper: Verifikasi user session
// ============================================================

async function requireAuth() {
  const session = await auth();
  if (!session?.user) {
    throw new Error("Unauthorized: Silakan login terlebih dahulu.");
  }
  return session;
}

// ============================================================
// Types
// ============================================================

export type ActiveBatch = {
  id: string;
  name: string;
  description: string | null;
  startDate: Date | null;
  endDate: Date | null;
};

export type TestHistoryItem = {
  id: string;
  batchName: string;
  score: number | null;
  endTime: Date | null;
};

export type ValidateResult = {
  success: boolean;
  error?: string;
};

// ============================================================
// 1. getActiveBatches — Ambil ExamSession yang aktif
// ============================================================

export async function getActiveBatches(): Promise<ActiveBatch[]> {
  await requireAuth();

  const sessions = await prisma.examSession.findMany({
    where: { isActive: true },
    orderBy: { startDate: "asc" },
    select: {
      id: true,
      title: true,
      partnerName: true,
      startDate: true,
      endDate: true,
    },
  });

  return sessions.map((s) => ({
    id: s.id,
    name: s.title,
    description: s.partnerName,
    startDate: s.startDate,
    endDate: s.endDate,
  }));
}

// ============================================================
// 1.5. getTestHistory — Ambil riwayat ujian user
// ============================================================

export async function getTestHistory(): Promise<TestHistoryItem[]> {
  const session = await requireAuth();

  const history = await prisma.testAttempt.findMany({
    where: {
      userId: session.user.id,
      status: "COMPLETED",
    },
    orderBy: {
      submittedAt: "desc",
    },
    include: {
      examSession: {
        select: {
          title: true,
        },
      },
    },
  });

  return history.map((attempt) => ({
    id: attempt.id,
    batchName: attempt.examSession.title,
    score: attempt.totalScore,
    endTime: attempt.submittedAt,
  }));
}

// ============================================================
// 2. validateAndStartTest — Validasi token & mulai sesi tes
// ============================================================

export async function validateAndStartTest(
  prevState: ValidateResult,
  formData: FormData
): Promise<ValidateResult> {
  let attemptId: string | null = null;

  try {
    const session = await requireAuth();
    const userId = session.user.id;

    const batchId = formData.get("batchId") as string;
    const tokenCode = (formData.get("tokenCode") as string)?.trim();

    // -------------------------------------------------------
    // Validasi input
    // -------------------------------------------------------
    if (!batchId || !tokenCode) {
      return { success: false, error: "Sesi ID dan kode akses wajib diisi." };
    }

    // -------------------------------------------------------
    // Cari ExamSession yang cocok
    // -------------------------------------------------------
    const examSession = await prisma.examSession.findFirst({
      where: {
        id: batchId,
        accessToken: tokenCode,
        isActive: true,
      },
    });

    if (!examSession) {
      return {
        success: false,
        error: "Kode akses tidak valid atau sesi ujian telah ditutup.",
      };
    }

    // -------------------------------------------------------
    // Cek apakah user sudah punya TestAttempt di sesi ini
    // -------------------------------------------------------
    let testAttempt = await prisma.testAttempt.findUnique({
      where: {
        userId_examSessionId: {
          userId,
          examSessionId: examSession.id,
        },
      },
    });

    if (!testAttempt) {
      testAttempt = await prisma.testAttempt.create({
        data: {
          userId,
          examSessionId: examSession.id,
        },
      });
    }

    attemptId = testAttempt.id;
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "Terjadi kesalahan sistem. Silakan coba lagi." };
  }

  // Redirect di luar blok try-catch agar tidak tertangkap sebagai error oleh Next.js
  if (attemptId) {
    redirect(`/test/${attemptId}`);
  }

  return { success: false, error: "Gagal memulai tes." };
}
