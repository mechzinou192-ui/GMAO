-- Fiches techniques et obsolescence des nœuds de l'arborescence (sous-équipements et niveaux plus profonds).
-- Les fichiers d'un nœud restent rattachés à l'équipement racine (collection « equipements », record_id = code de l'équipement) ;
-- la colonne « noeud » porte le code du nœud (vide = l'équipement lui-même).
ALTER TABLE files ADD COLUMN noeud text;
