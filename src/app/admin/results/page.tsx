import {
  getExamSessionFilterOptions,
  getMonitoringResults,
} from "./actions";
import { ResultsToolbar } from "./results-toolbar";
import { AttemptActions } from "./attempt-actions";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function formatDateTimeWib(date: Date | null): string {
  if (!date) return "-";
  return new Date(date).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function ErpSyncBadge({
  status,
}: {
  status: "NOT_APPLICABLE" | "PENDING" | "SYNCED" | "FAILED";
}) {
  switch (status) {
    case "SYNCED":
      return (
        <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
          SYNCED
        </span>
      );
    case "PENDING":
      return (
        <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
          PENDING
        </span>
      );
    case "FAILED":
      return (
        <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
          FAILED
        </span>
      );
    default:
      return (
        <span className="text-xs text-muted-foreground">—</span>
      );
  }
}

export default async function AdminResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ sessionId?: string; status?: string; q?: string }>;
}) {
  const { sessionId = "", status = "ALL", q = "" } = await searchParams;

  const [sessions, attempts] = await Promise.all([
    getExamSessionFilterOptions(),
    getMonitoringResults({ sessionId, status, q }),
  ]);

  const inProgressCount = attempts.filter(
    (a) => a.status === "IN_PROGRESS"
  ).length;
  const completedCount = attempts.filter(
    (a) => a.status === "COMPLETED"
  ).length;
  const erpIssueCount = attempts.filter(
    (a) => a.erpSyncStatus === "FAILED" || a.erpSyncStatus === "PENDING"
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Hasil &amp; Monitoring Peserta
        </h1>
        <p className="text-sm text-muted-foreground">
          Pantau progres pengerjaan secara langsung, lihat hasil ujian, export
          data CRM (CSV), dan kelola sinkronisasi ERP.
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-lg border bg-white p-4 shadow-xs">
          <p className="text-xs text-muted-foreground">Total Peserta</p>
          <p className="text-2xl font-bold text-slate-900">{attempts.length}</p>
        </div>
        <div className="rounded-lg border bg-white p-4 shadow-xs">
          <p className="text-xs text-muted-foreground">Sedang Mengerjakan</p>
          <p className="text-2xl font-bold text-amber-600">{inProgressCount}</p>
        </div>
        <div className="rounded-lg border bg-white p-4 shadow-xs">
          <p className="text-xs text-muted-foreground">Selesai</p>
          <p className="text-2xl font-bold text-green-600">{completedCount}</p>
        </div>
        <div className="rounded-lg border bg-white p-4 shadow-xs">
          <p className="text-xs text-muted-foreground">ERP Pending / Failed</p>
          <p className="text-2xl font-bold text-blue-600">{erpIssueCount}</p>
        </div>
      </div>

      {/* Filter & Export CSV Toolbar */}
      <ResultsToolbar
        sessions={sessions}
        initialSessionId={sessionId}
        initialStatus={status}
        initialQuery={q}
      />

      {/* Monitoring Table */}
      {attempts.length === 0 ? (
        <div className="rounded-lg border border-dashed bg-white p-12 text-center space-y-1">
          <p className="font-medium text-slate-900">
            Belum ada data pengerjaan peserta.
          </p>
          <p className="text-sm text-muted-foreground">
            Coba ubah filter sesi/status atau tunggu peserta mulai mengerjakan
            ujian.
          </p>
        </div>
      ) : (
        <div className="rounded-lg border bg-white overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Peserta &amp; No. WA</TableHead>
                <TableHead>Sesi &amp; Mitra</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Progres</TableHead>
                <TableHead>Skor</TableHead>
                <TableHead>Sync ERP</TableHead>
                <TableHead>Waktu (WIB)</TableHead>
                <TableHead className="text-right">Aksi Pengawas</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {attempts.map((a) => {
                const progressPct =
                  a.totalQuestions > 0
                    ? Math.round((a.answeredCount / a.totalQuestions) * 100)
                    : 0;

                return (
                  <TableRow key={a.id}>
                    {/* Peserta & No. WA */}
                    <TableCell>
                      <div className="space-y-0.5 max-w-[190px]">
                        <p className="font-semibold text-slate-900 truncate">
                          {a.studentName}
                        </p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {a.studentPhone || "-"}
                        </p>
                      </div>
                    </TableCell>

                    {/* Sesi & Mitra */}
                    <TableCell>
                      <div className="space-y-0.5 max-w-[190px]">
                        <p className="text-sm font-medium text-slate-800 truncate">
                          {a.sessionTitle}
                        </p>
                        {a.partnerName && (
                          <p className="text-xs text-muted-foreground truncate">
                            {a.partnerName}
                          </p>
                        )}
                      </div>
                    </TableCell>

                    {/* Status */}
                    <TableCell>
                      {a.status === "COMPLETED" ? (
                        <span className="inline-flex items-center rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700">
                          Selesai
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
                          Mengerjakan
                        </span>
                      )}
                    </TableCell>

                    {/* Progres */}
                    <TableCell>
                      <div className="w-24 space-y-1">
                        <p className="text-xs font-medium text-slate-700">
                          {a.answeredCount}/{a.totalQuestions} soal
                        </p>
                        <div className="h-1.5 w-full rounded-full bg-slate-200">
                          <div
                            className="h-1.5 rounded-full bg-blue-500"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>
                    </TableCell>

                    {/* Skor (Adaptif ETS_TOEFL vs PERCENTAGE_LEVEL) */}
                    <TableCell>
                      {a.status !== "COMPLETED" ? (
                        <span className="text-xs text-muted-foreground">-</span>
                      ) : a.scoringType === "PERCENTAGE_LEVEL" ? (
                        <div className="space-y-0.5">
                          <p className="text-base font-bold text-slate-900">
                            {a.totalScore}%
                          </p>
                          {a.recommendedLevel && (
                            <span className="inline-block rounded bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-[11px] font-medium text-blue-700">
                              {a.recommendedLevel}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-0.5">
                          <p className="text-base font-bold text-slate-900">
                            {a.totalScore}
                          </p>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            L:{a.listeningScore} S:{a.structureScore} R:
                            {a.readingScore}
                          </p>
                        </div>
                      )}
                    </TableCell>

                    {/* ERP Sync */}
                    <TableCell>
                      <ErpSyncBadge status={a.erpSyncStatus} />
                    </TableCell>

                    {/* Waktu */}
                    <TableCell>
                      <div className="text-xs space-y-0.5 whitespace-nowrap">
                        <p className="text-slate-700">
                          M: {formatDateTimeWib(a.startedAt)}
                        </p>
                        <p className="text-muted-foreground">
                          S: {formatDateTimeWib(a.submittedAt)}
                        </p>
                      </div>
                    </TableCell>

                    {/* Aksi */}
                    <TableCell className="text-right">
                      <AttemptActions attempt={a} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
