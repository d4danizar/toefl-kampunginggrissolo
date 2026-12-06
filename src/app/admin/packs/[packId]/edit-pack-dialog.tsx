"use client";

import { useActionState, useEffect, useState } from "react";
import {
  updateQuestionPack,
  type PackActionResult,
  type QuestionPackDetail,
} from "../actions";
import { PACK_CATEGORY_OPTIONS, SCORING_TYPE_OPTIONS } from "../constants";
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
import { Pencil } from "lucide-react";

const initialState: PackActionResult = { success: false };

export function EditPackDialog({ pack }: { pack: QuestionPackDetail }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, isPending] = useActionState(
    updateQuestionPack,
    initialState
  );

  useEffect(() => {
    if (state.success) {
      setOpen(false);
    }
  }, [state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <Pencil className="mr-1.5 h-3.5 w-3.5" />
        Edit Metadata
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Metadata Paket Soal</DialogTitle>
          <DialogDescription>
            Perbarui nama, deskripsi, kategori, atau tipe scoring paket ini.
          </DialogDescription>
        </DialogHeader>

        <form action={formAction} className="space-y-4">
          <input type="hidden" name="id" value={pack.id} />

          {state.error && (
            <div className="rounded-md bg-red-50 p-3 text-sm text-red-600 border border-red-200">
              {state.error}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="edit-pack-name">Nama Paket *</Label>
            <Input
              id="edit-pack-name"
              name="name"
              defaultValue={pack.name}
              required
              disabled={isPending}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-pack-desc">Deskripsi</Label>
            <Input
              id="edit-pack-desc"
              name="description"
              defaultValue={pack.description ?? ""}
              disabled={isPending}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="edit-pack-cat">Kategori *</Label>
              <select
                id="edit-pack-cat"
                name="category"
                defaultValue={pack.category}
                disabled={isPending}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {PACK_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-pack-scoring">Mode Scoring *</Label>
              <select
                id="edit-pack-scoring"
                name="scoringType"
                defaultValue={pack.scoringType}
                disabled={isPending}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {SCORING_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.shortLabel}
                  </option>
                ))}
              </select>
            </div>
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
              {isPending ? "Menyimpan..." : "Simpan Perubahan"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
