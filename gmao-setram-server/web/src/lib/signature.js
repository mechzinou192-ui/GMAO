// « Nom, le JJ/MM/AAAA à HH:MM » (les dates sont enregistrées en temps universel, affichées à l'heure locale)
export function signatureTxt(s) {
  if (!s?.par) return '—';
  const d = new Date(String(s.le || '').replace(' ', 'T') + 'Z');
  if (Number.isNaN(d.getTime())) return s.par;
  return `${s.par}, le ${d.toLocaleDateString('fr-FR')} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
}
