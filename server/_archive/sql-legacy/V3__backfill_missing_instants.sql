-- V3__backfill_missing_instants.sql
-- Db.ts() silently returned null for every 'dd-MM HH:mm:ss' string until the year-default bug was
-- fixed, so anything written between V1 and now has a varchar timestamp and a NULL *_dt twin.
-- Same rule as V1: assume the current year, step back one when that guess lands in the future.

UPDATE comments SET posted_dt = STR_TO_DATE(CONCAT(YEAR(NOW()), '-', posted_at), '%Y-%d-%m %H:%i:%s')
	WHERE posted_dt IS NULL AND posted_at IS NOT NULL AND posted_at <> '';
UPDATE comments SET posted_dt = DATE_SUB(posted_dt, INTERVAL 1 YEAR) WHERE posted_dt > NOW();

UPDATE votes SET cast_dt = STR_TO_DATE(CONCAT(YEAR(NOW()), '-', cast_at), '%Y-%d-%m %H:%i:%s')
	WHERE cast_dt IS NULL AND cast_at IS NOT NULL AND cast_at <> '';
UPDATE votes SET cast_dt = DATE_SUB(cast_dt, INTERVAL 1 YEAR) WHERE cast_dt > NOW();

UPDATE bills SET tabled_dt = STR_TO_DATE(CONCAT(YEAR(NOW()), '-', tabled_at), '%Y-%d-%m %H:%i:%s')
	WHERE tabled_dt IS NULL AND tabled_at IS NOT NULL AND tabled_at <> '';
UPDATE bills SET tabled_dt = DATE_SUB(tabled_dt, INTERVAL 1 YEAR) WHERE tabled_dt > NOW();

UPDATE amendments SET created_dt = STR_TO_DATE(CONCAT(YEAR(NOW()), '-', created_at), '%Y-%d-%m %H:%i:%s')
	WHERE created_dt IS NULL AND created_at IS NOT NULL AND created_at <> '';
UPDATE ledger SET created_dt = STR_TO_DATE(CONCAT(YEAR(NOW()), '-', created_at), '%Y-%d-%m %H:%i:%s')
	WHERE created_dt IS NULL AND created_at IS NOT NULL AND created_at <> '';
UPDATE users SET joined_dt = STR_TO_DATE(CONCAT(YEAR(NOW()), '-', joined_at), '%Y-%d-%m %H:%i:%s')
	WHERE joined_dt IS NULL AND joined_at IS NOT NULL AND joined_at <> '';
