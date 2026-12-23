-- What happens to the baby through the day. The kind decides what detail and amount mean.
CREATE TABLE log_records (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    inventory_id BIGINT      NOT NULL REFERENCES inventories (id) ON DELETE CASCADE,
    kind         VARCHAR(8)  NOT NULL CHECK (kind IN ('FEEDING', 'SLEEP', 'DIAPER', 'WEIGHT')),
    started_at   TIMESTAMPTZ NOT NULL,
    ended_at     TIMESTAMPTZ,
    detail       VARCHAR(16),
    -- Minutes at the breast, millilitres in a bottle or grams on the scale
    amount       INTEGER CHECK (amount > 0),
    notes        VARCHAR(300),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (ended_at IS NULL OR (kind = 'SLEEP' AND ended_at >= started_at))
);

CREATE INDEX log_records_inventory ON log_records (inventory_id, kind, started_at DESC);

-- A baby sleeps once at a time
CREATE UNIQUE INDEX log_records_one_open_sleep ON log_records (inventory_id)
    WHERE kind = 'SLEEP' AND ended_at IS NULL;

CREATE TABLE appointments (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    inventory_id BIGINT      NOT NULL REFERENCES inventories (id) ON DELETE CASCADE,
    title        VARCHAR(80) NOT NULL CHECK (btrim(title) <> ''),
    starts_at    TIMESTAMPTZ NOT NULL,
    place        VARCHAR(120),
    notes        VARCHAR(500),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX appointments_inventory ON appointments (inventory_id, starts_at);
