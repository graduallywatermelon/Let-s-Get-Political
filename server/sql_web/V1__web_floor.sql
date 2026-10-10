-- LET'S GET POLITICAL - the web floor, mysql 8
-- applied by lgp.db.Migrator to the database named DB_NAME in .env (lgp_web)

create table if not exists users (
  id bigint primary key auto_increment,
  username varchar(64) not null unique,
  display_name varchar(80) not null,
  standing varchar(160),
  is_admin tinyint(1) default 0,
  joined_dt datetime(3) default current_timestamp(3)
) engine=innodb default charset=utf8mb4;

create table if not exists sessions (
  token char(40) primary key,
  user_id bigint not null,
  created_at datetime(3) default current_timestamp(3),
  last_seen datetime(3) default current_timestamp(3) on update current_timestamp(3),
  revoked_at datetime(3) null,
  key s_user (user_id),
  constraint s_user_fk foreign key (user_id) references users(id) on delete cascade
) engine=innodb default charset=utf8mb4;

create table if not exists bills (
  id bigint primary key auto_increment,
  org varchar(8) not null default 'other',
  org_label varchar(32) not null default '',
  ref varchar(48) not null unique,
  name varchar(180) not null,
  blurb text not null,
  due_label varchar(64) not null default '',
  closes_at bigint not null default 0,
  base_ayes int not null default 0,
  base_noes int not null default 0,
  sponsor varchar(200) not null default '',
  procedure_ varchar(80) not null default '',
  reading varchar(60) not null default '',
  summary_lead text,
  bullets text,
  status varchar(12) not null default 'OPEN',
  cosignatures int not null default 0,
  origin varchar(12) not null default 'web',
  category varchar(64),
  alias varchar(120),
  tabled_dt datetime(3) default current_timestamp(3),
  key b_status (status),
  key b_closes (closes_at)
) engine=innodb default charset=utf8mb4;

create table if not exists bill_clauses (
  id bigint primary key auto_increment,
  bill_id bigint not null,
  clause_no int not null,
  label varchar(32) not null default '',
  heading varchar(120) not null default '',
  body text not null,
  unique key bc_one (bill_id, clause_no),
  constraint bc_bill_fk foreign key (bill_id) references bills(id) on delete cascade
) engine=innodb default charset=utf8mb4;

create table if not exists votes (
  id bigint primary key auto_increment,
  bill_id bigint not null,
  user_id bigint not null,
  choice varchar(4) not null,
  cast_dt datetime(3) default current_timestamp(3),
  unique key v_one (bill_id, user_id),
  constraint v_bill_fk foreign key (bill_id) references bills(id) on delete cascade,
  constraint v_user_fk foreign key (user_id) references users(id) on delete cascade
) engine=innodb default charset=utf8mb4;

create table if not exists amendments (
  id bigint primary key auto_increment,
  bill_id bigint not null,
  clause_no int not null default 1,
  clause_label varchar(32) not null default '',
  wording text not null,
  rationale text,
  proposer_id bigint,
  proposer_name varchar(80) not null default '',
  status varchar(32) not null default 'Awaiting committee',
  supports_base int not null default 0,
  created_dt datetime(3) default current_timestamp(3),
  key a_bill (bill_id),
  constraint a_bill_fk foreign key (bill_id) references bills(id) on delete cascade
) engine=innodb default charset=utf8mb4;

create table if not exists amendment_seconds (
  id bigint primary key auto_increment,
  amendment_id bigint not null,
  user_id bigint not null,
  seconded_dt datetime(3) default current_timestamp(3),
  unique key sec_one (amendment_id, user_id),
  constraint sec_a_fk foreign key (amendment_id) references amendments(id) on delete cascade,
  constraint sec_u_fk foreign key (user_id) references users(id) on delete cascade
) engine=innodb default charset=utf8mb4;

