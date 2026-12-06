"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { tryNormalizePhone } from "@/lib/phone";
import bcrypt from "bcrypt";

// ============================================================
// Types & Field Metadata
// ============================================================

export type ExtraFieldConfig = {
  key: string;
  label: string;
  placeholder: string;
  required: boolean;
};

export type ValidatedExamSession = {
  id: string;
  title: string;
  partnerName: string | null;
  durationMinutes: number;
  audienceType: "REGULAR_PLACEMENT" | "NON_REGULAR_PARTNER";
  extraFields: ExtraFieldConfig[];
};

const KNOWN_EXTRA_FIELDS: Record<
  string,
  { label: string; placeholder: string }
> = {
  schoolClass: {
    label: "Kelas / Jenjang",
    placeholder: "Cth: XII IPA 1 / Semester 5",
  },
  division: {
    label: "Divisi / Jabatan",
    placeholder: "Cth: Front Office / Staff HR",
  },
  institution: {
    label: "Asal Sekolah / Instansi",
    placeholder: "Cth: SMA Negeri 1 Solo",
  },
  domicile: {
    label: "Domisili",
    placeholder: "Cth: Surakarta",
  },
};

function parseExtraFieldsConfig(raw: unknown): ExtraFieldConfig[] {
  if (!Array.isArray(raw)) return [];

  const result: ExtraFieldConfig[] = [];
  for (const item of raw) {
    if (typeof item === "string" && item.trim()) {
      const key = item.trim();
      const preset = KNOWN_EXTRA_FIELDS[key];
      result.push({
        key,
        label: preset?.label ?? key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()),
        placeholder: preset?.placeholder ?? `Masukkan ${preset?.label ?? key}`,
        required: true,
      });
    } else if (item && typeof item === "object" && "key" in item) {
      const obj = item as {
        key?: unknown;
        label?: unknown;
        placeholder?: unknown;
        required?: unknown;
      };
      if (typeof obj.key === "string" && obj.key.trim()) {
        const key = obj.key.trim();
        const preset = KNOWN_EXTRA_FIELDS[key];
        const label =
          typeof obj.label === "string" && obj.label.trim()
            ? obj.label.trim()
            : preset?.label ?? key;
        result.push({
          key,
          label,
          placeholder:
            typeof obj.placeholder === "string" && obj.placeholder.trim()
              ? obj.placeholder.trim()
              : preset?.placeholder ?? `Masukkan ${label}`,
          required: typeof obj.required === "boolean" ? obj.required : true,
        });
      }
    }
  }

  return result;
}

// ============================================================
// Helper: Evaluasi jadwal & jam operasional WIB (Asia/Jakarta)
// ============================================================

function parseTimeToMinutes(hhmm: string): number | null {
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function getCurrentWibMinutes(now: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return hour * 60 + minute;
}

function checkExamSessionAvailability(examSession: {
  isActive: boolean;
  startDate: Date | null;
  endDate: Date | null;
  dailyWindowStart: string | null;
  dailyWindowEnd: string | null;
}): { ok: boolean; error?: string } {
  if (!examSession.isActive) {
    return { ok: false, error: "Sesi ujian ini sedang tidak aktif atau telah ditutup." };
  }

  const now = new Date();

  if (examSession.startDate && now < examSession.startDate) {
    const startLabel = examSession.startDate.toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    return {
      ok: false,
      error: `Sesi ujian ini belum dibuka. Jadwal mulai: ${startLabel} WIB.`,
    };
  }

  if (examSession.endDate && now > examSession.endDate) {
    return {
      ok: false,
      error: "Periode sesi ujian ini sudah berakhir.",
    };
  }

  if (examSession.dailyWindowStart && examSession.dailyWindowEnd) {
    const startMin = parseTimeToMinutes(examSession.dailyWindowStart);
    const endMin = parseTimeToMinutes(examSession.dailyWindowEnd);

    if (startMin !== null && endMin !== null) {
      const currentWibMin = getCurrentWibMinutes(now);
      const isWithinWindow =
        startMin <= endMin
          ? currentWibMin >= startMin && currentWibMin <= endMin
          : currentWibMin >= startMin || currentWibMin <= endMin;

      if (!isWithinWindow) {
        return {
          ok: false,
          error: `Sesi ini hanya dibuka pukul ${examSession.dailyWindowStart}–${examSession.dailyWindowEnd} WIB.`,
        };
      }
    }
  }

  return { ok: true };
}

// ============================================================
// 1. validateExamToken — Cek kode akses & metadata form dinamis
// ============================================================

export async function validateExamToken(rawToken: string): Promise<{
  success: boolean;
  session?: ValidatedExamSession;
  error?: string;
}> {
  const token = rawToken.trim().toUpperCase();

  if (!token) {
    return { success: false, error: "Kode token sesi wajib diisi." };
  }

  try {
    const examSession = await prisma.examSession.findUnique({
      where: { accessToken: token },
      select: {
        id: true,
        title: true,
        partnerName: true,
        durationMinutes: true,
        audienceType: true,
        isActive: true,
        startDate: true,
        endDate: true,
        dailyWindowStart: true,
        dailyWindowEnd: true,
        extraFieldsConfig: true,
      },
    });

    if (!examSession) {
      return {
        success: false,
        error: "Kode token tidak ditemukan. Periksa kembali kode dari panitia/admin.",
      };
    }

    const availability = checkExamSessionAvailability(examSession);
    if (!availability.ok) {
      return { success: false, error: availability.error };
    }

    return {
      success: true,
      session: {
        id: examSession.id,
        title: examSession.title,
        partnerName: examSession.partnerName,
        durationMinutes: examSession.durationMinutes,
        audienceType: examSession.audienceType,
        extraFields: parseExtraFieldsConfig(examSession.extraFieldsConfig),
      },
    };
  } catch (error) {
    console.error("Validate exam token error:", error);
    return {
      success: false,
      error: "Gagal memverifikasi kode token. Silakan coba lagi.",
    };
  }
}

// ============================================================
// 2. registerGuestUser — Normalisasi WA & buat/update akun guest
// ============================================================

export async function registerGuestUser(name: string, rawPhone: string) {
  const trimmedName = name.trim();
  if (!trimmedName) {
    return { success: false, error: "Nama lengkap wajib diisi." };
  }

  const parsedPhone = tryNormalizePhone(rawPhone);
  if (!parsedPhone.valid) {
    return { success: false, error: parsedPhone.error };
  }

  const normalizedPhone = parsedPhone.phone;
  const email = `${normalizedPhone}@guest.toefl.com`;
  const password = "guestpassword123";

  try {
    let user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      const hashedPassword = await bcrypt.hash(password, 10);
      user = await prisma.user.create({
        data: {
          name: trimmedName,
          email,
          phone: normalizedPhone,
          password: hashedPassword,
          role: "USER",
        },
      });
    } else {
      const updates: { name?: string; phone?: string } = {};
      if (user.name !== trimmedName) updates.name = trimmedName;
      if (user.phone !== normalizedPhone) updates.phone = normalizedPhone;

      if (Object.keys(updates).length > 0) {
        await prisma.user.update({ where: { email }, data: updates });
      }
    }

    return { success: true, email, password, phone: normalizedPhone };
  } catch (error) {
    console.error("Guest registration error:", error);
    return { success: false, error: "Gagal mendaftarkan peserta." };
  }
}

