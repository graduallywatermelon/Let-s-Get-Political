-- the desk decides what leads the wiretap. everything else is ordered by how many outlets stood on
-- it, but the stories we want at the top are written down here, with a note and a name, so the call
-- is on the record instead of buried in a sort

create table if not exists wiretap_leads (
  story_key varchar(64) not null primary key,
  rank_no tinyint not null default 1,
  note varchar(200) not null default '',
  set_by varchar(40) not null default '',
  set_dt datetime(3) not null default current_timestamp(3),
  key w_lead_rank (rank_no)
) engine=InnoDB default charset=utf8mb4;
