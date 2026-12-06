import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface AttemptLocalCache {
  answers: Record<string, string>;
  lastActiveSection: string | null;
  lastQuestionId: string | null;
  updatedAt: number; // epoch ms
}

export interface ServerAttemptSnapshot {
  answers: Record<string, string>;
  lastActiveSection: string | null;
  lastQuestionId: string | null;
  serverUpdatedAt: number; // epoch ms
}

interface TestState {
  // Jawaban & posisi terakhir di-scope ketat per attemptId (anti-bocor lintas sesi/peserta)
  answersByAttempt: Record<string, AttemptLocalCache>;
  isSaving: boolean;
  isDirty: boolean;

  // Actions
  initAttempt: (
    attemptId: string,
    serverData: ServerAttemptSnapshot
  ) => { resolved: AttemptLocalCache; hasNewerLocal: boolean };
  setAnswer: (
    attemptId: string,
    questionId: string,
    answer: string,
    section?: string
  ) => void;
  setPosition: (
    attemptId: string,
    section: string,
    questionId?: string | null
  ) => void;
  clearAttempt: (attemptId: string) => void;
  setIsSaving: (isSaving: boolean) => void;
  markSaved: (attemptId: string, serverUpdatedAt?: number) => void;
}

const EMPTY_CACHE: AttemptLocalCache = {
  answers: {},
  lastActiveSection: null,
  lastQuestionId: null,
  updatedAt: 0,
};

export const useTestStore = create<TestState>()(
  persist(
    (set, get) => ({
      answersByAttempt: {},
      isSaving: false,
      isDirty: false,

      initAttempt: (attemptId, serverData) => {
        const local = get().answersByAttempt[attemptId];
        const hasNewerLocal = Boolean(
          local &&
            local.updatedAt > serverData.serverUpdatedAt &&
            Object.keys(local.answers).length > 0
        );

        // Server DB adalah source of truth; gabungkan cache lokal attemptId yang sama HANYA jika lebih baru
        const resolved: AttemptLocalCache = hasNewerLocal
          ? {
              answers: { ...serverData.answers, ...local.answers },
              lastActiveSection:
                local.lastActiveSection ?? serverData.lastActiveSection,
              lastQuestionId: local.lastQuestionId ?? serverData.lastQuestionId,
              updatedAt: local.updatedAt,
            }
          : {
              answers: { ...serverData.answers },
              lastActiveSection: serverData.lastActiveSection,
              lastQuestionId: serverData.lastQuestionId,
              updatedAt: serverData.serverUpdatedAt,
            };

        set((state) => ({
          answersByAttempt: {
            ...state.answersByAttempt,
            [attemptId]: resolved,
          },
          isDirty: hasNewerLocal,
        }));

        return { resolved, hasNewerLocal };
      },

      setAnswer: (attemptId, questionId, answer, section) =>
        set((state) => {
          const prev = state.answersByAttempt[attemptId] ?? EMPTY_CACHE;
          return {
            answersByAttempt: {
              ...state.answersByAttempt,
              [attemptId]: {
                answers: { ...prev.answers, [questionId]: answer },
                lastActiveSection: section ?? prev.lastActiveSection,
                lastQuestionId: questionId,
                updatedAt: Date.now(),
              },
            },
            isDirty: true,
          };
        }),

      setPosition: (attemptId, section, questionId) =>
        set((state) => {
          const prev = state.answersByAttempt[attemptId] ?? EMPTY_CACHE;
          return {
            answersByAttempt: {
              ...state.answersByAttempt,
              [attemptId]: {
                ...prev,
                lastActiveSection: section,
                lastQuestionId:
                  questionId !== undefined ? questionId : prev.lastQuestionId,
                updatedAt: Date.now(),
              },
            },
            isDirty: true,
          };
        }),

      clearAttempt: (attemptId) =>
        set((state) => {
          const next = { ...state.answersByAttempt };
          delete next[attemptId];
          return {
            answersByAttempt: next,
            isDirty: false,
            isSaving: false,
          };
        }),

      setIsSaving: (isSaving) => set({ isSaving }),

      markSaved: (attemptId, serverUpdatedAt) =>
        set((state) => {
          const prev = state.answersByAttempt[attemptId];
          if (!prev) return { isDirty: false };
          return {
            answersByAttempt: {
              ...state.answersByAttempt,
              [attemptId]: {
                ...prev,
                updatedAt: serverUpdatedAt ?? Date.now(),
              },
            },
            isDirty: false,
          };
        }),
    }),
    {
      name: "toefl_cbt_attempts_v2",
      partialize: (state) => ({ answersByAttempt: state.answersByAttempt }),
    }
  )
);
