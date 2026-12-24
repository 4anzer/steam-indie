import {describe, test, after} from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import net from 'node:net';
import handler from '../api/masukan.js';
import {validateMasukan, MasukanError, readItems, closeMasukan, storageOpens} from '../server/masukan.js';

const NOTICE = 'Data sendiri hanya bisa diubah di komputer kelompok.';
const HOST = '127.0.0.1';
const PORT = 27017;

function rejects(body) {
  assert.throws(() => validateMasukan(body), (err) => err instanceof MasukanError && err.status === 400);
}

function invoke(method, url, body, headers = {}) {
  const payload = body === undefined ? null : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  const req = Readable.from(payload ? [payload] : []);
  req.method = method;
  req.url = url;
  req.headers = {host: 'rilis-indie.vercel.app'};
  for (const [key, value] of Object.entries(headers)) req.headers[key.toLowerCase()] = value;
  req.socket = {remoteAddress: '203.0.113.8'};
  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 200,
      headers: {},
      setHeader(key, value) { this.headers[key.toLowerCase()] = value; },
      end(data = '') {
        const text = Buffer.isBuffer(data) ? data.toString('utf8') : String(data ?? '');
        resolve({status: this.statusCode, body: text, headers: this.headers});
      }
    };
    Promise.resolve(handler(req, res)).catch(reject);
  });
}

function localMongoUp() {
  return new Promise((resolve) => {
    const socket = net.connect({host: HOST, port: PORT});
    const timer = setTimeout(() => { socket.destroy(); resolve(false); }, 800);
    socket.once('connect', () => { clearTimeout(timer); socket.end(); resolve(true); });
    socket.once('error', () => { clearTimeout(timer); resolve(false); });
  });
}

after(async () => { await closeMasukan(); });

