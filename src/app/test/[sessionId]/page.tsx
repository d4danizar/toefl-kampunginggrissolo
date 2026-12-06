import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { TestEngine } from "./test-engine";

// Tipe question yang AMAN dikirim ke client (tanpa correctAnswer)
export type SafeQuestion = {
  id: string;
  text: string;
  section: string;
  orderIndex: number;
  isInstruction: boolean;
  passage: string | null;
  audioUrl: string | null;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
};

export default async function TestPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;

  // -------------------------------------------------------
  // 1. Verifikasi auth
  // -------------------------------------------------------
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  // -------------------------------------------------------
  // 2. Ambil test attempt & verifikasi ownership
  // -------------------------------------------------------
  const testAttempt = await prisma.testAttempt.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      userId: true,
      examSessionId: true,
      answers: true,
      status: true,
      startedAt: true,
      examSession: {
        select: {
          durationMinutes: true,
          questionPackId: true,
        },
      },
    },
  });

  if (!testAttempt) {
    redirect("/dashboard");
  }

  // Cek ownership: hanya user yang membuat sesi yang boleh akses
  if (testAttempt.userId !== session.user.id) {
    redirect("/dashboard");
  }

  // Cek apakah tes sudah selesai
  if (testAttempt.status === "COMPLETED") {
    redirect("/dashboard");
  }

  // -------------------------------------------------------
  // 3. Ambil questions dari QuestionPack tertaut (TANPA correctAnswer!)
  // -------------------------------------------------------
  const questions: SafeQuestion[] = await prisma.question.findMany({
    where: { questionPackId: testAttempt.examSession.questionPackId },
    select: {
      id: true,
      text: true,
      section: true,
      orderIndex: true,
      isInstruction: true,
      passage: true,
      audioUrl: true,
      optionA: true,
      optionB: true,
      optionC: true,
      optionD: true,
      // correctAnswer TIDAK di-select — mencegah kecurangan
    },
    orderBy: [{ orderIndex: "asc" }],
  });

  // -------------------------------------------------------
  // 4. Parse initial answers jika ada (dari auto-save sebelumnya)
  // -------------------------------------------------------
  const initialAnswers: Record<string, string> =
    testAttempt.answers && typeof testAttempt.answers === "object"
      ? (testAttempt.answers as Record<string, string>)
      : {};

  return (
    <TestEngine
      sessionId={testAttempt.id}
      questions={questions}
      initialAnswers={initialAnswers}
      startTime={testAttempt.startedAt.toISOString()}
      durationMinutes={testAttempt.examSession.durationMinutes || 115}
    />
  );
}
