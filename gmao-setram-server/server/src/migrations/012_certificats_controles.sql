-- Contrôles réglementaires et étalonnages (v1.20) : certificats par périodicité, journal des changements d'état,
-- alertes d'échéance, et renommage de l'état « Périmé » en « Contrôle expiré ».

-- Une ligne par échéance réalisée (périodicité). Les fichiers du certificat sont dans la table « files »
-- (collection = 'certificats', record_id = certificats.id).
CREATE TABLE certificats (
  id              text PRIMARY KEY,                        -- UUID choisi par le client avant l'envoi des fichiers
  collection      text NOT NULL CHECK (collection IN ('controles', 'mesures')),
  equip_code      text NOT NULL,                           -- code de l'équipement (R-01, M-01…)
  echeance_prevue date,                                    -- date prévue de CETTE périodicité (figée à l'enregistrement)
  date_realisation date NOT NULL,
  organisme       text NOT NULL,
  numero          text NOT NULL,
  resultat        text NOT NULL CHECK (resultat IN ('conforme', 'non_conforme')),
  date_validite   date,
  date_prochain   date NOT NULL,                           -- prochaine échéance (calculée selon la périodicité, ou saisie)
  commentaire     text,
  created_by      text NOT NULL,                           -- identifiant de l'utilisateur qui a ajouté le certificat
  created_by_nom  text NOT NULL,                           -- son nom au moment de l'ajout (l'historique reste lisible si le compte disparaît)
  created_at      timestamptz NOT NULL DEFAULT now()       -- date et heure de l'ajout
);
CREATE INDEX certificats_equip_idx ON certificats (collection, equip_code, created_at DESC);

-- Journal des changements d'état (automatiques ou non) : ancien état, nouvel état, date, cause
CREATE TABLE controle_journal (
  id          bigserial PRIMARY KEY,
  at          timestamptz NOT NULL DEFAULT now(),
  collection  text NOT NULL,
  equip_code  text NOT NULL,
  ancien_etat text,                                        -- null à la création
  nouvel_etat text NOT NULL,
  cause       text NOT NULL,
  user_id     text                                         -- null = tâche planifiée du serveur
);
CREATE INDEX controle_journal_equip_idx ON controle_journal (collection, equip_code, at DESC);

-- Alertes déjà envoyées (30 / 15 / 7 jours avant l'échéance) : une seule fois par échéance et par palier
CREATE TABLE controle_alertes (
  collection text NOT NULL,
  equip_code text NOT NULL,
  echeance   date NOT NULL,
  palier     text NOT NULL,
  at         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (collection, equip_code, echeance, palier)
);

-- Historique non modifiable : aucune modification ni suppression, même par un accès direct à la base
CREATE FUNCTION interdire_modification() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Historique non modifiable : % sur % refusé', TG_OP, TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER certificats_immuable BEFORE UPDATE OR DELETE ON certificats FOR EACH ROW EXECUTE FUNCTION interdire_modification();
CREATE TRIGGER controle_journal_immuable BEFORE UPDATE OR DELETE ON controle_journal FOR EACH ROW EXECUTE FUNCTION interdire_modification();

-- Fichiers des certificats : collection parente (droits de lecture / écriture) et purge des fichiers jamais rattachés
ALTER TABLE files ADD COLUMN parent text;

-- Données existantes : « Périmé » -> « Contrôle expiré », sans perte (version et date de modification avancées : les
-- postes connectés rechargent la donnée).
UPDATE records
   SET data = jsonb_set(data, '{statut}', '"Contrôle expiré"'),
       version = version + 1, updated_at = now(), updated_by = 'migration'
 WHERE collection IN ('controles', 'mesures') AND data->>'statut' IN ('Périmé', 'Perime', 'périmé');

-- Appareils de mesure : la date de « péremption » devient la date du prochain étalonnage (le champ historique est conservé)
UPDATE records
   SET data = data || jsonb_build_object('prochainControle', data->>'peremption'),
       version = version + 1, updated_at = now(), updated_by = 'migration'
 WHERE collection = 'mesures' AND NOT deleted
   AND coalesce(data->>'peremption', '') ~ '^\d{4}-\d{2}-\d{2}$' AND coalesce(data->>'prochainControle', '') = '';
