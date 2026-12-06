"use client";

import { useActionState, useEffect, useState } from "react";
import {
  createBatch,
  type ActionResult,
  type QuestionPackOption,
} from "../actions";
import {
  AUDIENCE_TYPE_OPTIONS,
  EXTRA_FIELD_OPTIONS,
} from "../session-constants";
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

const initialState: ActionResult = { success: false };

export function CreateBatchDialog({ packs }: { packs: QuestionPackOption[] }) {
  const [open, setOpen] = useState(false);
  const [accessToken, setAccessToken] = useState("");
  const [state, formAction, isPending] = useActionState(
    createBatch,
    initialState
  );

  useEffect(() => {
    if (state.success) {
      setOpen(false);
      setAccessToken("");
    }
  }, [state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <Plus className="mr-1.5 h-4 w-4" />
        Buat Sesi Baru
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Buat Sesi Ujian Baru</DialogTitle>
          <DialogDescription>
            Tautkan sesi ke paket soal, atur kode token, tipe audiens, jadwal,
            jam operasional WIB, dan form tambahan mitra.
          </DialogDescription>
        </DialogHeader>

        {packs.length === 0 ? (
          <div className="rounded-md bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800">
            Belum ada Paket Soal di Bank Soal. Buat atau import paket soal di
            menu <strong>Bank Soal (Paket)</strong> terlebih dahulu.
          </div>
        ) : (
          <form action={formAction} className="space-y-4">
            {state.error && (
              <div className="rounded-md bg-red-50 p-3 text-sm text-red-600 border border-red-200">
                {state.error}
              </div>
            )}

            {/* Paket Soal */}
            <div className="space-y-1.5">
              <Label htmlFor="create-pack">Paket Soal *</Label>
              <select
                id="create-pack"
                name="questionPackId"
                required
                defaultValue={packs[0]?.id ?? ""}
                disabled={isPending}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {packs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.regularQuestionCount} soal)
                  </option>
                ))}
              </select>
            </div>

            {/* Judul Sesi */}
            <div className="space-y-1.5">
              <Label htmlFor="create-title">Judul Sesi *</Label>
              <Input
                id="create-title"
                name="title"
                placeholder="Cth: TOEFL Prediction SMAN 1 Surakarta"
                required
                disabled={isPending}
              />
            </div>

            {/* Kode Token & Durasi */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="create-token">
                  Kode Token (Kosongkan untuk Auto)
                </Label>
                <Input
                  id="create-token"
                  name="accessToken"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value.toUpperCase())}
                  placeholder="Cth: SMAN1-2026"
                  className="font-mono uppercase"
                  autoComplete="off"
                  disabled={isPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="create-duration">Durasi Ujian (Menit) *</Label>
                <Input
                  id="create-duration"
                  name="durationMinutes"
                  type="number"
                  min={1}
                  defaultValue={115}
                  required
                  disabled={isPending}
                />
              </div>
            </div>

            {/* Tipe Audiens & Nama Mitra */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="create-audience">Tipe Audiens *</Label>
                <select
                  id="create-audience"
                  name="audienceType"
                  defaultValue="NON_REGULAR_PARTNER"
                  disabled={isPending}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  {AUDIENCE_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.shortLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="create-partner">Nama Mitra (Opsional)</Label>
                <Input
                  id="create-partner"
                  name="partnerName"
                  placeholder="Cth: SMAN 1 Surakarta / Hotel Alila"
                  disabled={isPending}
                />
              </div>
            </div>

            {/* Tanggal Mulai & Selesai (Opsional) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="create-start">Tanggal Mulai (Opsional)</Label>
                <Input
                  id="create-start"
                  name="startDate"
                  type="datetime-local"
                  disabled={isPending}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="create-end">Tanggal Selesai (Opsional)</Label>
                <Input
                  id="create-end"
                  name="endDate"
                  type="datetime-local"
                  disabled={isPending}
                />
              </div>
            </div>

            {/* Kunci Jam Harian WIB */}
            <div className="rounded-lg border bg-slate-50/70 p-3 space-y-2">
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Kunci Jam Harian WIB (Opsional)
                </Label>
                <p className="text-xs text-muted-foreground">
                  Kosongkan jika sesi dapat diakses kapan saja. Cocok untuk
                  Placement Test Regular (mis. 16:30–18:00 WIB).
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <Label htmlFor="create-win-start" className="text-xs">
                    Jam Buka (WIB)
                  </Label>
                  <Input
                    id="create-win-start"
                    name="dailyWindowStart"
                    type="time"
                    disabled={isPending}
                    className="bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="create-win-end" className="text-xs">
                    Jam Tutup (WIB)
                  </Label>
                  <Input
                    id="create-win-end"
                    name="dailyWindowEnd"
                    type="time"
                    disabled={isPending}
                    className="bg-white"
                  />
                </div>
              </div>
            </div>

            {/* Form Dinamis Mitra (extraFieldsConfig) */}
            <div className="rounded-lg border bg-slate-50/70 p-3 space-y-2">
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Field Tambahan Form Peserta (Opsional)
                </Label>
                <p className="text-xs text-muted-foreground">
                  Centang kolom tambahan yang wajib diisi peserta setelah
                  memasukkan kode token sesi ini.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {EXTRA_FIELD_OPTIONS.map((field) => (
                  <label
                    key={field.key}
                    className="flex items-center gap-2 rounded-md border bg-white px-3 py-2 text-sm cursor-pointer hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      name="extraFields"
                      value={field.key}
                      disabled={isPending}
                      className="h-4 w-4 rounded border-gray-300"
                    />
                    <span>{field.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Status Aktif */}
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                name="isActive"
                defaultChecked
                disabled={isPending}
                className="h-4 w-4 rounded border-gray-300"
              />
              <span>Aktifkan sesi segera setelah dibuat</span>
            </label>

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
                {isPending ? "Menyimpan..." : "Simpan Sesi"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
