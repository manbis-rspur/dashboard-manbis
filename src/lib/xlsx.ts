import PizZip from "pizzip";

/**
 * Penulis berkas Excel seadanya.
 *
 * Sebuah .xlsx hanyalah zip berisi beberapa berkas XML, dan pizzip
 * sudah ada di proyek ini untuk membuat dokumen Word. Jadi daripada
 * menambah pustaka spreadsheet yang besar demi menulis dua lembar
 * tabel sederhana, bentuknya disusun langsung di sini.
 *
 * Yang sengaja TIDAK didukung: rumus, gaya sel, lebar kolom,
 * gambar, sel gabungan. Kalau kelak ada yang membutuhkannya,
 * ambil pustaka sungguhan -- jangan menumbuhkan berkas ini sedikit
 * demi sedikit sampai menjadi pustaka setengah jadi yang tidak
 * pernah diuji sebaik aslinya.
 *
 * Semua teks ditulis sebagai inline string, bukan tabel string
 * bersama. Berkasnya jadi sedikit lebih besar, tetapi tidak ada
 * indeks yang bisa meleset -- dan ini berkas yang dibuka orang
 * lain di komputer yang tidak bisa saya periksa.
 */

export type Lembar = {
  nama: string;
  baris: (string | number | null | undefined)[][];
};

/** Mengubah 0,1,2,... menjadi A,B,...,Z,AA,AB,... */
function hurufKolom(i: number): string {
  let s = "";
  let n = i;
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
}

function amanXml(t: string): string {
  return t
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // Excel menolak berkasnya mentah-mentah kalau ada aksara kendali
    // di dalamnya. Lebih baik satu aksara hilang daripada satu
    // berkas yang tidak bisa dibuka sama sekali.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
}

/**
 * Nama lembar yang diterima Excel: paling panjang 31 aksara, tanpa
 * : \ / ? * [ ], dan tidak boleh kosong.
 */
function amanNamaLembar(nama: string, urutan: number): string {
  const bersih = nama.replace(/[:\\/?*[\]]/g, " ").trim().slice(0, 31);
  return bersih || `Lembar${urutan + 1}`;
}

function sel(ref: string, nilai: string | number | null | undefined): string {
  if (nilai === null || nilai === undefined || nilai === "") {
    return `<c r="${ref}"/>`;
  }
  if (typeof nilai === "number" && Number.isFinite(nilai)) {
    return `<c r="${ref}"><v>${nilai}</v></c>`;
  }
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${amanXml(
    String(nilai),
  )}</t></is></c>`;
}

function xmlLembar(lembar: Lembar): string {
  const baris = lembar.baris
    .map((isi, i) => {
      const sel2 = isi.map((n, k) => sel(`${hurufKolom(k)}${i + 1}`, n)).join("");
      return `<row r="${i + 1}">${sel2}</row>`;
    })
    .join("");
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetData>${baris}</sheetData></worksheet>`
  );
}

export function buatXlsx(lembar: Lembar[]): Uint8Array {
  const daftar = lembar.length ? lembar : [{ nama: "Kosong", baris: [] }];
  const zip = new PizZip();

  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      daftar
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
        )
        .join("") +
      `</Types>`,
  );

  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
      `</Relationships>`,
  );

  zip.file(
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ` +
      `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>` +
      daftar
        .map(
          (l, i) =>
            `<sheet name="${amanXml(amanNamaLembar(l.nama, i))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
        )
        .join("") +
      `</sheets></workbook>`,
  );

  zip.file(
    "xl/_rels/workbook.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      daftar
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
        )
        .join("") +
      `</Relationships>`,
  );

  daftar.forEach((l, i) => {
    zip.file(`xl/worksheets/sheet${i + 1}.xml`, xmlLembar(l));
  });

  return zip.generate({ type: "uint8array", compression: "DEFLATE" });
}
