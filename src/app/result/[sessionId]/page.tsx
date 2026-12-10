import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getRecommendedLevel } from "@/lib/scoring";
import { filterRealQuestions } from "@/lib/question-utils";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PrintButton } from "./print-button";

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatTime(date: Date): string {
  return new Date(date).toLocaleTimeString("id-ID", {
    timeZone: "Asia/Jakarta",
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

const META_LABELS: Record<string, string> = {
  institution: "Asal Sekolah / Instansi",
  schoolClass: "Kelas / Jenjang",
  division: "Divisi / Jabatan",
  domicile: "Domisili",
};

const SECTION_BAR_COLORS = [
  "bg-blue-500",
  "bg-indigo-500",
  "bg-purple-500",
  "bg-teal-500",
  "bg-amber-500",
  "bg-rose-500",
];

function extractParticipantMetaEntries(
  raw: unknown
): { key: string; label: string; value: string }[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const entries: { key: string; label: string; value: string }[] = [];
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    // Abaikan key internal sistem (mis. __resumeRemainingMs) agar tidak pernah bocor ke laporan
    if (key.startsWith("__")) continue;
    const strVal =
      typeof val === "string"
        ? val.trim()
        : val !== null && val !== undefined
        ? String(val)
        : "";
    if (strVal) {
      entries.push({
        key,
        label:
          META_LABELS[key] ??
          key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()),
        value: strVal,
      });
    }
  }
  return entries;
}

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
    redirect(isAdmin ? "/admin/results" : "/dashboard");
  }

  // Cek ownership: pemilik attempt ATAU ADMIN boleh mengakses
  if (testAttempt.userId !== session.user.id && !isAdmin) {
    redirect("/dashboard");
  }

  // Cek apakah tes sudah selesai
  if (testAttempt.status !== "COMPLETED") {
    redirect(isAdmin ? "/admin/results" : `/test/${testAttempt.id}`);
  }

  // -------------------------------------------------------
  // 3. Hitung detail benar/total secara dinamis per section (hanya soal riil)
  // -------------------------------------------------------
  const answers =
    testAttempt.answers && typeof testAttempt.answers === "object"
      ? (testAttempt.answers as Record<string, string>)
      : {};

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
    orderBy: [{ orderIndex: "asc" }],
  });

  const questions = filterRealQuestions(allPackItems);

  const sectionStatsMap = new Map<
    string,
    { section: string; correct: number; total: number }
  >();
  let answeredCount = 0;

  for (const q of questions) {
    const userAns = answers[q.id]?.trim().toUpperCase();
    if (userAns) {
      answeredCount++;
    }
    const existing = sectionStatsMap.get(q.section) ?? {
      section: q.section,
      correct: 0,
      total: 0,
    };
    existing.total++;
    if (userAns && userAns === q.correctAnswer.trim().toUpperCase()) {
      existing.correct++;
    }
    sectionStatsMap.set(q.section, existing);
  }

  const unansweredCount = Math.max(0, questions.length - answeredCount);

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

  const metaEntries = extractParticipantMetaEntries(testAttempt.participantMeta);
  const reportNumber = `KIS-CBT-${testAttempt.id.slice(-8).toUpperCase()}`;

  // -------------------------------------------------------
  // 4. Render Laporan Hasil Siap Cetak / Mini E-Certificate
  // -------------------------------------------------------
  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4 print:min-h-0 print:bg-white print:p-0">
      <div className="mx-auto max-w-2xl space-y-6 print:max-w-none print:space-y-0">
        {/* Action Bar (disembunyikan saat cetak) */}
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link href={isAdmin ? "/admin/results" : "/dashboard"}>
            <Button variant="outline" size="lg">
              {isAdmin ? "← Kembali ke Monitoring" : "← Kembali ke Dashboard"}
            </Button>
          </Link>
          <PrintButton />
        </div>

        {/* Certificate / Official Score Report Card */}
        <Card className="overflow-hidden border-2 border-slate-200 shadow-sm print:border print:border-slate-300 print:shadow-none print:rounded-none">
          {/* Kop Resmi Kampung Inggris Solo */}
          <div className="bg-gradient-to-r from-blue-700 to-indigo-800 px-6 py-7 text-center text-white print:py-6">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-blue-100">
              Kampung Inggris Solo
            </p>
            <p className="mt-0.5 text-[11px] text-blue-100/80">
              Official Computer-Based Test Score Report
            </p>
            <div className="mx-auto my-3 h-px w-20 bg-white/30" />
            <h1 className="text-2xl font-bold sm:text-3xl tracking-tight">
              {testAttempt.examSession.title}
            </h1>
            <p className="mt-1 text-sm text-blue-100">
              {testAttempt.examSession.partnerName
                ? `${testAttempt.examSession.partnerName} • ${testAttempt.examSession.questionPack.name}`
                : testAttempt.examSession.questionPack.name}
            </p>
          </div>

          <CardContent className="p-6 sm:p-8 print:p-6">
            {/* Identitas Peserta */}
            <div className="mb-6 text-center space-y-1">
              <p className="text-xs uppercase tracking-widest text-muted-foreground">
                Diberikan Kepada
              </p>
              <h2 className="text-2xl font-bold text-gray-900">
                {testAttempt.user.name}
              </h2>
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                {testAttempt.user.phone && (
                  <span>No. WA: {testAttempt.user.phone}</span>
                )}
                {testAttempt.user.institution && (
                  <span>{testAttempt.user.institution}</span>
                )}
              </div>
            </div>

            {/* Data Tambahan Mitra (participantMeta) jika ada */}
            {metaEntries.length > 0 && (
              <div className="mb-6 rounded-lg border bg-slate-50/70 px-4 py-3">
                <div className="grid gap-2 text-xs sm:grid-cols-2">
                  {metaEntries.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="text-muted-foreground">{item.label}</span>
                      <span className="font-semibold text-slate-800 text-right">
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Total Score — Adaptif berdasarkan scoringType */}
            {isPercentageMode ? (
              <div className="mb-7 text-center">
                <div
                  className={`inline-block rounded-2xl border-2 px-10 py-6 ${percentageStyle.bgColor}`}
                >
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Skor Akhir
                  </p>
                  <p className="mt-1 text-6xl font-extrabold tracking-tight text-gray-900 sm:text-7xl">
                    {totalScore}
                    <span className="text-3xl font-bold text-gray-500">%</span>
                  </p>
                  <div className="mt-3">
                    <span
                      className={`inline-block rounded-full border bg-white/90 px-4 py-1 text-sm font-semibold ${percentageStyle.color}`}
                    >
                      Rekomendasi Level: {recommendedLevel}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mb-7 text-center">
                <div
                  className={`inline-block rounded-2xl border-2 px-10 py-6 ${toeflLevel.bgColor}`}
                >
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Total Skor TOEFL Prediction
                  </p>
                  <p className="mt-1 text-6xl font-extrabold tracking-tight text-gray-900 sm:text-7xl">
                    {totalScore}
                  </p>
                  <p
                    className={`mt-2 text-sm font-semibold ${toeflLevel.color}`}
                  >
                    {toeflLevel.label}
                  </p>
                </div>
              </div>
            )}

            {/* Section scores — Dinamis untuk semua section pada QuestionPack */}
            <div
              className={`mb-7 grid gap-4 ${
                sectionStats.length === 1
                  ? "grid-cols-1 max-w-xs mx-auto"
                  : sectionStats.length === 2
                  ? "grid-cols-2"
                  : "grid-cols-3"
              }`}
            >
              {sectionStats.map((stat, idx) => {
                const upper = stat.section.toUpperCase();
                const displayName =
                  SECTION_DISPLAY_NAMES[upper] ?? stat.section;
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

            {/* Detail Pelaksanaan Ujian */}
            <div className="rounded-lg border bg-gray-50 p-4">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-600">
                Detail Pelaksanaan Ujian
              </h3>
              <div className="grid gap-2 text-sm sm:grid-cols-2">
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Tanggal Tes</span>
                  <span className="font-medium text-right">
                    {formatDate(testAttempt.startedAt)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Waktu Mulai</span>
                  <span className="font-medium">
                    {formatTime(testAttempt.startedAt)} WIB
                  </span>
                </div>
                {testAttempt.submittedAt && (
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">
                      Waktu Selesai
                    </span>
                    <span className="font-medium">
                      {formatTime(testAttempt.submittedAt)} WIB
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">
                    Total Soal Dijawab
                  </span>
                  <span className="font-medium">
                    {answeredCount}/{questions.length}
                    {unansweredCount > 0 && (
                      <span className="text-xs text-muted-foreground ml-1">
                        ({unansweredCount} tidak dijawab)
                      </span>
                    )}
                  </span>
                </div>
              </div>
            </div>

            {/* Footer Resmi Laporan Cetak */}
            <div className="mt-6 pt-4 border-t border-dashed flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>No. Laporan: {reportNumber}</span>
              <span>
                Diterbitkan otomatis oleh Sistem CBT Kampung Inggris Solo
              </span>
            </div>
          </CardContent>
        </Card>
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
