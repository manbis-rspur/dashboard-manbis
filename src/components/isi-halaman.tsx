"use client";

import { usePathname } from "next/navigation";

/**
 * Pembungkus isi halaman, supaya gerak masuknya berjalan setiap kali
 * orang berpindah halaman.
 *
 * Kerangka aplikasi tidak ikut digambar ulang saat berpindah halaman
 * -- memang itu gunanya kerangka. Akibatnya animasi yang ditaruh di
 * sana cuma terlihat sekali, pada kunjungan pertama. Alamat halaman
 * dipakai sebagai kunci di sini: begitu alamatnya berganti, React
 * memasang elemen baru, dan animasinya berjalan lagi.
 *
 * Hanya bagian ini yang perlu tahu alamat sekarang -- dan itu cuma
 * diketahui di sisi peramban -- jadi hanya bagian ini yang dijadikan
 * komponen peramban. Isinya sendiri tetap digambar di peladen.
 */
export function IsiHalaman({ children }: { children: React.ReactNode }) {
  const jalur = usePathname();

  return (
    <main
      key={jalur}
      className="masuk-halaman mx-auto w-full max-w-6xl flex-1 px-5 py-9"
    >
      {children}
    </main>
  );
}
