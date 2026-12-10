"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  forceSubmitAttempt,
  reopenAttempt,
  resetAttempt,
  retryErpSync,
  type MonitoringAttemptRow,
} from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Eye, Send, RotateCcw, RefreshCw, Trash2, Clock } from "lucide-react";

function formatDurationMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  if (mins === 0) return `${secs} detik`;
  if (secs === 0) return `${mins} menit`;
  return `${mins} menit ${secs} detik`;
}

export function AttemptActions({ attempt }: { attempt: MonitoringAttemptRow }) {
  const [isPending, startTransition] = useTransition();
  const [reopenDialogOpen, setReopenDialogOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  const durationMinutes = attempt.durationMinutes || 115;

  // Kalkulasi otomatis waktu terpakai & sisa waktu dari startedAt -> submittedAt
  const timeCalculation = useMemo(() => {
    const totalMs = durationMinutes * 60 * 1000;
    const startedMs = new Date(attempt.startedAt).getTime();
    const submittedMs = attempt.submittedAt
      ? new Date(attempt.submittedAt).getTime()
      : null;

    const elapsedMs =
      submittedMs !== null ? Math.max(0, submittedMs - startedMs) : totalMs;
    const rawRemainingMs = Math.max(60_000, totalMs - elapsedMs);
    const defaultRemainingMinutes = Math.min(
      durationMinutes,
      Math.max(1, Math.round(rawRemainingMs / 60_000))
    );

    return {
      elapsedMs,
      defaultRemainingMinutes,
    };
  }, [attempt.startedAt, attempt.submittedAt, durationMinutes]);

  const [remainingMinutesInput, setRemainingMinutesInput] = useState<string>(
    String(timeCalculation.defaultRemainingMinutes)
  );
  const [reopenError, setReopenError] = useState<string>("");

  function handleOpenReopenDialog(nextOpen: boolean) {
    setReopenDialogOpen(nextOpen);
    if (nextOpen) {
      setRemainingMinutesInput(String(timeCalculation.defaultRemainingMinutes));
      setReopenError("");
    }
  }

  function handleConfirmReopen(e: React.FormEvent) {
    e.preventDefault();
    setReopenError("");
    setFeedback(null);

    const parsed = parseInt(remainingMinutesInput, 10);
    if (Number.isNaN(parsed) || parsed < 1 || parsed > durationMinutes) {
      setReopenError(
        `Masukkan sisa waktu antara 1 s/d ${durationMinutes} menit.`
      );
      return;
    }

    startTransition(async () => {
      const res = await reopenAttempt(attempt.id, parsed);
      if (!res.success) {
        setReopenError(res.error || "Gagal membuka kembali ujian.");
      } else {
        setReopenDialogOpen(false);
        setFeedback({
          type: "success",
          text: res.message || "Ujian berhasil dibuka kembali.",
        });
      }
    });
  }

  function handleForceSubmit() {
    setFeedback(null);
    if (
      !confirm(
        `Paksa submit ujian atas nama "${attempt.studentName}"? Jawaban terakhir yang tersimpan di database (${attempt.answeredCount}/${attempt.totalQuestions} soal) akan langsung dinilai.`
      )
    ) {
      return;
    }

    startTransition(async () => {
      const res = await forceSubmitAttempt(attempt.id);
      if (!res.success) {
        setFeedback({ type: "error", text: res.error || "Gagal force submit." });
      }
    });
  }

  function handleReset() {
    setFeedback(null);
    if (
      !confirm(
        `Yakin ingin MERESET & MENGHAPUS data ujian "${attempt.studentName}" pada sesi "${attempt.sessionTitle}"? Peserta akan bisa mengerjakan ulang dari awal dan skor lama akan hilang permanen.`
      )
    ) {
      return;
    }

    startTransition(async () => {
      const res = await resetAttempt(attempt.id);
      if (!res.success) {
        setFeedback({
          type: "error",
          text: res.error || "Gagal mereset attempt.",
        });
      }
    });
  }

  function handleRetrySync() {
    setFeedback(null);
    startTransition(async () => {
      const res = await retryErpSync(attempt.id);
      if (!res.success) {
        setFeedback({ type: "error", text: res.error || "Sync ERP gagal." });
      } else {
        setFeedback({ type: "success", text: "Tersinkron ke ERP!" });
      }
    });
  }

  const canRetryErp =
    attempt.status === "COMPLETED" &&
    Boolean(attempt.erpStudentId) &&
    (attempt.erpSyncStatus === "FAILED" || attempt.erpSyncStatus === "PENDING");

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        {attempt.status === "COMPLETED" ? (
          <>
            <Link href={`/result/${attempt.id}`}>
              <Button variant="outline" size="sm">
                <Eye className="mr-1 h-3.5 w-3.5" />
                Detail
              </Button>
            </Link>

            {/* Tombol & Dialog Undo Submit / Buka Kembali Ujian */}
            <Dialog
              open={reopenDialogOpen}
              onOpenChange={handleOpenReopenDialog}
            >
              <DialogTrigger
                render={
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isPending}
                    className="text-amber-700 border-amber-300 hover:bg-amber-50"
                  />
                }
              >
                <RotateCcw className="mr-1 h-3.5 w-3.5" />
                Undo Submit
              </DialogTrigger>
              <DialogContent className="sm:max-w-md text-left">
                <DialogHeader>
                  <DialogTitle>Undo Submit / Buka Kembali Ujian</DialogTitle>
                  <DialogDescription>
                    Buka kembali sesi ujian untuk{" "}
                    <strong>{attempt.studentName}</strong> ({attempt.sessionTitle}
                    ). Seluruh{" "}
                    <strong>
                      {attempt.answeredCount}/{attempt.totalQuestions} jawaban
                    </strong>{" "}
                    sebelumnya tetap utuh dan tidak dihapus.
                  </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleConfirmReopen} className="space-y-4">
                  {/* Ringkasan Kalkulasi Waktu */}
                  <div className="rounded-lg border bg-amber-50/70 border-amber-200 p-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-amber-900/80">Durasi Sesi</span>
                      <span className="font-semibold text-amber-950">
                        {durationMinutes} menit
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-amber-900/80">
                        Waktu Terpakai Sebelumnya
                      </span>
                      <span className="font-semibold text-amber-950">
                        {formatDurationMs(timeCalculation.elapsedMs)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-amber-200 pt-1.5">
                      <span className="font-medium text-amber-900">
                        Sisa Waktu Otomatis
                      </span>
                      <span className="font-bold text-amber-950">
                        {timeCalculation.defaultRemainingMinutes} menit
                      </span>
                    </div>
                  </div>

                  {/* Input Override Sisa Waktu */}
                  <div className="space-y-1.5">
                    <Label htmlFor={`remaining-${attempt.id}`}>
                      Sisa Waktu Diberikan (Menit) *
                    </Label>
                    <Input
                      id={`remaining-${attempt.id}`}
                      type="number"
                      min={1}
                      max={durationMinutes}
                      value={remainingMinutesInput}
                      onChange={(e) => setRemainingMinutesInput(e.target.value)}
                      required
                      disabled={isPending}
                    />
                    <p className="text-xs text-muted-foreground flex items-start gap-1.5">
                      <Clock className="h-3.5 w-3.5 shrink-0 mt-0.5 text-blue-600" />
                      <span>
                        Timer baru akan mulai berjalan saat peserta masuk
                        kembali ke halaman ujian.
                      </span>
                    </p>
                  </div>

                  {reopenError && (
                    <div className="rounded-md bg-red-50 p-2.5 text-xs text-red-600 border border-red-200">
                      {reopenError}
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setReopenDialogOpen(false)}
                      disabled={isPending}
                    >
                      Batal
                    </Button>
                    <Button
                      type="submit"
                      disabled={isPending}
                      className="bg-amber-600 hover:bg-amber-700 text-white"
                    >
                      {isPending ? "Memproses..." : "Ya, Buka Kembali Ujian"}
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={handleForceSubmit}
            disabled={isPending}
            className="text-amber-700 border-amber-300 hover:bg-amber-50"
          >
            <Send className="mr-1 h-3.5 w-3.5" />
            Force Submit
          </Button>
        )}

        {canRetryErp && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleRetrySync}
            disabled={isPending}
            className="text-blue-700 border-blue-200 hover:bg-blue-50"
          >
            <RefreshCw className="mr-1 h-3.5 w-3.5" />
            Sync ERP
          </Button>
        )}

        <Button
          variant="destructive"
          size="sm"
          onClick={handleReset}
          disabled={isPending}
          title="Reset attempt agar peserta dapat mengulang dari awal"
        >
          <Trash2 className="mr-1 h-3.5 w-3.5" />
          Reset
        </Button>
      </div>

      {feedback && (
        <p
          className={`text-[11px] max-w-[240px] text-right ${
            feedback.type === "error" ? "text-red-600" : "text-green-600"
          }`}
        >
          {feedback.text}
        </p>
      )}
    </div>
  );
}
