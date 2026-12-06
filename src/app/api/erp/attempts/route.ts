import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyErpBearerSecret } from "@/lib/erp";
import { tryNormalizePhone } from "@/lib/phone";

export async function GET(request: Request) {
  const authCheck = verifyErpBearerSecret(request.headers.get("authorization"));
  if (!authCheck.ok) {
    return NextResponse.json(
      { success: false, error: authCheck.error },
      { status: authCheck.statusCode ?? 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const erpStudentId = searchParams.get("erpStudentId")?.trim() || "";
  const rawPhone = searchParams.get("phone")?.trim() || "";

  if (!erpStudentId && !rawPhone) {
    return NextResponse.json(
      {
        success: false,
        error: "Sertakan minimal satu parameter query: erpStudentId atau phone.",
      },
      { status: 400 }
    );
  }

  let normalizedPhone: string | null = null;
  if (rawPhone) {
    const parsed = tryNormalizePhone(rawPhone);
    if (!parsed.valid) {
      return NextResponse.json(
        { success: false, error: parsed.error },
        { status: 400 }
      );
    }
    normalizedPhone = parsed.phone;
  }

  try {
    const attempts = await prisma.testAttempt.findMany({
      where: {
        ...(erpStudentId ? { erpStudentId } : {}),
        ...(normalizedPhone ? { user: { phone: normalizedPhone } } : {}),
      },
      orderBy: { startedAt: "desc" },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            phone: true,
            institution: true,
          },
        },
        examSession: {
          select: {
            id: true,
            title: true,
            accessToken: true,
            audienceType: true,
            partnerName: true,
            questionPack: {
              select: {
                id: true,
                name: true,
                category: true,
                scoringType: true,
              },
            },
          },
        },
      },
    });

    return NextResponse.json({
      success: true,
      count: attempts.length,
      attempts: attempts.map((a) => ({
        attemptId: a.id,
        erpStudentId: a.erpStudentId,
        erpSyncStatus: a.erpSyncStatus,
        status: a.status,
        student: {
          name: a.user.name,
          phone: a.user.phone,
          institution: a.user.institution,
        },
        session: {
          id: a.examSession.id,
          title: a.examSession.title,
          accessToken: a.examSession.accessToken,
          audienceType: a.examSession.audienceType,
          partnerName: a.examSession.partnerName,
          packName: a.examSession.questionPack.name,
          category: a.examSession.questionPack.category,
          scoringType: a.examSession.questionPack.scoringType,
        },
        scores: {
          listeningScore: a.listeningScore,
          structureScore: a.structureScore,
          readingScore: a.readingScore,
          totalScore: a.totalScore,
          recommendedLevel: a.recommendedLevel,
        },
        participantMeta: a.participantMeta,
        startedAt: a.startedAt.toISOString(),
        submittedAt: a.submittedAt?.toISOString() ?? null,
      })),
    });
  } catch (error) {
    console.error("ERP pull attempts error:", error);
    return NextResponse.json(
      { success: false, error: "Gagal mengambil data hasil ujian." },
      { status: 500 }
    );
  }
}