// ============================================================
// 3. startOrResumeGuestAttempt — Dilindungi auth(), cek unique attempt
// ============================================================

export async function startOrResumeGuestAttempt(input: {
  token: string;
  participantMeta?: Record<string, string>;
}): Promise<{
  success: boolean;
  attemptId?: string;
  redirectTo?: string;
  status?: "IN_PROGRESS" | "COMPLETED";
  error?: string;
}> {
  try {
    // Wajib terautentikasi melalui sesi NextAuth
    const session = await auth();
    if (!session?.user?.id) {
      return {
        success: false,
        error: "Sesi autentikasi tidak valid. Silakan coba masuk kembali.",
      };
    }

    const userId = session.user.id;
    const token = input.token.trim().toUpperCase();

    if (!token) {
      return { success: false, error: "Kode token sesi wajib diisi." };
    }

    const examSession = await prisma.examSession.findUnique({
      where: { accessToken: token },
      select: {
        id: true,
        isActive: true,
        startDate: true,
        endDate: true,
        dailyWindowStart: true,
        dailyWindowEnd: true,
        extraFieldsConfig: true,
      },
    });

    if (!examSession) {
      return { success: false, error: "Sesi ujian tidak ditemukan." };
    }

    const availability = checkExamSessionAvailability(examSession);
    if (!availability.ok) {
      return { success: false, error: availability.error };
    }

    // Sanitasi participantMeta sesuai field yang dikonfigurasi
    const extraFields = parseExtraFieldsConfig(examSession.extraFieldsConfig);
    const cleanedMeta: Record<string, string> = {};

    for (const field of extraFields) {
      const val = input.participantMeta?.[field.key]?.trim() ?? "";
      if (field.required && !val) {
        return {
          success: false,
          error: `Kolom "${field.label}" wajib diisi.`,
        };
      }
      if (val) {
        cleanedMeta[field.key] = val;
      }
    }

    // Sinkronkan institusi ke profil User jika tersedia
    if (cleanedMeta.institution) {
      await prisma.user.update({
        where: { id: userId },
        data: { institution: cleanedMeta.institution },
      });
    }

    // Cek attempt eksisting berdasarkan @@unique([userId, examSessionId])
    const existingAttempt = await prisma.testAttempt.findUnique({
      where: {
        userId_examSessionId: {
          userId,
          examSessionId: examSession.id,
        },
      },
      select: {
        id: true,
        status: true,
        participantMeta: true,
      },
    });

    if (existingAttempt) {
      if (existingAttempt.status === "COMPLETED") {
        return {
          success: true,
          attemptId: existingAttempt.id,
          status: "COMPLETED",
          redirectTo: `/result/${existingAttempt.id}`,
        };
      }

      // Perbarui participantMeta jika ada input baru saat resume
      if (Object.keys(cleanedMeta).length > 0 && !existingAttempt.participantMeta) {
        await prisma.testAttempt.update({
          where: { id: existingAttempt.id },
          data: { participantMeta: cleanedMeta },
        });
      }

      return {
        success: true,
        attemptId: existingAttempt.id,
        status: "IN_PROGRESS",
        redirectTo: `/test/${existingAttempt.id}`,
      };
    }

    // Buat TestAttempt baru
    const newAttempt = await prisma.testAttempt.create({
      data: {
        userId,
        examSessionId: examSession.id,
        participantMeta:
          Object.keys(cleanedMeta).length > 0 ? cleanedMeta : undefined,
      },
      select: { id: true },
    });

    return {
      success: true,
      attemptId: newAttempt.id,
      status: "IN_PROGRESS",
      redirectTo: `/test/${newAttempt.id}`,
    };
  } catch (error) {
    console.error("Start or resume attempt error:", error);
    return { success: false, error: "Gagal memulai atau memulihkan sesi ujian." };
  }
}
