// "Gör profilen publik" (brief 91, ersätter handle-arket från 89): görs en
// samling publik medan profilen är privat visas hur man syns (namn och
// @handle, går inte att ändra här) och en länk till Inställningar, där
// användarnamnet ändras. Bekräftar man blir profilen publik och samlingen sparas.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { makeStyles, typography, fonts, spacing, radius } from '../../theme';
import { SheetContent, useSheet, type SheetStep } from '../Sheet';
import Button from '../Button';
import Avatar from '../Avatar';
import { useProfileActions, type OwnProfile, PROFILE_NAME_TEXT } from '../../lib/db/profile';
import { LOGIN_ERROR_TEXT } from '../../lib/auth';
import { openProfilePanel, PROFILE_SETTINGS_PATH } from '../../lib/profilePanel';
import { useSession } from '../../lib/session';
import { MODERATION_TEXT } from '../../lib/moderationErrors';
import { guidelinesFlowStep } from './GuidelinesGate';

/** Texterna i arket; går att byta här. */
export const PUBLISH_TEXT = {
  title: 'Gör profilen publik',
  intro: 'Din profil blir publik så att samlingen kan visas. Så här syns du:',
  change: 'Ändra i Inställningar',
  confirm: 'Gör publik',
};

export function makePublishProfileStep(profile: OwnProfile, onConfirmed: () => void): SheetStep {
  return { title: PUBLISH_TEXT.title, render: () => <PublishProfileStep profile={profile} onConfirmed={onConfirmed} /> };
}

function PublishProfileStep({ profile, onConfirmed }: { profile: OwnProfile; onConfirmed: () => void }) {
  const styles = useStyles();
  const sheet = useSheet();
  const { setPublic } = useProfileActions();
  const { userId } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = profile.name || PROFILE_NAME_TEXT.noName;

  const confirm = async () => {
    setBusy(true);
    setError(null);
    const result = await setPublic(true);
    setBusy(false);
    if (result === 'ok') onConfirmed();
    else if (result === 'guidelines') {
      // Riktlinjerna (brief 145b): texten och arket ovanpå; efter Godkänn kommer man tillbaka hit.
      setError(MODERATION_TEXT.guidelines);
      sheet.push(guidelinesFlowStep);
    } else if (result === 'paused') setError(MODERATION_TEXT.accountPaused);
    else setError(LOGIN_ERROR_TEXT.network);
  };

  const openSettings = () => {
    sheet.close();
    // Namn och användarnamn ändras i Inställningar › Profil (brief 142).
    openProfilePanel({ pages: PROFILE_SETTINGS_PATH });
  };

  return (
    <SheetContent
      footer={
        <Button disabled={busy} onPress={confirm}>
          {PUBLISH_TEXT.confirm}
        </Button>
      }
    >
      <Text style={styles.intro}>{PUBLISH_TEXT.intro}</Text>
      <View style={styles.card}>
        <Avatar personId={userId ?? undefined} name={profile.name} handle={profile.handle} imageUrl={profile.avatarUrl} size={spacing.xxl} />
        <View style={styles.names}>
          <Text style={styles.name}>{name}</Text>
          {profile.handle ? <Text style={styles.handle}>@{profile.handle}</Text> : null}
        </View>
      </View>
      <Pressable onPress={openSettings} accessibilityRole="link" hitSlop={spacing.sm} style={styles.link}>
        <Text style={styles.linkText}>{PUBLISH_TEXT.change}</Text>
      </Pressable>
      {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
    </SheetContent>
  );
}

const useStyles = makeStyles((t) => ({
  intro: {
    ...typography.body,
    color: t.colors.textSecondary,
    marginBottom: spacing.lg,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    backgroundColor: t.colors.surface,
  },
  names: {
    flex: 1,
    gap: spacing.xs,
  },
  name: {
    ...typography.headline,
    color: t.colors.textPrimary,
  },
  handle: {
    ...typography.body,
    color: t.colors.textSecondary,
  },
  link: {
    alignSelf: 'flex-start',
    marginTop: spacing.lg,
  },
  linkText: {
    ...typography.label,
    color: t.colors.textPrimary,
  },
  error: {
    ...typography.label,
    fontFamily: fonts.ui400,
    color: t.colors.textPrimary,
    marginTop: spacing.md,
  },
}));
