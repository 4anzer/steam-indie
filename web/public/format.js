/** Pemformat angka untuk tampilan web: locale Indonesia, tanpa pustaka eksternal. */

const DASH = "—";

function hilang(value) {
  return value === null || value === undefined
    || (typeof value === "number" && Number.isNaN(value));
}

/** Ribuan titik, desimal koma (Intl id-ID). */
function angkaId(value, digits) {
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

/**
 * Angka biasa, misalnya 144946 → 144.946.
 * @param {number|null|undefined} value
 * @param {number} [digits=0]
 */
export function num(value, digits = 0) {
  if (hilang(value)) return DASH;
  const n = Number(value);
  if (!Number.isFinite(n)) return DASH;
  return angkaId(n, digits);
}

/**
 * Harga USD, misalnya 13.99 → US$13,99.
 * @param {number|null|undefined} value
 * @param {number} [digits=2]
 */
export function money(value, digits = 2) {
  if (hilang(value)) return DASH;
  const n = Number(value);
  if (!Number.isFinite(n)) return DASH;
  return `US$${angkaId(n, digits)}`;
}

/**
 * Rasio ulasan 0..1 → persen, misalnya 0.856 → 85,6%. Null/kosong → tanda pisah.
 * @param {number|null|undefined} value
 * @param {number} [digits=1]
 */
export function pct(value, digits = 1) {
  if (hilang(value)) return DASH;
  const n = Number(value);
  if (!Number.isFinite(n)) return DASH;
  return `${angkaId(n * 100, digits)}%`;
}