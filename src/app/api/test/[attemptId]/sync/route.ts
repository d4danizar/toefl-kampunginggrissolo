import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isAttemptExpired } from "@/lib/exam-time";

type SyncPayload = {
  answers?: Record<string, string>;
  lastActiveSection?: string | null;
  lastQuestionId?: string | null;
};

export async function POST(
  request: Request,
  { params }: { params: Promise<{ attemptId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { attemptId } = await params;

    // Parse body (mendukung application/json maupun text/plain dari navigator.sendBeacon)
    let payload: SyncPayload = {};
    try {
      const rawText = await request.text();
      if (rawText) {
        payload = JSON.parse(rawText) as SyncPayload;
      }
    } catch {
      return NextResponse.json(
        { success: false, error: "Payload tidak valid." },
        { status: 400 }
      );
    }

    const testAttempt = await prisma.testAttempt.findUnique({
      where: { id: attemptId },
      select: {
        id: true,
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
      return NextResponse.json(
        { success: false, error: "Sesi tes tidak ditemukan." },
        { status: 404 }
      );
    }

    if (testAttempt.userId !== session.user.id) {
      return NextResponse.json(
        { success: false, error: "Forbidden" },
        { status: 403 }
      );
    }

    if (testAttempt.status === "COMPLETED") {
      return NextResponse.json(
        { success: false, completed: true, error: "Sesi tes sudah selesai." },
        { status: 409 }
      );
    }

    // Validasi batas waktu di sisi server
    if (
      isAttemptExpired(
        testAttempt.startedAt,
        testAttempt.examSession.durationMinutes
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          expired: true,
          error: "Waktu ujian telah habis.",
        },
        { status: 409 }
      );
    }

    const updateData: {
      answers?: Record<string, string>;
      lastActiveSection?: string | null;
      lastQuestionId?: string | null;
    } = {};

    if (payload.answers && typeof payload.answers === "object") {
      updateData.answers = payload.answers;
    }
    if (payload.lastActiveSection !== undefined) {
      updateData.lastActiveSection = payload.lastActiveSection;
    }
    if (payload.lastQuestionId !== undefined) {
      updateData.lastQuestionId = payload.lastQuestionId;
    }

    const updated = await prisma.testAttempt.update({
      where: { id: attemptId },
      data: updateData,
      select: { updatedAt: true },
    });

    return NextResponse.json({
      success: true,
      updatedAt: updated.updatedAt.getTime(),
    });
  } catch (error) {
    console.error("Sync attempt error:", error);
    return NextResponse.json(
      { success: false, error: "Gagal menyinkronkan progress." },
      { status: 500 }
    );
  }
}
