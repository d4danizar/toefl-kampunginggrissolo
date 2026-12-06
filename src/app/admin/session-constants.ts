export type AudienceTypeValue = "REGULAR_PLACEMENT" | "NON_REGULAR_PARTNER";

export const AUDIENCE_TYPE_OPTIONS: {
  value: AudienceTypeValue;
  label: string;
  shortLabel: string;
  badgeClass: string;
}[] = [
  {
    value: "NON_REGULAR_PARTNER",
    label: "Non-Regular / Mitra (Sekolah, Hotel, Instansi)",
    shortLabel: "Non-Regular / Mitra",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  {
    value: "REGULAR_PLACEMENT",
    label: "Regular Placement Test (Terjadwal / ERP)",
    shortLabel: "Regular Placement",
    badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
  },
];

export const EXTRA_FIELD_OPTIONS = [
  { key: "schoolClass", label: "Kelas / Jenjang" },
  { key: "division", label: "Divisi / Jabatan" },
  { key: "institution", label: "Asal Sekolah / Instansi" },
  { key: "domicile", label: "Domisili" },
] as const;

export function getAudienceMeta(audienceType: string) {
  return (
    AUDIENCE_TYPE_OPTIONS.find((a) => a.value === audienceType) ?? {
      value: audienceType,
      label: audienceType,
      shortLabel: audienceType,
      badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    }
  );
}
