-- V2__open_a_few_divisions.sql
-- The seeded board closed itself: the division clock has run, so every row is PASSED or REJECTED and
-- LgpCore refuses a vote on a closed division ("that division closed while you were deciding").
-- Re-open a handful with fresh deadlines so the web floor actually has something to vote on.
-- This is demo convenience, not a migration the product needs - drop it and voting still works on
-- whatever is genuinely open (e.g. citizen bills from the Draft Bench).

UPDATE bills
SET status = 'OPEN',
	stage = 'Division open',
	closes_at = (UNIX_TIMESTAMP() + 3 * 86400) * 1000,
	deadline = DATE_FORMAT(FROM_UNIXTIME(UNIX_TIMESTAMP() + 3 * 86400), 'closes %d %b, %H:%i server time')
WHERE id IN (SELECT id FROM (SELECT id FROM bills WHERE origin = 'seed' ORDER BY id ASC LIMIT 3) t);

UPDATE bills
SET status = 'OPEN',
	stage = 'Division open',
	closes_at = (UNIX_TIMESTAMP() + 30 * 60) * 1000,
	deadline = DATE_FORMAT(FROM_UNIXTIME(UNIX_TIMESTAMP() + 30 * 60), 'closes in half an hour, %H:%i server time')
WHERE id IN (SELECT id FROM (SELECT id FROM bills WHERE origin = 'seed' ORDER BY id DESC LIMIT 2) t);

-- the web filters on origin a lot (citizen bench vs chamber), and the ledger list on its tag
CREATE INDEX b_origin ON bills (origin, id);
CREATE INDEX l_org ON ledger (org, id);
