export type PackCategoryValue =
  | "TOEFL_ITP"
  | "PLACEMENT"
  | "KIDS_SD"
  | "TEENS_SMP"
  | "GENERAL"
  | "HOSPITALITY";

export type ScoringTypeValue = "ETS_TOEFL" | "PERCENTAGE_LEVEL";

export const PACK_CATEGORY_OPTIONS: {
  value: PackCategoryValue;
  label: string;
  badgeClass: string;
}[] = [
  {
    value: "TOEFL_ITP",
    label: "TOEFL ITP",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
  },
  {
    value: "PLACEMENT",
    label: "Placement Test",
    badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
  },
  {
    value: "KIDS_SD",
    label: "Kids (SD)",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
  },
  {
    value: "TEENS_SMP",
    label: "Teens (SMP)",
    badgeClass: "bg-teal-50 text-teal-700 border-teal-200",
  },
  {
    value: "GENERAL",
    label: "General English",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  {
    value: "HOSPITALITY",
    label: "Hospitality",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
];

export const SCORING_TYPE_OPTIONS: {
  value: ScoringTypeValue;
  label: string;
  shortLabel: string;
  badgeClass: string;
}[] = [
  {
    value: "ETS_TOEFL",
    label: "ETS TOEFL ITP (Skor 310–677)",
    shortLabel: "ETS TOEFL",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  {
    value: "PERCENTAGE_LEVEL",
    label: "Persentase & Level CEFR (0–100%)",
    shortLabel: "Persentase / CEFR",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
];

export function getCategoryMeta(category: string) {
  return (
    PACK_CATEGORY_OPTIONS.find((c) => c.value === category) ?? {
      value: category,
      label: category,
      badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    }
  );
}

export function getScoringMeta(scoringType: string) {
  return (
    SCORING_TYPE_OPTIONS.find((s) => s.value === scoringType) ?? {
      value: scoringType,
      label: scoringType,
      shortLabel: scoringType,
      badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    }
  );
}
