// Koleksi masukan milik kelompok. Bukan games dan bukan exports.
// Berkas ini hanya membaca MONGODB_URI dan token blob. Jangan mengisi keduanya di sini.
import {randomBytes} from 'node:crypto';
import {get, put} from '@vercel/blob';

export class MasukanError extends Error {
  constructor(status, safe) {
    super('masukan');
    this.status = status;
    this.safe = safe;
  }
}

const ID = /^m-[0-9a-f]{8}$/;
let client;
let opens = 0;

function fail() {
  throw new MasukanError(400);
}

function text(value, max) {
  if (typeof value !== 'string') fail();
  const out = value.trim();
  if (out.length > max) fail();
  return out;
}

function tokens(value, allowString) {
  if (value === undefined || value === null || value === '') return [];
  let raw;
  if (typeof value === 'string') {
    if (!allowString) fail();
    raw = value.split(',');
  } else if (Array.isArray(value)) {
    raw = value;
  } else fail();
  const out = [];
  for (const part of raw) {
    if (typeof part !== 'string') fail();
    const item = part.trim();
    if (!item) continue;
    if (item.length > 40) fail();
    out.push(item);
  }
  return out;
}

function genresOf(value) {
  const list = tokens(value, true);
  if (list.length === 0) return ['Indie'];
  if (list.length > 5) fail();
  return list;
}

function tagsOf(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) fail();
  const list = tokens(value, false);
  if (list.length > 8) fail();
  return list;
}

function money(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 999.99) fail();
  const cents = Math.round(value * 100);
  if (cents < 0 || cents > 99999) fail();
  return cents === 0 ? 0 : cents / 100;
}

// Field yang disimpan. _id, id, dan created_at dari klien diabaikan.
export function validateMasukan(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail();
  const name = text(body.name, 80);
  if (!name) fail();
  if (typeof body.year !== 'number' || !Number.isInteger(body.year) || body.year < 1997 || body.year > 2026) fail();
  if (typeof body.month !== 'number' || !Number.isInteger(body.month) || body.month < 1 || body.month > 12) fail();
  const note = body.note === undefined || body.note === null ? '' : text(body.note, 200);
  return {
    name,
    year: body.year,
    month: body.month,
    price_usd: money(body.price_usd),
    genres: genresOf(body.genres),
    tags: tagsOf(body.tags),
    note
  };
}

function publicItem(doc) {
  return {
    id: String(doc._id),
    name: doc.name,
    year: doc.year,
    month: doc.month,
    price_usd: doc.price_usd ?? null,
    genres: Array.isArray(doc.genres) ? [...doc.genres] : doc.genres,
    tags: Array.isArray(doc.tags) ? [...doc.tags] : doc.tags,
    note: doc.note ?? '',
    created_at: doc.created_at
  };
}

export function storageOpens() {
  return opens;
}

export async function closeMasukan() {
  const current = client;
  client = undefined;
  if (current) await current.close();
}

async function useCollection(fn) {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    const err = new Error('kosong');
    err.code = 'NO_URI';
    throw err;
  }
  if (!client) {
    const {MongoClient} = await import('mongodb');
    const next = new MongoClient(uri, {serverSelectionTimeoutMS: 5000, maxPoolSize: 3});
    client = next;
    opens += 1;
  }
  try {
    return await fn(client.db('steam_indie').collection('masukan'));
  } catch (err) {
    if (err instanceof MasukanError) throw err;
    await closeMasukan();
    throw err;
  }
}

export async function readItems(col) {
  const docs = await col.find({}).sort({created_at: -1, _id: 1}).limit(100).toArray();
  return docs.map(publicItem);
}

export function listMasukan() {
  return useCollection(readItems);
}

export function createMasukan(fields) {
  return useCollection(async (col) => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const _id = 'm-' + randomBytes(4).toString('hex');
      const doc = {...fields, _id, created_at: new Date().toISOString()};
      try {
        await col.insertOne(doc);
        return publicItem(doc);
      } catch (err) {
        if (err.code !== 11000) throw err;
      }
    }
    throw new Error('padat');
  });
}

export function updateMasukan(id, fields) {
  if (!ID.test(String(id ?? ''))) throw new MasukanError(404);
  return useCollection(async (col) => {
    const doc = await col.findOneAndUpdate({_id: id}, {$set: fields}, {returnDocument: 'after'});
    if (!doc) throw new MasukanError(404);
    return publicItem(doc);
  });
}

export function deleteMasukan(id) {
  if (!ID.test(String(id ?? ''))) throw new MasukanError(404);
  return useCollection(async (col) => {
    const result = await col.deleteOne({_id: id});
    if (!result.deletedCount) throw new MasukanError(404);
  });
}

