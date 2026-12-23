// Sociala kanaler (brief 143), ett steg i Inställningar › Profil: ett fält per
// tjänst med ikon, etikett och prefixet "@". Användaren skriver bara
// användarnamnet; ett inklistrat @ tas bort, versaler blir gemener. Tomt fält tar
// bort kanalen. Fel står under fältet, som på Användarnamn. Spara sparar alla.
// Reglerna ligger i lib/social.ts och speglas i databasen.
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { makeStyles, useTheme, typography, fonts, spacing, iconSize } from '../../theme';
import Button from '../Button';
import { useFieldStyles } from '../fieldStyles';
import { brandIconRegistry } from '../brandIconRegistry';
import { useSnackbar } from '../Snackbar';
import PanelPage from './PanelPage';
import { usePanel } from './panelContext';
import { useOwnProfile, useProfileActions } from '../../lib/db/profile';
import { SOCIAL_INFO, SOCIAL_SERVICES, checkSocial, normalizeSocial, type SocialLinks, type SocialService } from '../../lib/social';
import { LOGIN_ERROR_TEXT } from '../../lib/auth';
import { MODERATION_TEXT, PAUSE_TEXT } from '../../lib/moderationErrors';
import { openContactMail } from '../../lib/contact';
import { GUIDELINES_TEXT, useGuidelinesPrompt } from '../auth/GuidelinesGate';

/** Texterna; går att byta här. */
export const SOCIAL_TEXT = {
  title: 'Sociala kanaler',
  none: 'Inga',
  count: (n: number) => (n === 1 ? '1 kanal' : `${n} kanaler`),
  hint: 'Skriv bara användarnamnet. Kanalerna syns på din profil.',
  save: 'Spara',
  saved: 'Kanalerna är sparade',
  invalid: 'Något användarnamn godtogs inte. Kontrollera fälten.',
};

export default function SocialPage() {
  const styles = useStyles();
  const panel = usePanel();
  const snackbar = useSnackbar();
  const profile = useOwnProfile();
  // Värdena när sidan öppnades.
  const [current] = useState<SocialLinks>(profile?.social ?? {});
  const [values, setValues] = useState<Record<SocialService, string>>(
    () => Object.fromEntries(SOCIAL_SERVICES.map((s) => [s, current[s] ?? ''])) as Record<SocialService, string>,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const guidelines = useGuidelinesPrompt();
  const { updateSocial } = useProfileActions();

  const statuses = Object.fromEntries(SOCIAL_SERVICES.map((s) => [s, checkSocial(s, values[s])])) as Record<
    SocialService,
    ReturnType<typeof checkSocial>
  >;
  const valid = SOCIAL_SERVICES.every((s) => statuses[s] !== 'invalid');
  const next: SocialLinks = Object.fromEntries(
    SOCIAL_SERVICES.flatMap((s) => (statuses[s] === 'ok' ? [[s, normalizeSocial(values[s])]] : [])),
  );
  const changed = SOCIAL_SERVICES.some((s) => (next[s] ?? '') !== (current[s] ?? ''));
  const canSave = valid && changed && !busy;

  const save = async () => {
    if (!canSave) return;
    setBusy(true);
    const result = await updateSocial(next);
    setBusy(false);
    if (result !== 'ok') {
      setError(
        result === 'invalid'
          ? SOCIAL_TEXT.invalid
          : result === 'guidelines'
            ? MODERATION_TEXT.guidelines
            : result === 'paused'
              ? MODERATION_TEXT.accountPaused
              : LOGIN_ERROR_TEXT.network,
      );
      return;
    }
    panel.pop();
    snackbar.show({ icon: 'edited', text: SOCIAL_TEXT.saved });
  };

  return (
    <PanelPage
      title={SOCIAL_TEXT.title}
      footer={
        <Button disabled={!canSave} onPress={save}>
          {SOCIAL_TEXT.save}
        </Button>
      }
    >
      <View style={styles.content}>
        <Text style={styles.message}>{SOCIAL_TEXT.hint}</Text>
        {SOCIAL_SERVICES.map((service) => (
          <SocialField
            key={service}
            service={service}
            value={values[service]}
            invalid={statuses[service] === 'invalid'}
            onChangeText={(text) => {
              setValues((prev) => ({ ...prev, [service]: text }));
              setError(null);
            }}
          />
        ))}
        {error ? (
          <Text style={[styles.message, styles.active]} accessibilityLiveRegion="polite">
            {error}
            {error === MODERATION_TEXT.guidelines ? (
              <>
                {' '}
                <Text style={styles.action} accessibilityRole="link" onPress={guidelines.open}>
                  {GUIDELINES_TEXT.accept}
                </Text>
              </>
            ) : error === MODERATION_TEXT.accountPaused ? (
              <>
                {' '}
                <Text style={styles.action} accessibilityRole="link" onPress={openContactMail}>
                  {PAUSE_TEXT.contact}
                </Text>
              </>
            ) : null}
          </Text>
        ) : null}
      </View>
    </PanelPage>
  );
}

function SocialField({
  service,
  value,
  invalid,
  onChangeText,
}: {
  service: SocialService;
  value: string;
  invalid: boolean;
  onChangeText: (text: string) => void;
}) {
  const styles = useStyles();
  const fieldStyles = useFieldStyles();
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const info = SOCIAL_INFO[service];
  const Brand = brandIconRegistry[info.icon];
  return (
    <View>
      <View style={styles.labelRow}>
        <Brand width={iconSize.md} height={iconSize.md} color={colors.textPrimary} />
        <Text style={styles.label}>{info.label}</Text>
      </View>
      <View style={[fieldStyles.input, styles.field, focused && fieldStyles.inputFocused]}>
        <Text style={styles.prefix}>@</Text>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="ascii-capable"
          returnKeyType="done"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          selectionColor={fieldStyles.input.color}
          accessibilityLabel={`${info.label}, användarnamn`}
          style={[styles.input, { color: fieldStyles.input.color }]}
        />
      </View>
      {invalid ? (
        <Text style={[styles.message, styles.active]} accessibilityLiveRegion="polite">
          {info.rule}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  content: {
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.lg,
    gap: spacing.lg,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  label: {
    ...typography.label,
    color: t.colors.textSecondary,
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
