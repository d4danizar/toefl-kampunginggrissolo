"use client";

import { useActionState, useEffect, useState } from "react";
import { createQuestionPack, type PackActionResult } from "./actions";
import { PACK_CATEGORY_OPTIONS, SCORING_TYPE_OPTIONS } from "./constants";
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
import { Plus } from "lucide-react";

const initialState: PackActionResult = { success: false };

export function CreatePackDialog() {
  const [open, setOpen] = useState(false);
  const [state, formAction, isPending] = useActionState(
    createQuestionPack,
    initialState
  );

  useEffect(() => {
    if (state.success) {
      setOpen(false);
    }
  }, [state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        <Plus className="mr-1.5 h-4 w-4" />
        Buat Paket Kosong
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Buat Paket Soal Baru</DialogTitle>
          <DialogDescription>
            Buat wadah paket soal kosong, lalu tambahkan soal secara manual atau
            import JSON.
          </DialogDescription>
        </DialogHeader>

        <form action={formAction} className="space-y-4">
          {state.error && (
            <div className="rounded-md bg-red-50 p-3 text-sm text-red-600 border border-red-200">
              {state.error}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="pack-name">Nama Paket Soal *</Label>
            <Input
              id="pack-name"
              name="name"
              placeholder="Cth: Longman TOEFL ITP - Paket 2"
              required
              disabled={isPending}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="pack-desc">Deskripsi</Label>
            <Input
              id="pack-desc"
              name="description"
              placeholder="Keterangan singkat tentang paket soal"
              disabled={isPending}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="pack-category">Kategori *</Label>
              <select
                id="pack-category"
                name="category"
                defaultValue="TOEFL_ITP"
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
              <Label htmlFor="pack-scoring">Mode Scoring *</Label>
              <select
                id="pack-scoring"
                name="scoringType"
                defaultValue="ETS_TOEFL"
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
              {isPending ? "Menyimpan..." : "Buat Paket"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
