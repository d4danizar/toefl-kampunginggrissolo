import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import bcrypt from "bcrypt";
import { readFileSync } from "fs";
import { join } from "path";
import { isInstructionCard, filterRealQuestions } from "../src/lib/question-utils";

// ============================================================
// Prisma Client Setup (standalone — tidak pakai @/lib/prisma)
// ============================================================

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL || "";
const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

// ============================================================
// Types
// ============================================================

type QuestionData = {
  section: string;
  text: string;
  passage?: string | null;
  audioUrl?: string | null;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: string;
  difficulty?: string | null;
};

// ============================================================
// Seed (100% Idempotent)
// ============================================================

async function main() {
  console.log("🌱 Mulai seeding database (idempotent)...\n");

  // -------------------------------------------------------
  // 1. Buat / Pastikan Admin User
  // -------------------------------------------------------
  const adminEmail = "admin@email.com";
  const adminPassword = "password123";
  const hashedPassword = await bcrypt.hash(adminPassword, 10);

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      name: "Administrator",
      email: adminEmail,
      password: hashedPassword,
      role: "ADMIN",
      institution: "TOEFL CBT Admin",
    },
  });
  console.log(`✅ Admin user: ${admin.email} (role: ${admin.role})`);

  // -------------------------------------------------------
  // 1.5. Buat / Pastikan Dummy Student User
  // -------------------------------------------------------
  const studentEmail = "student@email.com";
  const studentPassword = "password123";
  const hashedStudentPassword = await bcrypt.hash(studentPassword, 10);

  const student = await prisma.user.upsert({
    where: { email: studentEmail },
    update: {},
    create: {
      name: "Peserta Simulasi",
      email: studentEmail,
      password: hashedStudentPassword,
      role: "USER",
      institution: "Universitas Simulasi",
    },
  });
  console.log(`✅ Student user: ${student.email} (role: ${student.role})`);

  // -------------------------------------------------------
  // 2. Pastikan QuestionPack Default Ada (Idempotent)
  // -------------------------------------------------------
  const defaultPackName = "Longman TOEFL ITP - Paket 1";

  let questionPack = await prisma.questionPack.findFirst({
    where: { name: defaultPackName },
  });

  if (!questionPack) {
    questionPack = await prisma.questionPack.create({
      data: {
        name: defaultPackName,
        description:
          "Paket soal simulasi TOEFL ITP standar buku Longman (Listening, Structure, Reading).",
        category: "TOEFL_ITP",
        scoringType: "ETS_TOEFL",
      },
    });
    console.log(`✅ QuestionPack dibuat: "${questionPack.name}" (ID: ${questionPack.id})`);
  } else {
    console.log(`ℹ️  QuestionPack sudah ada: "${questionPack.name}" (ID: ${questionPack.id})`);
  }

  // -------------------------------------------------------
  // 3. Insert Soal dari JSON HANYA Jika Pack Masih Kosong
  // -------------------------------------------------------
  const existingQuestionCount = await prisma.question.count({
    where: { questionPackId: questionPack.id },
  });

  if (existingQuestionCount === 0) {
    const templatePath = join(__dirname, "..", "src", "data", "longman-template.json");
    const rawData = readFileSync(templatePath, "utf-8");
    const questions: QuestionData[] = JSON.parse(rawData);

    await prisma.question.createMany({
      data: questions.map((q, index) => ({
        questionPackId: questionPack.id,
        orderIndex: index + 1,
        section: q.section,
        isInstruction: isInstructionCard(q),
        text: q.text,
        passage: q.passage ?? null,
        audioUrl: q.audioUrl ?? null,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        correctAnswer: q.correctAnswer,
        difficulty: q.difficulty ?? null,
      })),
    });

    const regularQuestions = filterRealQuestions(questions);
    console.log(
      `✅ ${questions.length} item berhasil di-insert (${regularQuestions.length} soal + ${questions.length - regularQuestions.length} kartu instruksi)`
    );
    console.log(
      `   - Listening: ${regularQuestions.filter((q) => q.section === "LISTENING").length} soal`
    );
    console.log(
      `   - Structure: ${regularQuestions.filter((q) => q.section === "STRUCTURE").length} soal`
    );
    console.log(
      `   - Reading:   ${regularQuestions.filter((q) => q.section === "READING").length} soal`
    );
  } else {
    console.log(
      `⏭️  Lewati insert soal: QuestionPack sudah memiliki ${existingQuestionCount} item.`
    );
  }

  // -------------------------------------------------------
  // 4. Upsert ExamSession Contoh Berdasarkan accessToken
  // -------------------------------------------------------
  const now = new Date();
  const oneMonthLater = new Date(now);
  oneMonthLater.setMonth(oneMonthLater.getMonth() + 1);

  const examSession = await prisma.examSession.upsert({
    where: { accessToken: "TF-SEED99" },
    update: {},
    create: {
      title: "TOEFL Longman Simulation",
      accessToken: "TF-SEED99",
      isActive: true,
      durationMinutes: 115,
      startDate: now,
      endDate: oneMonthLater,
      audienceType: "NON_REGULAR_PARTNER",
      partnerName: "Simulasi Internal",
      questionPackId: questionPack.id,
    },
  });

  console.log(
    `✅ ExamSession: "${examSession.title}" (Token: ${examSession.accessToken}, Pack: ${questionPack.name})`
  );

  console.log("\n🎉 Seeding selesai!");
  console.log(`\n📋 Kredensial Admin:`);
  console.log(`   Email:    ${adminEmail}`);
  console.log(`   Password: ${adminPassword}`);
  console.log(`\n🎓 Kredensial Peserta:`);
  console.log(`   Email:    ${studentEmail}`);
  console.log(`   Password: ${studentPassword}`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error("❌ Error saat seeding:", e);
    await prisma.$disconnect();
    process.exit(1);
  });
