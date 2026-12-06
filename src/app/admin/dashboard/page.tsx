import { getBatches, getQuestionPackOptions } from "../actions";
import { BatchTable } from "./batch-table";
import { CreateBatchDialog } from "./create-batch-dialog";

export default async function AdminDashboardPage() {
  const [batches, packs] = await Promise.all([
    getBatches(),
    getQuestionPackOptions(),
  ]);

  const activeCount = batches.filter((b) => b.isActive).length;
  const totalAttempts = batches.reduce((sum, b) => sum + b.attemptsCount, 0);

  return (
    <div className="space-y-8">
      {/* Page Title */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Manajemen Sesi Ujian
          </h1>
          <p className="text-sm text-muted-foreground">
            Buat dan kelola sesi ujian, kode token akses, kunci jam harian WIB, dan form tambahan mitra.
          </p>
        </div>
        <CreateBatchDialog packs={packs} />
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border bg-white p-4 shadow-xs">
          <p className="text-sm text-muted-foreground">Total Sesi Ujian</p>
          <p className="text-3xl font-bold text-slate-900">{batches.length}</p>
        </div>
        <div className="rounded-lg border bg-white p-4 shadow-xs">
          <p className="text-sm text-muted-foreground">Sesi Aktif</p>
          <p className="text-3xl font-bold text-green-600">{activeCount}</p>
        </div>
        <div className="rounded-lg border bg-white p-4 shadow-xs">
          <p className="text-sm text-muted-foreground">Total Peserta Masuk</p>
          <p className="text-3xl font-bold text-blue-600">{totalAttempts}</p>
        </div>
      </div>

      {/* ExamSession Table Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">
            Daftar Sesi Ujian
          </h2>
          <span className="text-xs text-muted-foreground">
            {packs.length} paket soal tersedia di Bank Soal
          </span>
        </div>

        <BatchTable batches={batches} packs={packs} />
      </div>
    </div>
  );
}
