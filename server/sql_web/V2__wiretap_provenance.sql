-- the wiretap learns where a dispatch came from: the written copy stays 'web', scraped rows are 'scraped'

alter table wiretap_items add column origin varchar(12) not null default 'web' after sources;
alter table wiretap_items add column source_key varchar(24) not null default '' after origin;
alter table wiretap_items add column fetched_dt datetime(3) null after origin;
create index w_origin on wiretap_items (origin, kind);
