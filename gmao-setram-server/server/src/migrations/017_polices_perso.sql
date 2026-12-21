-- Polices ajoutées par le super administrateur (fichier stocké en base, servi à tous les utilisateurs)
CREATE TABLE polices_perso (
  id serial PRIMARY KEY,
  nom text NOT NULL UNIQUE,
  format text NOT NULL CHECK (format IN ('woff2', 'woff', 'truetype', 'opentype')),
  data bytea NOT NULL,
  taille int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by text
);
