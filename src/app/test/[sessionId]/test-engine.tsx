"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  useCallback,
} from "react";
import { useRouter } from "next/navigation";
import { useTestStore } from "@/store/useTestStore";
import { isInstructionCard, filterRealQuestions } from "@/lib/question-utils";
import { saveProgress, submitTest } from "../actions";
import type { SafeQuestion } from "./page";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

// ============================================================
// Types & Constants
// ============================================================

interface TestEngineProps {
  attemptId: string;
  examTitle: string;
  questions: SafeQuestion[];
  initialAnswers: Record<string, string>;
  initialLastActiveSection: string | null;
  initialLastQuestionId: string | null;
  serverUpdatedAt: number;
  expiresAt: string;
  serverNow: string;
}

const SECTION_LABELS: Record<string, string> = {
  LISTENING: "Listening",
  STRUCTURE: "Structure",
  READING: "Reading",
};

const DEBOUNCE_SYNC_MS = 2_000; // Auto-sync 2 detik setelah interaksi terakhir
const EMPTY_ANSWERS: Record<string, string> = {};

// ============================================================
// Component
// ============================================================

export function TestEngine({
  attemptId,
  examTitle,
  questions,
  initialAnswers,
  initialLastActiveSection,
  initialLastQuestionId,
  serverUpdatedAt,
  expiresAt,
  serverNow,
}: TestEngineProps) {
  const router = useRouter();
  const attemptCache = useTestStore((s) => s.answersByAttempt[attemptId]);
  const initAttempt = useTestStore((s) => s.initAttempt);
  const setAnswer = useTestStore((s) => s.setAnswer);
  const setPosition = useTestStore((s) => s.setPosition);
  const clearAttempt = useTestStore((s) => s.clearAttempt);
  const setIsSaving = useTestStore((s) => s.setIsSaving);
  const markSaved = useTestStore((s) => s.markSaved);

  const answers = attemptCache?.answers ?? initialAnswers ?? EMPTY_ANSWERS;

  const [isSubmitting, startSubmitTransition] = useTransition();
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState<string>("");
  const [submitError, setSubmitError] = useState<string>("");

  const hasSubmittedRef = useRef(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clockOffsetRef = useRef<number>(
    new Date(serverNow).getTime() - Date.now()
  );

  // -------------------------------------------------------
  // Kelompokkan soal berdasarkan section (mengikuti orderIndex)
  // -------------------------------------------------------
  const {
    questionsBySection,
    availableSections,
    regularQuestions,
    regularQuestionIds,
  } = useMemo(() => {
    const grouped: Record<string, SafeQuestion[]> = {};

    for (const q of questions) {
      if (!grouped[q.section]) {
        grouped[q.section] = [];
      }
      grouped[q.section].push(q);
    }

    const regular = filterRealQuestions(questions);

    return {
      questionsBySection: grouped,
      availableSections: Object.keys(grouped),
      regularQuestions: regular,
      regularQuestionIds: new Set(regular.map((q) => q.id)),
    };
  }, [questions]);

  // Hitung progress hanya untuk soal riil (bukan kartu instruksi) milik attempt ini
  const totalQuestions = regularQuestions.length;
  const answeredCount = regularQuestions.filter((q) =>
    Boolean(answers[q.id])
  ).length;

  // Ringkasan kelengkapan per section (untuk peringatan tegas di dialog Submit)
  const sectionSummaries = useMemo(
    () =>
      availableSections.map((section) => {
        const sectionRegular = filterRealQuestions(questionsBySection[section]);
        const answered = sectionRegular.filter((q) =>
          Boolean(answers[q.id])
        ).length;
        const total = sectionRegular.length;
        return {
          section,
          label: SECTION_LABELS[section] ?? section,
          answered,
          total,
          unanswered: Math.max(0, total - answered),
        };
      }),
    [availableSections, questionsBySection, answers]
  );

  const hasIncompleteSections = sectionSummaries.some((s) => s.unanswered > 0);

  // Tentukan tab awal (prioritaskan posisi terakhir dari DB)
  const [activeTab, setActiveTab] = useState<string>(() => {
    if (
      initialLastActiveSection &&
      availableSections.includes(initialLastActiveSection)
    ) {
      return initialLastActiveSection;
    }
    if (availableSections.length === 0) return "";
    for (const section of availableSections) {
      const sectionQuestions = filterRealQuestions(questionsBySection[section]);
      const isCompleted = sectionQuestions.every((q) => initialAnswers[q.id]);
      if (!isCompleted) return section;
    }
    return availableSections[availableSections.length - 1];
  });

  // Ref terbaru untuk sync/beacon/auto-submit tanpa stale closure
  const latestStateRef = useRef<{
    answers: Record<string, string>;
    lastActiveSection: string | null;
    lastQuestionId: string | null;
  }>({
    answers,
    lastActiveSection: initialLastActiveSection ?? (activeTab || null),
    lastQuestionId: initialLastQuestionId,
  });

  useEffect(() => {
    latestStateRef.current = {
      answers,
      lastActiveSection: activeTab || attemptCache?.lastActiveSection || null,
      lastQuestionId: attemptCache?.lastQuestionId ?? latestStateRef.current.lastQuestionId,
    };
  }, [answers, activeTab, attemptCache]);

  // -------------------------------------------------------
  // Submit Final (dipakai oleh tombol Submit & Auto-Submit)
  // -------------------------------------------------------
  const executeSubmit = useCallback(
    (force = false) => {
      if (hasSubmittedRef.current) return;
      if (!force && isSubmitting) return;

      hasSubmittedRef.current = true;
      setSubmitError("");

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      startSubmitTransition(async () => {
        const result = await submitTest(
          attemptId,
          latestStateRef.current.answers
        );

        if (result.success && result.redirectTo) {
          clearAttempt(attemptId);
          router.replace(result.redirectTo);
        } else {
          hasSubmittedRef.current = false;
          setSubmitError(result.error || "Gagal mengirim jawaban. Coba lagi.");
        }
      });
    },
    [attemptId, clearAttempt, isSubmitting, router]
  );

  // -------------------------------------------------------
  // Sync ke Server (debounced 2 detik)
  // -------------------------------------------------------
  const performSync = useCallback(async () => {
    if (hasSubmittedRef.current) return;

    const payload = {
      answers: latestStateRef.current.answers,
      lastActiveSection: latestStateRef.current.lastActiveSection,
      lastQuestionId: latestStateRef.current.lastQuestionId,
    };

    setIsSaving(true);
    setSaveStatus("Menyimpan...");

    const result = await saveProgress(attemptId, payload);
    setIsSaving(false);

    if (result.expired) {
      setSaveStatus("Waktu habis — mengirim...");
      executeSubmit(true);
      return;
    }

    if (result.completed) {
      clearAttempt(attemptId);
      router.replace(`/result/${attemptId}`);
      return;
    }

    if (result.success) {
      markSaved(attemptId, result.updatedAt);
      setSaveStatus("Tersimpan");
      setTimeout(() => setSaveStatus(""), 2500);
    } else {
      setSaveStatus("Gagal sinkron (tersimpan lokal)");
      setTimeout(() => setSaveStatus(""), 4000);
    }
  }, [attemptId, clearAttempt, executeSubmit, markSaved, router, setIsSaving]);

  const scheduleDebouncedSync = useCallback(() => {
    if (hasSubmittedRef.current) return;
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      performSync();
    }, DEBOUNCE_SYNC_MS);
  }, [performSync]);

  // -------------------------------------------------------
  // Server-First Recovery saat mount & Auto-Scroll ke posisi terakhir
  // -------------------------------------------------------
  useEffect(() => {
    const { resolved, hasNewerLocal } = initAttempt(attemptId, {
      answers: initialAnswers,
      lastActiveSection: initialLastActiveSection,
      lastQuestionId: initialLastQuestionId,
      serverUpdatedAt,
    });

    latestStateRef.current = {
      answers: resolved.answers,
      lastActiveSection: resolved.lastActiveSection,
      lastQuestionId: resolved.lastQuestionId,
    };

    // Tentukan tab aktif dari hasil recovery
    let targetTab = activeTab;
    if (
      resolved.lastActiveSection &&
      availableSections.includes(resolved.lastActiveSection)
    ) {
      targetTab = resolved.lastActiveSection;
      setActiveTab(targetTab);
    }

    // Tentukan target auto-scroll: prioritas lastQuestionId, fallback ke soal riil pertama yang belum dijawab
    const sectionQuestions = questionsBySection[targetTab] || [];
    const targetQuestionId =
      resolved.lastQuestionId &&
      sectionQuestions.some((q) => q.id === resolved.lastQuestionId)
        ? resolved.lastQuestionId
        : filterRealQuestions(sectionQuestions).find(
            (q) => !resolved.answers[q.id]
          )?.id;

    if (targetQuestionId) {
      setTimeout(() => {
        const el = document.getElementById(`q-${targetQuestionId}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 350);
    }

    // Jika cache lokal attempt ini lebih baru dari DB, langsung sinkronkan ke server
    if (hasNewerLocal) {
      performSync();
    }

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId]);

  // -------------------------------------------------------
  // Beacon Flush saat tab disembunyikan / ditutup (visibilitychange & pagehide)
  // -------------------------------------------------------
  useEffect(() => {
    const flushWithBeacon = () => {
      if (hasSubmittedRef.current) return;
      const store = useTestStore.getState();
      if (!store.isDirty) return;

      const body = JSON.stringify({
        answers: latestStateRef.current.answers,
        lastActiveSection: latestStateRef.current.lastActiveSection,
        lastQuestionId: latestStateRef.current.lastQuestionId,
      });

      if (typeof navigator !== "undefined" && navigator.sendBeacon) {
        const blob = new Blob([body], { type: "application/json" });
        navigator.sendBeacon(`/api/test/${attemptId}/sync`, blob);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushWithBeacon();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", flushWithBeacon);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", flushWithBeacon);
    };
  }, [attemptId]);

  // -------------------------------------------------------
  // Timer berbasis serverNow & expiresAt + Auto-Submit (TDZ-safe)
  // -------------------------------------------------------
  const expiresAtMs = useMemo(() => new Date(expiresAt).getTime(), [expiresAt]);

  const [timeLeft, setTimeLeft] = useState<number>(() =>
    Math.max(0, expiresAtMs - new Date(serverNow).getTime())
  );

  useEffect(() => {
    let timerInterval: ReturnType<typeof setInterval> | undefined;

    const tick = () => {
      const estimatedServerNow = Date.now() + clockOffsetRef.current;
      const remaining = Math.max(0, expiresAtMs - estimatedServerNow);
      setTimeLeft(remaining);

      if (remaining === 0) {
        if (timerInterval) clearInterval(timerInterval);
        executeSubmit(true);
        return false;
      }
      return true;
    };

    const hasTimeRemaining = tick();
    if (hasTimeRemaining) {
      timerInterval = setInterval(tick, 1000);
    }

    return () => {
      if (timerInterval) clearInterval(timerInterval);
    };
  }, [expiresAtMs, executeSubmit]);

  // Format MM:SS
  const formatTime = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000);
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  // -------------------------------------------------------
  // Interaksi Jawaban & Pindah Section -> Trigger Debounced Sync
  // -------------------------------------------------------
  function handleAnswerChange(section: string, questionId: string, answer: string) {
    // Proteksi defensif: kartu instruksi tidak pernah boleh menyimpan jawaban
    if (!regularQuestionIds.has(questionId)) return;

    setAnswer(attemptId, questionId, answer, section);
    latestStateRef.current = {
      answers: { ...latestStateRef.current.answers, [questionId]: answer },
      lastActiveSection: section,
      lastQuestionId: questionId,
    };
    scheduleDebouncedSync();
  }

  function handleTabChange(nextSection: string) {
    setActiveTab(nextSection);
    const firstRegularInSection =
      filterRealQuestions(questionsBySection[nextSection] ?? [])[0]?.id ?? null;
    setPosition(attemptId, nextSection, firstRegularInSection);
    latestStateRef.current = {
      ...latestStateRef.current,
      lastActiveSection: nextSection,
      lastQuestionId: firstRegularInSection,
    };
    scheduleDebouncedSync();
  }

  // -------------------------------------------------------
  // Render
  // -------------------------------------------------------
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b bg-white shadow-sm">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3 sm:px-6">
          <div>
            <h1 className="text-lg font-bold tracking-tight">{examTitle}</h1>
            <div className="flex items-center gap-3 text-sm text-muted-foreground">
              <span>
                {answeredCount}/{totalQuestions} terjawab
              </span>
              {saveStatus && (
                <span
                  className={`text-xs ${
                    saveStatus === "Tersimpan"
                      ? "text-green-600"
                      : saveStatus.startsWith("Gagal")
                      ? "text-red-600"
                      : "text-yellow-600"
                  }`}
                >
                  {saveStatus}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Timer */}
            <div
              className={`text-lg font-mono font-bold px-3 py-1 rounded-md border ${
                timeLeft < 300000
                  ? "text-red-600 bg-red-50 border-red-200 animate-pulse"
                  : "text-slate-700 bg-slate-100 border-slate-200"
              }`}
            >
              {formatTime(timeLeft)}
            </div>

            {/* Submit button */}
            <Dialog open={submitDialogOpen} onOpenChange={setSubmitDialogOpen}>
              <DialogTrigger
                render={<Button variant="destructive" size="sm" />}
              >
                Submit Ujian
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Konfirmasi Submit Ujian</DialogTitle>
                  <DialogDescription>
                    Anda telah menjawab{" "}
                    <strong>
                      {answeredCount} dari {totalQuestions}
                    </strong>{" "}
                    soal.
                    {answeredCount < totalQuestions && (
                      <>
                        {" "}
                        Masih ada{" "}
                        <strong className="text-red-600">
                          {totalQuestions - answeredCount} soal
                        </strong>{" "}
                        yang belum dijawab.
                      </>
                    )}
                  </DialogDescription>
                </DialogHeader>

                {/* Peringatan & Rincian per Section */}
                {sectionSummaries.length > 0 && (
                  <div className="space-y-2.5">
                    {hasIncompleteSections && (
                      <div className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                        Perhatian! Masih ada bagian (section) yang belum selesai
                        dikerjakan. Klik bagian di bawah untuk melengkapinya
                        sebelum mengirim jawaban.
                      </div>
                    )}

                    <div className="space-y-1.5">
                      {sectionSummaries.map((item) => {
                        const isUntouched =
                          item.total > 0 && item.answered === 0;
                        const isPartial =
                          item.unanswered > 0 && item.answered > 0;

                        return (
                          <button
                            key={item.section}
                            type="button"
                            onClick={() => {
                              if (item.unanswered > 0) {
                                handleTabChange(item.section);
                                setSubmitDialogOpen(false);
                              }
                            }}
                            disabled={item.unanswered === 0 || isSubmitting}
                            className={`w-full flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                              isUntouched
                                ? "border-red-300 bg-red-50 text-red-900 hover:bg-red-100 cursor-pointer"
                                : isPartial
                                ? "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 cursor-pointer"
                                : "border-green-200 bg-green-50/70 text-green-800 cursor-default"
                            }`}
                          >
                            <span className="font-semibold tracking-wide">
                              {item.label}: {item.answered}/{item.total}
                            </span>
                            <span
                              className={`font-semibold ${
                                isUntouched
                                  ? "text-red-700"
                                  : isPartial
                                  ? "text-amber-800"
                                  : "text-green-700"
                              }`}
                            >
                              {isUntouched
                                ? "Belum dikerjakan!"
                                : isPartial
                                ? `${item.unanswered} belum dijawab`
                                : "Lengkap ✓"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <p className="text-xs text-muted-foreground">
                  Apakah Anda yakin ingin mengirim jawaban sekarang? Tindakan
                  ini tidak dapat dibatalkan oleh peserta.
                </p>

                {submitError && (
                  <p className="text-sm text-red-600 bg-red-50 p-2 rounded border border-red-200">
                    {submitError}
                  </p>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    variant="outline"
                    onClick={() => setSubmitDialogOpen(false)}
                    disabled={isSubmitting}
                  >
                    Kembali
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => executeSubmit(false)}
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? "Mengirim..." : "Ya, Submit Sekarang"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Progress bar */}
        <div className="h-1 bg-gray-200">
          <div
            className="h-1 bg-blue-500 transition-all duration-300"
            style={{
              width: `${
                totalQuestions > 0
                  ? (answeredCount / totalQuestions) * 100
                  : 0
              }%`,
            }}
          />
        </div>
      </header>

      {/* Main content with Tabs */}
      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        {availableSections.length === 0 ? (
          <Card>
            <CardContent className="py-16 text-center">
              <p className="text-muted-foreground">
                Belum ada soal yang tersedia untuk sesi ini.
              </p>
            </CardContent>
          </Card>
        ) : (
          <Tabs value={activeTab} onValueChange={handleTabChange}>
            <TabsList className="mb-6 w-full justify-start flex-wrap h-auto">
              {availableSections.map((section) => {
                const sectionRegular = filterRealQuestions(
                  questionsBySection[section]
                );
                const sectionAnswered = sectionRegular.filter((q) =>
                  Boolean(answers[q.id])
                ).length;
                const sectionTotal = sectionRegular.length;

                return (
                  <TabsTrigger key={section} value={section}>
                    {SECTION_LABELS[section] ?? section}
                    <span className="ml-1.5 text-xs opacity-60">
                      ({sectionAnswered}/{sectionTotal})
                    </span>
                  </TabsTrigger>
                );
              })}
            </TabsList>

            {availableSections.map((section) => {
              let questionCounter = 1;
              return (
                <TabsContent key={section} value={section}>
                  <div className="space-y-6">
                    {questionsBySection[section].map((question) => {
                      const isInstruction = isInstructionCard(question);
                      const currentNumber = isInstruction
                        ? 0
                        : questionCounter++;

                      return (
                        <QuestionCard
                          key={question.id}
                          question={question}
                          number={currentNumber}
                          selectedAnswer={answers[question.id] || ""}
                          onAnswerChange={(answer) =>
                            handleAnswerChange(section, question.id, answer)
                          }
                          isInstruction={isInstruction}
                        />
                      );
                    })}
                  </div>
                </TabsContent>
              );
            })}
          </Tabs>
        )}
      </main>
    </div>
  );
}

// ============================================================
// QuestionCard Component
// ============================================================

function QuestionCard({
  question,
  number,
  selectedAnswer,
  onAnswerChange,
  isInstruction,
}: {
  question: SafeQuestion;
  number: number;
  selectedAnswer: string;
  onAnswerChange: (answer: string) => void;
  isInstruction?: boolean;
}) {
  if (isInstruction) {
    return (
      <Card
        id={`q-${question.id}`}
        className="border-l-4 border-l-blue-500 shadow-sm bg-blue-50/50 mb-8"
      >
        <CardContent className="p-6">
          <div className="prose prose-sm sm:prose-base max-w-none text-blue-900">
            {question.text.split("\n").map((line, i) => (
              <p key={i} className="mb-2 last:mb-0">
                {line.startsWith("**") && line.endsWith("**") ? (
                  <strong>{line.replace(/\*\*/g, "")}</strong>
                ) : line.startsWith("*") && line.endsWith("*") ? (
                  <em>{line.replace(/\*/g, "")}</em>
                ) : (
                  line
                )}
              </p>
            ))}
          </div>
          {question.audioUrl && (
            <div className="mt-4 rounded-lg bg-white p-3 border border-blue-100 shadow-sm">
              <audio
                controls
                src={question.audioUrl}
                className="w-full"
                preload="none"
              >
                Browser Anda tidak mendukung pemutar audio.
              </audio>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  const options = [
    { value: "A", label: question.optionA },
    { value: "B", label: question.optionB },
    { value: "C", label: question.optionC },
    { value: "D", label: question.optionD },
  ];

  const questionContent = (
    <>
      {/* Question number + text */}
      <div className="mb-4">
        <span className="inline-block rounded-md bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600 mb-2">
          Soal {number}
        </span>
        <p className="text-sm leading-relaxed sm:text-base">{question.text}</p>
      </div>

      {/* Audio player */}
      {question.audioUrl && (
        <div className="mb-4 rounded-lg bg-gray-50 p-3">
          <audio
            controls
            src={question.audioUrl}
            className="w-full"
            preload="none"
          >
            Browser Anda tidak mendukung pemutar audio.
          </audio>
        </div>
      )}

      {/* Answer options */}
      <RadioGroup
        value={selectedAnswer}
        onValueChange={onAnswerChange}
        className="space-y-2"
      >
        {options.map((option) => (
          <label
            key={option.value}
            className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors hover:bg-gray-50 ${
              selectedAnswer === option.value
                ? "border-blue-400 bg-blue-50"
                : "border-gray-200"
            }`}
          >
            <RadioGroupItem
              value={option.value}
              id={`${question.id}-${option.value}`}
              className="mt-0.5"
            />
            <span className="flex-1 text-sm leading-relaxed">
              <span className="mr-2 font-semibold">{option.value}.</span>
              {option.label}
            </span>
          </label>
        ))}
      </RadioGroup>
    </>
  );

  return (
    <Card
      id={`q-${question.id}`}
      className={`transition-colors ${
        selectedAnswer ? "border-blue-200 bg-blue-50/30" : ""
      }`}
    >
      <CardContent className="p-4 sm:p-6">
        {question.passage ? (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Passage Container (Split Screen) */}
            <div className="max-h-[400px] overflow-y-auto rounded-lg border bg-gray-50/80 p-4">
              <div className="font-serif text-sm leading-relaxed text-gray-800 text-justify whitespace-pre-wrap">
                {question.passage}
              </div>
            </div>
            {/* Question Content */}
            <div>{questionContent}</div>
          </div>
        ) : (
          questionContent
        )}
      </CardContent>
    </Card>
  );
}
