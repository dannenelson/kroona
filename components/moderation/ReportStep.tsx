// Arket "Rapportera" (brief 145, wireframes §4): fyra orsaker med
// val-cirkel (designsystem §14), ett fält för Annat (högst 500 tecken,
// frivilligt för övriga), Skicka. Därefter "Tack. Vi tittar på det." och
// arket stängs. En andra rapport på samma mål ger samma tack.
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { makeStyles, typography, fonts, spacing, radius, control, iconSize, motion, filterList } from '../../theme';
import { SheetContent, useSheet, type SheetStep } from '../Sheet';
import { useSnackbar } from '../Snackbar';
import Button from '../Button';
import Icon from '../Icon';
import { useFieldStyles } from '../fieldStyles';
import { haptic } from '../../utils/haptic';
import { reportContent, type ReportReason, type ReportTarget } from '../../lib/db/moderation';
import { LOGIN_ERROR_TEXT } from '../../lib/auth';

/** Texterna i arket; går att byta här. */
export const REPORT_TEXT = {
  menu: 'Rapportera',
  title: 'Vad är fel?',
  reasons: [
    { value: 'inappropriate', label: 'Olämpligt innehåll' },
    { value: 'spam', label: 'Spam eller bedrägeri' },
    { value: 'impersonation', label: 'Utger sig för att vara någon annan' },
    { value: 'other', label: 'Annat' },
  ] as { value: ReportReason; label: string }[],
  detailsLabel: 'Berätta mer',
  detailsOptional: 'Berätta mer (frivilligt)',
  send: 'Skicka',
  thanks: 'Tack. Vi tittar på det.',
};

export const REPORT_DETAILS_MAX = 500;

export function makeReportStep(target: ReportTarget): SheetStep {
  return { title: REPORT_TEXT.title, render: () => <ReportStep target={target} /> };
}

function ReportStep({ target }: { target: ReportTarget }) {
  const styles = useStyles();
  const fieldStyles = useFieldStyles();
  const sheet = useSheet();
  const snackbar = useSnackbar();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const needsText = reason === 'other';
  const canSend = !!reason && (!needsText || details.trim().length > 0) && !busy;

  const send = async () => {
    if (!reason || !canSend) return;
    setBusy(true);
    setError(null);
    try {
      const result = await reportContent(target, reason, details);
      if (result === 'ok' || result === 'already') {
        sheet.close();
        snackbar.show({ icon: 'reported', text: REPORT_TEXT.thanks });
        return;
      }
      setError(LOGIN_ERROR_TEXT.network);
    } catch {
      setError(LOGIN_ERROR_TEXT.network);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SheetContent
      footer={
        <Button disabled={!canSend} onPress={send}>
          {REPORT_TEXT.send}
        </Button>
      }
    >
      <View accessibilityRole="radiogroup">
        {REPORT_TEXT.reasons.map((r) => {
          const selected = reason === r.value;
          return (
            <Pressable
              key={r.value}
              onPress={() => {
                haptic.selection();
                setReason(r.value);
                setError(null);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={r.label}
              style={({ pressed }) => [styles.option, pressed && styles.pressed]}
            >
              <View style={[styles.check, selected ? styles.checkOn : styles.checkOff]}>
                {selected ? <Icon name="check" color={styles.checkMark.color} size={iconSize.xs + spacing.xs} /> : null}
              </View>
              <Text style={styles.optionLabel}>{r.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {reason ? (
        <View style={styles.details}>
          <Text style={fieldStyles.label} nativeID="report-details-label">
            {needsText ? REPORT_TEXT.detailsLabel : REPORT_TEXT.detailsOptional}
          </Text>
          <TextInput
            value={details}
            onChangeText={(t) => setDetails(t.slice(0, REPORT_DETAILS_MAX))}
            multiline
            maxLength={REPORT_DETAILS_MAX}
            autoFocus={needsText}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            selectionColor={fieldStyles.input.color}
            accessibilityLabelledBy="report-details-label"
            accessibilityLabel={needsText ? REPORT_TEXT.detailsLabel : REPORT_TEXT.detailsOptional}
            style={[fieldStyles.input, styles.multi, focused && fieldStyles.inputFocused]}
          />
          <Text style={styles.counter}>{`${Array.from(details).length}/${REPORT_DETAILS_MAX}`}</Text>
        </View>
      ) : null}
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </SheetContent>
  );
}

const useStyles = makeStyles((t) => ({
  option: {
    minHeight: filterList.sheetRow,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  pressed: {
    opacity: motion.pressedOpacity,
  },
  check: {
    width: control.checkSize,
    height: control.checkSize,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOff: {
    borderWidth: 1.5, // lokal linjetjocklek, som val-cirkeln i FilterSheet
    borderColor: t.colors.textTertiary,
  },
  checkOn: {
    backgroundColor: t.colors.textPrimary,
  },
  checkMark: {
    color: t.colors.bg,
  },
  optionLabel: {
    ...typography.body,
    color: t.colors.textPrimary,
    flex: 1,
  },
  details: {
    marginTop: spacing.lg,
  },
  // Flera rader: minst fyra rader högt, växer med texten (som Bio).
  multi: {
    height: undefined,
    minHeight: typography.body.lineHeight * 4 + spacing.md * 2,
    paddingVertical: spacing.md,
    textAlignVertical: 'top',
  },
  counter: {
    ...typography.label,
    fontFamily: fonts.ui400,
    color: t.colors.textSecondary,
    textAlign: 'right',
    marginTop: spacing.sm,
  },
  error: {
    ...typography.label,
    color: t.colors.danger,
    marginTop: spacing.md,
  },
}));
