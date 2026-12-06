// ============================================================
// Dual Scoring Engine:
// 1. ETS_TOEFL (Skala TOEFL ITP 310–677 dengan penskalaan proporsional)
// 2. PERCENTAGE_LEVEL (Skor Persentase 0–100 + Recommended Level CEFR)
// ============================================================

export type ScoringType = "ETS_TOEFL" | "PERCENTAGE_LEVEL";

export type ToeflScore = {
  totalScore: number;
  listeningScore: number;
  structureScore: number;
  readingScore: number;
  listeningCorrect: number;
  structureCorrect: number;
  readingCorrect: number;
};

export type PercentageLevelScore = {
  totalScore: number; // 0 - 100
  correctTotal: number;
  totalQuestions: number;
  recommendedLevel: string;
};

export type GradableQuestion = {
  id: string;
  section: string;
  correctAnswer: string;
  isInstruction?: boolean;
};

export type AttemptGradeResult = {
  listeningScore: number;
  structureScore: number;
  readingScore: number;
  totalScore: number;
  recommendedLevel: string | null;
};

// Standar jumlah soal ETS TOEFL ITP per section
const STANDARD_LISTENING_QUESTIONS = 50;
const STANDARD_STRUCTURE_QUESTIONS = 40;
const STANDARD_READING_QUESTIONS = 50;

// Lookup table: index = jumlah benar (setelah penskalaan proporsional) → scaled score
const LISTENING_TABLE: number[] = [
  // 0-50 correct → scaled score
  24, 25, 26, 27, 28, 29, 30, 31, 32, 33, // 0-9
  34, 35, 35, 36, 37, 38, 38, 39, 40, 41, // 10-19
  41, 42, 43, 44, 44, 45, 46, 47, 47, 48, // 20-29
  49, 50, 51, 52, 52, 53, 54, 55, 56, 57, // 30-39
  57, 58, 59, 60, 61, 62, 63, 64, 65, 66, // 40-49
  68, // 50
];

const STRUCTURE_TABLE: number[] = [
  // 0-40 correct → scaled score
  20, 21, 22, 23, 25, 26, 27, 29, 31, 33, // 0-9
  35, 37, 38, 40, 41, 42, 43, 44, 45, 46, // 10-19
  47, 48, 49, 50, 51, 52, 53, 54, 55, 56, // 20-29
  57, 58, 59, 60, 61, 63, 64, 65, 66, 67, // 30-39
  68, // 40
];

const READING_TABLE: number[] = [
  // 0-50 correct → scaled score
  21, 22, 23, 23, 24, 25, 26, 27, 28, 29, // 0-9
  30, 31, 33, 34, 35, 36, 37, 38, 39, 40, // 10-19
  41, 42, 43, 44, 44, 45, 46, 47, 48, 48, // 20-29
  49, 50, 51, 52, 52, 53, 54, 55, 56, 56, // 30-39
  57, 58, 59, 60, 61, 62, 63, 64, 65, 66, // 40-49
  67, // 50
];

function scaleCorrectCount(
  correct: number,
  totalInSection: number | undefined,
  standardCount: number
): number {
  if (totalInSection === undefined || totalInSection <= 0) {
    return Math.max(0, Math.min(correct, standardCount));
  }

  // Jika jumlah soal pada section lebih sedikit dari standar ETS (mis. Reading 30/50),
  // lakukan penskalaan proporsional agar skor tetap fair terhadap tabel konversi ETS.
  if (totalInSection < standardCount) {
    return Math.round((correct / totalInSection) * standardCount);
  }

  return Math.max(0, Math.min(correct, standardCount));
}

function lookupScore(
  table: number[],
  scaledCorrect: number,
  maxQuestions: number
): number {
  const clamped = Math.max(0, Math.min(scaledCorrect, maxQuestions));
  return table[clamped] ?? table[table.length - 1];
}