create table if not exists ledger (
  id bigint primary key auto_increment,
  ref varchar(16) not null unique,
  person varchar(120) not null,
  role varchar(80) not null default '',
  org varchar(8) not null default 'other',
  then_date varchar(32) not null default '',
  then_quote text not null,
  now_date varchar(32) not null default '',
  now_quote text not null,
  now_tag varchar(32) not null default '',
  context text,
  status varchar(20) not null default 'awaiting review',
  checks_base int not null default 0,
  origin varchar(12) not null default 'web',
  filed_by bigint,
  created_dt datetime(3) default current_timestamp(3),
  constraint l_filer_fk foreign key (filed_by) references users(id) on delete set null
) engine=innodb default charset=utf8mb4;

create table if not exists ledger_sources (
  id bigint primary key auto_increment,
  ledger_id bigint not null,
  side varchar(4) not null,
  label varchar(160) not null default '',
  url varchar(400) not null default '',
  ord int not null default 0,
  key ls_ledger (ledger_id, side),
  constraint ls_ledger_fk foreign key (ledger_id) references ledger(id) on delete cascade
) engine=innodb default charset=utf8mb4;

create table if not exists verifies (
  id bigint primary key auto_increment,
  ledger_id bigint not null,
  user_id bigint not null,
  created_at datetime(3) default current_timestamp(3),
  unique key ver_one (ledger_id, user_id),
  constraint ver_ledger_fk foreign key (ledger_id) references ledger(id) on delete cascade,
  constraint ver_user_fk foreign key (user_id) references users(id) on delete cascade
) engine=innodb default charset=utf8mb4;

create table if not exists comments (
  id bigint primary key auto_increment,
  target_type varchar(10) not null,
  target_id bigint not null,
  user_id bigint,
  author varchar(80) not null default '',
  standing varchar(160),
  body text not null,
  posted_dt datetime(3) default current_timestamp(3),
  key c_target (target_type, target_id),
  constraint c_user_fk foreign key (user_id) references users(id) on delete set null
) engine=innodb default charset=utf8mb4;

create table if not exists reports (
  id bigint primary key auto_increment,
  kind varchar(16) not null,
  ref_id varchar(24) not null,
  reason varchar(64) not null default '',
  note varchar(600),
  user_id bigint,
  created_at datetime(3) default current_timestamp(3),
  key r_target (kind, ref_id)
) engine=innodb default charset=utf8mb4;

create table if not exists subscriptions (
  id bigint primary key auto_increment,
  email varchar(190) not null unique,
  cadence varchar(24) not null default 'weekly',
  created_at datetime(3) default current_timestamp(3)
) engine=innodb default charset=utf8mb4;

create table if not exists wiretap_items (
  id bigint primary key auto_increment,
  slug varchar(48) not null unique,
  kind varchar(12) not null default 'story',
  country varchar(40) not null default '',
  code varchar(4) not null default '',
  place varchar(40) not null default '',
  filed_label varchar(40) not null default '',
  headline varchar(200) not null,
  standfirst text,
  body text,
  figures text,
  sources text,
  filed_dt datetime(3) default current_timestamp(3),
  key w_kind (kind)
) engine=innodb default charset=utf8mb4;

create table if not exists wiretap_streams (
  id bigint primary key auto_increment,
  feed varchar(40) not null default '',
  video_id varchar(24) not null default '',
  title varchar(200) not null default '',
  note varchar(400) not null default '',
  url varchar(200) not null default '',
  standing varchar(20) not null default '',
  ord int not null default 0
) engine=innodb default charset=utf8mb4;

create table if not exists wiretap_ticker (
  id bigint primary key auto_increment,
  line varchar(400) not null,
  ord int not null default 0
) engine=innodb default charset=utf8mb4;

create table if not exists sittings (
  id bigint primary key auto_increment,
  day_label varchar(60) not null,
  note varchar(200) not null default '',
  ord int not null default 0
) engine=innodb default charset=utf8mb4;
