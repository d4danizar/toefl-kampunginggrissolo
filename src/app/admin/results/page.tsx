import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function AdminResultsPlaceholderPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Hasil &amp; Monitoring Peserta
        </h1>
        <p className="text-sm text-muted-foreground">
          Rekap nilai peserta, pemantauan sesi live, export CSV/Excel, dan sinkronisasi ERP.
        </p>
      </div>

      <Card>
        <CardContent className="py-16 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-blue-600">
            <BarChart3 className="h-7 w-7" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-lg font-semibold text-slate-900">
              Segera Hadir (Fase 5)
            </h2>
            <p className="text-sm text-muted-foreground">
              Modul dashboard monitoring peserta, rekap nilai lintas sesi, export CSV, dan integrasi webhook ERP akan dibangun pada Fase 5.
            </p>
          </div>
          <div className="pt-2 flex justify-center gap-3">
            <Link href="/admin/dashboard">
              <Button variant="outline">Kelola Sesi Ujian</Button>
            </Link>
            <Link href="/admin/packs">
              <Button>Kelola Bank Soal</Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
