"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarClock, BookOpen, BarChart3 } from "lucide-react";

const NAV_ITEMS = [
  {
    href: "/admin/dashboard",
    label: "Sesi Ujian",
    icon: CalendarClock,
    badge: null,
  },
  {
    href: "/admin/packs",
    label: "Bank Soal (Paket)",
    icon: BookOpen,
    badge: null,
  },
  {
    href: "/admin/results",
    label: "Hasil & Monitoring",
    icon: BarChart3,
    badge: "Segera",
  },
] as const;

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav className="flex items-center gap-1 overflow-x-auto">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive =
          pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              isActive
                ? "bg-blue-50 text-blue-700"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Icon className="h-4 w-4" />
            <span>{item.label}</span>
            {item.badge && (
              <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                {item.badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
