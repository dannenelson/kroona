// Textfältens stil i arken (brief 33, 75, 89): etikett, fält, platshållare och
// fokus. Delas av Skapa/Redigera samling och inloggnings- och handle-arket.
import { makeStyles, typography, fonts, spacing, radius, control } from '../theme';

export const useFieldStyles = makeStyles((t) => ({
  label: {
    ...typography.label,
    color: t.colors.textSecondary,
    marginBottom: spacing.sm,
  },
  input: {
    ...typography.headline,
    fontFamily: fonts.ui400,
    height: control.fieldHeight,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    borderWidth: 1.5, // lokal linjetjocklek, som referensens fält
    borderColor: t.colors.border,
    backgroundColor: t.colors.surface,
    color: t.colors.textPrimary,
  },
  placeholder: {
    color: t.colors.textTertiary,
  },
  inputFocused: {
    borderColor: t.colors.textSecondary,
  },
}));
