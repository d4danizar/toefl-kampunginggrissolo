"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isInstructionCard } from "@/lib/question-utils";
import { revalidatePath } from "next/cache";
import type { PackCategoryValue, ScoringTypeValue } from "./constants";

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

const VALID_CATEGORIES = new Set<string>([
  "TOEFL_ITP",
  "PLACEMENT",
  "KIDS_SD",
  "TEENS_SMP",
  "GENERAL",
  "HOSPITALITY",
]);

const VALID_SCORING_TYPES = new Set<string>(["ETS_TOEFL", "PERCENTAGE_LEVEL"]);

// ============================================================
// Types
// ============================================================

export type PackActionResult = {
  success: boolean;
  error?: string;
  packId?: string;
  importedCount?: number;
  regularCount?: number;
  instructionCount?: number;
};

export type QuestionPackSummary = {
  id: string;
  name: string;
  description: string | null;
  category: PackCategoryValue;
  scoringType: ScoringTypeValue;
  regularQuestionCount: number;
  instructionCount: number;
  sessionCount: number;
  createdAt: Date;
  updatedAt: Date;
};

export type AdminQuestionItem = {
  id: string;
  questionPackId: string;
  orderIndex: number;
  section: string;
  isInstruction: boolean;
  difficulty: string | null;
  text: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: string;
  passage: string | null;
  audioUrl: string | null;
};

export type QuestionPackDetail = {
  id: string;
  name: string;
  description: string | null;
  category: PackCategoryValue;
  scoringType: ScoringTypeValue;
  sessionCount: number;
  questions: AdminQuestionItem[];
};

// ============================================================
// 1. Queries
// ============================================================

export async function getQuestionPacks(): Promise<QuestionPackSummary[]> {
  await requireAdmin();

  const packs = await prisma.questionPack.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      questions: {
        select: {
          isInstruction: true,
          optionA: true,
          correctAnswer: true,
        },
      },
      _count: {
        select: {
          examSessions: true,
        },
      },
    },
  });

  return packs.map((pack) => {
    let regularQuestionCount = 0;
    let instructionCount = 0;

    for (const q of pack.questions) {
      if (isInstructionCard(q)) {
        instructionCount++;
      } else {
        regularQuestionCount++;
      }
    }

    return {
      id: pack.id,
      name: pack.name,
      description: pack.description,
      category: pack.category,
      scoringType: pack.scoringType,
      regularQuestionCount,
      instructionCount,
      sessionCount: pack._count.examSessions,
      createdAt: pack.createdAt,
      updatedAt: pack.updatedAt,
    };
  });
}

export async function getQuestionPackDetail(
  packId: string
): Promise<QuestionPackDetail | null> {
  await requireAdmin();

  const pack = await prisma.questionPack.findUnique({
    where: { id: packId },
    include: {
      questions: {
        orderBy: [{ orderIndex: "asc" }, { createdAt: "asc" }],
      },
      _count: {
        select: {
          examSessions: true,
        },
      },
    },
  });

  if (!pack) return null;

  return {
    id: pack.id,
    name: pack.name,
    description: pack.description,
    category: pack.category,
    scoringType: pack.scoringType,
    sessionCount: pack._count.examSessions,
    questions: pack.questions.map((q) => ({
      id: q.id,
      questionPackId: q.questionPackId,
      orderIndex: q.orderIndex,
      section: q.section,
      isInstruction: isInstructionCard(q),
      difficulty: q.difficulty,
      text: q.text,
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC,
      optionD: q.optionD,
      correctAnswer: q.correctAnswer,
      passage: q.passage,
      audioUrl: q.audioUrl,
    })),
  };
}

// ============================================================
// 2. CRUD QuestionPack
// ============================================================

