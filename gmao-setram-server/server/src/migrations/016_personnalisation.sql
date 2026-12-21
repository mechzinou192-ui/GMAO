-- Logo et police choisis par le super administrateur (une seule ligne)
CREATE TABLE personnalisation (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  logo text,
  police text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text
);
