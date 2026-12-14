-- Audit games.parquet. Hanya SELECT, tidak mengubah data.
-- Jalankan dari folder steam-indie. Ada dua SELECT, jalankan satu per satu.
-- Null pada nama, tanggal, harga, pemilik, omzet, rasio, genre, dan tag diizinkan.
-- appid wajib terisi, lebih dari 0, dan unik.

WITH diharapkan(nama, tipe) AS (
  VALUES
    ('appid', 'BIGINT'),
    ('name', 'VARCHAR'),
    ('release_date', 'TIMESTAMP'),
    ('price_usd', 'DOUBLE'),
    ('owners', 'DOUBLE'),
    ('revenue', 'DOUBLE'),
    ('positive_ratio', 'DOUBLE'),
    ('genres', 'VARCHAR'),
    ('tags', 'VARCHAR')
),
skema AS (
  SELECT name AS nama, any_value(duckdb_type) AS tipe
  FROM parquet_schema('data/processed/games.parquet')
  WHERE name IN (SELECT nama FROM diharapkan)
  GROUP BY name
),
permainan AS (
  SELECT appid, name, release_date, price_usd, owners, revenue,
         positive_ratio, genres, tags
  FROM read_parquet('data/processed/games.parquet')
),
baris AS (
  SELECT
    (appid IS NOT NULL AND appid > 0) AS appid_sah,
    (name IS NULL OR length(trim(name)) > 0) AS nama_sah,
    (
      release_date IS NULL
      OR CAST(release_date AS DATE) BETWEEN DATE '1990-01-01' AND CURRENT_DATE
    ) AS tanggal_sah,
    (
      price_usd IS NULL
      OR (isfinite(price_usd) AND price_usd >= 0)
    ) AS harga_sah,
    (
      owners IS NULL
      OR (isfinite(owners) AND owners >= 0)
    ) AS pemilik_sah,
    (
      ((owners IS NULL OR price_usd IS NULL) AND revenue IS NULL)
      OR (
        owners IS NOT NULL
        AND price_usd IS NOT NULL
        AND revenue IS NOT NULL
        AND isfinite(owners)
        AND isfinite(price_usd)
        AND isfinite(revenue)
        AND abs(revenue - owners * price_usd) <= 0.01
      )
    ) AS omzet_sah,
    (
      positive_ratio IS NULL
      OR (
        isfinite(positive_ratio)
        AND positive_ratio BETWEEN 0 AND 1
      )
    ) AS rasio_sah,
    (
      genres IS NULL
      OR (
        length(list_filter(string_split(genres, '|'), lambda x: length(trim(x)) > 0)) > 0
        AND length(list_filter(string_split(genres, '|'), lambda x: length(trim(x)) = 0)) = 0
      )
    ) AS genre_sah,
    (
      tags IS NULL
      OR tags = ''
      OR (
        length(list_filter(string_split(tags, '|'), lambda x: length(trim(x)) > 0)) > 0
        AND length(list_filter(string_split(tags, '|'), lambda x: length(trim(x)) = 0)) = 0
      )
    ) AS tag_sah,
    appid IS NULL AS appid_null,
    name IS NULL AS nama_null,
    release_date IS NULL AS tanggal_null,
    price_usd IS NULL AS harga_null,
    owners IS NULL AS pemilik_null,
    revenue IS NULL AS omzet_null,
    positive_ratio IS NULL AS rasio_null,
    genres IS NULL AS genre_null,
    (tags IS NULL OR tags = '') AS tag_kosong
  FROM permainan
),
ringkas AS (
  SELECT
    count(*) AS jumlah,
    count(*) FILTER (WHERE appid_null) AS appid_null,
    count(*) FILTER (WHERE NOT appid_sah) AS appid_gagal,
    (
      SELECT count(*)
      FROM (
        SELECT appid
        FROM permainan
        GROUP BY appid
        HAVING count(*) > 1
      )
    ) AS appid_ganda,
    count(*) FILTER (WHERE NOT nama_sah) AS nama_gagal,
    count(*) FILTER (WHERE nama_null) AS nama_null,
    count(*) FILTER (WHERE NOT tanggal_sah) AS tanggal_gagal,
    count(*) FILTER (WHERE tanggal_null) AS tanggal_null,
    count(*) FILTER (WHERE NOT harga_sah) AS harga_gagal,
    count(*) FILTER (WHERE harga_null) AS harga_null,
    count(*) FILTER (WHERE NOT pemilik_sah) AS pemilik_gagal,
    count(*) FILTER (WHERE pemilik_null) AS pemilik_null,
    count(*) FILTER (WHERE NOT omzet_sah) AS omzet_gagal,
    count(*) FILTER (WHERE omzet_null) AS omzet_null,
    count(*) FILTER (WHERE NOT rasio_sah) AS rasio_gagal,
    count(*) FILTER (WHERE rasio_null) AS rasio_null,
    count(*) FILTER (WHERE NOT genre_sah) AS genre_gagal,
    count(*) FILTER (WHERE genre_null) AS genre_null,
    count(*) FILTER (WHERE NOT tag_sah) AS tag_gagal,
    count(*) FILTER (WHERE tag_kosong) AS tag_kosong
  FROM baris
),
tipe AS (
  SELECT count(*) AS tipe_gagal
  FROM diharapkan AS e
  LEFT JOIN skema AS s USING (nama)
  WHERE s.tipe IS DISTINCT FROM e.tipe
),
gabung AS (
  SELECT * FROM ringkas CROSS JOIN tipe
)
SELECT urutan, pemeriksaan, lolos, jumlah_gagal, catatan
FROM (
  SELECT
    1 AS urutan,
    'jumlah_baris' AS pemeriksaan,
    jumlah >= 50000 AS lolos,
    CASE WHEN jumlah >= 50000 THEN 0 ELSE 50000 - jumlah END AS jumlah_gagal,
    'Ada ' || jumlah::VARCHAR || ' baris. Minimal 50000.' AS catatan
  FROM gabung
  UNION ALL
  SELECT
    2,
    'skema_dan_tipe',
    tipe_gagal = 0,
    tipe_gagal,
    'Wajib ada: appid BIGINT, name VARCHAR, release_date TIMESTAMP, price_usd DOUBLE, owners DOUBLE, revenue DOUBLE, positive_ratio DOUBLE, genres VARCHAR, tags VARCHAR.'
  FROM gabung
  UNION ALL
  SELECT
    3,
    'appid',
    appid_ganda = 0 AND appid_gagal = 0,
    appid_ganda + appid_gagal,
    'Kunci tidak kosong, lebih dari 0, dan tidak ganda. Kosong: ' || appid_null::VARCHAR || '. Ganda: ' || appid_ganda::VARCHAR || '.'
  FROM gabung
  UNION ALL
  SELECT
    4,
    'name',
    nama_gagal = 0,
    nama_gagal,
    'Spasi atau string kosong ditolak. Null diizinkan: ' || nama_null::VARCHAR || '.'
  FROM gabung
  UNION ALL
  SELECT
    5,
    'release_date',
    tanggal_gagal = 0,
    tanggal_gagal,
    'Bila terisi, tanggal antara 1990-01-01 dan hari ini. Null diizinkan: ' || tanggal_null::VARCHAR || '.'
  FROM gabung
  UNION ALL
  SELECT
    6,
    'price_usd',
    harga_gagal = 0,
    harga_gagal,
    'Bila terisi, angka berhingga dan tidak negatif. Null diizinkan: ' || harga_null::VARCHAR || '.'
  FROM gabung
  UNION ALL
  SELECT
    7,
    'owners',
    pemilik_gagal = 0,
    pemilik_gagal,
    'Bila terisi, angka berhingga dan tidak negatif. Null diizinkan: ' || pemilik_null::VARCHAR || '.'
  FROM gabung
  UNION ALL
  SELECT
    8,
    'revenue',
    omzet_gagal = 0,
    omzet_gagal,
    'Bila pemilik dan harga terisi, omzet selisih paling banyak 1 sen dari pemilik dikali harga. Selain itu omzet harus kosong. Null: ' || omzet_null::VARCHAR || '.'
  FROM gabung
  UNION ALL
  SELECT
    9,
    'positive_ratio',
    rasio_gagal = 0,
    rasio_gagal,
    'Bila terisi, nilai 0 sampai 1. Null diizinkan: ' || rasio_null::VARCHAR || '.'
  FROM gabung
  UNION ALL
  SELECT
    10,
    'genres',
    genre_gagal = 0,
    genre_gagal,
    'Bila terisi, daftar dipisah | tanpa token kosong. Null diizinkan: ' || genre_null::VARCHAR || '.'
  FROM gabung
  UNION ALL
  SELECT
    11,
    'tags',
    tag_gagal = 0,
    tag_gagal,
    'String kosong berarti tidak ada tag. Token | yang kosong ditolak. Null atau kosong: ' || tag_kosong::VARCHAR || '.'
  FROM gabung
  UNION ALL
  SELECT
    12,
    'semua',
    jumlah >= 50000
      AND tipe_gagal = 0
      AND appid_ganda = 0
      AND appid_gagal = 0
      AND nama_gagal = 0
      AND tanggal_gagal = 0
      AND harga_gagal = 0
      AND pemilik_gagal = 0
      AND omzet_gagal = 0
      AND rasio_gagal = 0
      AND genre_gagal = 0
      AND tag_gagal = 0,
    appid_ganda + appid_gagal + nama_gagal + tanggal_gagal + harga_gagal
      + pemilik_gagal + omzet_gagal + rasio_gagal + genre_gagal + tag_gagal
      + tipe_gagal
      + CASE WHEN jumlah >= 50000 THEN 0 ELSE 1 END,
    'Lolos bila setiap pemeriksaan di atas lolos.'
  FROM gabung
)
ORDER BY urutan;

