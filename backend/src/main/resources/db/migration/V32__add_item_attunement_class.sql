ALTER TABLE inventory_item ADD COLUMN IF NOT EXISTS attunement_class TEXT;
ALTER TABLE adventure_gained_item ADD COLUMN IF NOT EXISTS attunement_class TEXT;
