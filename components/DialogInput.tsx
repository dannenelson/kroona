// Dialogens inmatningsfält (brief 81): samma stil som AskBar (56, pill,
// `surfaceRaised`, `body`). Knappen ligger inne i fältet till höger: tomt fält
// = mikrofon (avstängd, röst är Fas 1+), text = rund skicka-knapp 40
// (inverterad), med kort tonad övergång (Minska rörelse: direkt byte). Medan
// AI:n svarar är skicka-knappen inaktiv. Fältet växer till fyra rader och
// skrollar sedan inuti; radien är halva höjden vid en rad, annars `radius.bubble`.
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { makeStyles, useTheme, typography, fonts, spacing, radius, control, iconSize, motion, dialogInput } from '../theme';
import { useReduceMotion } from '../hooks/useReduceMotion';
import Icon from './Icon';

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  /** AI:n svarar: skicka är inaktiv. */
  busy?: boolean;
};

const LINE = typography.body.lineHeight;
/** Textens luft upp och ned, så att en rad blir 56 hög. */
const PAD_Y = (control.fieldHeight - LINE) / 2;
/** Knappens luft i fältet: centrerad vid en rad. */
const SLOT_INSET = (control.fieldHeight - dialogInput.sendSize) / 2;

export default function DialogInput({ value, onChangeText, onSend, busy = false }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const hasText = value.trim().length > 0;
  const [multiline, setMultiline] = useState(false);
  const show = useRef(new Animated.Value(hasText ? 1 : 0)).current;

  useEffect(() => {
    const to = hasText ? 1 : 0;
    if (reduceMotion) show.setValue(to);
    else Animated.timing(show, { toValue: to, duration: motion.duration.fast, useNativeDriver: true }).start();
  }, [hasText, reduceMotion, show]);

  const canSend = hasText && !busy;

  return (
    <View
      style={[styles.field, { borderRadius: multiline ? radius.bubble : control.fieldHeight / 2 }]}
      onLayout={(e) => setMultiline(e.nativeEvent.layout.height > control.fieldHeight + 1)}
    >
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder="Ställ en fråga"
        placeholderTextColor={colors.textSecondary}
        selectionColor={colors.textPrimary}
        multiline
        scrollEnabled
        accessibilityLabel="Ställ en fråga"
      />
      <View style={styles.slot}>
        {/* Mikrofonen: avstängd (Fas 1+), syns när fältet är tomt. */}
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.center, { opacity: Animated.multiply(Animated.subtract(1, show), motion.disabledOpacity) }]}
          pointerEvents="none"
          accessible={!hasText}
          accessibilityRole="button"
          accessibilityLabel="Röst"
          accessibilityState={{ disabled: true }}
        >
          <Icon name="microphone" color={colors.textSecondary} size={iconSize.lg} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: show }]} pointerEvents={hasText ? 'auto' : 'none'}>
          <Pressable
            onPress={onSend}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel="Skicka"
            accessibilityState={{ disabled: !canSend }}
            style={[styles.send, !canSend && styles.sendDisabled]}
          >
            <Icon name="send" color={colors.bg} size={iconSize.md} />
          </Pressable>
        </Animated.View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  field: {
    minHeight: control.fieldHeight,
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: t.colors.surfaceRaised,
    borderCurve: 'continuous',
    paddingLeft: spacing.lg,
    paddingRight: SLOT_INSET,
    gap: spacing.sm,
  },
  input: {
    flex: 1,
    ...typography.body,
    fontFamily: fonts.ui400,
    lineHeight: undefined, // TextInput: låt plattformen styra radhöjden
    color: t.colors.textPrimary,
    paddingTop: PAD_Y,
    paddingBottom: PAD_Y,
    // Fyra rader: TextInput använder plattformens radhöjd (≈ 1,2 × textstorleken).
    maxHeight: Math.ceil(typography.body.fontSize * 1.2) * dialogInput.maxLines + PAD_Y * 2,
  },
  slot: {
    width: dialogInput.sendSize,
    height: dialogInput.sendSize,
    marginBottom: SLOT_INSET,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  send: {
    width: dialogInput.sendSize,
    height: dialogInput.sendSize,
    borderRadius: radius.full,
    backgroundColor: t.colors.textPrimary, // inverterad (design.md §0)
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: {
    opacity: motion.disabledOpacity,
  },
}));
