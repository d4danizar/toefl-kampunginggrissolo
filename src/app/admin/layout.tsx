import { auth, signOut } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AdminNav } from "./admin-nav";
import { LogOut } from "lucide-react";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  if (!session?.user) {
    redirect("/login");
  }

  if (session.user.role !== "ADMIN") {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Top Admin Header */}
      <header className="sticky top-0 z-30 border-b bg-white shadow-xs">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-6 min-w-0">
              <Link
                href="/admin/dashboard"
                className="flex flex-col shrink-0"
              >
                <span className="text-lg font-bold tracking-tight text-slate-900">
                  Admin Control Panel
                </span>
                <span className="text-xs text-muted-foreground">
                  TOEFL &amp; Placement CBT
                </span>
              </Link>

              <div className="hidden md:block">
                <AdminNav />
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span className="hidden text-sm text-muted-foreground sm:block">
                {session.user.name}
              </span>
              <form
                action={async () => {
                  "use server";
                  await signOut({ redirectTo: "/login" });
                }}
              >
                <Button variant="outline" size="sm" type="submit">
                  <LogOut className="mr-1.5 h-3.5 w-3.5" />
                  Logout
                </Button>
              </form>
            </div>
          </div>

          {/* Mobile Navigation */}
          <div className="md:hidden border-t pt-2">
            <AdminNav />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {children}
      </main>
    </div>
  );
}
