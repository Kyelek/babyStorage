-- Invitations are links to send anywhere, so nobody's email is asked for.
ALTER TABLE invitations ALTER COLUMN email_hash DROP NOT NULL;

-- Asking for another link replaces the previous one
CREATE UNIQUE INDEX invitations_one_per_inventory ON invitations (inventory_id);
