-- Fiches techniques des pièces et des équipements (v1.22) : chaque fichier joint à une fiche porte une « rubrique »
--   fiche        : fiche technique de l'élément (Word, Excel, PDF ou image)
--   obsolescence : rapport d'obsolescence (quand l'élément est obsolète)
--   remplacante  : nouvelle fiche technique de l'élément qui le remplace
-- Les photos des DI / OT et les certificats n'ont pas de rubrique (colonne vide).
ALTER TABLE files ADD COLUMN rubrique text;
