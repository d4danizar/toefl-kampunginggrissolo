"use client";

import { useEffect, useRef, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { finalizeSsoAttempt } from "./actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, AlertCircle } from "lucide-react";

interface SsoClientProps {
  email: string;
  password: string;
  studentName: string;
  sessionTitle: string;
  token: string;
}

export function SsoClient({
  email,
  password,
  studentName,
  sessionTitle,
  token,
}: SsoClientProps) {
  const router = useRouter();
  const startedRef = useRef(false);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    async function runSsoLogin() {
      const signInRes = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (signInRes?.error) {
        setError("Gagal melakukan autentikasi otomatis. Silakan coba muat ulang.");
        return;
      }

      const attemptRes = await finalizeSsoAttempt(token);
      if (!attemptRes.success || !attemptRes.redirectTo) {
        setError(attemptRes.error || "Gagal menyiapkan sesi ujian.");
        return;
      }

      router.replace(attemptRes.redirectTo);
    }

    runSsoLogin();
  }, [email, password, router, token]);

  if (error) {
    return (
      <Card className="w-full max-w-md">
        <CardContent className="p-6 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-slate-900">
              Gagal Memulai Ujian SSO
            </h1>
            <p className="text-sm text-red-600">{error}</p>
          </div>
          <Button
            variant="outline"
            onClick={() => window.location.reload()}
            className="w-full"
          >
            Coba Lagi
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-md">
      <CardContent className="p-8 text-center space-y-4">
        <Loader2 className="h-10 w-10 animate-spin text-blue-600 mx-auto" />
        <div className="space-y-1">
          <h1 className="text-lg font-bold text-slate-900">
            Menyiapkan Sesi Ujian...
          </h1>
          <p className="text-sm text-muted-foreground">
            Selamat datang, <strong>{studentName}</strong>. Anda sedang diarahkan
            ke sesi <strong>{sessionTitle}</strong>.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
