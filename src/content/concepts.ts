/** Explanations from design document 07, part B. The other concepts follow in build step 2. */
export interface Concept {
  id: string; title: string; what: string; when: string;
  example: { ask: string; rows: [string[], string[]]; lines: string[] };
  care: string;
  tryIt: { ask: string; answer: string; lines: string[] };
}
export const CONCEPTS: Concept[] = [
  { id: 'via-1', title: 'Verhoudingstabel via 1',
    what: 'Een tabel met twee rijen. De getallen onder elkaar horen bij elkaar. In het midden reken je eerst uit wat bij 1 hoort.',
    when: 'Je weet de prijs of hoeveelheid bij een aantal. Je zoekt de prijs of hoeveelheid bij een ander aantal.',
    example: { ask: '8 m² laminaat kost € 148. Hoeveel kost 15 m²?', rows: [['m²', '8', '1', '15'], ['€', '148', '18,50', '277,50']], lines: ['148 : 8 = 18,50', '18,50 x 15 = 277,50', 'Antwoord: € 277,50'] },
    care: 'Doe in beide rijen hetzelfde. Deel je boven door 8? Dan deel je onder ook door 8.',
    tryIt: { ask: '5 liter verf kost € 62,50. Hoeveel kost 3 liter?', answer: '€ 37,50', lines: ['62,50 : 5 = 12,50', '12,50 x 3 = 37,50'] } },
  { id: 'tussenstap', title: 'Tussenstap en afronden',
    what: 'De tussenstap is de middelste kolom van je tabel. Via 1 lukt altijd. Een andere handige tussenstap mag ook.',
    when: 'Bij elke verhoudingstabel. Komt er een lang getal uit de tussenstap? Reken dan door met dat lange getal. Rond pas aan het eind af.',
    example: { ask: 'Een auto rijdt 420 km op 27 liter benzine. Hoeveel hele kilometers rijdt hij op 40 liter?', rows: [['liter', '27', '1', '40'], ['km', '420', '15,5555...', '622,2222...']], lines: ['420 : 27 = 15,5555...', '15,5555... x 40 = 622,2222...', 'Antwoord: 622 km'] },
    care: 'Rond de tussenstap niet af. Met 16 krijg je 16 x 40 = 640 km. Dat is 18 km te veel. Laat het lange getal in je rekenmachine staan.',
    tryIt: { ask: '9 planten kosten samen € 40. Hoeveel kosten 14 planten? Rond af op centen.', answer: '€ 62,22', lines: ['40 : 9 = 4,4444...', '4,4444... x 14 = 62,2222...'] } },
];
