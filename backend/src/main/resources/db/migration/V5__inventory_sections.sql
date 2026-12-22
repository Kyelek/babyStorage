-- MISSING: something the family still needs.
ALTER TABLE items DROP CONSTRAINT items_status_check;
ALTER TABLE items ADD CONSTRAINT items_status_check CHECK (status IN ('MISSING', 'NEW', 'IN_USE', 'STORED'));
ALTER TABLE items ADD COLUMN thanked BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE sections (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    inventory_id BIGINT      NOT NULL REFERENCES inventories (id) ON DELETE CASCADE,
    kind         VARCHAR(8)  NOT NULL CHECK (kind IN ('HOSPITAL', 'HOME', 'CUSTOM')),
    name         VARCHAR(40) NOT NULL CHECK (btrim(name) <> ''),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX sections_inventory_name ON sections (inventory_id, lower(name));
CREATE UNIQUE INDEX sections_inventory_kind ON sections (inventory_id, kind) WHERE kind <> 'CUSTOM';

-- A line of a section: an item of the inventory, or just a name (the suggested lists).
CREATE TABLE section_entries (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    section_id BIGINT  NOT NULL REFERENCES sections (id) ON DELETE CASCADE,
    item_id    BIGINT REFERENCES items (id) ON DELETE CASCADE,
    name       VARCHAR(80),
    group_name VARCHAR(8) CHECK (group_name IN ('BABY', 'MOM', 'PAPERS')),
    ready      BOOLEAN NOT NULL DEFAULT FALSE,
    CHECK ((item_id IS NULL) <> (name IS NULL)),
    UNIQUE (section_id, item_id)
);

CREATE INDEX section_entries_item_id ON section_entries (item_id);
