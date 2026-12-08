-- Potins — Migration 0002 : Ajout du type de lien global "Pote / Ami(e)"
INSERT INTO link_types (vault_id, slug, label, color_hex, stroke_style, icon_name, sort_order)
VALUES (NULL, 'friend', 'Pote / Ami(e)', '#14B8A6', 'solid', 'person.2.fill', 6)
ON CONFLICT DO NOTHING;

UPDATE link_types
SET sort_order = 7
WHERE vault_id IS NULL AND slug = 'rumor';
