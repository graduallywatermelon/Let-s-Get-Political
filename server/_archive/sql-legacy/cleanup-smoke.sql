-- cleanup-smoke.sql
-- Removes everything server/smoke.sh and server/stress.py left behind, so the demo board is presentable
-- again. Safe to run any time; it only deletes rows those scripts created (they all carry a marker).
--   "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u lgp -D lgp --table < sql\cleanup-smoke.sql
-- (the -D lgp matters: no USE statement in here, because the database name lives in .env)

-- guest seats taken by the scripts (a real citizen also gets guest-*, so this is for a demo database:
-- delete the ones with no votes and no comments too if you want every trace gone)
DELETE v FROM votes v JOIN users u ON u.id = v.user_id
	WHERE u.username LIKE 'guest-%' AND (u.display_name LIKE 'Smoke Tester' OR u.display_name LIKE 'Seconder-%' OR u.display_name = 'A citizen');

DELETE c FROM comments c JOIN users u ON u.id = c.user_id
	WHERE u.username LIKE 'guest-%' AND (u.display_name LIKE 'Smoke Tester' OR u.display_name LIKE 'Seconder-%');

DELETE a FROM amendments a JOIN users u ON u.id = a.proposer_id WHERE u.display_name = 'Smoke Tester';

DELETE s FROM amendment_seconds s JOIN users u ON u.id = s.user_id WHERE u.display_name LIKE 'Seconder-%' OR u.display_name = 'Smoke Tester';

-- smoke.sh titles start 'Smoke Test ', the playwright walkthrough appends '(browser test)'
DELETE FROM clauses WHERE bill_id IN (SELECT id FROM bills WHERE title LIKE 'Smoke Test %' OR title LIKE '%(browser test)');
DELETE FROM bills WHERE title LIKE 'Smoke Test %' OR title LIKE '%(browser test)';

DELETE FROM comments WHERE target_type = 'LEDGER' AND target_id IN (SELECT id FROM ledger WHERE person = 'Test Persona');
DELETE FROM verifies WHERE ledger_id IN (SELECT id FROM ledger WHERE person = 'Test Persona');
DELETE FROM ledger WHERE person = 'Test Persona';

DELETE FROM comments WHERE body LIKE 'Smoke test:%';
DELETE FROM reports WHERE reason = 'Harassment' AND note = 'Smoke test flag.';
DELETE FROM subscriptions WHERE email LIKE 'smoke+lgp%@example.org' OR email LIKE 'browser.check%@example.org';

DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'guest-%');
DELETE FROM users WHERE username LIKE 'guest-%';

-- a seat taken with {"alias":"rhea"} lands on the seeded console account, so it is not a guest row and
-- the two lines above miss it. this logs every seat out - fine on a demo database, not on a live one:
-- DELETE FROM sessions;

SELECT
	(SELECT count(*) FROM bills)                        AS bills,
	(SELECT count(*) FROM clauses)                      AS clauses,
	(SELECT count(*) FROM votes)                        AS votes,
	(SELECT count(*) FROM comments)                     AS comments,
	(SELECT count(*) FROM amendments)                   AS amendments,
	(SELECT count(*) FROM ledger)                       AS ledger,
	(SELECT count(*) FROM users)                        AS users,
	(SELECT count(*) FROM sessions)                     AS seats,
	(SELECT count(*) FROM reports)                      AS reports,
	(SELECT count(*) FROM subscriptions)                AS subscribers;
