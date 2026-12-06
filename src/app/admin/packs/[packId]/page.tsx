import Link from "next/link";
import { notFound } from "next/navigation";
import { getQuestionPackDetail } from "../actions";
import { getCategoryMeta, getScoringMeta } from "../constants";
import { ImportPackDialog } from "../import-pack-dialog";
import { EditPackDialog } from "./edit-pack-dialog";
import { QuestionDialog } from "./question-dialog";
import { QuestionList } from "./question-list";
import { ArrowLeft } from "lucide-react";

export default async function AdminPackDetailPage({
  params,
}: {
  params: Promise<{ packId: string }>;
}) {
  const { packId } = await params;
  const pack = await getQuestionPackDetail(packId);

  if (!pack) {
    notFound();
  }

  const cat = getCategoryMeta(pack.category);
  const scoring = getScoringMeta(pack.scoringType);

  const regularCount = pack.questions.filter((q) => !q.isInstruction).length;
  const instructionCount = pack.questions.length - regularCount;
  const maxOrderIndex = pack.questions.reduce(
    (max, q) => Math.max(max, q.orderIndex),
    0
  );
  const existingSections = Array.from(
    new Set(pack.questions.map((q) => q.section))
  );

  return (
    <div className="space-y-6">
      {/* Back link */}
      <div>
        <Link
          href="/admin/packs"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Bank Soal
        </Link>
      </div>

      {/* Pack Header Card */}
      <div className="rounded-lg border bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${cat.badgeClass}`}
              >
                {cat.label}
              </span>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${scoring.badgeClass}`}
              >
                {scoring.label}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {pack.name}
            </h1>
            {pack.description && (
              <p className="text-sm text-muted-foreground max-w-2xl">
                {pack.description}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-600">
              <span>
                <strong>{regularCount}</strong> soal riil
              </span>
              <span>
                <strong>{instructionCount}</strong> kartu instruksi
              </span>
              <span>
                Digunakan oleh <strong>{pack.sessionCount}</strong> sesi ujian
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <EditPackDialog pack={pack} />
            <ImportPackDialog
              targetPackId={pack.id}
              targetPackName={pack.name}
              triggerVariant="outline"
            />
            <QuestionDialog
              packId={pack.id}
              suggestedOrderIndex={maxOrderIndex + 1}
              existingSections={existingSections}
            />
          </div>
        </div>
      </div>

      {/* Questions List with Section Filter */}
      <QuestionList packId={pack.id} questions={pack.questions} />
    </div>
  );
}
