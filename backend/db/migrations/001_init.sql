CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE categories (
  id   SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE
);

CREATE TABLE projects (
  id          SERIAL PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,
  title       TEXT NOT NULL,
  summary     TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  tech_stack  TEXT[] NOT NULL DEFAULT '{}',
  github_url  TEXT,
  live_url    TEXT,
  featured    BOOLEAN NOT NULL DEFAULT false,
  published   BOOLEAN NOT NULL DEFAULT true,
  author_id   INTEGER NOT NULL REFERENCES users(id),
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX projects_published_created_idx ON projects (published, created_at DESC);

CREATE TABLE media (
  id           SERIAL PRIMARY KEY,
  project_id   INTEGER REFERENCES projects(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL CHECK (kind IN ('IMAGE','VIDEO','FILE','EMBED')),
  caption      TEXT NOT NULL DEFAULT '',
  position     INTEGER NOT NULL DEFAULT 0,
  filename     TEXT,
  mime_type    TEXT,
  size         INTEGER,
  provider     TEXT,
  external_id  TEXT,
  embed_url    TEXT,
  original_url TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX media_project_position_idx ON media (project_id, position);

CREATE TABLE media_data (
  media_id INTEGER PRIMARY KEY REFERENCES media(id) ON DELETE CASCADE,
  bytes    BYTEA NOT NULL
);

CREATE TABLE profile (
  id         INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  name       TEXT NOT NULL DEFAULT 'Your Name',
  headline   TEXT NOT NULL DEFAULT 'Full-Stack Developer',
  bio        TEXT NOT NULL DEFAULT '',
  location   TEXT NOT NULL DEFAULT '',
  email      TEXT NOT NULL DEFAULT '',
  github     TEXT NOT NULL DEFAULT '',
  linkedin   TEXT NOT NULL DEFAULT '',
  instagram  TEXT NOT NULL DEFAULT '',
  youtube    TEXT NOT NULL DEFAULT '',
  skills     TEXT[] NOT NULL DEFAULT '{}',
  avatar_id  INTEGER REFERENCES media(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO profile (id) VALUES (1);

CREATE TABLE messages (
  id         SERIAL PRIMARY KEY,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  subject    TEXT NOT NULL DEFAULT '',
  body       TEXT NOT NULL,
  read       BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX messages_read_created_idx ON messages (read, created_at DESC);
