-- role and plan decide what an account may do. Only changed by hand (and, later, by payments).
ALTER TABLE users
    ADD COLUMN role              VARCHAR(16) NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ADMIN')),
    ADD COLUMN plan              VARCHAR(16) NOT NULL DEFAULT 'FREE' CHECK (plan IN ('FREE', 'PREMIUM')),
    -- A PREMIUM plan past this date counts as FREE. Null means it does not expire.
    ADD COLUMN plan_expires_at   TIMESTAMPTZ,
    ADD COLUMN terms_accepted_at TIMESTAMPTZ,
    -- AES-GCM, to be able to write to the user. email_hash is still what finds the account.
    ADD COLUMN email_encrypted   VARCHAR(512),
    -- Null means they never asked for news.
    ADD COLUMN news_consent_at   TIMESTAMPTZ;

ALTER TABLE pending_registrations
    ADD COLUMN email_encrypted VARCHAR(512),
    ADD COLUMN accepts_news    BOOLEAN NOT NULL DEFAULT FALSE;
