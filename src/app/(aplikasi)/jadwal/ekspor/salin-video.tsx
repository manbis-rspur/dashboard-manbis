"use client";

import { useState } from "react";

/** Menyalin teks jadwal untuk ditempel ke templat video TV. */
export function SalinVideo({ teks }: { teks: string }) {
  const [tersalin, setTersalin] = useState(false);

  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(teks);
          setTersalin(true);
          setTimeout(() => setTersalin(false), 2500);
        } catch {
          setTersalin(false);
        }
      }}
      className="rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-navy-tua"
    >
      {tersalin ? "Tersalin ✓" : "Salin teks video"}
    </button>
  );
}
