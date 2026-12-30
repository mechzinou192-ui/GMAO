import React,{useState} from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import Penalites from '../pages/Penalites.jsx';
import { jourIndispo, synthese, DEFAUTS } from '../lib/penalites.js';

describe('indisponibilité par rame et par jour', () => {
  it('même calcul que le modèle Excel', () => {
    // 40 min : 15×1800 + 15×2500 + 10×3000 ; 20 min : 15×1800 + 5×2500
    expect(jourIndispo({ 101: 40, 102: 20 }, DEFAUTS)).toEqual({ rames: 2, minutes: 60, pen: 94500 + 39500 });
    expect(synthese({ params: { arrete: '2026-09-30' }, minutes: { '2026-02-05': { 101: 40 } } }).total).toBe(94500);
  });
  it('on ajoute une rame puis on saisit ses minutes', () => {
    let dernier;
    function Page() {
      const [docs, setDocs] = useState([]);
      return <Penalites unites={['Alger']} docs={docs} onSave={(d) => { dernier = d; setDocs([d]); }} />;
    }
    render(<Page />);
    fireEvent.click(screen.getByText('Indisponibilité rames'));
    fireEvent.click(screen.getByText('+ Ajouter une rame'));
    fireEvent.click(screen.getByText('+ Ajouter une rame'));
    expect(dernier.rames).toEqual(['101', '102']);
    const jour = screen.getByLabelText('Mois d’indisponibilité').value + '-01';
    fireEvent.change(screen.getByLabelText('Rame 101 le ' + jour), { target: { value: '10' } });
    expect(dernier.minutes[jour]).toEqual({ 101: 10 });
    expect(screen.getByText(/Total du mois/).textContent.replace(/\s/g, '')).toContain('18000DA');
    fireEvent.click(screen.getByText('Paramètres'));
    expect(screen.queryByText(/Formule origine/)).toBeNull();
  });
});