export async function createQuestionPack(
  prevState: PackActionResult,
  formData: FormData
): Promise<PackActionResult> {
  try {
    await requireAdmin();

    const name = ((formData.get("name") as string) || "").trim();
    const description = ((formData.get("description") as string) || "").trim();
    const category = ((formData.get("category") as string) || "TOEFL_ITP").trim();
    const scoringType = (
      (formData.get("scoringType") as string) || "ETS_TOEFL"
    ).trim();

    if (!name) {
      return { success: false, error: "Nama paket soal wajib diisi." };
    }
    if (!VALID_CATEGORIES.has(category)) {
      return { success: false, error: "Kategori paket tidak valid." };
    }
    if (!VALID_SCORING_TYPES.has(scoringType)) {
      return { success: false, error: "Tipe scoring tidak valid." };
    }

    const pack = await prisma.questionPack.create({
      data: {
        name,
        description: description || null,
        category: category as PackCategoryValue,
        scoringType: scoringType as ScoringTypeValue,
      },
      select: { id: true },
    });

    revalidatePath("/admin/packs");
    revalidatePath("/admin/dashboard");
    return { success: true, packId: pack.id };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "Gagal membuat paket soal." };
  }
}

export async function updateQuestionPack(
  prevState: PackActionResult,
  formData: FormData
): Promise<PackActionResult> {
  try {
    await requireAdmin();

    const id = ((formData.get("id") as string) || "").trim();
    const name = ((formData.get("name") as string) || "").trim();
    const description = ((formData.get("description") as string) || "").trim();
    const category = ((formData.get("category") as string) || "").trim();
    const scoringType = ((formData.get("scoringType") as string) || "").trim();

    if (!id || !name) {
      return { success: false, error: "ID dan nama paket wajib diisi." };
    }
    if (!VALID_CATEGORIES.has(category)) {
      return { success: false, error: "Kategori paket tidak valid." };
    }
    if (!VALID_SCORING_TYPES.has(scoringType)) {
      return { success: false, error: "Tipe scoring tidak valid." };
    }

    await prisma.questionPack.update({
      where: { id },
      data: {
        name,
        description: description || null,
        category: category as PackCategoryValue,
        scoringType: scoringType as ScoringTypeValue,
      },
    });

    revalidatePath("/admin/packs");
    revalidatePath(`/admin/packs/${id}`);
    revalidatePath("/admin/dashboard");
    return { success: true, packId: id };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "Gagal memperbarui paket soal." };
  }
}

export async function deleteQuestionPack(
  packId: string
): Promise<PackActionResult> {
  try {
    await requireAdmin();

    const linkedSessions = await prisma.examSession.findMany({
      where: { questionPackId: packId },
      select: {
        id: true,
        title: true,
        _count: {
          select: { attempts: true },
        },
      },
    });

    const sessionsWithAttempts = linkedSessions.filter(
      (s) => s._count.attempts > 0
    );

    if (sessionsWithAttempts.length > 0) {
      return {
        success: false,
        error: `Paket tidak dapat dihapus karena masih tertaut ke ${sessionsWithAttempts.length} sesi ujian yang sudah memiliki data pengerjaan peserta (${sessionsWithAttempts
          .map((s) => s.title)
          .slice(0, 2)
          .join(", ")}).`,
      };
    }

    if (linkedSessions.length > 0) {
      return {
        success: false,
        error: `Paket masih tertaut ke ${linkedSessions.length} sesi ujian. Pindahkan paket soal pada sesi terkait atau hapus sesi tersebut terlebih dahulu.`,
      };
    }

    await prisma.questionPack.delete({ where: { id: packId } });

    revalidatePath("/admin/packs");
    revalidatePath("/admin/dashboard");
    return { success: true };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "Gagal menghapus paket soal." };
  }
}

// ============================================================
// 3. Import Questions from JSON (Dual Format: Full Pack & Array)
// ============================================================

type ValidatedQuestionInsert = {
  orderIndex: number;
  section: string;
  isInstruction: boolean;
  difficulty: string | null;
  text: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: string;
  passage: string | null;
  audioUrl: string | null;
};

