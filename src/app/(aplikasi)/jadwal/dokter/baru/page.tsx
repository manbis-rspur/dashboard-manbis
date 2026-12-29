import Link from "next/link";
import { wajibAkses } from "@/lib/akses";
import { FormDokter } from "../form-dokter";

export default async function HalamanDokterBaru() {
  await wajibAkses("jadwal_ubah");

  return (
    <div className="max-w-2xl">
      <Link
        href="/jadwal/dokter"
        className="text-sm text-tinta-3 hover:text-tinta"
      >
        ← Data Dokter
      </Link>

      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        Tambah Dokter
      </h1>
      <p className="mt-1 mb-6 text-tinta-2">
        Setelah disimpan, Anda langsung dibawa ke halaman beliau untuk mengisi
        hari dan jam praktiknya.
      </p>

      <FormDokter />
    </div>
  );
}
