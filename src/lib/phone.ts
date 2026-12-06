/**
 * Normalisasi nomor WhatsApp / telepon Indonesia ke format standar `628...`.
 * - Menghapus seluruh karakter non-angka (spasi, tanda hubung, +, kurung, dll.)
 * - Menstandardisasi awalan `08...`, `8...`, `+628...`, atau `6208...` -> `628...`
 * - Memvalidasi panjang minimal 10 digit.
 */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");

  let normalized = digits;
  if (normalized.startsWith("620")) {
    normalized = "62" + normalized.slice(3);
  } else if (normalized.startsWith("0")) {
    normalized = "62" + normalized.slice(1);
  } else if (normalized.startsWith("8")) {
    normalized = "62" + normalized;
  }

  if (normalized.length < 10) {
    throw new Error("Nomor WhatsApp tidak valid. Masukkan minimal 10 digit angka.");
  }

  return normalized;
}

export function tryNormalizePhone(raw: string): {
  valid: boolean;
  phone: string;
  error?: string;
} {
  try {
    return { valid: true, phone: normalizePhone(raw) };
  } catch (error) {
    return {
      valid: false,
      phone: "",
      error:
        error instanceof Error
          ? error.message
          : "Format nomor WhatsApp tidak valid.",
    };
  }
}
