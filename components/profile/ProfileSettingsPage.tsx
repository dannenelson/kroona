// Inställningar › Profil (brief 142): Profilbild (menyn från brief 133) ·
// Omslagsbild · Visningsnamn (brief 134) · Användarnamn · Bio · Sociala kanaler
// (brief 143). Omslagsbilden har samma meny som profilbilden.
import { View } from 'react-native';
import { makeStyles, spacing, radius, motion } from '../../theme';
import ProductImage from '../ProductImage';
import { COVER_ASPECT } from '../../lib/avatarFile';
import { BIO_TEXT } from './BioPage';
import { SOCIAL_TEXT } from './SocialPage';
import { GroupedRow, GroupedSection } from '../GroupedList';
import { useOwnProfile, useProfileDisplay } from '../../lib/db/profile';
import Avatar from '../Avatar';
import { AVATAR_TEXT, COVER_TEXT, useAvatarMenu, useCoverMenu } from '../auth/useAvatarMenu';
import PanelPage from './PanelPage';
import { NAME_TEXT } from './NamePage';
import { HANDLE_TEXT } from './HandlePage';
import { usePanel } from './panelContext';

/** Texterna; går att byta här. */
export const PROFILE_SETTINGS_TEXT = { title: 'Profil' };

export default function ProfileSettingsPage() {
  const styles = useStyles();
  const panel = usePanel();
  const profile = useOwnProfile();
  const { avatar } = useProfileDisplay();
  const avatarMenu = useAvatarMenu();
  const coverMenu = useCoverMenu();
  const channels = Object.keys(profile?.social ?? {}).length;

  return (
    <PanelPage title={PROFILE_SETTINGS_TEXT.title}>
      <View style={styles.content}>
        <GroupedSection>
          <GroupedRow
            label={AVATAR_TEXT.title}
            trailing={<Avatar {...avatar} busy={avatarMenu.busy} size={spacing.xxl} />}
            onPress={avatarMenu.open}
          />
          <GroupedRow
            label={COVER_TEXT.title}
            value={profile?.coverUrl ? undefined : COVER_TEXT.none}
            trailing={
              profile?.coverUrl ? (
                <ProductImage
                  uri={profile.coverUrl}
                  style={[styles.cover, coverMenu.busy && styles.busy]}
                  accessibilityLabel={COVER_TEXT.title}
                />
              ) : undefined
            }
            onPress={coverMenu.open}
          />
          <GroupedRow label={NAME_TEXT.title} value={profile?.name || undefined} onPress={() => panel.push('name')} />
          <GroupedRow
            label={HANDLE_TEXT.title}
            value={profile?.handle ? `@${profile.handle}` : undefined}
            onPress={() => panel.push('handle')}
          />
          {/* Bion syns som början av texten, på en rad. */}
          <GroupedRow label={BIO_TEXT.title} value={profile?.bio?.replace(/\s+/g, ' ') || undefined} onPress={() => panel.push('bio')} />
          <GroupedRow
            label={SOCIAL_TEXT.title}
            value={channels > 0 ? SOCIAL_TEXT.count(channels) : SOCIAL_TEXT.none}
            onPress={() => panel.push('social')}
          />
        </GroupedSection>
      </View>
    </PanelPage>
  );
}

const useStyles = makeStyles(() => ({
  content: {
    paddingTop: spacing.lg,
  },
  // Miniatyr i coverns format, lika hög som avataren i raden ovanför.
  cover: {
    height: spacing.xxl,
    width: spacing.xxl * COVER_ASPECT,
    borderRadius: radius.tile,
  },
  busy: {
    opacity: motion.disabledOpacity,
  },
}));
