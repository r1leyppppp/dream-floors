CREATE TABLE app.meng_buildings (
 id uuid PRIMARY KEY,
 owner_id text NOT NULL UNIQUE,
 display_name text NOT NULL,
 linkages jsonb NOT NULL DEFAULT '[]'::jsonb,
 published_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.meng_users (
 id uuid PRIMARY KEY,
 username text NOT NULL UNIQUE,
 display_name text NOT NULL,
 password_hash text NOT NULL,
 is_admin boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.meng_sessions (
 token_hash text PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES app.meng_users (id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX meng_sessions_user_idx ON app.meng_sessions (user_id);

CREATE TABLE app.meng_floors (
 id uuid PRIMARY KEY,
 owner_id text NOT NULL,
 building_id uuid NOT NULL REFERENCES app.meng_buildings (id),
 slot integer NOT NULL,
 author_name text NOT NULL,
 status text NOT NULL,
 content jsonb NOT NULL,
 cover text,
 review_note text,
 submitted_at timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now(),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (building_id, slot)
);
CREATE INDEX meng_floors_owner_slot_idx ON app.meng_floors (owner_id, slot);
CREATE INDEX meng_floors_status_updated_idx ON app.meng_floors (status, updated_at DESC);

CREATE TABLE app.meng_progress (
 floor_id uuid NOT NULL REFERENCES app.meng_floors (id) ON DELETE CASCADE,
 player_id text NOT NULL,
 records jsonb NOT NULL DEFAULT '[]'::jsonb,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (floor_id, player_id)
);

CREATE TABLE app.meng_keys (
 owner_id text PRIMARY KEY,
 text_provider text,
 text_cipher text,
 image_provider text,
 image_cipher text,
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.meng_usage (
 owner_id text NOT NULL,
 day text NOT NULL,
 kind text NOT NULL,
 used integer NOT NULL DEFAULT 0,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (owner_id, day, kind)
);
CREATE INDEX meng_usage_day_kind_idx ON app.meng_usage (day, kind);
