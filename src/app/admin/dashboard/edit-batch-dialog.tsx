"use client";

import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  updateBatch,
  type ActionResult,
  type BatchWithStats,
  type QuestionPackOption,
} from "../actions";
import {
  AUDIENCE_TYPE_OPTIONS,
  EXTRA_FIELD_OPTIONS,
} from "../session-constants";

const initialState: ActionResult = {
  success: false,
  error: "",
};

export function EditBatchDialog({
  batch,
  packs,
}: {
  batch: BatchWithStats;
  packs: QuestionPackOption[];
}) {
  const [open, setOpen] = useState(false);
  const [accessToken, setAccessToken] = useState(batch.accessToken);
  const [state, formAction, isPending] = useActionState(
    updateBatch,
    initialState
  );

  // Tutup dialog saat berhasil submit
  useEffect(() => {
    if (state.success) {
      setOpen(false);
    }
  }, [state]);

  // Format YYYY-MM-DDTHH:mm for local datetime-local input
  const formatForInput = (d: Date | null) => {
    if (!d) return "";
    const date = new Date(d);
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 16);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) {
          setAccessToken(batch.accessToken);
        }
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        Edit
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Sesi Ujian</DialogTitle>
          <DialogDescription>
            Perbarui paket soal tertaut, kode token, tipe audiens, jadwal, atau
            form tambahan mitra.
          </DialogDescription>
        </DialogHeader>

        <form action={formAction} className="space-y-4">
          <input type="hidden" name="id" value={batch.id} />

          {state.error && (
            <div className="rounded-md bg-red-50 p-3 text-sm text-red-600 border border-red-200">
              {state.error}
            </div>
          )}

          {/* Paket Soal */}
          <div className="space-y-1.5">
            <Label htmlFor={`edit-pack-${batch.id}`}>Paket Soal *</Label>
            <select
              id={`edit-pack-${batch.id}`}
              name="questionPackId"
              required
              defaultValue={batch.questionPackId}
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
            <Label htmlFor={`edit-title-${batch.id}`}>Judul Sesi *</Label>
            <Input
              id={`edit-title-${batch.id}`}
              name="title"
              defaultValue={batch.title}
              required
              disabled={isPending}
            />
          </div>

          {/* Token & Durasi */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor={`edit-token-${batch.id}`}>Kode Token *</Label>
              <Input
                id={`edit-token-${batch.id}`}
                name="accessToken"
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value.toUpperCase())}
                required
                className="font-mono uppercase"
                autoComplete="off"
                disabled={isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`edit-duration-${batch.id}`}>
                Durasi Ujian (Menit) *
              </Label>
              <Input
                id={`edit-duration-${batch.id}`}
                name="durationMinutes"
                type="number"
                min={1}
                defaultValue={batch.durationMinutes || 115}
                required
                disabled={isPending}
              />
            </div>
          </div>

          {/* Tipe Audiens & Mitra */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor={`edit-audience-${batch.id}`}>
                Tipe Audiens *
              </Label>
              <select
                id={`edit-audience-${batch.id}`}
                name="audienceType"
                defaultValue={batch.audienceType}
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
              <Label htmlFor={`edit-partner-${batch.id}`}>
                Nama Mitra (Opsional)
              </Label>
              <Input
                id={`edit-partner-${batch.id}`}
                name="partnerName"
                defaultValue={batch.partnerName || ""}
                placeholder="Cth: SMAN 1 Surakarta"
                disabled={isPending}
              />
            </div>
          </div>

          {/* Tanggal Mulai & Selesai */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor={`edit-start-${batch.id}`}>
                Tanggal Mulai (Opsional)
              </Label>
              <Input
                id={`edit-start-${batch.id}`}
                name="startDate"
                type="datetime-local"
                defaultValue={formatForInput(batch.startDate)}
                disabled={isPending}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`edit-end-${batch.id}`}>
                Tanggal Selesai (Opsional)
              </Label>
              <Input
                id={`edit-end-${batch.id}`}
                name="endDate"
                type="datetime-local"
                defaultValue={formatForInput(batch.endDate)}
                disabled={isPending}
              />
            </div>
          </div>

          {/* Kunci Jam Harian WIB */}
          <div className="rounded-lg border bg-slate-50/70 p-3 space-y-2">
            <Label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Kunci Jam Harian WIB (Opsional)
            </Label>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label htmlFor={`edit-wstart-${batch.id}`} className="text-xs">
                  Jam Buka (WIB)
                </Label>
                <Input
                  id={`edit-wstart-${batch.id}`}
                  name="dailyWindowStart"
                  type="time"
                  defaultValue={batch.dailyWindowStart || ""}
                  disabled={isPending}
                  className="bg-white"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`edit-wend-${batch.id}`} className="text-xs">
                  Jam Tutup (WIB)
                </Label>
                <Input
                  id={`edit-wend-${batch.id}`}
                  name="dailyWindowEnd"
                  type="time"
                  defaultValue={batch.dailyWindowEnd || ""}
                  disabled={isPending}
                  className="bg-white"
                />
              </div>
            </div>
          </div>

          {/* Extra Fields Checkboxes */}
          <div className="rounded-lg border bg-slate-50/70 p-3 space-y-2">
            <Label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Field Tambahan Form Peserta
            </Label>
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
                    defaultChecked={batch.extraFieldsConfig.includes(field.key)}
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
              defaultChecked={batch.isActive}
              disabled={isPending}
              className="h-4 w-4 rounded border-gray-300"
            />
            <span>Sesi Aktif</span>
          </label>

          <div className="pt-2 flex justify-end gap-2">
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
