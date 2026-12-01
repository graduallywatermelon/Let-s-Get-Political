-- removes what smoke.sh, the JUnit http set and the browser walkthrough left behind, so the demo
-- floor is the seeded one again
--   mysql -u lgp -p -h 127.0.0.1 -D lgp_web < sql_web/cleanup-smoke.sql

delete v from votes v join users u on u.id = v.user_id
 where u.username like 'guest-%' or u.username like 'junit%' or u.username like 'smoke-%';

delete from comments
 where author = 'A citizen'
    or body = 'Checked against the filing, not the press release.'
    or body = 'Checked against the Authority filing of 3 September, not the press release.'
    or body = 'Refactor check: the java side was simplified and this still posts.';

delete from amendment_seconds where user_id in (select id from users where username like 'guest-%' or username like 'junit%' or username like 'smoke-%');
delete from amendments where proposer_name in ('A citizen', 'JUnit Clerk', 'Smoke Clerk');

delete from verifies where user_id in (select id from users where username like 'guest-%' or username like 'junit%' or username like 'smoke-%');

delete from ledger_sources where ledger_id in (select id from ledger where origin = 'citizen');
delete from ledger where origin = 'citizen';

delete from bill_clauses where bill_id in (select id from bills where origin = 'citizen');
delete from bills where origin = 'citizen';

delete from reports where user_id in (select id from users where username like 'guest-%' or username like 'junit%' or username like 'smoke-%');
delete from subscriptions where email like 'smoke+%@example.org' or email like 'browser.check%@example.org';

delete from sessions where user_id in (select id from users where username like 'guest-%' or username like 'junit%' or username like 'smoke-%');
delete from users where username like 'guest-%' or username like 'junit%' or username like 'smoke-%';

select 'bills' as what, count(*) as rows_left from bills
union all select 'clauses', count(*) from bill_clauses
union all select 'votes', count(*) from votes
union all select 'comments', count(*) from comments
union all select 'amendments', count(*) from amendments
union all select 'ledger', count(*) from ledger
union all select 'verifies', count(*) from verifies
union all select 'wiretap', count(*) from wiretap_items
union all select 'users', count(*) from users
union all select 'seats', count(*) from sessions
union all select 'reports', count(*) from reports
union all select 'subscribers', count(*) from subscriptions;
