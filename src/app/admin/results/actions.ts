"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import { gradeAttempt } from "@/lib/scoring";
import { filterRealQuestions } from "@/lib/question-utils";
import { sendAttemptWebhookToErp } from "@/lib/erp";
import { revalidatePath } from "next/cache";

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

// ============================================================
// Types
// ============================================================

export type MonitoringAttemptRow = {
  id: string;
  studentName: string;
  studentPhone: string | null;
  studentInstitution: string | null;
  sessionId: string;
  sessionTitle: string;
  durationMinutes: number;
  partnerName: string | null;
  audienceType: "REGULAR_PLACEMENT" | "NON_REGULAR_PARTNER";
  scoringType: "ETS_TOEFL" | "PERCENTAGE_LEVEL";
  status: "IN_PROGRESS" | "COMPLETED";
  answeredCount: number;
  totalQuestions: number;
  listeningScore: number;
  structureScore: number;
  readingScore: number;
  totalScore: number;
  recommendedLevel: string | null;
  erpStudentId: string | null;
  erpSyncStatus: "NOT_APPLICABLE" | "PENDING" | "SYNCED" | "FAILED";
  startedAt: Date;
  submittedAt: Date | null;
};

export type SessionFilterOption = {
  id: string;
  title: string;
  partnerName: string | null;
};

export type MonitoringActionResult = {
  success: boolean;
  error?: string;
  message?: string;
};

// ============================================================
// 1. Queries
// ============================================================

export async function getExamSessionFilterOptions(): Promise<
  SessionFilterOption[]
> {
  await requireAdmin();

  return prisma.examSession.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      partnerName: true,
    },
  });
}

export async function getMonitoringResults(filters: {
  sessionId?: string;
  status?: string;
  q?: string;
}): Promise<MonitoringAttemptRow[]> {
  await requireAdmin();

  const sessionId = filters.sessionId?.trim() || undefined;
  const statusFilter =
    filters.status === "IN_PROGRESS" || filters.status === "COMPLETED"
      ? filters.status
      : undefined;
  const q = filters.q?.trim() || undefined;

  const attempts = await prisma.testAttempt.findMany({
    where: {
      ...(sessionId ? { examSessionId: sessionId } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(q
        ? {
            user: {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { phone: { contains: q, mode: "insensitive" } },
              ],
            },
          }
        : {}),
    },
    orderBy: [{ startedAt: "desc" }],
    include: {
      user: {
        select: {
          name: true,
          phone: true,
          institution: true,
        },
      },
      examSession: {
        select: {
          id: true,
          title: true,
          durationMinutes: true,
          partnerName: true,
          audienceType: true,
          questionPack: {
            select: {
              scoringType: true,
              questions: {
                select: {
                  id: true,
                  isInstruction: true,
                  optionA: true,
                  correctAnswer: true,
                },
              },
            },
          },
        },
      },
    },
  });

  return attempts.map((a) => {
    const realQuestions = filterRealQuestions(
      a.examSession.questionPack.questions
    );
    const regularIds = new Set(realQuestions.map((q) => q.id));
    const answersObj =
      a.answers && typeof a.answers === "object"
        ? (a.answers as Record<string, string>)
        : {};
    let answeredCount = 0;
    for (const [qId, ans] of Object.entries(answersObj)) {
      if (regularIds.has(qId) && ans) {
        answeredCount++;
      }
    }

    return {
      id: a.id,
      studentName: a.user.name,
      studentPhone: a.user.phone,
      studentInstitution: a.user.institution,
      sessionId: a.examSession.id,
      sessionTitle: a.examSession.title,
      durationMinutes: a.examSession.durationMinutes,
      partnerName: a.examSession.partnerName,
      audienceType: a.examSession.audienceType,
      scoringType: a.examSession.questionPack.scoringType,
      status: a.status,
      answeredCount,
      totalQuestions: regularIds.size,
      listeningScore: a.listeningScore,
      structureScore: a.structureScore,
      readingScore: a.readingScore,
      totalScore: a.totalScore,
      recommendedLevel: a.recommendedLevel,
      erpStudentId: a.erpStudentId,
      erpSyncStatus: a.erpSyncStatus,
      startedAt: a.startedAt,
      submittedAt: a.submittedAt,
    };
  });
}

// ============================================================
// 2. Force Submit Attempt (Pengawas memaksa submit & grading)
// ============================================================

