import Link from "next/link";
import { prepareSsoSession } from "./actions";
import { SsoClient } from "./sso-client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Clock, ShieldAlert } from "lucide-react";

export default async function SsoPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  if (!token) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardContent className="p-6 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-bold text-slate-900">
                Tautan SSO Tidak Valid
              </h1>
              <p className="text-sm text-muted-foreground">
                Parameter token tidak ditemukan. Silakan buka halaman ini melalui
                tombol Placement Test di aplikasi ERP.
              </p>
            </div>
            <Link href="/" className="block">
              <Button variant="outline" className="w-full">
                Masuk Secara Manual dengan Kode Token
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const result = await prepareSsoSession(token);

  if (result.status === "WAITING_WINDOW") {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-md border-amber-200">
          <CardContent className="p-6 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <Clock className="h-7 w-7" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
                Di Luar Jam Operasional Sesi
              </p>
              <h1 className="text-xl font-bold text-slate-900">
                Halo, {result.studentName}
              </h1>
              <p className="text-sm text-slate-600">
                Sesi <strong>{result.sessionTitle}</strong> hanya dibuka pada:
              </p>
            </div>

            <div className="rounded-lg bg-amber-50 border border-amber-200 p-4 space-y-1">
              <p className="text-2xl font-extrabold font-mono text-amber-900">
                {result.dailyWindowStart} – {result.dailyWindowEnd} WIB
              </p>
              <p className="text-xs text-amber-800">
                Waktu saat ini: <strong>{result.currentWibTime} WIB</strong>
              </p>
            </div>

            <p className="text-xs text-muted-foreground">
              Silakan kembali pada jam yang ditentukan lalu muat ulang halaman
              ini atau klik ulang tombol Placement Test di ERP.
            </p>

            <div className="flex flex-col gap-2 pt-1">
              <Link
                href={`/sso?token=${encodeURIComponent(token)}`}
                className="block"
              >
                <Button className="w-full">Muat Ulang Status Sesi</Button>
              </Link>
              <Link href="/" className="block">
                <Button variant="outline" className="w-full">
                  Kembali ke Beranda
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (result.status === "ERROR") {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardContent className="p-6 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-bold text-slate-900">
                Akses SSO Ditolak
              </h1>
              <p className="text-sm text-red-600">{result.error}</p>
            </div>
            <Link href="/" className="block">
              <Button variant="outline" className="w-full">
                Kembali ke Halaman Utama
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <SsoClient
        email={result.email}
        password={result.password}
        studentName={result.studentName}
        sessionTitle={result.sessionTitle}
        token={result.token}
      />
    </div>
  );
}