export function calculateToeflScore(
  correctListening: number,
  correctStructure: number,
  correctReading: number,
  sectionTotals?: {
    listening?: number;
    structure?: number;
    reading?: number;
  }
): ToeflScore {
  const scaledListening = scaleCorrectCount(
    correctListening,
    sectionTotals?.listening,
    STANDARD_LISTENING_QUESTIONS
  );
  const scaledStructure = scaleCorrectCount(
    correctStructure,
    sectionTotals?.structure,
    STANDARD_STRUCTURE_QUESTIONS
  );
  const scaledReading = scaleCorrectCount(
    correctReading,
    sectionTotals?.reading,
    STANDARD_READING_QUESTIONS
  );

  const listeningScore = lookupScore(
    LISTENING_TABLE,
    scaledListening,
    STANDARD_LISTENING_QUESTIONS
  );
  const structureScore = lookupScore(
    STRUCTURE_TABLE,
    scaledStructure,
    STANDARD_STRUCTURE_QUESTIONS
  );
  const readingScore = lookupScore(
    READING_TABLE,
    scaledReading,
    STANDARD_READING_QUESTIONS
  );

  // Rumus TOEFL ITP: round(((L + S + R) × 10) / 3)
  const totalScore = Math.round(
    ((listeningScore + structureScore + readingScore) * 10) / 3
  );

  return {
    totalScore,
    listeningScore,
    structureScore,
    readingScore,
    listeningCorrect: correctListening,
    structureCorrect: correctStructure,
    readingCorrect: correctReading,
  };
}

export function getRecommendedLevel(percentage: number): string {
  if (percentage < 35) return "Beginner (A1)";
  if (percentage <= 54) return "Elementary (A2)";
  if (percentage <= 74) return "Pre-Intermediate (B1)";
  if (percentage <= 89) return "Intermediate (B1+ / B2)";
  return "Upper-Intermediate (B2+)";
}

export function calculatePercentageScore(
  correctTotal: number,
  totalQuestions: number
): PercentageLevelScore {
  const percentage =
    totalQuestions > 0 ? Math.round((correctTotal / totalQuestions) * 100) : 0;

  return {
    totalScore: percentage,
    correctTotal,
    totalQuestions,
    recommendedLevel: getRecommendedLevel(percentage),
  };
}

/**
 * Unified Dual Scoring entry point berdasarkan `scoringType` pada QuestionPack.
 * Otomatis mengabaikan kartu instruksi (`isInstruction: true`).
 */
export function gradeAttempt(
  scoringType: ScoringType,
  questions: GradableQuestion[],
  answers: Record<string, string>
): AttemptGradeResult {
  const regularQuestions = questions.filter((q) => !q.isInstruction);

  if (scoringType === "PERCENTAGE_LEVEL") {
    let correctTotal = 0;
    for (const q of regularQuestions) {
      if (answers[q.id] && answers[q.id] === q.correctAnswer) {
        correctTotal++;
      }
    }

    const result = calculatePercentageScore(
      correctTotal,
      regularQuestions.length
    );

    return {
      listeningScore: 0,
      structureScore: 0,
      readingScore: 0,
      totalScore: result.totalScore,
      recommendedLevel: result.recommendedLevel,
    };
  }

  // Mode ETS_TOEFL
  let correctListening = 0;
  let totalListening = 0;
  let correctStructure = 0;
  let totalStructure = 0;
  let correctReading = 0;
  let totalReading = 0;

  for (const q of regularQuestions) {
    const isCorrect = Boolean(answers[q.id] && answers[q.id] === q.correctAnswer);
    switch (q.section.toUpperCase()) {
      case "LISTENING":
        totalListening++;
        if (isCorrect) correctListening++;
        break;
      case "STRUCTURE":
        totalStructure++;
        if (isCorrect) correctStructure++;
        break;
      case "READING":
        totalReading++;
        if (isCorrect) correctReading++;
        break;
    }
  }

  const toefl = calculateToeflScore(
    correctListening,
    correctStructure,
    correctReading,
    {
      listening: totalListening,
      structure: totalStructure,
      reading: totalReading,
    }
  );

  return {
    listeningScore: toefl.listeningScore,
    structureScore: toefl.structureScore,
    readingScore: toefl.readingScore,
    totalScore: toefl.totalScore,
    recommendedLevel: null,
  };
}