export async function forceSubmitAttempt(
  attemptId: string
): Promise<MonitoringActionResult> {
  try {
    await requireAdmin();

    const attempt = await prisma.testAttempt.findUnique({
      where: { id: attemptId },
      select: {
        id: true,
        status: true,
        answers: true,
        examSession: {
          select: {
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

    if (!attempt) {
      return { success: false, error: "Data pengerjaan tidak ditemukan." };
    }

    if (attempt.status === "COMPLETED") {
      return { success: false, error: "Pengerjaan ini sudah selesai sebelumnya." };
    }

    const allPackItems = await prisma.question.findMany({
      where: {
        questionPackId: attempt.examSession.questionPackId,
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
    const savedAnswers =
      attempt.answers && typeof attempt.answers === "object"
        ? (attempt.answers as Record<string, string>)
        : {};

    const finalAnswers: Record<string, string> = {};
    for (const [qId, ans] of Object.entries(savedAnswers)) {
      if (validQuestionIds.has(qId) && typeof ans === "string" && ans) {
        finalAnswers[qId] = ans;
      }
    }

    const grade = gradeAttempt(
      attempt.examSession.questionPack.scoringType,
      questions,
      finalAnswers
    );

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

    // Trigger ERP webhook secara aman (tidak menggagalkan force submit)
    try {
      await sendAttemptWebhookToErp(attemptId);
    } catch (err) {
      console.error("ERP webhook failed during forceSubmitAttempt:", err);
    }

    revalidatePath("/admin/results");
    revalidatePath("/admin/dashboard");
    revalidatePath(`/result/${attemptId}`);

    return {
      success: true,
      message: "Attempt berhasil di-submit dan dinilai.",
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    console.error("Force submit error:", error);
    return { success: false, error: "Gagal melakukan force submit." };
  }
}

// ============================================================
// 3. Reset Attempt (Hapus attempt agar peserta dapat mengulang)
// ============================================================

export async function resetAttempt(
  attemptId: string
): Promise<MonitoringActionResult> {
  try {
    await requireAdmin();

    await prisma.testAttempt.delete({ where: { id: attemptId } });

    revalidatePath("/admin/results");
    revalidatePath("/admin/dashboard");
    return { success: true, message: "Attempt peserta berhasil di-reset." };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "Gagal mereset attempt peserta." };
  }
}

// ============================================================
// 4. Retry ERP Webhook Sync
// ============================================================

export async function retryErpSync(
  attemptId: string
): Promise<MonitoringActionResult> {
  try {
    await requireAdmin();

    const res = await sendAttemptWebhookToErp(attemptId);
    revalidatePath("/admin/results");

    if (!res.success) {
      return {
        success: false,
        error: res.error || "Gagal sinkronisasi ke ERP.",
      };
    }

    return {
      success: true,
      message: "Hasil berhasil disinkronkan ke ERP.",
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "Terjadi kesalahan saat sync ke ERP." };
  }
}

// ============================================================
// 5. Reopen Attempt / Undo Submit (Buka kembali ujian COMPLETED)
// ============================================================

export async function reopenAttempt(
  attemptId: string,
  overrideRemainingMinutes?: number
): Promise<MonitoringActionResult> {
  try {
    await requireAdmin();

    const attempt = await prisma.testAttempt.findUnique({
      where: { id: attemptId },
      select: {
        id: true,
        status: true,
        startedAt: true,
        submittedAt: true,
        participantMeta: true,
        erpStudentId: true,
        examSession: {
          select: {
            durationMinutes: true,
          },
        },
      },
    });

    if (!attempt) {
      return { success: false, error: "Data pengerjaan tidak ditemukan." };
    }

    if (attempt.status !== "COMPLETED") {
      return {
        success: false,
        error: "Hanya ujian berstatus COMPLETED yang dapat dibuka kembali.",
      };
    }

    const durationMinutes = attempt.examSession.durationMinutes || 115;
    const totalMs = durationMinutes * 60 * 1000;
    const elapsedMs = attempt.submittedAt
      ? Math.max(0, attempt.submittedAt.getTime() - attempt.startedAt.getTime())
      : totalMs;

    const remainingMs =
      typeof overrideRemainingMinutes === "number" &&
      Number.isFinite(overrideRemainingMinutes)
        ? Math.min(
            totalMs,
            Math.max(60_000, Math.round(overrideRemainingMinutes * 60 * 1000))
          )
        : Math.max(60_000, totalMs - elapsedMs);

    const existingMeta: Record<string, unknown> =
      attempt.participantMeta &&
      typeof attempt.participantMeta === "object" &&
      !Array.isArray(attempt.participantMeta)
        ? { ...(attempt.participantMeta as Record<string, unknown>) }
        : {};

    const updatedMeta: Record<string, unknown> = {
      ...existingMeta,
      __resumeRemainingMs: remainingMs,
    };

    await prisma.testAttempt.update({
      where: { id: attemptId },
      data: {
        status: "IN_PROGRESS",
        submittedAt: null,
        listeningScore: 0,
        structureScore: 0,
        readingScore: 0,
        totalScore: 0,
        recommendedLevel: null,
        erpSyncStatus: attempt.erpStudentId ? "PENDING" : "NOT_APPLICABLE",
        startedAt: new Date(),
        // answers sengaja tidak diubah agar seluruh jawaban sebelumnya tetap utuh
        participantMeta: updatedMeta as Prisma.InputJsonValue,
      },
    });

    revalidatePath("/admin/results");
    revalidatePath("/admin/dashboard");
    revalidatePath(`/result/${attemptId}`);
    revalidatePath(`/test/${attemptId}`);

    const remainingMinutesDisplay = Math.max(1, Math.round(remainingMs / 60_000));
    return {
      success: true,
      message: `Ujian berhasil dibuka kembali dengan sisa waktu ${remainingMinutesDisplay} menit.`,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    console.error("Reopen attempt error:", error);
    return { success: false, error: "Gagal membuka kembali ujian peserta." };
  }
}
