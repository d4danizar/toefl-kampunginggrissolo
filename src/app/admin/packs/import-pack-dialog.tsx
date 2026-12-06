"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { importQuestionsFromJson } from "./actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Upload, FileJson } from "lucide-react";

interface ImportPackDialogProps {
  targetPackId?: string;
  targetPackName?: string;
  triggerLabel?: string;
  triggerVariant?: "default" | "outline";
}

const SAMPLE_FULL_PACK = `{
  "packName": "Placement Test General A1-B2",
  "category": "PLACEMENT",
  "scoringType": "PERCENTAGE_LEVEL",
  "description": "Paket tes penempatan level bahasa Inggris",
  "questions": [
    {
      "section": "GRAMMAR",
      "difficulty": "A1",
      "text": "She ___ to school every morning.",
      "optionA": "go",
      "optionB": "goes",
      "optionC": "going",
      "optionD": "gone",
      "correctAnswer": "B"
    }
  ]
}`;

const SAMPLE_ARRAY = `[
  {
    "section": "LISTENING",
    "isInstruction": true,
    "text": "**Part A**\\nListen carefully to the short conversation."
  },
  {
    "section": "LISTENING",
    "text": "What does the woman mean?",
    "optionA": "She agrees with him.",
    "optionB": "She is leaving now.",
    "optionC": "She needs more time.",
    "optionD": "She already finished.",
    "correctAnswer": "A",
    "audioUrl": "https://example.com/audio-1.mp3"
  }
]`;

export function ImportPackDialog({
  targetPackId,
  targetPackName,
  triggerLabel,
  triggerVariant = "default",
}: ImportPackDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [jsonText, setJsonText] = useState("");
  const [fileName, setFileName] = useState<string>("");
  const [mode, setMode] = useState<"APPEND" | "REPLACE">("APPEND");
  const [error, setError] = useState<string>("");
  const [successMsg, setSuccessMsg] = useState<string>("");
  const [isPending, startTransition] = useTransition();

  const isExistingPack = Boolean(targetPackId);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setError("");
    setSuccessMsg("");

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setJsonText(reader.result);
      }
    };
    reader.onerror = () => {
      setError("Gagal membaca file JSON.");
    };
    reader.readAsText(file);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!jsonText.trim()) {
      setError("Silakan upload file .json atau tempel teks JSON terlebih dahulu.");
      return;
    }

    if (
      isExistingPack &&
      mode === "REPLACE" &&
      !confirm(
        `Mode REPLACE akan MENGHAPUS seluruh soal lama di paket "${targetPackName}" dan menggantinya dengan soal dari JSON ini. Lanjutkan?`
      )
    ) {
      return;
    }

    startTransition(async () => {
      const res = await importQuestionsFromJson({
        jsonText,
        targetPackId,
        mode,
      });

      if (!res.success) {
        setError(res.error || "Gagal mengimpor JSON.");
        return;
      }

      setSuccessMsg(
        `Berhasil mengimpor ${res.importedCount} item (${res.regularCount} soal + ${res.instructionCount} kartu instruksi).`
      );
      setJsonText("");
      setFileName("");

      setTimeout(() => {
        setOpen(false);
        setSuccessMsg("");
        if (!isExistingPack && res.packId) {
          router.push(`/admin/packs/${res.packId}`);
        } else {
          router.refresh();
        }
      }, 800);
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) {
          setError("");
          setSuccessMsg("");
        }
      }}
    >
      <DialogTrigger render={<Button variant={triggerVariant} />}>
        <Upload className="mr-1.5 h-4 w-4" />
        {triggerLabel ??
          (isExistingPack ? "Import JSON ke Paket Ini" : "Import Paket JSON")}
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isExistingPack
              ? `Import Soal JSON ke "${targetPackName}"`
              : "Import Paket Soal Baru dari JSON"}
          </DialogTitle>
          <DialogDescription>
            {isExistingPack
              ? "Upload file .json atau tempel array soal [...] untuk ditambahkan atau mengganti isi paket ini."
              : "Upload file .json atau tempel JSON format paket lengkap { packName, category, scoringType, questions: [...] }."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-md bg-red-50 p-3 text-sm text-red-700 border border-red-200">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="rounded-md bg-green-50 p-3 text-sm text-green-700 border border-green-200">
              {successMsg}
            </div>
          )}

          {/* Mode APPEND / REPLACE khusus saat import ke paket eksisting */}
          {isExistingPack && (
            <div className="rounded-lg border bg-slate-50 p-3 space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Mode Import
              </Label>
              <div className="flex flex-col sm:flex-row gap-3">
                <label className="flex items-start gap-2 cursor-pointer text-sm flex-1 rounded-md border bg-white p-2.5">
                  <input
                    type="radio"
                    name="importMode"
                    value="APPEND"
                    checked={mode === "APPEND"}
                    onChange={() => setMode("APPEND")}
                    className="mt-1"
                  />
                  <span>
                    <strong className="block text-slate-900">
                      Append (Tambahkan)
                    </strong>
                    <span className="text-xs text-muted-foreground">
                      Tambahkan soal baru di akhir urutan soal yang sudah ada.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-2 cursor-pointer text-sm flex-1 rounded-md border bg-white p-2.5">
                  <input
                    type="radio"
                    name="importMode"
                    value="REPLACE"
                    checked={mode === "REPLACE"}
                    onChange={() => setMode("REPLACE")}
                    className="mt-1"
                  />
                  <span>
                    <strong className="block text-red-700">
                      Replace (Ganti Semua)
                    </strong>
                    <span className="text-xs text-muted-foreground">
                      Hapus semua soal lama di paket ini lalu ganti dengan JSON baru.
                    </span>
                  </span>
                </label>
              </div>
            </div>
          )}

          {/* File Picker */}
          <div className="space-y-1.5">
            <Label htmlFor="json-file-upload">Upload File (.json)</Label>
            <div className="flex items-center gap-3">
              <input
                id="json-file-upload"
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                disabled={isPending}
                className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border file:border-slate-200 file:bg-slate-50 file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-slate-100"
              />
              {fileName && (
                <span className="inline-flex items-center gap-1 text-xs text-blue-700 bg-blue-50 px-2 py-1 rounded border border-blue-200 shrink-0">
                  <FileJson className="h-3.5 w-3.5" />
                  {fileName}
                </span>
              )}
            </div>
          </div>

          {/* Paste Textarea */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="json-paste-area">Atau Tempel Teks JSON *</Label>
              <button
                type="button"
                onClick={() =>
                  setJsonText(isExistingPack ? SAMPLE_ARRAY : SAMPLE_FULL_PACK)
                }
                className="text-xs font-medium text-blue-600 hover:underline"
                disabled={isPending}
              >
                Isi Contoh JSON
              </button>
            </div>
            <textarea
              id="json-paste-area"
              rows={11}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              placeholder={isExistingPack ? SAMPLE_ARRAY : SAMPLE_FULL_PACK}
              disabled={isPending}
              className="w-full rounded-md border border-input bg-slate-50/60 p-3 font-mono text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <p className="text-xs text-muted-foreground">
              Catatan: Jika <code>orderIndex</code> tidak diisi, urutan di-generate
              otomatis. Kartu instruksi dapat ditandai dengan{" "}
              <code>&quot;isInstruction&quot;: true</code> atau{" "}
              <code>&quot;optionA&quot;: &quot;INSTRUCTION&quot;</code>.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Mengimpor..." : "Import Sekarang"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
