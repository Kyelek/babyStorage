-- One baby per inventory, seen and edited by every member.
CREATE TABLE babies (
    inventory_id BIGINT PRIMARY KEY REFERENCES inventories (id) ON DELETE CASCADE,
    name         VARCHAR(40),
    sex          VARCHAR(8)  NOT NULL DEFAULT 'UNKNOWN' CHECK (sex IN ('GIRL', 'BOY', 'UNKNOWN')),
    born         BOOLEAN     NOT NULL DEFAULT FALSE,
    due_date     DATE,
    birth_date   DATE,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Marked by hand: a baby is born exactly when it has a birth date
    CHECK (born = (birth_date IS NOT NULL)),
    CHECK (born OR due_date IS NOT NULL)
);
