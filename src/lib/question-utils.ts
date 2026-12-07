// ============================================================
// Single Source of Truth: Deteksi Kartu Instruksi (Non-Soal)
// ============================================================

export interface InstructionCheckable {
  isInstruction?: boolean | null;
  optionA?: string | null;
  correctAnswer?: string | null;
}

/**
 * Mengembalikan `true` jika item adalah kartu instruksi / non-soal:
 * - `q.isInstruction === true`, ATAU
 * - `q.optionA?.trim().toUpperCase() === "INSTRUCTION"`, ATAU
 * - `q.correctAnswer` tersedia (string) dan bernilai `"-"` atau `""` (kosong).
 *
 * Catatan: Jika `correctAnswer` bernilai `undefined` (mis. `SafeQuestion` di sisi client
 * yang sengaja tidak menyertakan kunci jawaban), pemeriksaan `correctAnswer` dilewati
 * agar soal reguler di client tidak pernah salah diklasifikasikan sebagai instruksi.
 */
export function isInstructionCard(q: InstructionCheckable): boolean {
  if (q.isInstruction === true) {
    return true;
  }

  if (
    typeof q.optionA === "string" &&
    q.optionA.trim().toUpperCase() === "INSTRUCTION"
  ) {
    return true;
  }

  if (typeof q.correctAnswer === "string") {
    const trimmedAnswer = q.correctAnswer.trim();
    if (trimmedAnswer === "-" || trimmedAnswer === "") {
      return true;
    }
  }

  return false;
}

/**
 * Menyaring hanya soal riil (bukan kartu instruksi).
 */
export function filterRealQuestions<T extends InstructionCheckable>(
  questions: readonly T[]
): T[] {
  return questions.filter((q) => !isInstructionCard(q));
}
