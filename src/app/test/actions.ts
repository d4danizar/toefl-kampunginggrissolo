"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { gradeAttempt } from "@/lib/scoring";
import { filterRealQuestions } from "@/lib/question-utils";
import {
  isAttemptExpired,
  SUBMIT_GRACE_PERIOD_MS,
} from "@/lib/exam-time";
import { sendAttemptWebhookToErp } from "@/lib/erp";
import { revalidatePath } from "next/cache";

// ============================================================
// Helper: Verifikasi user session
// ============================================================

async function requireAuth() {
  const session = await auth();
  if (!session?.user) {
    throw new Error("Unauthorized");
  }
  return session;
}

// ============================================================
// Types
// ============================================================

export type SaveProgressPayload = {
  answers: Record<string, string>;
  lastActiveSection?: string | null;
  lastQuestionId?: string | null;
};

export type SaveResult = {
  success: boolean;
  expired?: boolean;
  completed?: boolean;
  updatedAt?: number;
  error?: string;
};

export type SubmitResult = {
  success: boolean;
  redirectTo?: string;
  error?: string;
};

// ============================================================
// 1. saveProgress — Debounced sync jawaban + posisi terakhir ke DB
// ============================================================

export async function saveProgress(
  attemptId: string,
  payload: SaveProgressPayload
): Promise<SaveResult> {
  try {
    const session = await requireAuth();
    const userId = session.user.id;

    // Verifikasi ownership & batas waktu dari server
    const testAttempt = await prisma.testAttempt.findUnique({
      where: { id: attemptId },
      select: {
        userId: true,
        status: true,
        startedAt: true,
        examSession: {
          select: {
            durationMinutes: true,
          },
        },
      },
    });

    if (!testAttempt) {
      return { success: false, error: "Sesi tes tidak ditemukan." };
    }

    if (testAttempt.userId !== userId) {
      return { success: false, error: "Anda tidak memiliki akses ke sesi ini." };
    }

    if (testAttempt.status === "COMPLETED") {
      return {
        success: false,
        completed: true,
        error: "Sesi tes sudah selesai.",
      };
    }

    // Validasi timer di sisi server: tolak perubahan baru jika sudah lewat expiresAt
    if (
      isAttemptExpired(
        testAttempt.startedAt,
        testAttempt.examSession.durationMinutes
      )
    ) {
      return {
        success: false,
        expired: true,
        error: "Waktu ujian telah habis. Jawaban Anda akan segera dikirim otomatis.",
      };
    }

    const updated = await prisma.testAttempt.update({
      where: { id: attemptId },
      data: {
        answers: payload.answers,
        lastActiveSection: payload.lastActiveSection ?? undefined,
        lastQuestionId: payload.lastQuestionId ?? undefined,
      },
      select: { updatedAt: true },
    });

    return { success: true, updatedAt: updated.updatedAt.getTime() };
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return { success: false, error: "Sesi login Anda telah berakhir." };
    }
    return { success: false, error: "Gagal menyimpan progress." };
  }
}

// ============================================================
// 2. submitTest — Validasi timer (grace 30s), Dual Scoring, & Finalize
// ============================================================

export async function submitTest(
  attemptId: string,
  incomingAnswers: Record<string, string>
): Promise<SubmitResult> {
  try {
    const session = await requireAuth();
    const userId = session.user.id;

    // Verifikasi ownership, status, timer, dan mode scoring
    const testAttempt = await prisma.testAttempt.findUnique({
      where: { id: attemptId },
      select: {
        userId: true,
        status: true,
        startedAt: true,
        answers: true,
        examSession: {
          select: {
            durationMinutes: true,
            questionPackId: true,
            questionPack: {
              select: {
                scoringType: true,
              },
            },
          },
        },
      },
    });

    if (!testAttempt) {
      return { success: false, error: "Sesi tes tidak ditemukan." };
    }

    if (testAttempt.userId !== userId) {
      return { success: false, error: "Anda tidak memiliki akses ke sesi ini." };
    }

    if (testAttempt.status === "COMPLETED") {
      return {
        success: true,
        redirectTo: `/result/${attemptId}`,
      };
    }

    // Ambil seluruh item pada QuestionPack lalu saring hanya soal riil (single source of truth)
    const allPackItems = await prisma.question.findMany({
      where: {
        questionPackId: testAttempt.examSession.questionPackId,
      },
      select: {
        id: true,
        section: true,
        optionA: true,
        correctAnswer: true,
        isInstruction: true,
      },
    });

    const questions = filterRealQuestions(allPackItems);
    const validQuestionIds = new Set(questions.map((q) => q.id));

    // Validasi batas waktu server dengan grace period 30 detik untuk latensi jaringan.
    // Jika melewati grace period (mis. peserta kembali jauh setelah waktu habis),
    // abaikan payload terlambat dari client dan nilai berdasarkan jawaban terakhir yang tersimpan di DB.
    const isPastGracePeriod = isAttemptExpired(
      testAttempt.startedAt,
      testAttempt.examSession.durationMinutes,
      new Date(),
      SUBMIT_GRACE_PERIOD_MS
    );

    const existingDbAnswers: Record<string, string> =
      testAttempt.answers && typeof testAttempt.answers === "object"
        ? (testAttempt.answers as Record<string, string>)
        : {};

    const rawFinalAnswers = isPastGracePeriod
      ? existingDbAnswers
      : { ...existingDbAnswers, ...incomingAnswers };

    // Filter hanya ID soal reguler milik QuestionPack ini
    const finalAnswers: Record<string, string> = {};
    for (const [qId, ans] of Object.entries(rawFinalAnswers)) {
      if (validQuestionIds.has(qId) && typeof ans === "string" && ans) {
        finalAnswers[qId] = ans;
      }
    }

    // Dual Scoring Engine (ETS_TOEFL atau PERCENTAGE_LEVEL)
    const grade = gradeAttempt(
      testAttempt.examSession.questionPack.scoringType,
      questions,
      finalAnswers
    );

    // Finalize: simpan answers, breakdown skor, recommendedLevel, submittedAt, dan status COMPLETED
    await prisma.testAttempt.update({
      where: { id: attemptId },
      data: {
        answers: finalAnswers,
        listeningScore: grade.listeningScore,
        structureScore: grade.structureScore,
        readingScore: grade.readingScore,
        totalScore: grade.totalScore,
        recommendedLevel: grade.recommendedLevel,
        submittedAt: new Date(),
        status: "COMPLETED",
      },
    });

    // Trigger ERP Webhook (aman dalam try-catch: tidak pernah menggagalkan submit utama)
    try {
      await sendAttemptWebhookToErp(attemptId);
    } catch (webhookErr) {
      console.error("ERP webhook trigger failed on submitTest:", webhookErr);
    }

    revalidatePath("/dashboard");
    revalidatePath(`/result/${attemptId}`);
    revalidatePath("/admin/results");

    return {
      success: true,
      redirectTo: `/result/${attemptId}`,
    };
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return { success: false, error: "Sesi login Anda telah berakhir." };
    }
    console.error("Submit test error:", error);
    return { success: false, error: "Gagal mengirim jawaban." };
  }
}