describe('masukan', {concurrency: 1}, () => {
  test('validasi tanpa Mongo', () => {
    const ok = {name: 'Permainan', year: 2024, month: 6, price_usd: 9.99};
    const base = validateMasukan(ok);
    assert.equal(base.name, 'Permainan');
    assert.deepEqual(base.genres, ['Indie']);
    assert.deepEqual(base.tags, []);
    assert.equal(base.note, '');
    assert.equal(base.price_usd, 9.99);
    assert.equal(validateMasukan({...ok, name: '  Halo  '}).name, 'Halo');
    assert.equal(validateMasukan({...ok, name: 'A'.repeat(80)}).name.length, 80);
    assert.equal(validateMasukan({...ok, year: 1997, month: 1, price_usd: 0}).price_usd, 0);
    assert.equal(validateMasukan({...ok, year: 2026, month: 12, price_usd: 999.99}).price_usd, 999.99);
    assert.equal(validateMasukan({...ok, price_usd: null}).price_usd, null);
    assert.equal(validateMasukan(ok).price_usd, 9.99);
    assert.deepEqual(validateMasukan({...ok, genres: ' Puzzle, Indie '}).genres, ['Puzzle', 'Indie']);
    assert.deepEqual(validateMasukan({...ok, genres: ''}).genres, ['Indie']);
    assert.deepEqual(validateMasukan({...ok, genres: ['RPG', 'Adventure', 'Action', 'Strategy', 'Casual']}).genres.length, 5);
    assert.equal(validateMasukan({...ok, genres: ['A'.repeat(40)]}).genres[0].length, 40);
    assert.equal(validateMasukan({...ok, note: '  catatan  '}).note, 'catatan');
    assert.equal(validateMasukan({...ok, note: 'N'.repeat(200)}).note.length, 200);
    assert.equal(validateMasukan({...ok, tags: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']}).tags.length, 8);
    const stripped = validateMasukan({...ok, _id: 'm-00000000', id: 'm-11111111', created_at: 'no'});
    assert.deepEqual(Object.keys(stripped).sort(), ['genres', 'month', 'name', 'note', 'price_usd', 'tags', 'year']);
    rejects({...ok, name: ''});
    rejects({...ok, name: '   '});
    rejects({...ok, name: 'A'.repeat(81)});
    rejects({...ok, year: 1996});
    rejects({...ok, year: 2027});
    rejects({...ok, year: 2024.5});
    rejects({...ok, year: '2024'});
    rejects({...ok, month: 0});
    rejects({...ok, month: 13});
    rejects({...ok, price_usd: -1});
    rejects({...ok, price_usd: 1000});
    rejects({...ok, price_usd: '1'});
    rejects({...ok, genres: ['a', 'b', 'c', 'd', 'e', 'f']});
    rejects({...ok, genres: ['A'.repeat(41)]});
    rejects({...ok, genres: [1]});
    rejects({...ok, tags: 'uji'});
    rejects({...ok, tags: ['1', '2', '3', '4', '5', '6', '7', '8', '9']});
    rejects({...ok, note: 'N'.repeat(201)});
    rejects({...ok, note: 1});
    rejects(null);
    rejects([]);
    assert.equal(storageOpens(), 0);
  });

  test('daftar paling banyak 100', async () => {
    let sort, limit;
    const col = {
      find() { return this; },
      sort(value) { sort = value; return this; },
      limit(value) { limit = value; return this; },
      async toArray() {
        return [{_id: 'm-abcdef01', name: 'A', year: 2020, month: 1, price_usd: null, genres: ['Indie'], tags: [], note: '', created_at: '2026-01-01T00:00:00.000Z'}];
      }
    };
    const items = await readItems(col);
    assert.deepEqual(sort, {created_at: -1, _id: 1});
    assert.equal(limit, 100);
    assert.equal(items[0].id, 'm-abcdef01');
    assert.equal(Object.hasOwn(items[0], '_id'), false);
    assert.equal(storageOpens(), 0);
  });

  test('HTTP tanpa Mongo, Host diabaikan, VERCEL tidak membuka klien', async () => {
    const prevUri = process.env.MONGODB_URI;
    const prevVercel = process.env.VERCEL;
    delete process.env.MONGODB_URI;
    delete process.env.VERCEL;
    try {
      assert.equal(storageOpens(), 0);
      const bad = await invoke('POST', '/api/masukan', {name: '', year: 2020, month: 1, price_usd: 1});
      assert.equal(bad.status, 400);
      assert.deepEqual(JSON.parse(bad.body), {error: 'Periksa nama, tahun, dan harga.'});
      const put = await invoke('PUT', '/api/masukan', {});
      assert.equal(put.status, 405);
      assert.equal(put.body, '{}');
      assert.equal(put.headers.allow, 'GET, POST, PATCH, DELETE');
      const edge = await invoke('POST', '/api/masukan', ' '.repeat(8192));
      assert.equal(edge.status, 400);
      const huge = await invoke('POST', '/api/masukan', ' '.repeat(8193));
      assert.equal(huge.status, 413);
      assert.deepEqual(JSON.parse(huge.body), {error: 'Data terlalu besar.'});
      const header = await invoke('POST', '/api/masukan', {name: 'A', year: 2020, month: 1, price_usd: 0}, {'content-length': '9000'});
      assert.equal(header.status, 413);
      const missing = await invoke('DELETE', '/api/masukan?id=bukan');
      assert.equal(missing.status, 404);
      assert.deepEqual(JSON.parse(missing.body), {error: 'Data tidak ditemukan.'});
      const down = await invoke('POST', '/api/masukan', {name: 'UJI-CRUD-Mati', year: 2020, month: 1, price_usd: 1});
      assert.equal(down.status, 503);
      assert.deepEqual(JSON.parse(down.body), {error: 'Basis data belum tersambung. Jalankan situs dari komputer kelompok.'});
      assert.equal(/mongo|27017|mongodb/i.test(down.body), false);
      const listed = await invoke('GET', '/api/masukan');
      assert.equal(listed.status, 503);
      assert.equal(storageOpens(), 0);

      process.env.VERCEL = '1';
      const cloud = await invoke('GET', '/api/masukan');
      assert.equal(cloud.status, 200);
      assert.equal(cloud.body, '{"local":false,"items":[],"notice":"Data sendiri hanya bisa diubah di komputer kelompok."}');
      assert.equal(JSON.parse(cloud.body).notice, NOTICE);
      for (const method of ['POST', 'PATCH', 'DELETE']) {
        const denied = await invoke(method, '/api/masukan?id=m-abcdef12', {name: 'UJI', year: 2020, month: 1, price_usd: 0});
        assert.equal(denied.status, 403);
        assert.deepEqual(JSON.parse(denied.body), {error: NOTICE});
      }
      const deniedHuge = await invoke('POST', '/api/masukan', 'x'.repeat(9000));
      assert.equal(deniedHuge.status, 403);
      assert.equal(storageOpens(), 0);
    } finally {
      if (prevUri === undefined) delete process.env.MONGODB_URI;
      else process.env.MONGODB_URI = prevUri;
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
    }
  });

  test('CRUD Mongo lokal', {timeout: 60000}, async (t) => {
    if (!await localMongoUp()) {
      t.skip('Mongo di 127.0.0.1:27017 tidak hidup');
      return;
    }
    const prevUri = process.env.MONGODB_URI;
    const prevVercel = process.env.VERCEL;
    delete process.env.VERCEL;
    // Hanya proses uji ini. Jangan menyalin variabel ini ke Vercel.
    process.env.MONGODB_URI = `mongodb://${HOST}:${PORT}`;
    let probe;
    try {
      const {MongoClient} = await import('mongodb');
      probe = new MongoClient(process.env.MONGODB_URI, {serverSelectionTimeoutMS: 5000, maxPoolSize: 1});
      const db = probe.db('steam_indie');
      await db.collection('masukan').deleteMany({name: /^UJI-CRUD-/});
      const gamesBefore = await db.collection('games').countDocuments();
      const exportsBefore = await db.collection('exports').countDocuments();
      const metaBefore = await db.collection('exports').findOne({_id: 'steam-indie/v1'}, {projection: {meta: 1}});

      const post = await invoke('POST', '/api/masukan', {
        name: '  UJI-CRUD-Satu  ',
        year: 2026,
        month: 12,
        price_usd: 4.99,
        genres: 'Indie, Puzzle',
        tags: ['uji'],
        note: 'catatan uji',
        _id: 'm-00000000',
        id: 'm-11111111'
      });
      assert.equal(post.status, 201);
      const created = JSON.parse(post.body);
      assert.match(created.item.id, /^m-[0-9a-f]{8}$/);
      assert.notEqual(created.item.id, 'm-00000000');
      assert.notEqual(created.item.id, 'm-11111111');
      assert.equal(created.item.name, 'UJI-CRUD-Satu');
      assert.equal(created.item.year, 2026);
      assert.equal(created.item.month, 12);
      assert.equal(created.item.price_usd, 4.99);
      assert.deepEqual(created.item.genres, ['Indie', 'Puzzle']);
      assert.deepEqual(created.item.tags, ['uji']);
      assert.equal(created.item.note, 'catatan uji');
      assert.equal(Object.hasOwn(created.item, '_id'), false);
      assert.equal(Number.isNaN(Date.parse(created.item.created_at)), false);
      const stored = await db.collection('masukan').findOne({_id: created.item.id});
      assert.equal(stored.name, 'UJI-CRUD-Satu');
      assert.equal(await db.collection('games').findOne({_id: created.item.id}), null);

      await new Promise((resolve) => setTimeout(resolve, 20));
      const second = await invoke('POST', '/api/masukan', {
        name: 'UJI-CRUD-Dua', year: 2025, month: 3, price_usd: null, genres: [], tags: [], note: ''
      });
      assert.equal(second.status, 201);
      const other = JSON.parse(second.body).item;
      const got = await invoke('GET', '/api/masukan');
      assert.equal(got.status, 200);
      const listed = JSON.parse(got.body);
      assert.equal(listed.local, true);
      assert.equal(listed.notice, undefined);
      const ours = listed.items.filter((item) => item.id === created.item.id || item.id === other.id);
      assert.equal(ours.length, 2);
      assert.ok(listed.items.findIndex((item) => item.id === other.id) < listed.items.findIndex((item) => item.id === created.item.id));

      const patched = await invoke('PATCH', '/api/masukan?id=' + other.id, {
        name: 'UJI-CRUD-Dua', year: 2025, month: 3, price_usd: null, genres: ['Adventure'], tags: [], note: 'ubah'
      });
      assert.equal(patched.status, 200);
      const changed = JSON.parse(patched.body).item;
      assert.equal(changed.price_usd, null);
      assert.equal(changed.note, 'ubah');
      assert.deepEqual(changed.genres, ['Adventure']);
      assert.equal(changed.created_at, other.created_at);
      assert.equal(changed.id, other.id);

      const removed = await invoke('DELETE', '/api/masukan?id=' + created.item.id);
      assert.equal(removed.status, 200);
      assert.deepEqual(JSON.parse(removed.body), {ok: true});
      const again = await invoke('DELETE', '/api/masukan?id=' + created.item.id);
      assert.equal(again.status, 404);
      await invoke('DELETE', '/api/masukan?id=' + other.id);
      const left = await db.collection('masukan').countDocuments({name: /^UJI-CRUD-/});
      assert.equal(left, 0);

      const gamesAfter = await db.collection('games').countDocuments();
      const exportsAfter = await db.collection('exports').countDocuments();
      const metaAfter = await db.collection('exports').findOne({_id: 'steam-indie/v1'}, {projection: {meta: 1}});
      assert.equal(gamesBefore, gamesAfter);
      assert.equal(exportsBefore, exportsAfter);
      assert.equal(metaBefore?.meta?.sha256, metaAfter?.meta?.sha256);
      assert.equal(metaBefore?.meta?.total, metaAfter?.meta?.total);
      const snippet = {items: ours, local: true};
      console.log('BUKTI_POST ' + post.body);
      console.log('BUKTI_GET ' + JSON.stringify(snippet));
      console.log('BUKTI_GAMES ' + gamesBefore + ' ' + gamesAfter);
      console.log('BUKTI_EXPORTS ' + exportsBefore + ' ' + exportsAfter);
    } finally {
      try {
        if (probe) await probe.db('steam_indie').collection('masukan').deleteMany({name: /^UJI-CRUD-/});
      } catch (err) {
        console.error('pembersihan', err.name);
      }
      await probe?.close().catch((err) => console.error('tutup', err.name));
      await closeMasukan();
      if (prevUri === undefined) delete process.env.MONGODB_URI;
      else process.env.MONGODB_URI = prevUri;
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
    }
  });
});
