import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAttemptExpiresAt } from "@/lib/exam-time";
import { isInstructionCard } from "@/lib/question-utils";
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
      lastActiveSection: true,
      lastQuestionId: true,
      status: true,
      startedAt: true,
      updatedAt: true,
      examSession: {
        select: {
          title: true,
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

  // Cek apakah tes sudah selesai -> arahkan ke hasil
  if (testAttempt.status === "COMPLETED") {
    redirect(`/result/${testAttempt.id}`);
  }

  // -------------------------------------------------------
  // 3. Ambil questions dari QuestionPack tertaut
  //    correctAnswer hanya dibaca di server untuk deteksi kartu instruksi defensif
  //    dan TIDAK PERNAH dikirim ke client!
  // -------------------------------------------------------
  const rawQuestions = await prisma.question.findMany({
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
      correctAnswer: true,
    },
    orderBy: [{ orderIndex: "asc" }],
  });

  const questions: SafeQuestion[] = rawQuestions.map((q) => ({
    id: q.id,
    text: q.text,
    section: q.section,
    orderIndex: q.orderIndex,
    isInstruction: isInstructionCard(q),
    passage: q.passage,
    audioUrl: q.audioUrl,
    optionA: q.optionA,
    optionB: q.optionB,
    optionC: q.optionC,
    optionD: q.optionD,
  }));

  // -------------------------------------------------------
  // 4. Parse initial answers & hitung batas waktu dari server
  // -------------------------------------------------------
  const initialAnswers: Record<string, string> =
    testAttempt.answers && typeof testAttempt.answers === "object"
      ? (testAttempt.answers as Record<string, string>)
      : {};

  const durationMinutes = testAttempt.examSession.durationMinutes || 115;
  const expiresAt = getAttemptExpiresAt(
    testAttempt.startedAt,
    durationMinutes
  ).toISOString();
  const serverNow = new Date().toISOString();

  return (
    <TestEngine
      attemptId={testAttempt.id}
      examTitle={testAttempt.examSession.title}
      questions={questions}
      initialAnswers={initialAnswers}
      initialLastActiveSection={testAttempt.lastActiveSection}
      initialLastQuestionId={testAttempt.lastQuestionId}
      serverUpdatedAt={testAttempt.updatedAt.getTime()}
      expiresAt={expiresAt}
      serverNow={serverNow}
    />
  );
}
