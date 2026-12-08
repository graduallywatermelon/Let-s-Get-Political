-- the wiretap grows a spectrum: which paper filed a dispatch, where that paper sits, and which
-- other papers are standing on the same event

create table if not exists wiretap_desks (
  desk_key varchar(24) not null primary key,
  label varchar(60) not null,
  lean tinyint not null default 0,
  feed_url varchar(400) not null default '',
  note varchar(200) not null default '',
  updated_dt datetime(3) not null default current_timestamp(3) on update current_timestamp(3)
) engine=InnoDB default charset=utf8mb4;

-- lean is our own reading of five steps from -3 (left) to +3 (right), written down so the colour on
-- the page is a claim on the record that a viva can argue with, not a feeling in a stylesheet
insert into wiretap_desks (desk_key, label, lean, note) values
  ('jacobin', 'Jacobin', -3, 'US democratic socialist magazine'),
  ('commondreams', 'Common Dreams', -2, 'US left, progressive advocacy reporting'),
  ('guardian', 'The Guardian', -2, 'UK centre-left to left'),
  ('scroll', 'Scroll.in', -2, 'Indian left, long-form accountability'),
  ('aljazeera', 'Al Jazeera', -1, 'Qatar-funded, global south framing'),
  ('nytimes', 'The New York Times', -1, 'US centre-left'),
  ('indianexpress', 'The Indian Express', -1, 'Indian centre, watchdog investigations'),
  ('reuters', 'Reuters', 0, 'wire service, fact-led copy'),
  ('bbc', 'BBC News', 0, 'UK public broadcaster'),
  ('thehindu', 'The Hindu', 0, 'Indian centre, broadsheet'),
  ('tribune', 'The Tribune, Chandigarh', 0, 'regional daily, Punjab and Chandigarh'),
  ('timesofindia', 'Times of India', 1, 'Indian centre-right, the biggest English daily'),
  ('indiatoday', 'India Today', 1, 'Indian centre-right television network'),
  ('wsj', 'The Wall Street Journal', 2, 'US business right on policy'),
  ('nytpost', 'New York Post', 2, 'US right tabloid'),
  ('fox', 'Fox News', 2, 'US right'),
  ('natrev', 'National Review', 3, 'US right opinion'),
  ('opindia', 'OpIndia', 3, 'Indian Hindu-nationalist leaning outlet')
on duplicate key update label = values(label), lean = values(lean), note = values(note);

-- one event, several desks. the scraper files a dispatch under the slug of the first dispatch it
-- matches from the same week, so "the quake that killed 39" and "the quake that killed 14" answer
-- to one story
alter table wiretap_items add column story_key varchar(48) null after source_key;
alter table wiretap_items add key w_story (story_key);
