-- Schema reference. Deployment uses the immutable numbered migrations in drizzle/.
CREATE TABLE records (collection TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(collection,id));
CREATE INDEX records_updated ON records(collection,updated_at);
CREATE TABLE metadata (key TEXT PRIMARY KEY NOT NULL,value TEXT NOT NULL);
