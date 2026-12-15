// Ett fält ur den egna profilen i ett ark: etikett, fält, rad under fältet och
// Spara. Delas av Visningsnamn (brief 134) och Användarnamn (brief 91).
import { useId, useState } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';
import { makeStyles, typography, fonts, spacing } from '../../theme';
import { SheetContent } from '../Sheet';
import Button from '../Button';
import { useFieldStyles } from '../fieldStyles';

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
  saveLabel: string;
  canSave: boolean;
  /** Anropas även från tangentbordets Klar när det inte går att spara. */
  onSave: () => void;
};

export default function ProfileFieldStep({ label, value, onChangeText, autoCapitalize, prefix, hint, message, saveLabel, canSave, onSave }: Props) {
  const styles = useStyles();
  const fieldStyles = useFieldStyles();
  const labelId = useId();
  const [focused, setFocused] = useState(false);
  return (
    <SheetContent
      footer={
        <Button disabled={!canSave} onPress={onSave}>
          {saveLabel}
        </Button>
      }
    >
      <Text style={fieldStyles.label} nativeID={labelId}>
        {label}
      </Text>
      <View style={[fieldStyles.input, styles.field, focused && fieldStyles.inputFocused]}>
        {prefix ? <Text style={styles.prefix}>{prefix}</Text> : null}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={onSave}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          selectionColor={fieldStyles.input.color}
          accessibilityLabelledBy={labelId}
          accessibilityLabel={label}
          accessibilityHint={hint}
          style={[styles.input, { color: fieldStyles.input.color }]}
        />
      </View>
      {message ? (
        <Text style={[styles.message, styles.active]} accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}
      {hint ? <Text style={styles.message}>{hint}</Text> : null}
    </SheetContent>
  );
}

const useStyles = makeStyles((t) => ({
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
  message: {
    ...typography.label,
    fontFamily: fonts.ui400,
    color: t.colors.textSecondary,
    marginTop: spacing.sm,
  },
  active: {
    color: t.colors.textPrimary,
  },
}));
