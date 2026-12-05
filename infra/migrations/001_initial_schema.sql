CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE,
  display_name TEXT,
  auth_provider TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'system' CHECK (theme IN ('light','dark','system')),
  units TEXT NOT NULL DEFAULT 'metric' CHECK (units IN ('metric','imperial')),
  map_theme TEXT NOT NULL DEFAULT 'dark',
  reduced_motion BOOLEAN,
  map_layers JSONB NOT NULL DEFAULT '{}'::jsonb,
  language TEXT NOT NULL DEFAULT 'en',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS trains (
  train_number TEXT PRIMARY KEY,
  train_name TEXT NOT NULL,
  category TEXT,
  train_type TEXT,
  origin_station_code TEXT,
  destination_station_code TEXT,
  provider_updated_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stations (
  station_code TEXT PRIMARY KEY,
  station_name TEXT NOT NULL,
  city TEXT,
  location GEOGRAPHY(POINT, 4326),
  provider_updated_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS journey_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  train_number TEXT NOT NULL REFERENCES trains(train_number),
  journey_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'unknown',
  route_hash TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (train_number, journey_date)
);

CREATE TABLE IF NOT EXISTS journey_stops (
  id BIGSERIAL PRIMARY KEY,
  journey_run_id UUID NOT NULL REFERENCES journey_runs(id) ON DELETE CASCADE,
  station_code TEXT REFERENCES stations(station_code),
  sequence INTEGER NOT NULL,
  is_halt BOOLEAN NOT NULL DEFAULT true,
  distance_from_origin_km NUMERIC(10,3),
  scheduled_arrival TIMESTAMPTZ,
  scheduled_departure TIMESTAMPTZ,
  actual_arrival TIMESTAMPTZ,
  actual_departure TIMESTAMPTZ,
  estimated_arrival TIMESTAMPTZ,
  estimated_departure TIMESTAMPTZ,
  arrival_delay_minutes INTEGER,
  departure_delay_minutes INTEGER,
  platform TEXT,
  status TEXT NOT NULL DEFAULT 'unknown',
  provenance TEXT NOT NULL DEFAULT 'scheduled',
  UNIQUE (journey_run_id, sequence)
);

CREATE TABLE IF NOT EXISTS journey_routes (
  journey_run_id UUID PRIMARY KEY REFERENCES journey_runs(id) ON DELETE CASCADE,
  geometry GEOMETRY(LINESTRING, 4326) NOT NULL,
  geometry_source TEXT NOT NULL CHECK (geometry_source IN ('rail_track','station_fallback')),
  route_distance_km NUMERIC(10,3),
  route_hash TEXT NOT NULL,
  provider_updated_at TIMESTAMPTZ,
  cached_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS journey_routes_geom_idx ON journey_routes USING GIST (geometry);

CREATE TABLE IF NOT EXISTS journey_snapshots (
  id BIGSERIAL PRIMARY KEY,
  journey_run_id UUID NOT NULL REFERENCES journey_runs(id) ON DELETE CASCADE,
  provider_observed_at TIMESTAMPTZ,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL,
  delay_minutes INTEGER,
  location GEOGRAPHY(POINT, 4326),
  distance_from_origin_km NUMERIC(10,3),
  speed_kmh NUMERIC(7,2),
  position_source TEXT,
  position_quality TEXT,
  payload_version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS journey_snapshots_run_time_idx ON journey_snapshots (journey_run_id, fetched_at DESC);
CREATE INDEX IF NOT EXISTS journey_snapshots_location_idx ON journey_snapshots USING GIST (location);

CREATE TABLE IF NOT EXISTS station_events (
  id BIGSERIAL PRIMARY KEY,
  journey_run_id UUID NOT NULL REFERENCES journey_runs(id) ON DELETE CASCADE,
  station_code TEXT NOT NULL REFERENCES stations(station_code),
  sequence INTEGER NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('arrived','departed','passed')),
  event_at TIMESTAMPTZ NOT NULL,
  provenance TEXT NOT NULL,
  confidence TEXT NOT NULL DEFAULT 'medium',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (journey_run_id, station_code, event_type, event_at)
);

CREATE TABLE IF NOT EXISTS elevation_profiles (
  route_hash TEXT NOT NULL,
  dataset TEXT NOT NULL,
  sample_index INTEGER NOT NULL,
  distance_km NUMERIC(10,3) NOT NULL,
  location GEOGRAPHY(POINT, 4326) NOT NULL,
  elevation_m NUMERIC(9,2),
  resolution_m NUMERIC(8,2),
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (route_hash, dataset, sample_index)
);
CREATE INDEX IF NOT EXISTS elevation_profiles_location_idx ON elevation_profiles USING GIST (location);

CREATE TABLE IF NOT EXISTS weather_cache (
  cache_key TEXT PRIMARY KEY,
  location GEOGRAPHY(POINT, 4326) NOT NULL,
  forecast_for TIMESTAMPTZ,
  payload JSONB NOT NULL,
  source_updated_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS weather_cache_location_idx ON weather_cache USING GIST (location);

CREATE TABLE IF NOT EXISTS geo_features (
  source TEXT NOT NULL DEFAULT 'openstreetmap',
  osm_type TEXT NOT NULL,
  osm_id BIGINT NOT NULL,
  name TEXT,
  category TEXT NOT NULL,
  tags JSONB NOT NULL DEFAULT '{}'::jsonb,
  geometry GEOMETRY(GEOMETRY, 4326),
  source_updated_at TIMESTAMPTZ,
  cached_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (source, osm_type, osm_id)
);
CREATE INDEX IF NOT EXISTS geo_features_geom_idx ON geo_features USING GIST (geometry);

CREATE TABLE IF NOT EXISTS favourites (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  train_number TEXT NOT NULL REFERENCES trains(train_number),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, train_number)
);

CREATE TABLE IF NOT EXISTS recent_searches (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  train_number TEXT NOT NULL REFERENCES trains(train_number),
  journey_date DATE NOT NULL,
  last_opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, train_number, journey_date)
);
CREATE INDEX IF NOT EXISTS recent_searches_user_time_idx ON recent_searches (user_id, last_opened_at DESC);

CREATE TABLE IF NOT EXISTS share_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash BYTEA NOT NULL UNIQUE,
  journey_run_id UUID NOT NULL REFERENCES journey_runs(id) ON DELETE CASCADE,
  creator_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS share_links_expiry_idx ON share_links (expires_at);

CREATE TABLE IF NOT EXISTS provider_usage_events (
  id BIGSERIAL PRIMARY KEY,
  provider TEXT NOT NULL,
  operation TEXT NOT NULL,
  status_code INTEGER,
  duration_ms INTEGER,
  cache_state TEXT,
  quota_remaining INTEGER,
  request_id TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS provider_usage_provider_time_idx ON provider_usage_events (provider, occurred_at DESC);
