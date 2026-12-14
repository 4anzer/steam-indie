// Audit baca-saja untuk steam_indie.games.
// Jalankan dari folder proyek, tanpa menulis data dan tanpa URI ber-sandi:
//   mongosh "mongodb://127.0.0.1:27017" --quiet --file mongo-audit.js
// Kosong yang sah: year, month, price_usd, owners, revenue, positive_ratio.
// genres dan tags wajib berupa array string, array kosong diperbolehkan.

const games = db.getSiblingDB("steam_indie").games;
const JUMLAH = 144946;
const SIMULASI = 126;
const ANGKA = ["double", "int", "long", "decimal", "null", "missing"];

function angkaSah(nama) {
  return { $in: [{ $type: "$" + nama }, ANGKA] };
}

function daftarTeksSah(kolom) {
  const berupaArray = { $eq: [{ $type: kolom }, "array"] };
  return {
    $and: [
      berupaArray,
      {
        $eq: [
          {
            $size: {
              $filter: {
                input: { $cond: [berupaArray, kolom, []] },
                as: "butir",
                cond: { $ne: [{ $type: "$$butir" }, "string"] }
              }
            }
          },
          0
        ]
      }
    ]
  };
}

function sebagaiLong(kolom) {
  return { $convert: { input: kolom, to: "long", onError: null, onNull: null } };
}

function jumlahDari(kursor) {
  const baris = kursor.toArray();
  return baris.length ? baris[0].n : 0;
}

function cetak(nama, nilai, lolos, catatan) {
  print(nama + "\t" + nilai + "\t" + (lolos ? "lolos" : "gagal") + (catatan ? "\t" + catatan : ""));
}

const jumlah = games.countDocuments({});
cetak("jumlah", jumlah, jumlah === JUMLAH, "harapan " + JUMLAH);
if (jumlah === 0) {
  print("status\tkoleksi kosong, impor belum ada");
  quit(0);
}

const beda = jumlahDari(games.aggregate([
  { $match: { $expr: { $ne: [sebagaiLong("$_id"), sebagaiLong("$appid")] } } },
  { $count: "n" }
]));
cetak("identitas", beda, beda === 0, "_id harus sama dengan appid");

const duplikat = jumlahDari(games.aggregate([
  { $match: { $expr: { $in: [{ $type: "$appid" }, ["double", "int", "long", "decimal"]] } } },
  { $group: { _id: sebagaiLong("$appid"), n: { $sum: 1 } } },
  { $match: { n: { $gt: 1 } } },
  { $count: "n" }
]));
cetak("duplikat", duplikat, duplikat === 0, "kelompok appid yang muncul lebih dari sekali");

const tipe = jumlahDari(games.aggregate([
  {
    $match: {
      $expr: {
        $or: [
          { $not: [angkaSah("year")] },
          { $not: [angkaSah("month")] },
          { $not: [angkaSah("price_usd")] },
          { $not: [angkaSah("owners")] },
          { $not: [angkaSah("revenue")] },
          { $not: [angkaSah("positive_ratio")] },
          { $not: [daftarTeksSah("$genres")] },
          { $not: [daftarTeksSah("$tags")] }
        ]
      }
    }
  },
  { $count: "n" }
]));
cetak("tipe", tipe, tipe === 0, "angka boleh kosong; genres dan tags harus array string");

const rasio = jumlahDari(games.aggregate([
  {
    $match: {
      $expr: {
        $and: [
          { $in: [{ $type: "$positive_ratio" }, ["double", "int", "long", "decimal"]] },
          { $or: [{ $lt: ["$positive_ratio", 0] }, { $gt: ["$positive_ratio", 1] }] }
        ]
      }
    }
  },
  { $count: "n" }
]));
cetak("rasio", rasio, rasio === 0, "bila terisi, nilai 0 sampai 1");

const tahunan = games.aggregate([
  { $match: { genres: "Indie" } },
  { $group: { _id: "$year", jumlah: { $sum: 1 } } },
  { $sort: { _id: 1 } }
]).toArray();
print("indie_tahunan");
let indie = 0;
for (const baris of tahunan) {
  indie += baris.jumlah;
  print((baris._id === null ? "kosong" : String(baris._id)) + "\t" + baris.jumlah);
}
cetak("indie_total", indie, tahunan.length > 0, "agregasi tahun untuk genre Indie");

const saringan = {
  genres: { $all: ["Indie", "Simulation"] },
  year: { $gte: 2020, $lte: 2025 },
  month: 4,
  price_usd: { $gte: 10, $lt: 20 }
};
const ringkas = games.aggregate([
  { $match: saringan },
  {
    $group: {
      _id: null,
      n: { $sum: 1 },
      hargaMin: { $min: "$price_usd" },
      hargaMax: { $max: "$price_usd" },
      tahunMin: { $min: "$year" },
      tahunMax: { $max: "$year" },
      bulan: { $addToSet: "$month" },
      identitasBeda: {
        $sum: { $cond: [{ $ne: [sebagaiLong("$_id"), sebagaiLong("$appid")] }, 1, 0] }
      }
    }
  }
]).toArray();
const simulasi = ringkas.length
  ? ringkas[0]
  : { n: 0, hargaMin: null, hargaMax: null, tahunMin: null, tahunMax: null, bulan: [], identitasBeda: 0 };
const bulanPas = simulasi.bulan.length === 1 && simulasi.bulan[0] === 4;
const hargaPas = simulasi.hargaMin >= 10 && simulasi.hargaMax < 20;
const tahunPas = simulasi.tahunMin >= 2020 && simulasi.tahunMax <= 2025;
const simulasiLolos = simulasi.n === SIMULASI && simulasi.identitasBeda === 0 && bulanPas && hargaPas && tahunPas;
cetak(
  "simulasi_april",
  simulasi.n,
  simulasiLolos,
  "harapan " + SIMULASI + ", Simulation dan Indie, April 2020-2025, USD 10 sampai di bawah 20"
);

const semua = jumlah === JUMLAH && beda === 0 && duplikat === 0 && tipe === 0 && rasio === 0 && simulasiLolos;
cetak("semua", semua ? "lolos" : "gagal", semua, "");
quit(semua ? 0 : 1);
