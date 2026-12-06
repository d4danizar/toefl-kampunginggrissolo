"use client";

import { Button } from "@/components/ui/button";
import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <Button
      type="button"
      onClick={() => window.print()}
      size="lg"
      className="bg-blue-600 hover:bg-blue-700 text-white"
    >
      <Printer className="mr-2 h-4 w-4" />
      Cetak / Simpan PDF
    </Button>
  );
}
