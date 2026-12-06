/**
 * Helper validasi waktu ujian sisi server (source of truth).
 */

export const SUBMIT_GRACE_PERIOD_MS = 30_000; // 30 detik toleransi latensi jaringan saat submit

export function getAttemptExpiresAt(
  startedAt: Date,
  durationMinutes: number
): Date {
  return new Date(startedAt.getTime() + durationMinutes * 60 * 1000);
}

export function isAttemptExpired(
  startedAt: Date,
  durationMinutes: number,
  now: Date = new Date(),
  gracePeriodMs: number = 0
): boolean {
  const expiresAtMs =
    startedAt.getTime() + durationMinutes * 60 * 1000 + gracePeriodMs;
  return now.getTime() > expiresAtMs;
}