function validateAndNormalizeQuestionArray(
  rawItems: unknown[],
  startOrderIndex: number
): { ok: true; items: ValidatedQuestionInsert[] } | { ok: false; error: string } {
  if (rawItems.length === 0) {
    return { ok: false, error: "Array soal tidak boleh kosong." };
  }

  const normalized: ValidatedQuestionInsert[] = [];

  for (let i = 0; i < rawItems.length; i++) {
    const raw = rawItems[i];
    const rowLabel = `Item #${i + 1}`;

    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { ok: false, error: `${rowLabel}: harus berupa object JSON.` };
    }

    const obj = raw as Record<string, unknown>;

    const section =
      typeof obj.section === "string" ? obj.section.trim() : "";
    if (!section) {
      return {
        ok: false,
        error: `${rowLabel}: field "section" wajib diisi (string).`,
      };
    }

    const text = typeof obj.text === "string" ? obj.text.trim() : "";
    if (!text) {
      return {
        ok: false,
        error: `${rowLabel}: field "text" wajib diisi (string).`,
      };
    }

    const rawOptionA =
      typeof obj.optionA === "string" ? obj.optionA.trim() : "";
    const rawCorrectAnswer =
      typeof obj.correctAnswer === "string" ? obj.correctAnswer.trim() : undefined;

    const isInstruction = isInstructionCard({
      isInstruction:
        typeof obj.isInstruction === "boolean" ? obj.isInstruction : undefined,
      optionA: rawOptionA,
      correctAnswer: rawCorrectAnswer,
    });

    let optionA = rawOptionA;
    let optionB = typeof obj.optionB === "string" ? obj.optionB.trim() : "";
    let optionC = typeof obj.optionC === "string" ? obj.optionC.trim() : "";
    let optionD = typeof obj.optionD === "string" ? obj.optionD.trim() : "";
    let correctAnswer = rawCorrectAnswer ?? "";

    if (isInstruction) {
      optionA = optionA || "INSTRUCTION";
      optionB = optionB || "-";
      optionC = optionC || "-";
      optionD = optionD || "-";
      correctAnswer = correctAnswer || "-";
    } else {
      if (!optionA || !optionB || !optionC || !optionD) {
        return {
          ok: false,
          error: `${rowLabel} (${section}): field "optionA", "optionB", "optionC", dan "optionD" wajib diisi untuk soal reguler.`,
        };
      }
      if (!correctAnswer) {
        return {
          ok: false,
          error: `${rowLabel} (${section}): field "correctAnswer" wajib diisi.`,
        };
      }
      correctAnswer = correctAnswer.toUpperCase();
    }

    let orderIndex = startOrderIndex + i;
    if (obj.orderIndex !== undefined && obj.orderIndex !== null) {
      const parsedOrder = Number(obj.orderIndex);
      if (!Number.isInteger(parsedOrder) || parsedOrder < 1) {
        return {
          ok: false,
          error: `${rowLabel}: field "orderIndex" harus berupa bilangan bulat positif.`,
        };
      }
      orderIndex = parsedOrder;
    }

    const passage =
      typeof obj.passage === "string" && obj.passage.trim()
        ? obj.passage
        : null;
    const audioUrl =
      typeof obj.audioUrl === "string" && obj.audioUrl.trim()
        ? obj.audioUrl.trim()
        : null;
    const difficulty =
      typeof obj.difficulty === "string" && obj.difficulty.trim()
        ? obj.difficulty.trim()
        : null;

    normalized.push({
      orderIndex,
      section,
      isInstruction,
      difficulty,
      text,
      optionA,
      optionB,
      optionC,
      optionD,
      correctAnswer,
      passage,
      audioUrl,
    });
  }

  return { ok: true, items: normalized };
}

