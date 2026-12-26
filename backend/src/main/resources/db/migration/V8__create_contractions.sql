-- The labour, before the baby is here. Whoever shares the inventory counts together.
CREATE TABLE contractions (
    inventory_id BIGINT      NOT NULL REFERENCES inventories (id) ON DELETE CASCADE,
    started_at   TIMESTAMPTZ NOT NULL,
    ended_at     TIMESTAMPTZ,
    PRIMARY KEY (inventory_id, started_at),
    CHECK (ended_at IS NULL OR ended_at >= started_at)
);

-- NULL until they say whether it is the first birth
ALTER TABLE inventories ADD COLUMN first_birth BOOLEAN;
