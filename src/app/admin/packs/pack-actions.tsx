"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { deleteQuestionPack, type QuestionPackSummary } from "./actions";
import { Button } from "@/components/ui/button";
import { Trash2, Eye } from "lucide-react";

export function PackActions({ pack }: { pack: QuestionPackSummary }) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string>("");

  function handleDelete() {
    setError("");
    if (
      !confirm(
        `Yakin ingin menghapus paket soal "${pack.name}" beserta seluruh ${pack.regularQuestionCount} soal di dalamnya?`
      )
    ) {
      return;
    }

    startTransition(async () => {
      const res = await deleteQuestionPack(pack.id);
      if (!res.success) {
        setError(res.error || "Gagal menghapus paket soal.");
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex items-center justify-end gap-2">
        <Link href={`/admin/packs/${pack.id}`}>
          <Button variant="outline" size="sm">
            <Eye className="mr-1.5 h-3.5 w-3.5" />
            Kelola Soal
          </Button>
        </Link>
        <Button
          variant="destructive"
          size="sm"
          onClick={handleDelete}
          disabled={isPending}
        >
          <Trash2 className="mr-1.5 h-3.5 w-3.5" />
          Hapus
        </Button>
      </div>
      {error && (
        <p className="text-xs text-red-600 text-right max-w-xs">{error}</p>
      )}
    </div>
  );
}
