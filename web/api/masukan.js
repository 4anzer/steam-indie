import {MasukanError, validateMasukan, listMasukan, createMasukan, updateMasukan, deleteMasukan, hasBlobToken, listBlob, createBlob, updateBlob, deleteBlob} from '../server/masukan.js';

const MSG = {
  400: 'Periksa nama, tahun, dan harga.',
  403: 'Data sendiri hanya bisa diubah di komputer kelompok.',
  404: 'Data tidak ditemukan.',
  413: 'Data terlalu besar.',
  503: 'Basis data belum tersambung. Jalankan situs dari komputer kelompok.'
};
const LIMIT = 8192;

// Token blob membuka formulir. Tanpa token, VERCEL tetap mengunci. Host dan soket tidak dipakai.
function onVercel() {
  return process.env.VERCEL !== undefined;
}

function declaredLength(req) {
  const raw = req.headers?.['content-length'];
  const value = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isFinite(value) ? value : 0;
}

async function readBody(req) {
  if (declaredLength(req) > LIMIT) throw new MasukanError(413);
  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of req) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += buf.length;
      if (size > LIMIT) throw new MasukanError(413);
      chunks.push(buf);
    }
  } catch (err) {
    if (err instanceof MasukanError) throw err;
    throw new MasukanError(400);
  }
  return Buffer.concat(chunks);
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  const method = String(req.method || 'GET').toUpperCase();
  try {
    if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(method)) {
      res.setHeader('Allow', 'GET, POST, PATCH, DELETE');
      res.statusCode = 405;
      return res.end('{}');
    }
    if (hasBlobToken()) {
      await handleBlob(req, res, method);
      return;
    }
    if (onVercel()) {
      if (method === 'GET') {
        res.statusCode = 200;
        return res.end(JSON.stringify({local: false, items: [], notice: MSG[403]}));
      }
      res.statusCode = 403;
      return res.end(JSON.stringify({error: MSG[403]}));
    }
    // Basis URL hanya untuk mengurai path. Bukan keputusan lokasi server.
    const url = new URL(req.url || '/api/masukan', 'http://localhost');
    const id = url.searchParams.get('id');
    if (method === 'GET') {
      if (declaredLength(req) > LIMIT) throw new MasukanError(413);
      const items = await listMasukan();
      res.statusCode = 200;
      return res.end(JSON.stringify({items, local: true}));
    }
    if (method === 'DELETE') {
      if (declaredLength(req) > LIMIT) throw new MasukanError(413);
      await deleteMasukan(id);
      res.statusCode = 200;
      return res.end(JSON.stringify({ok: true}));
    }
    const raw = await readBody(req);
    let body = null;
    if (raw.length) {
      try {
        body = JSON.parse(raw.toString('utf8'));
      } catch {
        throw new MasukanError(400);
      }
    }
    const fields = validateMasukan(body);
    if (method === 'POST') {
      const item = await createMasukan(fields);
      res.statusCode = 201;
      return res.end(JSON.stringify({item}));
    }
    const item = await updateMasukan(id, fields);
    res.statusCode = 200;
    return res.end(JSON.stringify({item}));
  } catch (err) {
    const status = err instanceof MasukanError ? err.status : 503;
    // Pesan driver, alamat, dan token tidak ikut ke respons.
    if (status === 503) console.error('Rilis Indie', 'masukan', err.name, err.code || 'internal');
    res.statusCode = status;
    const error = (err instanceof MasukanError && err.safe) || MSG[status] || MSG[503];
    return res.end(JSON.stringify({error}));
  }
}

async function handleBlob(req, res, method) {
  const url = new URL(req.url || '/api/masukan', 'http://localhost');
  const id = url.searchParams.get('id');
  if (method === 'GET') {
    if (declaredLength(req) > LIMIT) throw new MasukanError(413);
    const items = await listBlob();
    res.statusCode = 200;
    return res.end(JSON.stringify({items, local: true}));
  }
  if (method === 'DELETE') {
    if (declaredLength(req) > LIMIT) throw new MasukanError(413);
    await deleteBlob(id);
    res.statusCode = 200;
    return res.end(JSON.stringify({ok: true}));
  }
  const raw = await readBody(req);
  let body = null;
  if (raw.length) {
    try {
      body = JSON.parse(raw.toString('utf8'));
    } catch {
      throw new MasukanError(400);
    }
  }
  const fields = validateMasukan(body);
  if (method === 'POST') {
    const item = await createBlob(fields);
    res.statusCode = 201;
    return res.end(JSON.stringify({item}));
  }
  const item = await updateBlob(id, fields);
  res.statusCode = 200;
  return res.end(JSON.stringify({item}));
}