-- Contoh pelanggaran, paling banyak 5 appid per pemeriksaan.
-- Hasil kosong berarti tidak ada baris yang gagal.
WITH permainan AS (
  SELECT appid, name, release_date, price_usd, owners, revenue,
         positive_ratio, genres, tags
  FROM read_parquet('data/processed/games.parquet')
)
SELECT pemeriksaan, appid, name
FROM (
  (
    SELECT 'appid' AS pemeriksaan, appid, name
    FROM permainan
    WHERE appid IS NULL
       OR appid <= 0
       OR appid IN (
         SELECT appid FROM permainan GROUP BY appid HAVING count(*) > 1
       )
    LIMIT 5
  )
  UNION ALL
  (
    SELECT 'name', appid, name
    FROM permainan
    WHERE name IS NOT NULL AND length(trim(name)) = 0
    LIMIT 5
  )
  UNION ALL
  (
    SELECT 'release_date', appid, name
    FROM permainan
    WHERE release_date IS NOT NULL
      AND CAST(release_date AS DATE) NOT BETWEEN DATE '1990-01-01' AND CURRENT_DATE
    LIMIT 5
  )
  UNION ALL
  (
    SELECT 'price_usd', appid, name
    FROM permainan
    WHERE price_usd IS NOT NULL
      AND NOT (isfinite(price_usd) AND price_usd >= 0)
    LIMIT 5
  )
  UNION ALL
  (
    SELECT 'owners', appid, name
    FROM permainan
    WHERE owners IS NOT NULL
      AND NOT (isfinite(owners) AND owners >= 0)
    LIMIT 5
  )
  UNION ALL
  (
    SELECT 'revenue', appid, name
    FROM permainan
    WHERE NOT (
      ((owners IS NULL OR price_usd IS NULL) AND revenue IS NULL)
      OR (
        owners IS NOT NULL
        AND price_usd IS NOT NULL
        AND revenue IS NOT NULL
        AND isfinite(owners)
        AND isfinite(price_usd)
        AND isfinite(revenue)
        AND abs(revenue - owners * price_usd) <= 0.01
      )
    )
    LIMIT 5
  )
  UNION ALL
  (
    SELECT 'positive_ratio', appid, name
    FROM permainan
    WHERE positive_ratio IS NOT NULL
      AND NOT (isfinite(positive_ratio) AND positive_ratio BETWEEN 0 AND 1)
    LIMIT 5
  )
  UNION ALL
  (
    SELECT 'genres', appid, name
    FROM permainan
    WHERE genres IS NOT NULL
      AND NOT (
        length(list_filter(string_split(genres, '|'), lambda x: length(trim(x)) > 0)) > 0
        AND length(list_filter(string_split(genres, '|'), lambda x: length(trim(x)) = 0)) = 0
      )
    LIMIT 5
  )
  UNION ALL
  (
    SELECT 'tags', appid, name
    FROM permainan
    WHERE tags IS NOT NULL
      AND tags <> ''
      AND NOT (
        length(list_filter(string_split(tags, '|'), lambda x: length(trim(x)) > 0)) > 0
        AND length(list_filter(string_split(tags, '|'), lambda x: length(trim(x)) = 0)) = 0
      )
    LIMIT 5
  )
) AS contoh
ORDER BY pemeriksaan, appid;
