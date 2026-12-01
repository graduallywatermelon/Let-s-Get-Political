-- accounts: the register grows a password.
-- pass_hash is null for rows that were never given one (seeded names, old guest seats),
-- and those accounts cannot sign in: there is nothing to check a password against.
alter table users add column pass_hash varchar(200) null after username;
