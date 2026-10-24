use lgp_web;

select database() as schema_, version() as mysql, now() as server_time, @@port as port;

select table_name, table_rows, round(data_length / 1024, 1) as data_kb, round(auto_increment, 0) as next_id
from information_schema.tables
where table_schema = 'lgp'
order by table_name;

select ref, left(title, 40) as title, issuer, stage, status, deadline,
       from_unixtime(closes_at / 1000) as closes_local,
       timestampdiff(minute, now(3), from_unixtime(closes_at / 1000)) as minutes_left
from bills
order by closes_at;

select b.ref, c.clause_no, c.heading, concat(left(c.text, 55), '...') as text_start
from clauses c
join bills b on b.id = c.bill_id
order by b.ref, c.clause_no;

select b.ref, b.status,
       coalesce(sum(v.choice = 'AYE'), 0) as aye,
       coalesce(sum(v.choice = 'NAY'), 0) as nay,
       count(v.id) as votes_cast,
       concat(round(100 * coalesce(sum(v.choice = 'AYE'), 0) / nullif(count(v.id), 0), 1), '%') as aye_pct
from bills b
left join votes v on v.bill_id = b.id
group by b.id, b.ref, b.status, b.closes_at
order by b.closes_at;

select b.ref, u.username, v.choice, v.cast_at
from votes v
join bills b on b.id = v.bill_id
join users u on u.id = v.user_id
order by b.ref, v.cast_at;

select c.target_type as on_kind,
       coalesce(b.ref, l.ref, '?') as on_what,
       c.author, c.standing, concat(left(c.body, 60), '...') as body, c.posted_at
from comments c
left join bills b on c.target_type = 'BILL' and b.id = c.target_id
left join ledger l on c.target_type = 'LEDGER' and l.id = c.target_id
order by c.id desc
limit 25;

select a.id, b.ref, a.clause_no, a.status, a.proposer_name,
       (select count(*) from amendment_seconds s where s.amendment_id = a.id) as seconds,
       concat(left(a.wording, 55), '...') as wording
from amendments a
join bills b on b.id = a.bill_id
order by a.id;

select ref, person, office, then_date, now_date, status, rechecks,
       concat(left(then_quote, 42), '...') as then_said,
       concat(left(now_quote, 42), '...') as now_says,
       src_then, src_now
from ledger
order by status, id;

select id, username, display_name, standing, is_admin, joined_at
from users
order by is_admin desc, id;

select 'votes breaking unique(bill_id,user_id)' as integrity_check, count(*) as bad
from (select bill_id, user_id from votes group by bill_id, user_id having count(*) > 1) x
union all
select 'clauses whose bill is gone', count(*)
from clauses c left join bills b on b.id = c.bill_id where b.id is null
union all
select 'comments pointing at nothing', count(*)
from comments c
left join bills b on c.target_type = 'BILL' and b.id = c.target_id
left join ledger l on c.target_type = 'LEDGER' and l.id = c.target_id
where b.id is null and l.id is null
union all
select 'open bills already past their clock', count(*)
from bills where status = 'OPEN' and closes_at < unix_timestamp(now(3)) * 1000
union all
select 'amendments marked ready below 3 seconders', count(*)
from amendments a
where a.status like 'seconded - ready%'
  and (select count(*) from amendment_seconds s where s.amendment_id = a.id) < 3
union all
select 'ledger pairs verified below 3 re-checks', count(*)
from ledger where status = 'verified' and rechecks < 3;

select '0 means nothing is wrong in the check above. the next block changes data' as note;

select ref, deadline, from_unixtime(closes_at / 1000) as closes_local
from bills where ref in ('EU/2026/0114', 'CB-2026-0012');

-- UNCOMMENT ONE LINE AND RUN IT ONLY IF YOU WANT TO MOVE A DEADLINE BY HAND.
-- the app reads closes_at as epoch MILLISECONDS, so keep the * 1000.
-- update bills set deadline = 'opens now, closes in 10 minutes',
--        closes_at = (unix_timestamp(now(3)) + 600) * 1000
-- where ref = 'EU/2026/0114';
--
-- update bills set deadline = 'opens now, closes in 2 days',
--        closes_at = (unix_timestamp(now(3)) + 172800) * 1000
-- where ref = 'CB-2026-0012';
