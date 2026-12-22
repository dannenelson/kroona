// Ett fält ur den egna profilen i profilpanelen: rubrik, fält, rad under fältet och
// Spara. Delas av Visningsnamn (brief 134), Användarnamn (brief 91) och Bio
// (brief 143, flerradigt med räknare).
import { useState } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';
import { makeStyles, typography, fonts, spacing } from '../../theme';
import Button from '../Button';
import { useFieldStyles } from '../fieldStyles';
import PanelPage from './PanelPage';

type Props = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  autoCapitalize: TextInputProps['autoCapitalize'];
  /** Fast tecken före texten, t.ex. "@". */
  prefix?: string;
  /** Vad fältet används till; står alltid under fältet. */
  hint?: string;
  /** Regel eller fel som gäller just nu. */
  message?: string | null;
  /** Länk efter felet, t.ex. Godkänn när riktlinjerna saknas (brief 145b). */
  messageAction?: { label: string; onPress: () => void };
  saveLabel: string;
  canSave: boolean;
  /** Anropas även från tangentbordets Klar när det inte går att spara. */
  onSave: () => void;
  /** Flera rader (Bio): fältet växer, Retur ger ny rad. */
  multiline?: boolean;
  /** Räknare till höger under fältet, t.ex. "42/160". */
  counter?: string;
};

export default function ProfileFieldPage({
  label,
  value,
  onChangeText,
  autoCapitalize,
  prefix,
  hint,
  message,
  messageAction,
  saveLabel,
  canSave,
  onSave,
  multiline = false,
  counter,
}: Props) {
  const styles = useStyles();
  const fieldStyles = useFieldStyles();
  const [focused, setFocused] = useState(false);
  return (
    <PanelPage
      title={label}
      ownFocus
      footer={
        <Button disabled={!canSave} onPress={onSave}>
          {saveLabel}
        </Button>
      }
    >
      <View style={styles.content}>
        <View style={[fieldStyles.input, styles.field, multiline && styles.multiField, focused && fieldStyles.inputFocused]}>
          {prefix ? <Text style={styles.prefix}>{prefix}</Text> : null}
          <TextInput
            value={value}
            onChangeText={onChangeText}
            autoCapitalize={autoCapitalize}
            autoCorrect={multiline}
            autoFocus
            multiline={multiline}
            returnKeyType={multiline ? 'default' : 'done'}
            onSubmitEditing={multiline ? undefined : onSave}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            selectionColor={fieldStyles.input.color}
            accessibilityLabel={label}
            accessibilityHint={hint}
            style={[styles.input, multiline && styles.multiInput, { color: fieldStyles.input.color }]}
          />
        </View>
        {counter ? (
          <Text style={[styles.message, styles.counter]} accessibilityLabel={`${counter} tecken`}>
            {counter}
          </Text>
        ) : null}
        {message ? (
          <Text style={[styles.message, styles.active]} accessibilityLiveRegion="polite">
            {message}
            {messageAction ? (
              <>
                {' '}
                <Text style={styles.action} accessibilityRole="link" onPress={messageAction.onPress}>
                  {messageAction.label}
                </Text>
              </>
            ) : null}
          </Text>
        ) : null}
        {hint ? <Text style={styles.message}>{hint}</Text> : null}
      </View>
    </PanelPage>
  );
}

const useStyles = makeStyles((t) => ({
  content: {
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.lg,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  prefix: {
    ...typography.headline,
    fontFamily: fonts.ui400,
    color: t.colors.textSecondary,
  },
  input: {
    ...typography.headline,
    fontFamily: fonts.ui400,
    flex: 1,
    height: '100%',
  },
  // Flera rader: minst fyra rader högt, växer med texten.
  multiField: {
    height: undefined,
    minHeight: typography.headline.lineHeight * 4 + spacing.md * 2,
    alignItems: 'flex-start',
    paddingVertical: spacing.md,
  },
  multiInput: {
    height: undefined,
    textAlignVertical: 'top',
    paddingTop: 0,
  },
  counter: {
    textAlign: 'right',
  },
  message: {
    ...typography.label,
    fontFamily: fonts.ui400,
    color: t.colors.textSecondary,
    marginTop: spacing.sm,
  },
  active: {
    color: t.colors.textPrimary,
  },
  action: {
    color: t.colors.textPrimary,
    textDecorationLine: 'underline',
  },
}));
