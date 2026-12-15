// Ramen för en sida i profilpanelen (brief 135): kryss eller tillbakapil uppe till
// vänster, där avataren på Hem-toppen sitter, och innehållet under. Den stora
// rubriken skrollar med innehållet och tonar in liten i toppen, som på skärmarna.
import { useContext, useEffect, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, KeyboardAvoidingView, Text, View, type HostInstance } from 'react-native';
import Reanimated, { Extrapolation, interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, typography, spacing, touchTarget, tabHeader, motion } from '../../theme';
import IconButton from '../IconButton';
import { useScrollTitle } from '../ScreenTop';
import { PanelPageContext, usePanel } from './panelContext';

type Props = {
  /** Den lilla rubriken i toppen. */
  title: string;
  /** Visa `title` stort överst i innehållet (undersidor). */
  largeTitle?: boolean;
  /** Skrollpositionen där den stora rubriken eller namnet har passerat toppen. */
  threshold?: number;
  /** Knapp längst ned, ovanför tangentbordet. */
  footer?: ReactNode;
  /** Sidan ger själv fokus till ett fält när den öppnas. */
  ownFocus?: boolean;
  children: ReactNode;
};

export default function PanelPage({ title, largeTitle = true, threshold = typography.screenTitle.lineHeight, footer, ownFocus = false, children }: Props) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const panel = usePanel();
  const { active, root } = useContext(PanelPageContext);
  const { scrollY, onScroll } = useScrollTitle();
  const navRef = useRef<HostInstance>(null);

  // Skärmläsarens fokus följer med: in i panelen, till undersidan och tillbaka.
  useEffect(() => {
    if (!active || ownFocus) return;
    const timer = setTimeout(() => {
      if (navRef.current) AccessibilityInfo.sendAccessibilityEvent(navRef.current, 'focus');
    }, motion.duration.slow);
    return () => clearTimeout(timer);
  }, [active, ownFocus]);

  const titleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [threshold - spacing.lg, threshold], [0, 1], Extrapolation.CLAMP),
  }));

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.page}>
      <View style={[styles.top, { marginTop: insets.top + tabHeader.top }]}>
        <IconButton
          ref={navRef}
          variant="bare"
          name={root ? 'close' : 'back-arrow'}
          accessibilityLabel={root ? 'Stäng' : 'Tillbaka'}
          onPress={panel.pop}
        />
        <Reanimated.Text
          numberOfLines={1}
          style={[styles.smallTitle, titleStyle]}
          accessibilityElementsHidden
          importantForAccessibility="no"
        >
          {title}
        </Reanimated.Text>
        <View style={styles.side} />
      </View>
      <Reanimated.ScrollView
        style={styles.page}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: footer ? spacing.xl : insets.bottom + spacing.xxl }}
      >
        {largeTitle ? (
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
        ) : null}
        {children}
      </Reanimated.ScrollView>
      {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((t) => ({
  page: {
    flex: 1,
  },
  top: {
    height: tabHeader.rowHeight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
  },
  smallTitle: {
    ...typography.body,
    fontFamily: typography.headline.fontFamily,
    flex: 1,
    textAlign: 'center',
    color: t.colors.textPrimary,
  },
  // Lika bred som knappen, så att den lilla rubriken står mitt i panelen.
  side: {
    width: touchTarget,
  },
  title: {
    ...typography.screenTitle,
    color: t.colors.textPrimary,
    paddingHorizontal: spacing.screenMargin,
    paddingVertical: spacing.xs,
  },
  footer: {
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.screenMargin,
  },
}));
