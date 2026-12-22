// Inloggningsarket (brief 89): Sign in with Apple och e-post med engångskod.
// Ett steg i den befintliga Sheet: öppnas ensamt (Profil, Sparat) eller pushas
// i ett flöde (Publik i Skapa/Redigera samling, med `reason` och `onDone`).
// Fel visas lugnt som en rad under fältet; avbrutet av användaren visas inte.
import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { makeStyles, typography, fonts, spacing, control, useTheme } from '../../theme';
import { SheetContent, useSheet, type SheetStep } from '../Sheet';
import { useSnackbar } from '../Snackbar';
import Button from '../Button';
import { useFieldStyles } from '../fieldStyles';
import { openGuidelines } from '../../lib/guidelines';
import {
  CODE_LENGTH,
  LOGIN_ERROR_TEXT,
  LoginError,
  resendEmail,
  signInWithApple,
  startEmail,
  verifyEmail,
  type EmailMode,
  type LoginResult,
} from '../../lib/auth';

/** Texterna i arket; går att byta här. */
export const LOGIN_TEXT = {
  title: 'Logga in eller skapa konto',
  why: 'Med ett konto finns det du sparat kvar på alla dina enheter.',
  whyPublic: 'Du behöver ett konto för att göra en samling publik.',
  or: 'eller',
  emailLabel: 'E-post',
  emailPlaceholder: 'namn@exempel.se',
  sendCode: 'Fortsätt med e-post',
  emailHint: 'Vi skickar en kod till din e-post.',
  codeSent: (email: string) => `Vi har skickat en kod till ${email}.`,
  codeLabel: 'Kod',
  signIn: 'Fortsätt',
  resend: 'Skicka ny kod',
  resendIn: (s: number) => `Skicka ny kod om ${s} s`,
  changeEmail: 'Byt e-postadress',
  /** Snackbar: nytt konto (gästen fick Apple eller e-post) eller inloggning på ett befintligt. */
  created: 'Ditt konto är klart',
  signedIn: 'Du är inloggad',
  /** Raden under knapparna (brief 145); "riktlinjer" är länken. */
  guidelinesBefore: 'Genom att skapa ett konto godkänner du Kroonas ',
  guidelinesLink: 'riktlinjer',
  guidelinesAfter: '.',
};

/** Sekunder innan "Skicka ny kod" går att trycka på. */
const RESEND_AFTER = 60;

type Options = {
  /** Raden om varför; standard är LOGIN_TEXT.why. */
  reason?: string;
  /** Efter inloggningen. Utan den stängs arket och snackbaren visas. */
  onDone?: () => void;
};

export function makeLoginStep(options: Options = {}): SheetStep {
  return { title: LOGIN_TEXT.title, render: () => <LoginStep {...options} /> };
}