export async function importQuestionsFromJson(input: {
  jsonText: string;
  targetPackId?: string;
  mode?: "APPEND" | "REPLACE";
}): Promise<PackActionResult> {
  try {
    await requireAdmin();

    const trimmed = input.jsonText.trim();
    if (!trimmed) {
      return { success: false, error: "Konten JSON tidak boleh kosong." };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      return {
        success: false,
        error: `Format JSON tidak valid: ${
          err instanceof Error ? err.message : "Syntax error"
        }`,
      };
    }

    const mode = input.mode ?? "APPEND";

    // -------------------------------------------------------
    // KASUS A: Target packId sudah ditentukan (Import ke Paket Eksisting)
    // Mendukung array langsung [...] maupun object { questions: [...] }
    // -------------------------------------------------------
    if (input.targetPackId) {
      const targetPack = await prisma.questionPack.findUnique({
        where: { id: input.targetPackId },
        select: { id: true },
      });

      if (!targetPack) {
        return { success: false, error: "Paket soal tujuan tidak ditemukan." };
      }

      let rawQuestions: unknown[] | null = null;
      if (Array.isArray(parsed)) {
        rawQuestions = parsed;
      } else if (
        parsed &&
        typeof parsed === "object" &&
        "questions" in parsed &&
        Array.isArray((parsed as { questions?: unknown }).questions)
      ) {
        rawQuestions = (parsed as { questions: unknown[] }).questions;
      }

      if (!rawQuestions) {
        return {
          success: false,
          error:
            'Format JSON harus berupa array soal "[ { ... } ]" atau object dengan properti "questions": [ ... ].',
        };
      }

      let startOrderIndex = 1;
      if (mode === "APPEND") {
        const agg = await prisma.question.aggregate({
          where: { questionPackId: targetPack.id },
          _max: { orderIndex: true },
        });
        startOrderIndex = (agg._max.orderIndex ?? 0) + 1;
      }

      const validated = validateAndNormalizeQuestionArray(
        rawQuestions,
        startOrderIndex
      );
      if (!validated.ok) {
        return { success: false, error: validated.error };
      }

      await prisma.$transaction(async (tx) => {
        if (mode === "REPLACE") {
          await tx.question.deleteMany({
            where: { questionPackId: targetPack.id },
          });
        }

        await tx.question.createMany({
          data: validated.items.map((item) => ({
            questionPackId: targetPack.id,
            ...item,
          })),
        });
      });

      const regularCount = validated.items.filter((i) => !i.isInstruction).length;
      const instructionCount = validated.items.length - regularCount;

      revalidatePath("/admin/packs");
      revalidatePath(`/admin/packs/${targetPack.id}`);
      revalidatePath("/admin/dashboard");

      return {
        success: true,
        packId: targetPack.id,
        importedCount: validated.items.length,
        regularCount,
        instructionCount,
      };
    }

    // -------------------------------------------------------
    // KASUS B: Tidak ada targetPackId -> Buat Paket Baru + Soal Sekaligus
    // Format Lengkap: { packName, category?, scoringType?, description?, questions: [...] }
    // -------------------------------------------------------
    if (Array.isArray(parsed)) {
      return {
        success: false,
        error:
          'Format array soal "[...]" memerlukan paket tujuan. Buka halaman detail paket lalu klik "Import JSON ke Paket Ini", atau bungkus dengan format lengkap { "packName": "...", "questions": [...] }.',
      };
    }

    if (!parsed || typeof parsed !== "object") {
      return {
        success: false,
        error:
          'Format JSON tidak dikenali. Gunakan object lengkap { "packName", "category", "scoringType", "questions": [...] }.',
      };
    }

    const obj = parsed as Record<string, unknown>;
    const packName =
      typeof obj.packName === "string"
        ? obj.packName.trim()
        : typeof obj.name === "string"
        ? obj.name.trim()
        : "";

    if (!packName) {
      return {
        success: false,
        error: 'Field "packName" wajib diisi untuk membuat paket soal baru.',
      };
    }

    const category =
      typeof obj.category === "string" && obj.category.trim()
        ? obj.category.trim().toUpperCase()
        : "TOEFL_ITP";

    if (!VALID_CATEGORIES.has(category)) {
      return {
        success: false,
        error: `Nilai "category" tidak valid ("${category}"). Pilihan: TOEFL_ITP, PLACEMENT, KIDS_SD, TEENS_SMP, GENERAL, HOSPITALITY.`,
      };
    }

    const scoringType =
      typeof obj.scoringType === "string" && obj.scoringType.trim()
        ? obj.scoringType.trim().toUpperCase()
        : "ETS_TOEFL";

    if (!VALID_SCORING_TYPES.has(scoringType)) {
      return {
        success: false,
        error: `Nilai "scoringType" tidak valid ("${scoringType}"). Pilihan: ETS_TOEFL atau PERCENTAGE_LEVEL.`,
      };
    }

    const description =
      typeof obj.description === "string" && obj.description.trim()
        ? obj.description.trim()
        : null;

    if (!Array.isArray(obj.questions)) {
      return {
        success: false,
        error: 'Field "questions" wajib berupa array soal.',
      };
    }

    const validated = validateAndNormalizeQuestionArray(obj.questions, 1);
    if (!validated.ok) {
      return { success: false, error: validated.error };
    }

    const createdPack = await prisma.$transaction(async (tx) => {
      const pack = await tx.questionPack.create({
        data: {
          name: packName,
          description,
          category: category as PackCategoryValue,
          scoringType: scoringType as ScoringTypeValue,
        },
        select: { id: true },
      });

      await tx.question.createMany({
        data: validated.items.map((item) => ({
          questionPackId: pack.id,
          ...item,
        })),
      });

      return pack;
    });

    const regularCount = validated.items.filter((i) => !i.isInstruction).length;
    const instructionCount = validated.items.length - regularCount;

    revalidatePath("/admin/packs");
    revalidatePath("/admin/dashboard");

    return {
      success: true,
      packId: createdPack.id,
      importedCount: validated.items.length,
      regularCount,
      instructionCount,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    console.error("Import JSON error:", error);
    return { success: false, error: "Gagal mengimpor soal dari JSON." };
  }
}

// ============================================================
// 4. CRUD Soal Satuan
// ============================================================

export async function createQuestion(
  prevState: PackActionResult,
  formData: FormData
): Promise<PackActionResult> {
  try {
    await requireAdmin();

    const questionPackId = ((formData.get("questionPackId") as string) || "").trim();
    const section = ((formData.get("section") as string) || "").trim();
    const text = ((formData.get("text") as string) || "").trim();
    const isInstruction = formData.get("isInstruction") === "true";
    const difficulty = ((formData.get("difficulty") as string) || "").trim();
    const passage = ((formData.get("passage") as string) || "").trim();
    const audioUrl = ((formData.get("audioUrl") as string) || "").trim();
    const orderIndexStr = ((formData.get("orderIndex") as string) || "").trim();

    let optionA = ((formData.get("optionA") as string) || "").trim();
    let optionB = ((formData.get("optionB") as string) || "").trim();
    let optionC = ((formData.get("optionC") as string) || "").trim();
    let optionD = ((formData.get("optionD") as string) || "").trim();
    let correctAnswer = ((formData.get("correctAnswer") as string) || "").trim();

    if (!questionPackId || !section || !text) {
      return {
        success: false,
        error: "Section dan teks soal/instruksi wajib diisi.",
      };
    }

    if (isInstruction) {
      optionA = "INSTRUCTION";
      optionB = "-";
      optionC = "-";
      optionD = "-";
      correctAnswer = "-";
    } else {
      if (!optionA || !optionB || !optionC || !optionD || !correctAnswer) {
        return {
          success: false,
          error: "Pilihan A–D dan kunci jawaban wajib diisi untuk soal reguler.",
        };
      }
      correctAnswer = correctAnswer.toUpperCase();
    }

    let orderIndex: number;
    if (orderIndexStr) {
      orderIndex = parseInt(orderIndexStr, 10);
      if (Number.isNaN(orderIndex) || orderIndex < 1) {
        return {
          success: false,
          error: "Urutan (orderIndex) harus berupa angka positif.",
        };
      }
    } else {
      const agg = await prisma.question.aggregate({
        where: { questionPackId },
        _max: { orderIndex: true },
      });
      orderIndex = (agg._max.orderIndex ?? 0) + 1;
    }

    await prisma.question.create({
      data: {
        questionPackId,
        orderIndex,
        section,
        isInstruction,
        difficulty: difficulty || null,
        text,
        optionA,
        optionB,
        optionC,
        optionD,
        correctAnswer,
        passage: passage || null,
        audioUrl: audioUrl || null,
      },
    });

    revalidatePath(`/admin/packs/${questionPackId}`);
    revalidatePath("/admin/packs");
    revalidatePath("/admin/dashboard");
    return { success: true, packId: questionPackId };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "Gagal menambahkan soal baru." };
  }
}

