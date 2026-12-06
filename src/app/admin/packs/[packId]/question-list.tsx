"use client";

import { useMemo, useState, useTransition } from "react";
import { deleteQuestion, type AdminQuestionItem } from "../actions";
import { QuestionDialog } from "./question-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  BookOpenText,
  Volume2,
  Info,
  Trash2,
  CheckCircle2,
} from "lucide-react";

interface QuestionListProps {
  packId: string;
  questions: AdminQuestionItem[];
}

export function QuestionList({ packId, questions }: QuestionListProps) {
  const [selectedSection, setSelectedSection] = useState<string>("ALL");
  const [isPending, startTransition] = useTransition();

  const sections = useMemo(() => {
    const list: string[] = [];
    for (const q of questions) {
      if (!list.includes(q.section)) {
        list.push(q.section);
      }
    }
    return list;
  }, [questions]);

  const filteredQuestions = useMemo(() => {
    if (selectedSection === "ALL") return questions;
    return questions.filter((q) => q.section === selectedSection);
  }, [questions, selectedSection]);

  const maxOrderIndex = useMemo(
    () => questions.reduce((max, q) => Math.max(max, q.orderIndex), 0),
    [questions]
  );

  function handleDelete(q: AdminQuestionItem) {
    if (
      !confirm(
        `Hapus item urutan #${q.orderIndex} (${q.section}) secara permanen?`
      )
    ) {
      return;
    }

    startTransition(async () => {
      await deleteQuestion(q.id, packId);
    });
  }

  return (
    <div className="space-y-4">
      {/* Section Filter Pills */}
      {sections.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedSection("ALL")}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              selectedSection === "ALL"
                ? "border-blue-600 bg-blue-600 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            Semua ({questions.length})
          </button>
          {sections.map((sec) => {
            const count = questions.filter((q) => q.section === sec).length;
            return (
              <button
                key={sec}
                type="button"
                onClick={() => setSelectedSection(sec)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  selectedSection === sec
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {sec} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* List */}
      {filteredQuestions.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Belum ada soal pada paket ini. Klik &quot;Import JSON ke Paket Ini&quot; atau &quot;Tambah Soal&quot;.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredQuestions.map((q) => (
            <Card
              key={q.id}
              className={
                q.isInstruction
                  ? "border-l-4 border-l-blue-500 bg-blue-50/40"
                  : "bg-white"
              }
            >
              <CardContent className="p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  {/* Left: Meta & Content */}
                  <div className="space-y-2 flex-1 min-w-0">
                    {/* Badges */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                        #{q.orderIndex}
                      </span>
                      <span className="inline-flex items-center rounded border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-700">
                        {q.section}
                      </span>
                      {q.isInstruction && (
                        <span className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800">
                          <Info className="h-3 w-3" />
                          KARTU INSTRUKSI
                        </span>
                      )}
                      {q.difficulty && (
                        <span className="inline-flex items-center rounded border border-purple-200 bg-purple-50 px-2 py-0.5 text-xs font-medium text-purple-700">
                          Level: {q.difficulty}
                        </span>
                      )}
                      {q.passage && (
                        <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                          <BookOpenText className="h-3 w-3" />
                          Passage
                        </span>
                      )}
                      {q.audioUrl && (
                        <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
                          <Volume2 className="h-3 w-3" />
                          Audio
                        </span>
                      )}
                    </div>

                    {/* Question / Instruction text */}
                    <p className="text-sm text-slate-900 whitespace-pre-line line-clamp-4">
                      {q.text}
                    </p>

                    {/* Options summary (regular question only) */}
                    {!q.isInstruction && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-xs">
                        {(
                          [
                            ["A", q.optionA],
                            ["B", q.optionB],
                            ["C", q.optionC],
                            ["D", q.optionD],
                          ] as const
                        ).map(([letter, label]) => {
                          const isCorrect =
                            q.correctAnswer.toUpperCase() === letter;
                          return (
                            <div
                              key={letter}
                              className={`flex items-start gap-1.5 rounded px-2 py-1 border ${
                                isCorrect
                                  ? "border-green-300 bg-green-50 text-green-900 font-medium"
                                  : "border-slate-100 bg-slate-50/70 text-slate-600"
                              }`}
                            >
                              {isCorrect && (
                                <CheckCircle2 className="h-3.5 w-3.5 text-green-600 shrink-0 mt-0.5" />
                              )}
                              <span className="font-semibold">{letter}.</span>
                              <span className="break-words">{label}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Right: Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    <QuestionDialog
                      packId={packId}
                      question={q}
                      suggestedOrderIndex={maxOrderIndex + 1}
                      existingSections={sections}
                    />
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => handleDelete(q)}
                      disabled={isPending}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
