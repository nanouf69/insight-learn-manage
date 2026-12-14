import { choisirEcritureReservation } from './ecritureReservation.ts';
function equal(actual: unknown, expected: unknown) { if(actual!==expected) throw new Error(`${actual} != ${expected}`); }
Deno.test('Sans réservation : crée une réservation', () => equal(choisirEcritureReservation(null,false),'inserer'));
Deno.test('Réservation active : seul le choix explicite de modification autorise son changement', () => {
  equal(choisirEcritureReservation({liberee_le:null},true),'modifier');
  let refuse=false;try{choisirEcritureReservation({liberee_le:null},false)}catch{refuse=true}
  equal(refuse,true);
});
Deno.test('Place libérée : nouvelle réservation explicite, original déjà archivé', () => {
  equal(choisirEcritureReservation({liberee_le:'2026-12-14T17:11:00Z'},false),'reprendre');
  equal(choisirEcritureReservation({liberee_le:'2026-12-14T17:11:00Z'},true),'reprendre');
});
