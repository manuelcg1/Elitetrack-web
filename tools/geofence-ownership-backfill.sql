-- Autor de las geocercas y carpetas que ya existían antes de registrar quién las crea.
--
-- Sin esto, todo lo anterior queda como «de EliteTrack» y los usuarios dejan de poder editar
-- lo que ellos mismos crearon. Regla (conservadora): si lo tiene asignado UN solo usuario, ese
-- usuario no es administrador y ningún administrador lo tiene, se toma como creado por él.
-- Todo lo demás se queda como de EliteTrack (el administrador puede corregirlo después).
--
-- Uso:  1) correr solo la parte «VISTA PREVIA» y revisar;  2) correr la parte «APLICAR».
-- Se puede repetir sin riesgo: solo toca lo que aún no tiene autor.

-- ===================== VISTA PREVIA (no cambia nada) =====================
WITH candidatos AS (
  SELECT ug.geofenceid AS id, MIN(ug.userid) AS autor
  FROM tc_user_geofence ug
  JOIN tc_users u ON u.id = ug.userid
  GROUP BY ug.geofenceid
  HAVING COUNT(*) = 1 AND BOOL_AND(NOT u.administrator)
)
SELECT 'geocerca' AS tipo, g.id, g.name, u.email AS autor
FROM candidatos c
JOIN tc_geofences g ON g.id = c.id
JOIN tc_users u ON u.id = c.autor
WHERE COALESCE(g.createdby, 0) = 0
UNION ALL
SELECT 'carpeta', f.id, f.name, u.email
FROM (
  SELECT uf.geofencefolderid AS id, MIN(uf.userid) AS autor
  FROM tc_user_geofencefolder uf
  JOIN tc_users u ON u.id = uf.userid
  GROUP BY uf.geofencefolderid
  HAVING COUNT(*) = 1 AND BOOL_AND(NOT u.administrator)
) c
JOIN tc_geofence_folders f ON f.id = c.id
JOIN tc_users u ON u.id = c.autor
WHERE COALESCE(f.createdby, 0) = 0
ORDER BY 4, 1, 3;

-- ===================== APLICAR =====================
-- BEGIN;
--
-- UPDATE tc_geofences g SET createdby = c.autor
-- FROM (
--   SELECT ug.geofenceid AS id, MIN(ug.userid) AS autor
--   FROM tc_user_geofence ug JOIN tc_users u ON u.id = ug.userid
--   GROUP BY ug.geofenceid
--   HAVING COUNT(*) = 1 AND BOOL_AND(NOT u.administrator)
-- ) c
-- WHERE g.id = c.id AND COALESCE(g.createdby, 0) = 0;
--
-- UPDATE tc_geofence_folders f SET createdby = c.autor
-- FROM (
--   SELECT uf.geofencefolderid AS id, MIN(uf.userid) AS autor
--   FROM tc_user_geofencefolder uf JOIN tc_users u ON u.id = uf.userid
--   GROUP BY uf.geofencefolderid
--   HAVING COUNT(*) = 1 AND BOOL_AND(NOT u.administrator)
-- ) c
-- WHERE f.id = c.id AND COALESCE(f.createdby, 0) = 0;
--
-- -- Lo anterior no aparece como «NUEVA» para el administrador.
-- UPDATE tc_geofences SET reviewedat = NOW() WHERE createdby > 0 AND reviewedat IS NULL
--   AND (createdat IS NULL);
-- UPDATE tc_geofence_folders SET reviewedat = NOW() WHERE createdby > 0 AND reviewedat IS NULL
--   AND (createdat IS NULL);
--
-- COMMIT;
