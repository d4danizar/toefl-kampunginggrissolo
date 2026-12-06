"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import crypto from "crypto";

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

export type BatchWithStats = {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  sharedToken: string | null;
  startDate: Date | null;
  endDate: Date | null;
  durationMinutes: number;
  createdAt: Date;
};

export type ActionResult = {
  success: boolean;
  error?: string;
};

// ============================================================
// 1. getBatches — Ambil semua ExamSession
// ============================================================

export async function getBatches(): Promise<BatchWithStats[]> {
  await requireAdmin();

  const sessions = await prisma.examSession.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      partnerName: true,
      isActive: true,
      accessToken: true,
      startDate: true,
      endDate: true,
      durationMinutes: true,
      createdAt: true,
    },
  });

  return sessions.map((s) => ({
    id: s.id,
    name: s.title,
    description: s.partnerName,
    isActive: s.isActive,
    sharedToken: s.accessToken,
    startDate: s.startDate,
    endDate: s.endDate,
    durationMinutes: s.durationMinutes,
    createdAt: s.createdAt,
  }));
}

// ============================================================
// 2. createBatch — Buat ExamSession baru (tautkan ke QuestionPack)
// ============================================================

export async function createBatch(
  prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  try {
    await requireAdmin();

    const name = formData.get("name") as string;
    const description = formData.get("description") as string;
    const startDate = formData.get("startDate") as string;
    const endDate = formData.get("endDate") as string;
    const durationMinutesStr = formData.get("durationMinutes") as string;
    const durationMinutes = durationMinutesStr ? parseInt(durationMinutesStr, 10) : 115;

    // Validasi
    if (!name || !startDate || !endDate) {
      return { success: false, error: "Nama, tanggal mulai, dan tanggal selesai wajib diisi." };
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (end <= start) {
      return { success: false, error: "Tanggal selesai harus setelah tanggal mulai." };
    }

    // Tautkan ke QuestionPack pertama yang tersedia (tanpa duplikasi soal JSON)
    const defaultPack = await prisma.questionPack.findFirst({
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });

    if (!defaultPack) {
      return {
        success: false,
        error: "Belum ada paket soal (QuestionPack) di database. Jalankan seeding terlebih dahulu.",
      };
    }

    const randomCode = crypto.randomBytes(3).toString("hex").toUpperCase();
    const accessToken = `TF-${randomCode}`;

    await prisma.examSession.create({
      data: {
        title: name,
        partnerName: description || null,
        accessToken,
        startDate: start,
        endDate: end,
        durationMinutes,
        questionPackId: defaultPack.id,
      },
    });

    revalidatePath("/admin/dashboard");
    return { success: true };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "Gagal membuat sesi ujian. Silakan coba lagi." };
  }
}

// ============================================================
// 3. toggleBatchStatus — Toggle status aktif ExamSession
// ============================================================

export async function toggleBatchStatus(
  batchId: string,
  isActive: boolean
): Promise<ActionResult> {
  try {
    await requireAdmin();

    await prisma.examSession.update({
      where: { id: batchId },
      data: { isActive },
    });

    revalidatePath("/admin/dashboard");
    return { success: true };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "Gagal mengubah status sesi." };
  }
}

export async function deleteBatch(batchId: string): Promise<ActionResult> {
  try {
    await requireAdmin();
    await prisma.examSession.delete({ where: { id: batchId } });
    revalidatePath("/admin/dashboard");
    return { success: true };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "Gagal menghapus sesi." };
  }
}

export async function regenerateBatchToken(batchId: string): Promise<ActionResult> {
  try {
    await requireAdmin();
    const randomCode = crypto.randomBytes(3).toString("hex").toUpperCase();
    const accessToken = `TF-${randomCode}`;

    await prisma.examSession.update({
      where: { id: batchId },
      data: { accessToken },
    });

    revalidatePath("/admin/dashboard");
    return { success: true };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "Gagal generate ulang kode akses." };
  }
}

export async function updateBatch(
  prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  try {
    await requireAdmin();

    const id = formData.get("id") as string;
    const name = formData.get("name") as string;
    const description = formData.get("description") as string;
    const startDate = formData.get("startDate") as string;
    const endDate = formData.get("endDate") as string;
    const durationMinutesStr = formData.get("durationMinutes") as string;
    const durationMinutes = durationMinutesStr ? parseInt(durationMinutesStr, 10) : 115;

    if (!id || !name || !startDate || !endDate) {
      return { success: false, error: "Data wajib tidak boleh kosong." };
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (end <= start) {
      return { success: false, error: "Tanggal selesai harus setelah tanggal mulai." };
    }

    await prisma.examSession.update({
      where: { id },
      data: {
        title: name,
        partnerName: description || null,
        startDate: start,
        endDate: end,
        durationMinutes,
      },
    });

    revalidatePath("/admin/dashboard");
    return { success: true };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "Gagal memperbarui sesi." };
  }
}
