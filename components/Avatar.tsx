import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { makeStyles, typography, fonts, radius, iconSize, useTheme, avatarPalette, avatarInk, overlay } from '../theme';
import { avatarColorIndex, avatarInitial } from '../lib/avatar';
import Icon from './Icon';

type Props = {
  size: number;
  /**
   * Personens användar-id (brief 123). Med id är det en personavatar: egen bild
   * → genererad avatar (färg ur id, en initial ur namnet) → personikonen.
   * Utan id: neutral avatar med `initial` (varumärken, oförändrad).
   */
  personId?: string;
  /** Egen bild (`profiles.avatar_url`). Visas med färgen som bakgrund medan den laddar. */
  imageUrl?: string | null;
  /** Visningsnamnet: initialen tas härifrån, annars från `handle`. */
  name?: string | null;
  handle?: string | null;
  /** Neutral avatar (utan `personId`): initial(er) som de är. */
  initial?: string;
  /** Neutral personikon (gäst, brief 89). */
  anonymous?: boolean;
  /** Bilden sparas (brief 133): svag laddningsindikator ovanpå. */
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Storlek för initialen när standardstegen inte passar (t.ex. Hem-toppen, brief 51). Vikt och färg sätts här. */
  initialStyle?: StyleProp<TextStyle>;
};

/**
 * Rund avatar. Personer (brief 123, med `personId`): egen bild, annars en platt
 * färg ur `avatarPalette` vald ur id:t (ändras inte när namnet byts) med en
 * initial i vitt, 600; utan namn och handle, eller som gäst, den neutrala
 * personikonen på `surfaceRaised`. Varumärken (utan `personId`, brief 35, 37):
 * `surfaceRaised` med initialerna i `textPrimary`. Texten skalar med storleken
 * (`micro` under 32, `body` för små, `title1` från 64 och uppåt).
 */
export default function Avatar({ size, personId, imageUrl, name, handle, initial, anonymous = false, busy = false, style, initialStyle }: Props) {
  // Bilden gick inte att hämta (t.ex. nyss borttagen, brief 133): färg och initial i stället.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const styles = useStyles();
  const { colors } = useTheme();
  const large = size >= LARGE;
  const tiny = size < SMALL;
  const step = large ? styles.textLarge : tiny ? styles.textTiny : styles.text;
  const frame = [styles.circle, { width: size, height: size }];

  const icon = (
    <View style={[frame, style]}>
      <Icon name="user" color={colors.textSecondary} size={large ? iconSize.lg : iconSize.md} />
    </View>
  );
  if (anonymous) return icon;

  if (personId === undefined) {
    return (
      <View style={[frame, style]}>
        <Text style={[step, styles.neutralInk, initialStyle]}>{initial}</Text>
      </View>
    );
  }

  const letter = avatarInitial(name, handle);
  const image = imageUrl && imageUrl !== failedUrl ? imageUrl : null;
  if (!image && !letter && !busy) return icon;
  const color = { backgroundColor: avatarPalette[avatarColorIndex(personId, avatarPalette.length)] };
  return (
    <View style={[frame, color, style]}>
      {image ? (
        <Image
          source={{ uri: image }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={0}
          onError={() => setFailedUrl(image)}
        />
      ) : (
        <Text style={[step, initialStyle, styles.personInk]}>{letter}</Text>
      )}
      {busy ? (
        <View style={styles.busy}>
          <ActivityIndicator color={overlay.onPhoto} />
        </View>
      ) : null}
    </View>
  );
}

// Från denna storlek får initialerna rubrikstorlek; under SMALL (t.ex. chip,
// brief 43) minsta textstorleken.
const LARGE = 64;
const SMALL = 32;

const useStyles = makeStyles((t) => ({
  circle: {
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: t.colors.surfaceRaised,
  },
  busy: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: overlay.avatarBusy,
  },
  text: {
    ...typography.body,
    fontFamily: fonts.ui600,
  },
  textTiny: {
    ...typography.micro,
    fontFamily: fonts.ui600,
  },
  textLarge: {
    ...typography.title1,
  },
  neutralInk: {
    color: t.colors.textPrimary,
  },
  // Genererad avatar: vit initial i 600, oavsett storlekssteg.
  personInk: {
    fontFamily: fonts.ui600,
    color: avatarInk,
  },
}));
