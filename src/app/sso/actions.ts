"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isWithinDailyWibWindow, verifyErpSsoToken } from "@/lib/erp";
import bcrypt from "bcrypt";

export type PrepareSsoResult =
  | {
      status: "READY";
      email: string;
      password: string;
      studentName: string;
      sessionTitle: string;
      partnerName: string | null;
      token: string;
    }
  | {
      status: "WAITING_WINDOW";
      studentName: string;
      sessionTitle: string;
      partnerName: string | null;
      dailyWindowStart: string;
      dailyWindowEnd: string;
      currentWibTime: string;
    }
  | {
      status: "ERROR";
      error: string;
    };

export async function prepareSsoSession(
  rawToken: string
): Promise<PrepareSsoResult> {
  const verified = verifyErpSsoToken(rawToken);
  if (!verified.ok) {
    return { status: "ERROR", error: verified.error };
  }

  const { erpStudentId, name, phone, sessionToken } = verified.payload;

  const examSession = await prisma.examSession.findUnique({
    where: { accessToken: sessionToken },
    select: {
      id: true,
      title: true,
      partnerName: true,
      isActive: true,
      startDate: true,
      endDate: true,
      dailyWindowStart: true,
      dailyWindowEnd: true,
    },
  });

  if (!examSession) {
    return {
      status: "ERROR",
      error: `Sesi ujian dengan token "${sessionToken}" tidak ditemukan.`,
    };
  }

  if (!examSession.isActive) {
    return {
      status: "ERROR",
      error: `Sesi "${examSession.title}" sedang tidak aktif atau telah ditutup oleh admin.`,
    };
  }

  const now = new Date();
  if (examSession.startDate && now < examSession.startDate) {
    const startLabel = examSession.startDate.toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    return {
      status: "ERROR",
      error: `Sesi "${examSession.title}" baru akan dibuka pada ${startLabel} WIB.`,
    };
  }

  if (examSession.endDate && now > examSession.endDate) {
    return {
      status: "ERROR",
      error: `Periode sesi "${examSession.title}" sudah berakhir.`,
    };
  }

  // Cek apakah peserta sudah punya attempt COMPLETED -> boleh tetap lihat hasil walau di luar jam
  const email = `${phone}@guest.toefl.com`;
  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  let alreadyCompleted = false;
  if (existingUser) {
    const existingAttempt = await prisma.testAttempt.findUnique({
      where: {
        userId_examSessionId: {
          userId: existingUser.id,
          examSessionId: examSession.id,
        },
      },
      select: { status: true },
    });
    alreadyCompleted = existingAttempt?.status === "COMPLETED";
  }

  // Cek kunci jam operasional WIB jika belum selesai ujian
  if (!alreadyCompleted && examSession.dailyWindowStart && examSession.dailyWindowEnd) {
    const windowCheck = isWithinDailyWibWindow(
      examSession.dailyWindowStart,
      examSession.dailyWindowEnd,
      now
    );

    if (!windowCheck.within) {
      return {
        status: "WAITING_WINDOW",
        studentName: name,
        sessionTitle: examSession.title,
        partnerName: examSession.partnerName,
        dailyWindowStart: examSession.dailyWindowStart,
        dailyWindowEnd: examSession.dailyWindowEnd,
        currentWibTime: windowCheck.currentWib,
      };
    }
  }

  // Otomatis upsert User berdasarkan nomor WA terstandarisasi
  const password = "guestpassword123";
  if (!existingUser) {
    const hashedPassword = await bcrypt.hash(password, 10);
    await prisma.user.create({
      data: {
        name,
        email,
        phone,
        password: hashedPassword,
        role: "USER",
        institution: examSession.partnerName || "Kampung Inggris Solo (ERP)",
      },
    });
  } else {
    await prisma.user.update({
      where: { email },
      data: { name, phone },
    });
  }

  // Pastikan erpStudentId tercatat saat sesi dimulai di langkah finalize
  void erpStudentId;

  return {
    status: "READY",
    email,
    password,
    studentName: name,
    sessionTitle: examSession.title,
    partnerName: examSession.partnerName,
    token: rawToken,
  };
}

export async function finalizeSsoAttempt(rawToken: string): Promise<{
  success: boolean;
  redirectTo?: string;
  error?: string;
}> {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return {
        success: false,
        error: "Gagal membangun sesi autentikasi. Silakan muat ulang halaman.",
      };
    }

    const verified = verifyErpSsoToken(rawToken);
    if (!verified.ok) {
      return { success: false, error: verified.error };
    }

    const { erpStudentId, sessionToken } = verified.payload;

    const examSession = await prisma.examSession.findUnique({
      where: { accessToken: sessionToken },
      select: {
        id: true,
        isActive: true,
        dailyWindowStart: true,
        dailyWindowEnd: true,
      },
    });

    if (!examSession || !examSession.isActive) {
      return { success: false, error: "Sesi ujian tidak aktif." };
    }

    const existing = await prisma.testAttempt.findUnique({
      where: {
        userId_examSessionId: {
          userId: session.user.id,
          examSessionId: examSession.id,
        },
      },
      select: {
        id: true,
        status: true,
        erpStudentId: true,
        erpSyncStatus: true,
      },
    });

    if (existing) {
      if (existing.status === "COMPLETED") {
        return { success: true, redirectTo: `/result/${existing.id}` };
      }

      if (!existing.erpStudentId || existing.erpSyncStatus === "NOT_APPLICABLE") {
        await prisma.testAttempt.update({
          where: { id: existing.id },
          data: {
            erpStudentId,
            erpSyncStatus: "PENDING",
          },
        });
      }

      return { success: true, redirectTo: `/test/${existing.id}` };
    }

    // Validasi ulang jam operasional WIB untuk pembuatan attempt baru
    const windowCheck = isWithinDailyWibWindow(
      examSession.dailyWindowStart,
      examSession.dailyWindowEnd
    );
    if (!windowCheck.within) {
      return {
        success: false,
        error: `Sesi ini hanya dibuka pukul ${examSession.dailyWindowStart}–${examSession.dailyWindowEnd} WIB.`,
      };
    }

    const created = await prisma.testAttempt.create({
      data: {
        userId: session.user.id,
        examSessionId: examSession.id,
        erpStudentId,
        erpSyncStatus: "PENDING",
      },
      select: { id: true },
    });

    return { success: true, redirectTo: `/test/${created.id}` };
  } catch (error) {
    console.error("Finalize SSO attempt error:", error);
    return { success: false, error: "Gagal memulai sesi ujian SSO." };
  }
}
