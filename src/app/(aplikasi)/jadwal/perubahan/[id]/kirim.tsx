"use client";

import { useState } from "react";
import { tautanWhatsApp } from "@/lib/teks-perubahan";

/**
 * Menyalin teks konfirmasi, atau membukanya di WhatsApp.
 *
 * Tombol WhatsApp hanya membuka wa.me berisi teks yang sudah jadi;
 * grup tujuannya dipilih sendiri oleh orangnya. Dashboard ini tidak
 * mengirim apa pun atas nama siapa pun -- selalu ada manusia yang
 * menekan kirim.
 */
export function TombolKirim({ teks }: { teks: string }) {
  const [tersalin, setTersalin] = useState(false);

  async function salin() {
    try {
      await navigator.clipboard.writeText(teks);
      setTersalin(true);
      setTimeout(() => setTersalin(false), 2500);
    } catch {
      setTersalin(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={salin}
        className="rounded-lg border border-garis bg-permukaan px-4 py-2 text-sm font-medium hover:bg-permukaan-2"
      >
        {tersalin ? "Tersalin ✓" : "Salin teks"}
      </button>
      <a
        href={tautanWhatsApp(teks)}
        target="_blank"
        rel="noopener noreferrer"
        className="rounded-lg bg-hijau px-4 py-2 text-sm font-medium text-white hover:opacity-90"
      >
        Kirim ke WhatsApp
      </a>
    </div>
  );
}
