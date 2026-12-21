CREATE TABLE inventories (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name       VARCHAR(60) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Every member can see and edit the whole inventory: there are no roles.
CREATE TABLE inventory_members (
    inventory_id BIGINT      NOT NULL REFERENCES inventories (id) ON DELETE CASCADE,
    user_id      BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    joined_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (inventory_id, user_id)
);

CREATE INDEX inventory_members_user_id ON inventory_members (user_id);

CREATE TABLE invitations (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    inventory_id BIGINT      NOT NULL REFERENCES inventories (id) ON DELETE CASCADE,
    invited_by   BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    email_hash   VARCHAR(64) NOT NULL,
    token_hash   VARCHAR(64) NOT NULL UNIQUE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at   TIMESTAMPTZ NOT NULL,
    UNIQUE (inventory_id, email_hash)
);

CREATE TABLE items (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    inventory_id BIGINT      NOT NULL REFERENCES inventories (id) ON DELETE CASCADE,
    name         VARCHAR(80) NOT NULL CHECK (btrim(name) <> ''),
    category     VARCHAR(16) NOT NULL
        CHECK (category IN ('CLOTHING', 'OUTINGS', 'HYGIENE', 'SLEEP', 'FEEDING', 'TOYS', 'OTHER')),
    size         VARCHAR(30),
    quantity     INTEGER     NOT NULL DEFAULT 1 CHECK (quantity >= 0),
    gifted_by    VARCHAR(80),
    status       VARCHAR(16) NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'IN_USE', 'STORED')),
    notes        VARCHAR(1000),
    photo_url    VARCHAR(500),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX items_inventory_category ON items (inventory_id, category);
