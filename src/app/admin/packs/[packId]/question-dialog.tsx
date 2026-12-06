"use client";

import { useActionState, useEffect, useState } from "react";
import {
  createQuestion,
  updateQuestion,
  type AdminQuestionItem,
  type PackActionResult,
} from "../actions";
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
import { Plus, Pencil } from "lucide-react";

const initialState: PackActionResult = { success: false };

interface QuestionDialogProps {
  packId: string;
  question?: AdminQuestionItem;
  suggestedOrderIndex?: number;
  existingSections?: string[];
}

export function QuestionDialog({
  packId,
  question,
  suggestedOrderIndex = 1,
  existingSections = [],
}: QuestionDialogProps) {
  const isEdit = Boolean(question);
  const [open, setOpen] = useState(false);
  const [isInstruction, setIsInstruction] = useState<boolean>(
    question?.isInstruction ?? false
  );

  const [state, formAction, isPending] = useActionState(
    isEdit ? updateQuestion : createQuestion,
    initialState
  );

  useEffect(() => {
    if (state.success) {
      setOpen(false);
    }
  }, [state]);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) {
          setIsInstruction(question?.isInstruction ?? false);
        }
      }}
    >
      <DialogTrigger
        render={
          isEdit ? (
            <Button variant="outline" size="sm" />
          ) : (
            <Button size="sm" />
          )
        }
      >
        {isEdit ? (
          <>
            <Pencil className="mr-1 h-3.5 w-3.5" />
            Edit
          </>
        ) : (
          <>
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah Soal
          </>
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEdit
              ? `Edit Item #${question?.orderIndex}`
              : "Tambah Soal / Kartu Instruksi Baru"}
          </DialogTitle>
          <DialogDescription>
            Atur urutan, section, teks soal, opsi jawaban, passage bacaan, atau URL audio.
          </DialogDescription>
        </DialogHeader>

        <form action={formAction} className="space-y-4">
          <input type="hidden" name="questionPackId" value={packId} />
          {question && <input type="hidden" name="id" value={question.id} />}
          <input
            type="hidden"
            name="isInstruction"
            value={isInstruction ? "true" : "false"}
          />

          {state.error && (
            <div className="rounded-md bg-red-50 p-3 text-sm text-red-600 border border-red-200">
              {state.error}
            </div>
          )}

          {/* Row 1: orderIndex, section, difficulty */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="q-order">Urutan (orderIndex) *</Label>
              <Input
                id="q-order"
                name="orderIndex"
                type="number"
                min={1}
                defaultValue={question?.orderIndex ?? suggestedOrderIndex}
                required
                disabled={isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="q-section">Section *</Label>
              <Input
                id="q-section"
                name="section"
                list="section-suggestions"
                defaultValue={
                  question?.section ?? existingSections[0] ?? "LISTENING"
                }
                placeholder="LISTENING / GRAMMAR / READING"
                required
                disabled={isPending}
              />
              <datalist id="section-suggestions">
                {Array.from(
                  new Set([
                    "LISTENING",
                    "STRUCTURE",
                    "READING",
                    "GRAMMAR",
                    "VOCABULARY",
                    ...existingSections,
                  ])
                ).map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="q-difficulty">Difficulty (Opsional)</Label>
              <Input
                id="q-difficulty"
                name="difficulty"
                defaultValue={question?.difficulty ?? ""}
                placeholder="Cth: A1, B1, B2"
                disabled={isPending}
              />
            </div>
          </div>

          {/* Toggle Kartu Instruksi */}
          <label className="flex items-center gap-2.5 rounded-md border bg-blue-50/50 border-blue-200 px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isInstruction}
              onChange={(e) => setIsInstruction(e.target.checked)}
              disabled={isPending}
              className="h-4 w-4 rounded border-gray-300"
            />
            <span className="text-sm text-blue-900">
              <strong>Kartu Instruksi (isInstruction)</strong> — tampil sebagai
              kotak petunjuk tanpa pilihan jawaban dan tidak dihitung sebagai nomor soal.
            </span>
          </label>

          {/* Teks Soal / Instruksi */}
          <div className="space-y-1.5">
            <Label htmlFor="q-text">
              {isInstruction ? "Teks Instruksi *" : "Teks Pertanyaan *"}
            </Label>
            <textarea
              id="q-text"
              name="text"
              rows={isInstruction ? 5 : 3}
              defaultValue={question?.text ?? ""}
              required
              disabled={isPending}
              placeholder={
                isInstruction
                  ? "**Part A**\nDirections: ..."
                  : "Tuliskan teks pertanyaan di sini..."
              }
              className="w-full rounded-md border border-input bg-transparent p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          {/* Opsi A-D & Kunci Jawaban (khusus soal reguler) */}
          {!isInstruction && (
            <div className="space-y-3 rounded-lg border bg-slate-50/70 p-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="q-optA">Opsi A *</Label>
                  <Input
                    id="q-optA"
                    name="optionA"
                    defaultValue={
                      question?.optionA === "INSTRUCTION"
                        ? ""
                        : question?.optionA ?? ""
                    }
                    required
                    disabled={isPending}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="q-optB">Opsi B *</Label>
                  <Input
                    id="q-optB"
                    name="optionB"
                    defaultValue={question?.optionB ?? ""}
                    required
                    disabled={isPending}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="q-optC">Opsi C *</Label>
                  <Input
                    id="q-optC"
                    name="optionC"
                    defaultValue={question?.optionC ?? ""}
                    required
                    disabled={isPending}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="q-optD">Opsi D *</Label>
                  <Input
                    id="q-optD"
                    name="optionD"
                    defaultValue={question?.optionD ?? ""}
                    required
                    disabled={isPending}
                  />
                </div>
              </div>

              <div className="space-y-1 max-w-[180px]">
                <Label htmlFor="q-correct">Kunci Jawaban *</Label>
                <select
                  id="q-correct"
                  name="correctAnswer"
                  defaultValue={
                    ["A", "B", "C", "D"].includes(question?.correctAnswer ?? "")
                      ? question?.correctAnswer
                      : "A"
                  }
                  disabled={isPending}
                  className="flex h-9 w-full rounded-md border border-input bg-white px-3 py-1 text-sm shadow-xs focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="A">A</option>
                  <option value="B">B</option>
                  <option value="C">C</option>
                  <option value="D">D</option>
                </select>
              </div>
            </div>
          )}

          {/* Audio URL */}
          <div className="space-y-1.5">
            <Label htmlFor="q-audio">Audio URL (Opsional — untuk Listening)</Label>
            <Input
              id="q-audio"
              name="audioUrl"
              type="url"
              defaultValue={question?.audioUrl ?? ""}
              placeholder="https://.../audio-listening.mp3"
              disabled={isPending}
            />
          </div>

          {/* Passage */}
          {!isInstruction && (
            <div className="space-y-1.5">
              <Label htmlFor="q-passage">
                Passage / Teks Bacaan (Opsional — untuk Reading)
              </Label>
              <textarea
                id="q-passage"
                name="passage"
                rows={4}
                defaultValue={question?.passage ?? ""}
                placeholder="Tempel teks bacaan Reading di sini jika ada..."
                disabled={isPending}
                className="w-full rounded-md border border-input bg-transparent p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          )}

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
              {isPending
                ? "Menyimpan..."
                : isEdit
                ? "Simpan Perubahan"
                : "Tambah Soal"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
