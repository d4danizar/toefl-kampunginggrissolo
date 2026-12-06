import Link from "next/link";
import { getQuestionPacks } from "./actions";
import { getCategoryMeta, getScoringMeta } from "./constants";
import { CreatePackDialog } from "./create-pack-dialog";
import { ImportPackDialog } from "./import-pack-dialog";
import { PackActions } from "./pack-actions";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function AdminPacksPage() {
  const packs = await getQuestionPacks();

  const totalRegularQuestions = packs.reduce(
    (sum, p) => sum + p.regularQuestionCount,
    0
  );
  const totalSessionsLinked = packs.reduce((sum, p) => sum + p.sessionCount, 0);

  return (
    <div className="space-y-8">
      {/* Header & Action Buttons */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Bank Soal (Paket Soal)
          </h1>
          <p className="text-sm text-muted-foreground">
            Kelola banyak paket soal secara independen untuk berbagai kategori tes tanpa menimpa soal lama.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CreatePackDialog />
          <ImportPackDialog />
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border bg-white p-4 shadow-xs">
          <p className="text-sm text-muted-foreground">Total Paket Soal</p>
          <p className="text-3xl font-bold text-slate-900">{packs.length}</p>
        </div>
        <div className="rounded-lg border bg-white p-4 shadow-xs">
          <p className="text-sm text-muted-foreground">Total Soal Riil</p>
          <p className="text-3xl font-bold text-blue-600">
            {totalRegularQuestions}
          </p>
        </div>
        <div className="rounded-lg border bg-white p-4 shadow-xs">
          <p className="text-sm text-muted-foreground">Sesi Ujian Tertaut</p>
          <p className="text-3xl font-bold text-emerald-600">
            {totalSessionsLinked}
          </p>
        </div>
      </div>

      {/* QuestionPack Table */}
      {packs.length === 0 ? (
        <div className="rounded-lg border border-dashed bg-white p-12 text-center space-y-2">
          <p className="font-medium text-slate-900">
            Belum ada paket soal di database.
          </p>
          <p className="text-sm text-muted-foreground">
            Klik &quot;Import Paket JSON&quot; untuk mengunggah paket soal baru atau &quot;Buat Paket Kosong&quot;.
          </p>
        </div>
      ) : (
        <div className="rounded-lg border bg-white overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nama Paket</TableHead>
                <TableHead>Kategori &amp; Scoring</TableHead>
                <TableHead>Jumlah Soal</TableHead>
                <TableHead>Sesi Tertaut</TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {packs.map((pack) => {
                const cat = getCategoryMeta(pack.category);
                const scoring = getScoringMeta(pack.scoringType);

                return (
                  <TableRow key={pack.id}>
                    <TableCell>
                      <div className="space-y-0.5 max-w-xs">
                        <Link
                          href={`/admin/packs/${pack.id}`}
                          className="font-semibold text-slate-900 hover:text-blue-600 hover:underline block"
                        >
                          {pack.name}
                        </Link>
                        {pack.description && (
                          <p className="text-xs text-muted-foreground line-clamp-2">
                            {pack.description}
                          </p>
                        )}
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${cat.badgeClass}`}
                        >
                          {cat.label}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${scoring.badgeClass}`}
                        >
                          {scoring.shortLabel}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="text-sm">
                        <span className="font-semibold text-slate-900">
                          {pack.regularQuestionCount} soal
                        </span>
                        {pack.instructionCount > 0 && (
                          <p className="text-xs text-muted-foreground">
                            + {pack.instructionCount} kartu instruksi
                          </p>
                        )}
                      </div>
                    </TableCell>

                    <TableCell>
                      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {pack.sessionCount} sesi
                      </span>
                    </TableCell>

                    <TableCell className="text-right">
                      <PackActions pack={pack} />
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
