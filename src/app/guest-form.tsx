"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  validateExamToken,
  registerGuestUser,
  startOrResumeGuestAttempt,
  type ValidatedExamSession,
} from "./guest-actions";
import { tryNormalizePhone } from "@/lib/phone";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";

export function GuestForm() {
  const [step, setStep] = useState<1 | 2>(1);
  const [token, setToken] = useState("");
  const [verifiedSession, setVerifiedSession] =
    useState<ValidatedExamSession | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [extraValues, setExtraValues] = useState<Record<string, string>>({});

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  // -------------------------------------------------------
  // Langkah 1: Validasi Kode Token Sesi
  // -------------------------------------------------------
  async function handleValidateToken(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const trimmedToken = token.trim().toUpperCase();
    if (!trimmedToken) {
      setError("Masukkan kode token sesi terlebih dahulu.");
      return;
    }

    setIsLoading(true);
    const res = await validateExamToken(trimmedToken);
    setIsLoading(false);

    if (!res.success || !res.session) {
      setError(res.error || "Kode token tidak valid.");
      return;
    }

    setToken(trimmedToken);
    setVerifiedSession(res.session);
    setExtraValues({});
    setStep(2);
  }

  // -------------------------------------------------------
  // Langkah 2: Identitas Peserta + Form Dinamis -> Mulai / Resume
  // -------------------------------------------------------
  async function handleStartExam(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!verifiedSession) {
      setStep(1);
      return;
    }

    if (!name.trim() || !phone.trim()) {
      setError("Nama Lengkap dan Nomor WhatsApp wajib diisi.");
      return;
    }

    const phoneCheck = tryNormalizePhone(phone);
    if (!phoneCheck.valid) {
      setError(phoneCheck.error || "Format nomor WhatsApp tidak valid.");
      return;
    }

    for (const field of verifiedSession.extraFields) {
      if (field.required && !extraValues[field.key]?.trim()) {
        setError(`Kolom "${field.label}" wajib diisi.`);
        return;
      }
    }

    setIsLoading(true);

    // 1. Daftarkan / perbarui profil peserta dengan WA terstandarisasi
    const regRes = await registerGuestUser(name.trim(), phoneCheck.phone);
    if (!regRes.success || !regRes.email || !regRes.password) {
      setError(regRes.error || "Gagal memproses identitas peserta.");
      setIsLoading(false);
      return;
    }

    // 2. Autentikasi NextAuth (silently) sebelum menyentuh TestAttempt
    const signInRes = await signIn("credentials", {
      email: regRes.email,
      password: regRes.password,
      redirect: false,
    });

    if (signInRes?.error) {
      setError("Gagal masuk ke sistem ujian.");
      setIsLoading(false);
      return;
    }

    // 3. Mulai atau lanjutkan TestAttempt (dilindungi auth() di server)
    const attemptRes = await startOrResumeGuestAttempt({
      token,
      participantMeta: extraValues,
    });

    if (!attemptRes.success || !attemptRes.redirectTo) {
      setError(attemptRes.error || "Gagal menyiapkan sesi ujian.");
      setIsLoading(false);
      return;
    }

    // 4. Arahkan ke /test/[attemptId] (IN_PROGRESS) atau /result/[attemptId] (COMPLETED)
    router.push(attemptRes.redirectTo);
  }

  // -------------------------------------------------------
  // Render Step 1: Input Token Sesi
  // -------------------------------------------------------
  if (step === 1) {
    return (
      <form
        onSubmit={handleValidateToken}
        className="bg-white p-6 rounded-xl shadow-sm border space-y-4 max-w-sm mx-auto mt-8 text-left"
      >
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
            Langkah 1 dari 2
          </p>
          <h2 className="text-lg font-bold text-slate-900">
            Masukkan Kode Token Sesi
          </h2>
          <p className="text-xs text-slate-500">
            Dapatkan kode akses sesi dari admin atau pengawas ujian Anda.
          </p>
        </div>

        {error && (
          <div className="p-3 bg-red-50 text-red-600 rounded-md text-sm border border-red-200">
            {error}
          </div>
        )}

        <div>
          <label
            htmlFor="access-token"
            className="block text-sm font-medium text-slate-700 mb-1"
          >
            Kode Token Sesi *
          </label>
          <input
            id="access-token"
            type="text"
            required
            value={token}
            onChange={(e) => setToken(e.target.value.toUpperCase())}
            className="w-full px-4 py-2.5 border rounded-md font-mono uppercase tracking-wider text-center text-base focus:ring-2 focus:ring-blue-500 outline-none"
            placeholder="CTH: TF-SEED99"
            autoComplete="off"
            disabled={isLoading}
          />
        </div>

        <Button
          type="submit"
          className="w-full text-base h-11"
          disabled={isLoading}
        >
          {isLoading ? "Memeriksa Token..." : "Lanjutkan"}
        </Button>
      </form>
    );
  }

  // -------------------------------------------------------
  // Render Step 2: Identitas + Field Dinamis Mitra
  // -------------------------------------------------------
  return (
    <form
      onSubmit={handleStartExam}
      className="bg-white p-6 rounded-xl shadow-sm border space-y-4 max-w-sm mx-auto mt-8 text-left"
    >
      {/* Info Sesi Terverifikasi */}
      {verifiedSession && (
        <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                Langkah 2 dari 2 • Sesi Terverifikasi
              </p>
              <p className="text-sm font-bold text-slate-900">
                {verifiedSession.title}
              </p>
              {verifiedSession.partnerName && (
                <p className="text-xs text-slate-600">
                  {verifiedSession.partnerName}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setStep(1);
                setError("");
              }}
              className="text-xs font-medium text-blue-700 hover:underline shrink-0"
              disabled={isLoading}
            >
              Ganti Kode
            </button>
          </div>
          <p className="text-xs text-blue-800/80">
            Token: <span className="font-mono font-semibold">{token}</span> •
            Durasi: {verifiedSession.durationMinutes} menit
          </p>
        </div>
      )}

      {error && (
        <div className="p-3 bg-red-50 text-red-600 rounded-md text-sm border border-red-200">
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor="guest-name"
          className="block text-sm font-medium text-slate-700 mb-1"
        >
          Nama Lengkap *
        </label>
        <input
          id="guest-name"
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full px-4 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 outline-none"
          placeholder="Cth: Budi Santoso"
          disabled={isLoading}
        />
      </div>

      <div>
        <label
          htmlFor="guest-phone"
          className="block text-sm font-medium text-slate-700 mb-1"
        >
          No. WhatsApp *
        </label>
        <input
          id="guest-phone"
          type="tel"
          required
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="w-full px-4 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 outline-none"
          placeholder="Cth: 08123456789"
          disabled={isLoading}
        />
        <p className="mt-1 text-xs text-slate-500">
          Gunakan nomor WA yang sama jika ingin melanjutkan ujian yang terputus.
        </p>
      </div>

      {/* Field Tambahan Dinamis dari extraFieldsConfig */}
      {verifiedSession?.extraFields.map((field) => (
        <div key={field.key}>
          <label
            htmlFor={`extra-${field.key}`}
            className="block text-sm font-medium text-slate-700 mb-1"
          >
            {field.label} {field.required ? "*" : ""}
          </label>
          <input
            id={`extra-${field.key}`}
            type="text"
            required={field.required}
            value={extraValues[field.key] ?? ""}
            onChange={(e) =>
              setExtraValues((prev) => ({
                ...prev,
                [field.key]: e.target.value,
              }))
            }
            className="w-full px-4 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 outline-none"
            placeholder={field.placeholder}
            disabled={isLoading}
          />
        </div>
      ))}

      <Button
        type="submit"
        className="w-full text-base h-11 mt-2"
        disabled={isLoading}
      >
        {isLoading ? "Menyiapkan Ujian..." : "Mulai Ujian Sekarang"}
      </Button>
    </form>
  );
}
