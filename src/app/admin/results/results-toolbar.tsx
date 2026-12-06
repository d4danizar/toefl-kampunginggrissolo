"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { SessionFilterOption } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Download, Search, X } from "lucide-react";

interface ResultsToolbarProps {
  sessions: SessionFilterOption[];
  initialSessionId: string;
  initialStatus: string;
  initialQuery: string;
}

export function ResultsToolbar({
  sessions,
  initialSessionId,
  initialStatus,
  initialQuery,
}: ResultsToolbarProps) {
  const router = useRouter();
  const [sessionId, setSessionId] = useState(initialSessionId);
  const [status, setStatus] = useState(initialStatus || "ALL");
  const [q, setQ] = useState(initialQuery);

  function buildParams(nextSessionId: string, nextStatus: string, nextQ: string) {
    const params = new URLSearchParams();
    if (nextSessionId) params.set("sessionId", nextSessionId);
    if (nextStatus && nextStatus !== "ALL") params.set("status", nextStatus);
    if (nextQ.trim()) params.set("q", nextQ.trim());
    return params;
  }

  function applyFilters(nextSessionId: string, nextStatus: string, nextQ: string) {
    const params = buildParams(nextSessionId, nextStatus, nextQ);
    const qs = params.toString();
    router.push(qs ? `/admin/results?${qs}` : "/admin/results");
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    applyFilters(sessionId, status, q);
  }

  function handleResetFilters() {
    setSessionId("");
    setStatus("ALL");
    setQ("");
    router.push("/admin/results");
  }

  const exportParams = buildParams(sessionId, status, q);
  const exportUrl = `/api/admin/results/export${
    exportParams.toString() ? `?${exportParams.toString()}` : ""
  }`;

  const hasActiveFilters = Boolean(sessionId || (status && status !== "ALL") || q.trim());

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-lg border bg-white p-4 shadow-xs space-y-3"
    >
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        {/* Filter Sesi Ujian */}
        <div className="md:col-span-4">
          <label
            htmlFor="filter-session"
            className="block text-xs font-medium text-muted-foreground mb-1"
          >
            Filter Sesi Ujian
          </label>
          <select
            id="filter-session"
            value={sessionId}
            onChange={(e) => {
              const val = e.target.value;
              setSessionId(val);
              applyFilters(val, status, q);
            }}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="">Semua Sesi Ujian</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
                {s.partnerName ? ` — ${s.partnerName}` : ""}
              </option>
            ))}
          </select>
        </div>

        {/* Filter Status */}
        <div className="md:col-span-2">
          <label
            htmlFor="filter-status"
            className="block text-xs font-medium text-muted-foreground mb-1"
          >
            Status
          </label>
          <select
            id="filter-status"
            value={status}
            onChange={(e) => {
              const val = e.target.value;
              setStatus(val);
              applyFilters(sessionId, val, q);
            }}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="ALL">Semua</option>
            <option value="IN_PROGRESS">Sedang Ujian</option>
            <option value="COMPLETED">Selesai</option>
          </select>
        </div>

        {/* Pencarian Nama / No. WA */}
        <div className="md:col-span-4">
          <label
            htmlFor="filter-search"
            className="block text-xs font-medium text-muted-foreground mb-1"
          >
            Cari Nama / No. WA
          </label>
          <div className="flex gap-2">
            <Input
              id="filter-search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cth: Budi atau 62812..."
              className="h-9"
            />
            <Button type="submit" variant="outline" size="sm" className="h-9 px-3">
              <Search className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Export CSV */}
        <div className="md:col-span-2 flex items-end justify-end gap-2">
          <a href={exportUrl} className="w-full">
            <Button
              type="button"
              className="w-full h-9 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Download className="mr-1.5 h-4 w-4" />
              Export CSV
            </Button>
          </a>
        </div>
      </div>

      {hasActiveFilters && (
        <div className="flex items-center justify-between border-t pt-2 text-xs">
          <span className="text-muted-foreground">
            Filter aktif diterapkan pada tabel dan file Export CSV.
          </span>
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
          >
            <X className="h-3.5 w-3.5" />
            Reset Filter
          </button>
        </div>
      )}
    </form>
  );
}
