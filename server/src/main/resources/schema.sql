CREATE TABLE IF NOT EXISTS fm_account (
 id uuid PRIMARY KEY, account varchar(32) UNIQUE NOT NULL, nickname varchar(24) NOT NULL, password_hash text NOT NULL
);
CREATE TABLE IF NOT EXISTS fm_login (
 token_hash char(64) PRIMARY KEY, owner uuid NOT NULL REFERENCES fm_account, expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS fm_task (
 owner uuid NOT NULL REFERENCES fm_account, id uuid NOT NULL, title varchar(80) NOT NULL, note varchar(400) NOT NULL, due date,
 done boolean NOT NULL DEFAULT false, deleted boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner,id)
);
CREATE TABLE IF NOT EXISTS fm_week (
 owner uuid NOT NULL REFERENCES fm_account, week date NOT NULL, map varchar(12) NOT NULL, PRIMARY KEY(owner,week)
);
CREATE TABLE IF NOT EXISTS fm_focus (
 owner uuid NOT NULL, id uuid NOT NULL, task_id uuid NOT NULL, title varchar(80) NOT NULL, type varchar(48) NOT NULL, map varchar(12) NOT NULL,
 x double precision NOT NULL, z double precision NOT NULL, turn integer NOT NULL, planned integer NOT NULL CHECK(planned BETWEEN 10 AND 180 AND planned%5=0),
 started_at bigint NOT NULL, resumed_at bigint NOT NULL, elapsed bigint NOT NULL DEFAULT 0, running boolean NOT NULL DEFAULT true,
 ended_at bigint, minutes integer, end_type varchar(12), points integer, plant varchar(16),
 PRIMARY KEY(owner,id), FOREIGN KEY(owner,task_id) REFERENCES fm_task(owner,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS fm_one_timer ON fm_focus(owner) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS fm_focus_history ON fm_focus(owner,ended_at);
CREATE INDEX IF NOT EXISTS fm_due ON fm_focus((resumed_at + planned::bigint*60000 - elapsed)) WHERE ended_at IS NULL AND running;CREATE TABLE IF NOT EXISTS fm_login_failure(account text NOT NULL,remote text NOT NULL,failed_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE IF NOT EXISTS fm_room (
 id uuid PRIMARY KEY, host uuid NOT NULL REFERENCES fm_account, code char(6) UNIQUE NOT NULL CHECK(code ~ '^[0-9]{6}$'),
 name varchar(40) NOT NULL, default_map text NOT NULL, archived boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS fm_member (
 room uuid NOT NULL REFERENCES fm_room, member uuid NOT NULL REFERENCES fm_account, active boolean NOT NULL,
 archive_access boolean NOT NULL DEFAULT false, PRIMARY KEY(room,member)
);
DROP INDEX IF EXISTS fm_one_room;
CREATE INDEX IF NOT EXISTS fm_active_memberships ON fm_member(member,room) WHERE active;
CREATE TABLE IF NOT EXISTS fm_resource (
 owner uuid NOT NULL REFERENCES fm_account, map text NOT NULL, cost integer NOT NULL CHECK(cost IN (0,500)), PRIMARY KEY(owner,map)
);
CREATE TABLE IF NOT EXISTS fm_plot (
 id uuid PRIMARY KEY, scope uuid NOT NULL, shared boolean NOT NULL, week date NOT NULL, ordinal integer NOT NULL,
 map text NOT NULL, locked boolean NOT NULL DEFAULT false, UNIQUE(shared,scope,week,ordinal)
);
ALTER TABLE fm_task ADD COLUMN IF NOT EXISTS room uuid REFERENCES fm_room;
ALTER TABLE fm_focus ADD COLUMN IF NOT EXISTS room uuid REFERENCES fm_room;
ALTER TABLE fm_focus ADD COLUMN IF NOT EXISTS species text;
ALTER TABLE fm_focus ADD COLUMN IF NOT EXISTS task_owner uuid;
-- Detached room records retain the task UUID for personal history grouping.
ALTER TABLE fm_focus ADD COLUMN IF NOT EXISTS detached boolean NOT NULL DEFAULT false;
UPDATE fm_focus SET task_owner=owner WHERE task_owner IS NULL AND NOT detached;
ALTER TABLE fm_focus DROP CONSTRAINT IF EXISTS fm_focus_owner_task_id_fkey;
ALTER TABLE fm_focus DROP CONSTRAINT IF EXISTS fm_task_reference;
ALTER TABLE fm_focus ADD CONSTRAINT fm_task_reference FOREIGN KEY(task_owner,task_id) REFERENCES fm_task(owner,id);
CREATE TABLE IF NOT EXISTS fm_place (
 plot uuid NOT NULL REFERENCES fm_plot, slot integer NOT NULL, owner uuid NOT NULL, record uuid NOT NULL,
 x double precision NOT NULL, z double precision NOT NULL, turn integer NOT NULL, PRIMARY KEY(plot,slot),
 UNIQUE(plot,owner,record), FOREIGN KEY(owner,record) REFERENCES fm_focus(owner,id) ON DELETE CASCADE
);
-- Preserve pre-upgrade trees at their exact coordinates, grouped by start week and map.
WITH old AS (
 SELECT f.*,date_trunc('week',to_timestamp(started_at/1000.0) AT TIME ZONE 'Asia/Shanghai')::date w
 FROM fm_focus f WHERE species IS NULL AND (minutes>=5 OR ended_at IS NULL)
), maps AS (SELECT DISTINCT owner,w,map FROM old)
INSERT INTO fm_plot(id,scope,shared,week,ordinal,map,locked)
 SELECT gen_random_uuid(),owner,false,w,row_number() OVER(PARTITION BY owner,w ORDER BY map),map,true FROM maps
 ON CONFLICT DO NOTHING;
WITH old AS (
 SELECT f.*,date_trunc('week',to_timestamp(started_at/1000.0) AT TIME ZONE 'Asia/Shanghai')::date w
 FROM fm_focus f WHERE species IS NULL AND (minutes>=5 OR ended_at IS NULL)
)
INSERT INTO fm_place SELECT p.id,-row_number() OVER(PARTITION BY p.id ORDER BY f.started_at,f.id),f.owner,f.id,f.x,f.z,f.turn
 FROM old f JOIN fm_plot p ON NOT p.shared AND p.scope=f.owner AND p.week=f.w AND p.map=f.map ON CONFLICT DO NOTHING;
UPDATE fm_focus SET species=map WHERE species IS NULL;
CREATE TABLE IF NOT EXISTS fm_join_attempt(owner uuid NOT NULL, attempted timestamptz NOT NULL DEFAULT now());
ALTER TABLE fm_account ADD COLUMN IF NOT EXISTS seen_at timestamptz;
ALTER TABLE fm_plot ADD COLUMN IF NOT EXISTS confirmed boolean NOT NULL DEFAULT false;
ALTER TABLE fm_focus DROP CONSTRAINT IF EXISTS fm_focus_planned_check;
ALTER TABLE fm_focus ADD CONSTRAINT fm_focus_planned_check CHECK(planned BETWEEN 10 AND 180 AND planned%5=0);

ALTER TABLE fm_task ADD COLUMN IF NOT EXISTS sort_index integer;