const BLOB_FILE = 'masukan.json';
const BLOB_DOWN = 'Penyimpanan sedang tidak terjangkau. Coba lagi sebentar.';
let blobHooks = null;

export function hasBlobToken() {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  return typeof token === 'string' && token.length > 0;
}

// Hanya untuk uji. Jalur ini tidak memanggil jaringan.
export function setBlobHooks(hooks) {
  blobHooks = hooks;
}

export function blobReadOptions() {
  return {access: 'private', useCache: false, token: process.env.BLOB_READ_WRITE_TOKEN};
}

export function blobWriteOptions() {
  return {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
    cacheControlMaxAge: 60,
    token: process.env.BLOB_READ_WRITE_TOKEN
  };
}

function failBlob(err) {
  const wrapped = new MasukanError(503, BLOB_DOWN);
  wrapped.code = err?.name || 'blob';
  return wrapped;
}

export function sortMasukan(items) {
  return [...items].sort((a, b) => {
    if (a.created_at !== b.created_at) return a.created_at < b.created_at ? 1 : -1;
    return String(a.id).localeCompare(String(b.id));
  }).slice(0, 100);
}

function asItem(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const id = String(row.id ?? '');
  if (!ID.test(id)) return null;
  return {
    id,
    name: row.name,
    year: row.year,
    month: row.month,
    price_usd: row.price_usd ?? null,
    genres: Array.isArray(row.genres) ? [...row.genres] : row.genres,
    tags: Array.isArray(row.tags) ? [...row.tags] : row.tags,
    note: row.note ?? '',
    created_at: row.created_at
  };
}

export function parseStored(text) {
  if (text === undefined || text === null) return [];
  const raw = String(text).trim();
  if (!raw) return [];
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new MasukanError(503, BLOB_DOWN);
  }
  const rows = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : null);
  if (!rows) throw new MasukanError(503, BLOB_DOWN);
  return sortMasukan(rows.map(asItem).filter(Boolean));
}

export function addMasukan(items, fields) {
  const ids = new Set(items.map((item) => item.id));
  let id = '';
  for (let attempt = 0; attempt < 5; attempt++) {
    id = 'm-' + randomBytes(4).toString('hex');
    if (!ids.has(id)) break;
  }
  if (!id || ids.has(id)) throw new Error('padat');
  const item = {...fields, id, created_at: new Date().toISOString()};
  return {item, items: sortMasukan([item, ...items])};
}

export function editMasukan(items, id, fields) {
  if (!ID.test(String(id ?? ''))) throw new MasukanError(404);
  const index = items.findIndex((item) => item.id === id);
  if (index < 0) throw new MasukanError(404);
  const item = {...fields, id, created_at: items[index].created_at};
  const next = items.slice();
  next[index] = item;
  return {item, items: sortMasukan(next)};
}

export function dropMasukan(items, id) {
  if (!ID.test(String(id ?? ''))) throw new MasukanError(404);
  const next = items.filter((item) => item.id !== id);
  if (next.length === items.length) throw new MasukanError(404);
  return sortMasukan(next);
}

async function readBlobText() {
  if (blobHooks) return blobHooks.read();
  try {
    const result = await get(BLOB_FILE, blobReadOptions());
    if (!result || result.statusCode !== 200 || !result.stream) return '';
    return await new Response(result.stream).text();
  } catch (err) {
    if (err?.name === 'BlobNotFoundError') return '';
    throw failBlob(err);
  }
}

async function writeBlobText(text) {
  const options = blobWriteOptions();
  if (blobHooks) {
    return blobHooks.write(text, {
      pathname: BLOB_FILE,
      access: options.access,
      addRandomSuffix: options.addRandomSuffix,
      allowOverwrite: options.allowOverwrite,
      contentType: options.contentType,
      cacheControlMaxAge: options.cacheControlMaxAge
    });
  }
  try {
    await put(BLOB_FILE, text, options);
  } catch (err) {
    throw failBlob(err);
  }
}

async function loadBlobItems() {
  return parseStored(await readBlobText());
}

async function storeBlobItems(items) {
  await writeBlobText(JSON.stringify({items}));
}

export async function listBlob() {
  return loadBlobItems();
}

export async function createBlob(fields) {
  const next = addMasukan(await loadBlobItems(), fields);
  await storeBlobItems(next.items);
  return next.item;
}

export async function updateBlob(id, fields) {
  const next = editMasukan(await loadBlobItems(), id, fields);
  await storeBlobItems(next.items);
  return next.item;
}

export async function deleteBlob(id) {
  const next = dropMasukan(await loadBlobItems(), id);
  await storeBlobItems(next);
}
