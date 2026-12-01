// Skick för begagnat (brief 80): Svensk Handels skickgraderingsskala för mode.
// Bokstaven ligger kvar i datan (`Offer.conditionGrade`); UI:t visar alltid
// namnet. F betyder "Återvinning", säljs inte till konsumenter och visas aldrig.
import type { OfferConditionGrade } from '../types/catalog';

export const CONDITION_GRADE_LABEL: Record<OfferConditionGrade, string> = {
  A: 'Nyskick',
  B: 'Mycket bra',
  C: 'Bra',
  D: 'Okej',
  E: 'Dåligt',
  F: 'Återvinning',
};

/** Graderna som visas och går att filtrera på, i skalans ordning (utan F). */
export const VISIBLE_CONDITION_GRADES: OfferConditionGrade[] = ['A', 'B', 'C', 'D', 'E'];

/** Namnet på skicket, t.ex. "Mycket bra" (pillar i sheeten, erbjudanderader). */
export function conditionGradeLabel(grade: OfferConditionGrade): string {
  return CONDITION_GRADE_LABEL[grade];
}

/** Med ordet skick, så att en ensam pill förstås: "Mycket bra skick", men "Nyskick". */
export function conditionGradeChipLabel(grade: OfferConditionGrade): string {
  return grade === 'A' ? CONDITION_GRADE_LABEL.A : `${CONDITION_GRADE_LABEL[grade]} skick`;
}
