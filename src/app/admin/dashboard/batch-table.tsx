"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  toggleBatchStatus,
  type BatchWithStats,
  type QuestionPackOption,
} from "../actions";
import { getAudienceMeta } from "../session-constants";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { BatchActions } from "./batch-actions";
import { Copy, Check, Clock, Users, Building2 } from "lucide-react";

interface BatchTableProps {
  batches: BatchWithStats[];
  packs: QuestionPackOption[];
}

function formatDate(date: Date | null): string {
  if (!date) return "-";
  return new Date(date).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function CopyTokenButton({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback jika clipboard API tidak tersedia
    }
  }

  return (
    <div className="flex items-center gap-1.5">
      <span className="font-mono font-bold text-sm text-blue-700 bg-blue-50 px-2.5 py-1 rounded border border-blue-200 tracking-wider">
        {token}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={handleCopy}
        title="Salin kode token"
        className="h-7 w-7 text-slate-500 hover:text-blue-600"
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-green-600" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
      </Button>
    </div>
  );
}

function BatchStatusSwitch({
  batchId,
  isActive,
}: {
  batchId: string;
  isActive: boolean;
}) {
  const [isPending, startTransition] = useTransition();

  function handleToggle(checked: boolean) {
    startTransition(async () => {
      await toggleBatchStatus(batchId, checked);
    });
  }

  return (
    <div className="flex items-center gap-2">
      <Switch
        checked={isActive}
        onCheckedChange={handleToggle}
        disabled={isPending}
      />
      <span
        className={`text-xs font-medium ${
          isActive ? "text-green-600" : "text-gray-400"
        }`}
      >
        {isPending ? "..." : isActive ? "Aktif" : "Nonaktif"}
      </span>
    </div>
  );
}

export function BatchTable({ batches, packs }: BatchTableProps) {
  if (batches.length === 0) {
    return (
      <div className="rounded-lg border border-dashed bg-white p-12 text-center">
        <p className="text-muted-foreground">
          Belum ada sesi ujian. Klik &quot;Buat Sesi Baru&quot; untuk memulai.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border bg-white overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Sesi &amp; Audiens</TableHead>
            <TableHead>Paket Soal</TableHead>
            <TableHead>Kode Token</TableHead>
            <TableHead>Jadwal &amp; Durasi</TableHead>
            <TableHead>Peserta</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Aksi</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {batches.map((batch) => {
            const audience = getAudienceMeta(batch.audienceType);

            return (
              <TableRow key={batch.id}>
                {/* Judul Sesi + Audience Badge + Partner */}
                <TableCell>
                  <div className="space-y-1 max-w-[240px]">
                    <p className="font-semibold text-slate-900 leading-snug">
                      {batch.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium ${audience.badgeClass}`}
                      >
                        {audience.shortLabel}
                      </span>
                      {batch.partnerName && (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground truncate">
                          <Building2 className="h-3 w-3 shrink-0" />
                          {batch.partnerName}
                        </span>
                      )}
                    </div>
                  </div>
                </TableCell>

                {/* Paket Soal Tertaut */}
                <TableCell>
                  <Link
                    href={`/admin/packs/${batch.questionPackId}`}
                    className="text-sm font-medium text-blue-700 hover:underline block max-w-[180px] truncate"
                    title={batch.questionPackName}
                  >
                    {batch.questionPackName}
                  </Link>
                  <span className="text-[11px] text-muted-foreground">
                    {batch.questionPackCategory}
                  </span>
                </TableCell>

                {/* Access Token + Copy */}
                <TableCell>
                  <CopyTokenButton token={batch.accessToken} />
                </TableCell>

                {/* Jadwal, Jam Harian WIB, & Durasi */}
                <TableCell>
                  <div className="space-y-1 text-xs">
                    {batch.startDate || batch.endDate ? (
                      <p className="text-slate-700">
                        {formatDate(batch.startDate)} –{" "}
                        {formatDate(batch.endDate)}
                      </p>
                    ) : (
                      <p className="text-muted-foreground">Fleksibel</p>
                    )}
                    {batch.dailyWindowStart && batch.dailyWindowEnd && (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                        <Clock className="h-3 w-3" />
                        {batch.dailyWindowStart}–{batch.dailyWindowEnd} WIB
                      </span>
                    )}
                    <p className="text-muted-foreground">
                      Durasi: <strong>{batch.durationMinutes} mnt</strong>
                    </p>
                  </div>
                </TableCell>

                {/* Jumlah Peserta + Link Cepat ke Hasil Sesi */}
                <TableCell>
                  <Link
                    href={`/admin/results?sessionId=${batch.id}`}
                    className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 transition-colors"
                    title="Lihat hasil & monitoring peserta sesi ini"
                  >
                    <Users className="h-3 w-3" />
                    <span>{batch.attemptsCount}</span>
                    <span className="text-[10px] underline ml-0.5">Hasil</span>
                  </Link>
                </TableCell>

                {/* Status Switch */}
                <TableCell>
                  <BatchStatusSwitch
                    batchId={batch.id}
                    isActive={batch.isActive}
                  />
                </TableCell>

                {/* Aksi */}
                <TableCell className="text-right">
                  <BatchActions batch={batch} packs={packs} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
