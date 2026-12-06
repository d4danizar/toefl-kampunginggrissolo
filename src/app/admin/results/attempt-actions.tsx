"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  forceSubmitAttempt,
  resetAttempt,
  retryErpSync,
  type MonitoringAttemptRow,
} from "./actions";
import { Button } from "@/components/ui/button";
import { Eye, Send, RotateCcw, RefreshCw } from "lucide-react";

export function AttemptActions({ attempt }: { attempt: MonitoringAttemptRow }) {
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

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
        setFeedback({ type: "error", text: res.error || "Gagal mereset attempt." });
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
          <Link href={`/result/${attempt.id}`}>
            <Button variant="outline" size="sm">
              <Eye className="mr-1 h-3.5 w-3.5" />
              Detail
            </Button>
          </Link>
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
          title="Reset attempt agar peserta dapat mengulang"
        >
          <RotateCcw className="mr-1 h-3.5 w-3.5" />
          Reset
        </Button>
      </div>

      {feedback && (
        <p
          className={`text-[11px] max-w-[220px] text-right ${
            feedback.type === "error" ? "text-red-600" : "text-green-600"
          }`}
        >
          {feedback.text}
        </p>
      )}
    </div>
  );
}
