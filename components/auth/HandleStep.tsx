// "Så här syns du" (brief 89; fas05-datamodell, Del 2, beslut 5): första gången
// ett riktigt konto gör något publikt bekräftas handle, ifyllt med det som
// databasen genererade och möjligt att ändra. Bekräftelsen gör också profilen
// publik, så arket visas bara en gång. Pushas i Skapa/Redigera samling före Spara.
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { makeStyles, typography, fonts, spacing } from '../../theme';
import { SheetContent, type SheetStep } from '../Sheet';
import Button from '../Button';
import { useCollectionNameStyles } from '../saved/CreateCollectionStep';
import { useConfirmHandle, type OwnProfile } from '../../lib/db/profile';
import { LOGIN_ERROR_TEXT } from '../../lib/auth';

/** Texterna i arket; går att byta här. */
export const HANDLE_TEXT = {
  title: 'Så här syns du',
  intro: 'När något är publikt ser andra ditt namn och ditt användarnamn.',
  label: 'Användarnamn',
  confirm: 'Fortsätt',
  taken: 'Användarnamnet är upptaget.',
  invalid: 'Använd 2–30 tecken, bara a–z och 0–9.',
};

export function makeHandleStep(profile: OwnProfile, onConfirmed: () => void): SheetStep {
  return { title: HANDLE_TEXT.title, render: () => <HandleStep profile={profile} onConfirmed={onConfirmed} /> };
}

function HandleStep({ profile, onConfirmed }: { profile: OwnProfile; onConfirmed: () => void }) {
  const styles = useStyles();
  const fieldStyles = useCollectionNameStyles();
  const confirmHandle = useConfirmHandle();
  const [handle, setHandle] = useState(profile.handle ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState(false);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    const result = await confirmHandle(handle);
    setBusy(false);
    if (result === 'ok') onConfirmed();
    else setError(result === 'taken' ? HANDLE_TEXT.taken : result === 'invalid' ? HANDLE_TEXT.invalid : LOGIN_ERROR_TEXT.network);
  };

  return (
    <SheetContent
      footer={
        <Button disabled={handle.length < 2 || busy} onPress={confirm}>
          {HANDLE_TEXT.confirm}
        </Button>
      }
    >
      <Text style={styles.intro}>{HANDLE_TEXT.intro}</Text>
      {profile.name ? <Text style={styles.name}>{profile.name}</Text> : null}
      <Text style={fieldStyles.label} nativeID="handle-label">
        {HANDLE_TEXT.label}
      </Text>
      <View style={[fieldStyles.input, styles.field, focused && fieldStyles.inputFocused]}>
        <Text style={styles.at}>@</Text>
        <TextInput
          value={handle}
          onChangeText={(t) => {
            setHandle(t.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30));
            if (error) setError(null);
          }}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={confirm}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          selectionColor={fieldStyles.input.color}
          accessibilityLabelledBy="handle-label"
          accessibilityLabel={HANDLE_TEXT.label}
          style={[styles.input, { color: fieldStyles.input.color }]}
        />
      </View>
      {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
    </SheetContent>
  );
}

const useStyles = makeStyles((t) => ({
  intro: {
    ...typography.body,
    color: t.colors.textSecondary,
    marginBottom: spacing.xl,
  },
  name: {
    ...typography.headline,
    color: t.colors.textPrimary,
    marginBottom: spacing.lg,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  at: {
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
  error: {
    ...typography.label,
    fontFamily: fonts.ui400,
    color: t.colors.textPrimary,
    marginTop: spacing.sm,
  },
}));
