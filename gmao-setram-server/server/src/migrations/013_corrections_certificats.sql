-- Correction d'un certificat saisi par erreur et annulation (super administrateur) : l'historique reste TRACÉ.
--   * chaque correction / annulation est inscrite dans certificat_corrections (valeurs avant / après, motif, auteur, date) : table non modifiable ;
--   * un certificat annulé reste visible dans l'historique (barré) mais ne compte plus (dernier certificat, indicateur de délais) ;
--   * la suppression d'un certificat reste IMPOSSIBLE, et sa modification aussi hors d'une correction explicite du serveur.

ALTER TABLE certificats ADD COLUMN annule boolean NOT NULL DEFAULT false;

CREATE TABLE certificat_corrections (
  id             bigserial PRIMARY KEY,
  at             timestamptz NOT NULL DEFAULT now(),
  certificat_id  text NOT NULL REFERENCES certificats(id),
  type           text NOT NULL CHECK (type IN ('correction', 'annulation')),
  motif          text NOT NULL,
  avant          jsonb NOT NULL,
  apres          jsonb NOT NULL,
  user_id        text NOT NULL,
  user_nom       text NOT NULL
);
CREATE INDEX certificat_corrections_idx ON certificat_corrections (certificat_id, at);
CREATE TRIGGER certificat_corrections_immuable BEFORE UPDATE OR DELETE ON certificat_corrections FOR EACH ROW EXECUTE FUNCTION interdire_modification();

-- Garde du certificat : suppression toujours refusée ; modification refusée sauf dans la transaction d'une correction du serveur
-- (réglage local « gmao.correction » = on), et seulement sur les rubriques corrigeables.
DROP TRIGGER certificats_immuable ON certificats;
CREATE FUNCTION certificats_garde() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Historique non modifiable : DELETE sur certificats refusé';
  END IF;
  IF coalesce(current_setting('gmao.correction', true), '') <> 'on' THEN
    RAISE EXCEPTION 'Historique non modifiable : UPDATE sur certificats refusé (passer par la correction du super administrateur)';
  END IF;
  IF NEW.id <> OLD.id OR NEW.collection <> OLD.collection OR NEW.equip_code <> OLD.equip_code
     OR NEW.echeance_prevue IS DISTINCT FROM OLD.echeance_prevue
     OR NEW.created_by <> OLD.created_by OR NEW.created_by_nom <> OLD.created_by_nom OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Historique non modifiable : rubrique non corrigeable (identité, échéance prévue, auteur, date d''ajout)';
  END IF;
  IF OLD.annule AND NOT NEW.annule THEN
    RAISE EXCEPTION 'Historique non modifiable : un certificat annulé ne peut pas être rétabli';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER certificats_garde BEFORE UPDATE OR DELETE ON certificats FOR EACH ROW EXECUTE FUNCTION certificats_garde();
