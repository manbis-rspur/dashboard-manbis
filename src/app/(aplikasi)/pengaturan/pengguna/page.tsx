import { wajibAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DaftarPengguna, type BarisPengguna } from "./daftar-pengguna";

export default async function HalamanPengguna() {
  await wajibAdmin();

  const supabase = await createClient();
  const { data } = await supabase
    .from("pengguna")
    .select("id, nama, jabatan, email, peran, aktif, auth_user_id")
    .order("id");

  const { data: akses } = await supabase
    .from("akses_modul")
    .select("pengguna_id, modul");

  // Dikelompokkan per orang: satu orang bisa memegang beberapa izin
  // sekaligus -- staf pendaftaran, misalnya, melihat jadwal sekaligus
  // mencentang HFIS.
  const berizin = new Map<number, string[]>();
  for (const a of akses ?? []) {
    const punya = berizin.get(a.pengguna_id) ?? [];
    punya.push(String(a.modul));
    berizin.set(a.pengguna_id, punya);
  }

  const daftar: BarisPengguna[] = (data ?? []).map((p) => ({
    id: p.id,
    nama: p.nama,
    jabatan: p.jabatan,
    email: p.email,
    peran: p.peran,
    aktif: p.aktif,
    punyaAkun: p.auth_user_id !== null,
    modul: berizin.get(p.id) ?? [],
  }));

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-semibold tracking-tight">Pengguna</h1>
      <p className="mt-1 mb-7 text-tinta-2">
        Anggota unit manajemen bisnis dan akun loginnya. Kata sandi awal yang
        Anda ketikkan di sini sebaiknya diganti sendiri oleh yang bersangkutan
        setelah berhasil masuk.
      </p>

      <DaftarPengguna daftar={daftar} />
    </div>
  );
}