export async function updateQuestion(
  prevState: PackActionResult,
  formData: FormData
): Promise<PackActionResult> {
  try {
    await requireAdmin();

    const id = ((formData.get("id") as string) || "").trim();
    const questionPackId = ((formData.get("questionPackId") as string) || "").trim();
    const section = ((formData.get("section") as string) || "").trim();
    const text = ((formData.get("text") as string) || "").trim();
    const isInstruction = formData.get("isInstruction") === "true";
    const difficulty = ((formData.get("difficulty") as string) || "").trim();
    const passage = ((formData.get("passage") as string) || "").trim();
    const audioUrl = ((formData.get("audioUrl") as string) || "").trim();
    const orderIndexStr = ((formData.get("orderIndex") as string) || "").trim();

    let optionA = ((formData.get("optionA") as string) || "").trim();
    let optionB = ((formData.get("optionB") as string) || "").trim();
    let optionC = ((formData.get("optionC") as string) || "").trim();
    let optionD = ((formData.get("optionD") as string) || "").trim();
    let correctAnswer = ((formData.get("correctAnswer") as string) || "").trim();

    if (!id || !questionPackId || !section || !text) {
      return {
        success: false,
        error: "Section dan teks soal/instruksi wajib diisi.",
      };
    }

    const orderIndex = parseInt(orderIndexStr, 10);
    if (Number.isNaN(orderIndex) || orderIndex < 1) {
      return {
        success: false,
        error: "Urutan (orderIndex) harus berupa angka positif.",
      };
    }

    if (isInstruction) {
      optionA = "INSTRUCTION";
      optionB = "-";
      optionC = "-";
      optionD = "-";
      correctAnswer = "-";
    } else {
      if (!optionA || !optionB || !optionC || !optionD || !correctAnswer) {
        return {
          success: false,
          error: "Pilihan A–D dan kunci jawaban wajib diisi untuk soal reguler.",
        };
      }
      correctAnswer = correctAnswer.toUpperCase();
    }

    await prisma.question.update({
      where: { id },
      data: {
        orderIndex,
        section,
        isInstruction,
        difficulty: difficulty || null,
        text,
        optionA,
        optionB,
        optionC,
        optionD,
        correctAnswer,
        passage: passage || null,
        audioUrl: audioUrl || null,
      },
    });

    revalidatePath(`/admin/packs/${questionPackId}`);
    revalidatePath("/admin/packs");
    return { success: true, packId: questionPackId };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "Gagal memperbarui soal." };
  }
}

export async function deleteQuestion(
  questionId: string,
  packId: string
): Promise<PackActionResult> {
  try {
    await requireAdmin();

    await prisma.question.delete({ where: { id: questionId } });

    revalidatePath(`/admin/packs/${packId}`);
    revalidatePath("/admin/packs");
    revalidatePath("/admin/dashboard");
    return { success: true, packId };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "Gagal menghapus soal." };
  }
}
