// Code ART : identifiant national d'un article commun à plusieurs unités (projet 2027).
// Facultatif ; saisi à la main dans la fiche de l'article ou importé depuis Excel (colonne « Code ART »).
// Le code local de l'article (P-ALG-001) ne change pas : le code ART s'y ajoute.
export const FORMAT_ART = /^ART-\d{3,6}$/;

export const normaliserCodeArt = (v) => String(v ?? '').trim().toUpperCase().replace(/\s+/g, '');

// Message d'erreur, ou '' si le code est vide (facultatif) ou valide
export const erreurCodeArt = (v) => (!normaliserCodeArt(v) || FORMAT_ART.test(normaliserCodeArt(v)) ? '' : 'Le code ART doit ressembler à ART-0001 (ART, un tiret, 3 à 6 chiffres).');

// Autre article de la même unité qui porte déjà ce code ART
export const doublonCodeArt = (code, articles, codeCourant) => {
  const c = normaliserCodeArt(code);
  return c ? (articles || []).find((p) => normaliserCodeArt(p.codeArt) === c && p.code !== codeCourant) : undefined;
};
