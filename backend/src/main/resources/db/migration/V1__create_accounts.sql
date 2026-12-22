-- Neither emails, passwords, codes nor tokens are stored: only their hashes.
CREATE TABLE users (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username      VARCHAR(30)  NOT NULL,
    email_hash    VARCHAR(64)  NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX users_username_unique ON users (lower(username));

-- One row per login. Logging out deletes it.
CREATE TABLE sessions (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT now() + INTERVAL '30 days'
);

CREATE INDEX sessions_user_id ON sessions (user_id);

-- An account is created only once its owner types the code sent to their email.
-- A null code_hash means the email already has an account, so no code can ever match.
CREATE TABLE pending_registrations (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    token_hash    VARCHAR(64)  NOT NULL UNIQUE,
    username      VARCHAR(30)  NOT NULL,
    email_hash    VARCHAR(64)  NOT NULL,
    password_hash VARCHAR(100) NOT NULL,
    code_hash     VARCHAR(64),
    expires_at    TIMESTAMPTZ  NOT NULL,
    attempts      INTEGER      NOT NULL DEFAULT 0
);

CREATE INDEX pending_registrations_username ON pending_registrations (lower(username));
CREATE INDEX pending_registrations_email_hash ON pending_registrations (email_hash);
CREATE INDEX pending_registrations_expires_at ON pending_registrations (expires_at);

-- Used to space out the emails and cap how many an address gets per hour.
CREATE TABLE email_sends (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email_hash VARCHAR(64) NOT NULL,
    purpose    VARCHAR(32) NOT NULL,
    sent_at    TIMESTAMPTZ NOT NULL
);

CREATE INDEX email_sends_email_hash ON email_sends (email_hash, purpose, sent_at);

-- Codes to recover the password or change the email.
-- A null user_id means nobody has that email: the browser still gets the same answer.
CREATE TABLE account_codes (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    user_id    BIGINT REFERENCES users (id) ON DELETE CASCADE,
    operation  VARCHAR(32) NOT NULL,
    step       VARCHAR(32) NOT NULL,
    email_hash VARCHAR(64) NOT NULL,
    code_hash  VARCHAR(64),
    expires_at TIMESTAMPTZ NOT NULL,
    attempts   INTEGER     NOT NULL DEFAULT 0
);

CREATE INDEX account_codes_user_id ON account_codes (user_id);
CREATE INDEX account_codes_email_hash ON account_codes (email_hash);
CREATE INDEX account_codes_expires_at ON account_codes (expires_at);
