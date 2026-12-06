import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getRecommendedLevel } from "@/lib/scoring";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatTime(date: Date): string {
  return new Date(date).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getToeflScoreLevel(score: number): {
  label: string;
  color: string;
  bgColor: string;
} {
  if (score >= 600)
    return {
      label: "Advanced",
      color: "text-green-700",
      bgColor: "bg-green-50 border-green-200",
    };
  if (score >= 500)
    return {
      label: "Intermediate",
      color: "text-blue-700",
      bgColor: "bg-blue-50 border-blue-200",
    };
  if (score >= 400)
    return {
      label: "Elementary",
      color: "text-yellow-700",
      bgColor: "bg-yellow-50 border-yellow-200",
    };
  return {
    label: "Basic",
    color: "text-gray-700",
    bgColor: "bg-gray-50 border-gray-200",
  };
}

function getPercentageStyle(percentage: number): {
  color: string;
  bgColor: string;
} {
  if (percentage >= 90)
    return {
      color: "text-emerald-700",
      bgColor: "bg-emerald-50 border-emerald-200",
    };
  if (percentage >= 75)
    return {
      color: "text-green-700",
      bgColor: "bg-green-50 border-green-200",
    };
  if (percentage >= 55)
    return {
      color: "text-blue-700",
      bgColor: "bg-blue-50 border-blue-200",
    };
  if (percentage >= 35)
    return {
      color: "text-amber-700",
      bgColor: "bg-amber-50 border-amber-200",
    };
  return {
    color: "text-slate-700",
    bgColor: "bg-slate-50 border-slate-200",
  };
}

const SECTION_DISPLAY_NAMES: Record<string, string> = {
  LISTENING: "Listening",
  STRUCTURE: "Structure",
  READING: "Reading",
  GRAMMAR: "Grammar",
  VOCABULARY: "Vocabulary",
};

const SECTION_BAR_COLORS = [
  "bg-blue-500",
  "bg-indigo-500",
  "bg-purple-500",
  "bg-teal-500",
  "bg-amber-500",
  "bg-rose-500",
];

export default async function ResultPage({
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

  const isAdmin = session.user.role === "ADMIN";

  // -------------------------------------------------------
  // 2. Ambil test attempt + user + examSession + questionPack
  // -------------------------------------------------------
  const testAttempt = await prisma.testAttempt.findUnique({
    where: { id: sessionId },
    include: {
      user: {
        select: {
          name: true,
          email: true,
          phone: true,
          institution: true,
        },
      },
      examSession: {
        select: {
          title: true,
          partnerName: true,
          startDate: true,
          endDate: true,
          questionPackId: true,
          questionPack: {
            select: {
              name: true,
              scoringType: true,
            },
          },
        },
      },
    },
  });

  if (!testAttempt) {
    redirect(isAdmin ? "/admin/dashboard" : "/dashboard");
  }

  // Cek ownership: pemilik attempt ATAU ADMIN boleh mengakses
  if (testAttempt.userId !== session.user.id && !isAdmin) {
    redirect("/dashboard");
  }

  // Cek apakah tes sudah selesai
  if (testAttempt.status !== "COMPLETED") {
    redirect(isAdmin ? "/admin/dashboard" : `/test/${testAttempt.id}`);
  }

  // -------------------------------------------------------
  // 3. Hitung detail benar/total secara dinamis per section (abaikan instruksi)
  // -------------------------------------------------------
  const answers =
    testAttempt.answers && typeof testAttempt.answers === "object"
      ? (testAttempt.answers as Record<string, string>)
      : {};

  const questions = await prisma.question.findMany({
    where: {
      questionPackId: testAttempt.examSession.questionPackId,
      isInstruction: false,
      optionA: { not: "INSTRUCTION" },
    },
    select: { id: true, section: true, correctAnswer: true },
    orderBy: [{ orderIndex: "asc" }],
  });

  const sectionStatsMap = new Map<
    string,
    { section: string; correct: number; total: number }
  >();
  let answeredCount = 0;

  for (const q of questions) {
    if (answers[q.id]) {
      answeredCount++;
    }
    const existing = sectionStatsMap.get(q.section) ?? {
      section: q.section,
      correct: 0,
      total: 0,
    };
    existing.total++;
    if (answers[q.id] === q.correctAnswer) {
      existing.correct++;
    }
    sectionStatsMap.set(q.section, existing);
  }

  const sectionStats = Array.from(sectionStatsMap.values());
  const scoringType = testAttempt.examSession.questionPack.scoringType;
  const totalScore = testAttempt.totalScore ?? 0;

  const isPercentageMode = scoringType === "PERCENTAGE_LEVEL";
  const toeflLevel = getToeflScoreLevel(totalScore);
  const percentageStyle = getPercentageStyle(totalScore);
  const recommendedLevel =
    testAttempt.recommendedLevel || getRecommendedLevel(totalScore);

  const scaledScoreBySection: Record<string, number> = {
    LISTENING: testAttempt.listeningScore,
    STRUCTURE: testAttempt.structureScore,
    READING: testAttempt.readingScore,
  };

  // -------------------------------------------------------
  // 4. Render Adaptif (ETS_TOEFL vs PERCENTAGE_LEVEL)
  // -------------------------------------------------------
  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="mx-auto max-w-2xl space-y-6">
        {/* Certificate Card */}
        <Card className="overflow-hidden">
          {/* Header gradient */}
          <div className="bg-gradient-to-r from-blue-600 to-indigo-700 px-6 py-8 text-center text-white">
            <p className="text-sm font-medium uppercase tracking-widest opacity-80">
              Hasil Ujian
            </p>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">
              {testAttempt.examSession.title}
            </h1>
            <p className="mt-1 text-sm opacity-85">
              {testAttempt.examSession.partnerName
                ? `${testAttempt.examSession.partnerName} • ${testAttempt.examSession.questionPack.name}`
                : testAttempt.examSession.questionPack.name}
            </p>
          </div>

          <CardContent className="p-6 sm:p-8">
            {/* Peserta info */}
            <div className="mb-8 text-center">
              <h2 className="text-xl font-bold text-gray-900">
                {testAttempt.user.name}
              </h2>
              {testAttempt.user.institution && (
                <p className="text-sm text-muted-foreground">
                  {testAttempt.user.institution}
                </p>
              )}
              {isAdmin && testAttempt.user.phone && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  WA: {testAttempt.user.phone}
                </p>
              )}
            </div>

            {/* Total Score — Adaptif berdasarkan scoringType */}
            {isPercentageMode ? (
              <div className="mb-8 text-center">
                <div
                  className={`inline-block rounded-2xl border-2 px-10 py-6 ${percentageStyle.bgColor}`}
                >
                  <p className="text-sm font-medium text-muted-foreground uppercase tracking-wider">
                    Skor Akhir
                  </p>
                  <p className="mt-1 text-6xl font-extrabold tracking-tight text-gray-900 sm:text-7xl">
                    {totalScore}
                    <span className="text-3xl font-bold text-gray-500">%</span>
                  </p>
                  <div className="mt-3">
                    <span
                      className={`inline-block rounded-full border bg-white/80 px-4 py-1 text-sm font-semibold ${percentageStyle.color}`}
                    >
                      Rekomendasi Level: {recommendedLevel}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mb-8 text-center">
                <div
                  className={`inline-block rounded-2xl border-2 px-10 py-6 ${toeflLevel.bgColor}`}
                >
                  <p className="text-sm font-medium text-muted-foreground uppercase tracking-wider">
                    Total Skor TOEFL Prediction
                  </p>
                  <p className="mt-1 text-6xl font-extrabold tracking-tight text-gray-900 sm:text-7xl">
                    {totalScore}
                  </p>
                  <p className={`mt-2 text-sm font-semibold ${toeflLevel.color}`}>
                    {toeflLevel.label}
                  </p>
                </div>
              </div>
            )}

            {/* Section scores — Dinamis untuk semua section yang ada pada QuestionPack */}
            <div
              className={`mb-8 grid gap-4 ${
                sectionStats.length === 1
                  ? "sm:grid-cols-1 max-w-xs mx-auto"
                  : sectionStats.length === 2
                  ? "sm:grid-cols-2"
                  : "sm:grid-cols-3"
              }`}
            >
              {sectionStats.map((stat, idx) => {
                const upper = stat.section.toUpperCase();
                const displayName = SECTION_DISPLAY_NAMES[upper] ?? stat.section;
                const color =
                  SECTION_BAR_COLORS[idx % SECTION_BAR_COLORS.length];
                const scaledScore = !isPercentageMode
                  ? scaledScoreBySection[upper]
                  : undefined;

                return (
                  <SectionScoreCard
                    key={stat.section}
                    title={displayName}
                    correct={stat.correct}
                    total={stat.total}
                    scaledScore={scaledScore}
                    color={color}
                  />
                );
              })}
            </div>

            {/* Detail info */}
            <div className="rounded-lg border bg-gray-50 p-4">
              <h3 className="mb-3 text-sm font-semibold text-gray-700">
                Detail Ujian
              </h3>
              <div className="grid gap-2 text-sm sm:grid-cols-2">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Tanggal Ujian</span>
                  <span className="font-medium">
                    {formatDate(testAttempt.startedAt)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Waktu Mulai</span>
                  <span className="font-medium">
                    {formatTime(testAttempt.startedAt)}
                  </span>
                </div>
                {testAttempt.submittedAt && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Waktu Selesai
                    </span>
                    <span className="font-medium">
                      {formatTime(testAttempt.submittedAt)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    Total Soal Dijawab
                  </span>
                  <span className="font-medium">
                    {answeredCount}/{questions.length}
                  </span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Back button */}
        <div className="text-center">
          <Link href={isAdmin ? "/admin/dashboard" : "/dashboard"}>
            <Button variant="outline" size="lg">
              {isAdmin ? "← Kembali ke Admin Panel" : "← Kembali ke Dashboard"}
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// Section Score Card
// ============================================================

function SectionScoreCard({
  title,
  correct,
  total,
  scaledScore,
  color,
}: {
  title: string;
  correct: number;
  total: number;
  scaledScore?: number;
  color: string;
}) {
  const percentage = total > 0 ? Math.round((correct / total) * 100) : 0;

  return (
    <div className="rounded-lg border bg-white p-4 text-center">
      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
        {title}
      </p>
      {scaledScore !== undefined ? (
        <>
          <p className="mt-1 text-3xl font-extrabold text-gray-900">
            {scaledScore}
          </p>
          <p className="text-xs text-muted-foreground">
            Benar {correct}/{total} ({percentage}%)
          </p>
        </>
      ) : (
        <p className="mt-1 text-2xl font-bold">
          {correct}
          <span className="text-base font-normal text-muted-foreground">
            /{total}
          </span>
        </p>
      )}
      <div className="mt-2 h-1.5 w-full rounded-full bg-gray-200">
        <div
          className={`h-1.5 rounded-full ${color} transition-all`}
          style={{ width: `${percentage}%` }}
        />
      </div>
      {scaledScore === undefined && (
        <p className="mt-1 text-xs text-muted-foreground">
          {percentage}% benar
        </p>
      )}
    </div>
  );
}
