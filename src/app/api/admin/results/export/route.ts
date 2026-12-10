import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatWibDateTime(date: Date | null): string {
  if (!date) return "";
  return new Date(date).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function readMetaField(
  meta: unknown,
  key: string
): string {
  if (key.startsWith("__")) return "";
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return "";
  const val = (meta as Record<string, unknown>)[key];
  return typeof val === "string" ? val.trim() : val !== null && val !== undefined ? String(val) : "";
}

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const sessionId = searchParams.get("sessionId")?.trim() || undefined;
  const rawStatus = searchParams.get("status")?.trim() || undefined;
  const statusFilter =
    rawStatus === "IN_PROGRESS" || rawStatus === "COMPLETED"
      ? rawStatus
      : undefined;
  const q = searchParams.get("q")?.trim() || undefined;

  try {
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
      orderBy: { startedAt: "desc" },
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
            title: true,
            audienceType: true,
            partnerName: true,
            questionPack: {
              select: {
                scoringType: true,
              },
            },
          },
        },
      },
    });

    const headers = [
      "Nama",
      "No_WA",
      "Sesi_Ujian",
      "Tipe_Audiens",
      "Sumber_Mitra",
      "Status",
      "Skor_Listening",
      "Skor_Structure",
      "Skor_Reading",
      "Skor_Total",
      "Level_Rekomendasi",
      "Asal_Instansi",
      "Kelas_Jenjang",
      "Divisi_Jabatan",
      "Domisili",
      "Waktu_Mulai",
      "Waktu_Selesai",
    ];

    const rows = attempts.map((a) => {
      const meta = a.participantMeta;
      const isEts = a.examSession.questionPack.scoringType === "ETS_TOEFL";
      const isDone = a.status === "COMPLETED";

      const institution =
        readMetaField(meta, "institution") || a.user.institution || "";
      const schoolClass = readMetaField(meta, "schoolClass");
      const division = readMetaField(meta, "division");
      const domicile = readMetaField(meta, "domicile");

      return [
        a.user.name,
        a.user.phone || "",
        a.examSession.title,
        a.examSession.audienceType,
        a.examSession.partnerName || "",
        a.status,
        isDone && isEts ? a.listeningScore : "",
        isDone && isEts ? a.structureScore : "",
        isDone && isEts ? a.readingScore : "",
        isDone ? a.totalScore : "",
        isDone ? a.recommendedLevel || "" : "",
        institution,
        schoolClass,
        division,
        domicile,
        formatWibDateTime(a.startedAt),
        formatWibDateTime(a.submittedAt),
      ]
        .map(escapeCsvCell)
        .join(",");
    });

    // UTF-8 BOM agar Excel langsung membaca encoding & kolom dengan rapi
    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\r\n");
    const today = new Date().toISOString().slice(0, 10);

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="hasil-ujian-cbt-${today}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("CSV export error:", error);
    return NextResponse.json(
      { error: "Gagal mengekspor data CSV." },
      { status: 500 }
    );
  }
}