function LoginStep({ reason = LOGIN_TEXT.why, onDone }: Options) {
  const styles = useStyles();
  const fieldStyles = useFieldStyles();
  const { scheme, colors } = useTheme();
  const sheet = useSheet();
  const snackbar = useSnackbar();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [mode, setMode] = useState<EmailMode | null>(null);
  const [busy, setBusy] = useState<'apple' | 'email' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resendLeft, setResendLeft] = useState(0);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (resendLeft <= 0) return;
    const t = setTimeout(() => setResendLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendLeft]);

  const done = (result: LoginResult) => {
    if (onDone) onDone();
    else sheet.close();
    snackbar.show(
      result === 'created'
        ? { icon: 'account', text: LOGIN_TEXT.created }
        : { icon: 'signedIn', text: LOGIN_TEXT.signedIn },
    );
  };

  const fail = (e: unknown) => setError(LOGIN_ERROR_TEXT[e instanceof LoginError ? e.kind : 'unknown']);

  const apple = async () => {
    setError(null);
    setBusy('apple');
    try {
      const result = await signInWithApple();
      if (result !== 'cancelled') done(result);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const validCode = code.length >= CODE_LENGTH.min && code.length <= CODE_LENGTH.max;

  const send = async () => {
    if (!validEmail) {
      setError(LOGIN_ERROR_TEXT.invalid_email);
      return;
    }
    setError(null);
    setBusy('email');
    try {
      setMode(await startEmail(email));
      setCode('');
      setResendLeft(RESEND_AFTER);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const resend = async () => {
    if (!mode) return;
    setError(null);
    try {
      await resendEmail(email, mode);
      setResendLeft(RESEND_AFTER);
    } catch (e) {
      fail(e);
    }
  };

  const verify = async () => {
    if (!mode || !validCode) return;
    setError(null);
    setBusy('email');
    try {
      const result = await verifyEmail(email, code, mode);
      done(result);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const changeEmail = () => {
    setMode(null);
    setCode('');
    setError(null);
  };

  return (
    // Knapparna sitter direkt under fältet (brief 92), inte längst ned i arket.
    <SheetContent>
      <Text style={styles.why}>{reason}</Text>

      {mode ? (
        <View style={styles.block}>
          <Text style={styles.sent}>{LOGIN_TEXT.codeSent(email.trim())}</Text>
          <Text style={fieldStyles.label} nativeID="login-code-label">
            {LOGIN_TEXT.codeLabel}
          </Text>
          <TextInput
            value={code}
            onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, CODE_LENGTH.max))}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            autoFocus
            maxLength={CODE_LENGTH.max}
            returnKeyType="done"
            onSubmitEditing={verify}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            selectionColor={fieldStyles.input.color}
            accessibilityLabelledBy="login-code-label"
            accessibilityLabel={LOGIN_TEXT.codeLabel}
            style={[fieldStyles.input, styles.code, focused && fieldStyles.inputFocused]}
          />
          {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
          <Button size="medium" disabled={!validCode || busy !== null} onPress={verify} style={styles.action}>
            {LOGIN_TEXT.signIn}
          </Button>
          <View style={styles.links}>
            <Pressable onPress={resend} disabled={resendLeft > 0} accessibilityRole="button" hitSlop={spacing.sm}>
              <Text style={[styles.link, resendLeft > 0 && styles.linkDisabled]}>
                {resendLeft > 0 ? LOGIN_TEXT.resendIn(resendLeft) : LOGIN_TEXT.resend}
              </Text>
            </Pressable>
            <Pressable onPress={changeEmail} accessibilityRole="button" hitSlop={spacing.sm}>
              <Text style={styles.link}>{LOGIN_TEXT.changeEmail}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.block}>
          {/* Apples egen knapp (brief 92): systemet skriver "Fortsätt med Apple" på
              enhetens språk. Svart i ljust tema, vit i mörkt, pill, fast bredd. */}
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={
              scheme === 'dark'
                ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
            }
            cornerRadius={control.appleButtonHeight / 2}
            style={styles.apple}
            onPress={busy !== null ? () => undefined : apple}
          />
          <View style={styles.orRow}>
            <View style={styles.rule} />
            <Text style={styles.or}>{LOGIN_TEXT.or}</Text>
            <View style={styles.rule} />
          </View>
          <Text style={fieldStyles.label} nativeID="login-email-label">
            {LOGIN_TEXT.emailLabel}
          </Text>
          <TextInput
            value={email}
            onChangeText={(t) => {
              setEmail(t);
              if (error) setError(null);
            }}
            placeholder={LOGIN_TEXT.emailPlaceholder}
            placeholderTextColor={fieldStyles.placeholder.color}
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="send"
            onSubmitEditing={send}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            selectionColor={fieldStyles.input.color}
            accessibilityLabelledBy="login-email-label"
            accessibilityLabel={LOGIN_TEXT.emailLabel}
            style={[fieldStyles.input, focused && fieldStyles.inputFocused]}
          />
          <Text style={styles.hint}>{LOGIN_TEXT.emailHint}</Text>
          {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
          <Button size="medium" disabled={!validEmail || busy !== null} onPress={send} style={styles.action}>
            {LOGIN_TEXT.sendCode}
          </Button>
        </View>
      )}
      {/* Godkännandet sparas när kontot blir riktigt (lib/auth.ts, brief 145). */}
      <Text style={styles.guidelines}>
        {LOGIN_TEXT.guidelinesBefore}
        <Text style={styles.guidelinesLink} accessibilityRole="link" onPress={() => openGuidelines(colors)}>
          {LOGIN_TEXT.guidelinesLink}
        </Text>
        {LOGIN_TEXT.guidelinesAfter}
      </Text>
    </SheetContent>
  );
}

const useStyles = makeStyles((t) => ({
  // Aldrig full bredd (designsystemet): fast bredd, centrerad. Höjden styr
  // systemets textstorlek, så att den ligger nära "Skicka kod" (17).
  apple: {
    height: control.appleButtonHeight,
    width: control.appleButtonWidth,
    alignSelf: 'center',
  },
  action: {
    marginTop: spacing.md,
  },
  // Hjälptext under e-postfältet: label i textSecondary, 8 under fältet.
  hint: {
    ...typography.label,
    color: t.colors.textSecondary,
    marginTop: spacing.sm,
  },
  why: {
    ...typography.body,
    color: t.colors.textSecondary,
    marginBottom: spacing.xl,
  },
  // Inget gap i blocket: avstånden står på elementen (etikett 8 till fältet,
  // fält 12 till knappen), som i Skapa samling (brief 92-rättelse).
  block: {},
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginVertical: spacing.lg,
  },
  rule: {
    flex: 1,
    height: 1, // hårlinje, som avdelare i listorna
    backgroundColor: t.colors.border,
  },
  or: {
    ...typography.label,
    color: t.colors.textSecondary,
  },
  sent: {
    ...typography.body,
    color: t.colors.textPrimary,
    marginBottom: spacing.md,
  },
  code: {
    letterSpacing: spacing.xs,
  },
  error: {
    ...typography.label,
    fontFamily: fonts.ui400,
    color: t.colors.textPrimary,
    marginTop: spacing.sm,
  },
  links: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.md,
  },
  link: {
    ...typography.label,
    color: t.colors.textPrimary,
  },
  // Riktlinjerna (brief 145): liten text under knapparna, länken understruken.
  guidelines: {
    ...typography.caption,
    color: t.colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xl,
  },
  guidelinesLink: {
    color: t.colors.textPrimary,
    textDecorationLine: 'underline',
  },
  linkDisabled: {
    color: t.colors.textTertiary,
  },
}));
