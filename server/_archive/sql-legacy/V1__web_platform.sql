-- V1__web_platform.sql
-- additive only: the console app must keep working after this runs.
-- run by lgp.db.Migrator on startup; recorded in schema_history, applied once.

-- provenance: the SPA used to infer this from `seed: true|false` in JS
ALTER TABLE bills  ADD COLUMN origin VARCHAR(16) NOT NULL DEFAULT 'seed';
ALTER TABLE bills  ADD COLUMN category VARCHAR(64);
ALTER TABLE bills  ADD COLUMN alias VARCHAR(120);
ALTER TABLE ledger ADD COLUMN origin VARCHAR(16) NOT NULL DEFAULT 'seed';
ALTER TABLE ledger ADD COLUMN org VARCHAR(16);
ALTER TABLE ledger ADD COLUMN src_then_label VARCHAR(120);
ALTER TABLE ledger ADD COLUMN src_now_label VARCHAR(120);

-- real instants. the varchar columns hold 'dd-MM HH:mm:ss' with no year, which
-- relTime() on the client cannot parse, so every table gets a DATETIME(3) twin.
ALTER TABLE bills      ADD COLUMN tabled_dt DATETIME(3) NULL;
ALTER TABLE votes      ADD COLUMN cast_dt DATETIME(3) NULL;
ALTER TABLE comments   ADD COLUMN posted_dt DATETIME(3) NULL;
ALTER TABLE amendments ADD COLUMN created_dt DATETIME(3) NULL;
ALTER TABLE ledger     ADD COLUMN created_dt DATETIME(3) NULL;
ALTER TABLE users      ADD COLUMN joined_dt DATETIME(3) NULL;

-- per-user toggles that are anonymous in localStorage today
CREATE TABLE IF NOT EXISTS verifies (
	id BIGINT PRIMARY KEY AUTO_INCREMENT,
	ledger_id BIGINT NOT NULL,
	user_id BIGINT NOT NULL,
	created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
	UNIQUE KEY v_ledger_user (ledger_id, user_id),
	FOREIGN KEY (ledger_id) REFERENCES ledger(id) ON DELETE CASCADE,
	FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS reports (
	id BIGINT PRIMARY KEY AUTO_INCREMENT,
	kind VARCHAR(16) NOT NULL,
	ref_id VARCHAR(64) NOT NULL,
	reason VARCHAR(64),
	note TEXT,
	user_id BIGINT,
	created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
	KEY r_lookup (kind, ref_id),
	KEY r_user (user_id, kind, ref_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS subscriptions (
	id BIGINT PRIMARY KEY AUTO_INCREMENT,
	email VARCHAR(190) UNIQUE NOT NULL,
	cadence VARCHAR(24) DEFAULT 'weekly',
	created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- opaque bearer tokens for guest citizens (the web app has no passwords)
CREATE TABLE IF NOT EXISTS sessions (
	token CHAR(40) PRIMARY KEY,
	user_id BIGINT NOT NULL,
	created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
	last_seen DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
	KEY s_user (user_id),
	FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- indexes for the web queries (the TUI reads whole tables, the web pages filter)
CREATE INDEX c_target ON comments (target_type, target_id, id);
CREATE INDEX b_status ON bills (status, closes_at);
CREATE INDEX a_bill ON amendments (bill_id, created_at);
CREATE INDEX l_status ON ledger (status, id);

-- tallies stay derived, never stored
CREATE OR REPLACE VIEW bill_tally AS
SELECT b.id AS bill_id,
	COALESCE(SUM(v.choice = 'AYE'), 0) AS ayes,
	COALESCE(SUM(v.choice = 'NAY'), 0) AS noes,
	COUNT(v.id) AS total
FROM bills b LEFT JOIN votes v ON v.bill_id = b.id
GROUP BY b.id;

-- backfill the new instants from the old short strings, best effort: assume the
-- current year, and step back a year when that guess lands in the future.
UPDATE bills SET tabled_dt = STR_TO_DATE(CONCAT(YEAR(NOW()), '-', tabled_at), '%Y-%d-%m %H:%i:%s')
	WHERE tabled_dt IS NULL AND tabled_at IS NOT NULL AND tabled_at <> '';
UPDATE bills SET tabled_dt = DATE_SUB(tabled_dt, INTERVAL 1 YEAR)
	WHERE tabled_dt > NOW();

UPDATE votes SET cast_dt = STR_TO_DATE(CONCAT(YEAR(NOW()), '-', cast_at), '%Y-%d-%m %H:%i:%s')
	WHERE cast_dt IS NULL AND cast_at IS NOT NULL AND cast_at <> '';
UPDATE votes SET cast_dt = DATE_SUB(cast_dt, INTERVAL 1 YEAR) WHERE cast_dt > NOW();

UPDATE comments SET posted_dt = STR_TO_DATE(CONCAT(YEAR(NOW()), '-', posted_at), '%Y-%d-%m %H:%i:%s')
	WHERE posted_dt IS NULL AND posted_at IS NOT NULL AND posted_at <> '';
UPDATE comments SET posted_dt = DATE_SUB(posted_dt, INTERVAL 1 YEAR) WHERE posted_dt > NOW();

UPDATE amendments SET created_dt = STR_TO_DATE(CONCAT(YEAR(NOW()), '-', created_at), '%Y-%d-%m %H:%i:%s')
	WHERE created_dt IS NULL AND created_at IS NOT NULL AND created_at <> '';
UPDATE amendments SET created_dt = DATE_SUB(created_dt, INTERVAL 1 YEAR) WHERE created_dt > NOW();

UPDATE ledger SET created_dt = STR_TO_DATE(CONCAT(YEAR(NOW()), '-', created_at), '%Y-%d-%m %H:%i:%s')
	WHERE created_dt IS NULL AND created_at IS NOT NULL AND created_at <> '';
UPDATE ledger SET created_dt = DATE_SUB(created_dt, INTERVAL 1 YEAR) WHERE created_dt > NOW();

UPDATE users SET joined_dt = STR_TO_DATE(CONCAT(YEAR(NOW()), '-', joined_at), '%Y-%d-%m %H:%i:%s')
	WHERE joined_dt IS NULL AND joined_at IS NOT NULL AND joined_at <> '';
UPDATE users SET joined_dt = DATE_SUB(joined_dt, INTERVAL 1 YEAR) WHERE joined_dt > NOW();

-- citizen bills are the ones the draft bench filed (CB- prefix, per Bill.citizenBill())
UPDATE bills SET origin = 'citizen' WHERE ref LIKE 'CB-%';
