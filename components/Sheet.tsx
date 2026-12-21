// Sheet (brief 33): återanvändbart helskärmslager för miniflöden, t.ex.
// Lägg till i samling → Skapa ny samling → Spara. Samma lagerprincip som
// ProductContextMenu (ingen RN Modal): blur + scrim över skärmen, så att man
// skymtar den under, och innehållet ovanpå.
//
//   const sheet = useSheet();
//   sheet.open({ title: 'Skapa samling', render: () => <MittSteg /> });
//   // i ett steg: sheet.push(nästaSteg), sheet.pop(), sheet.close()
//
// Ett steg ritar sitt innehåll med <SheetContent footer={<Button …/>}>, som
// håller CTA:n nederst och ovanför tangentbordet.
//
// Två presentationer (första stegets `presentation`):
// - 'fullscreen' (standard): helskärmslager med blur + scrim och X/chevron.
// - 'card' (brief 40, YouTube/Instagram-stil): kort med luft runt om över en
//   mörk overlay, vänsterställd rubrik. Två snapp-lägen, 2/3 och full höjd:
//   skroll uppåt växer kortet först, skroll nedåt på listans topp krymper det
//   och stänger under 2/3 (en kontinuerlig gest, UI-tråden). Listor i kortet
//   använder <SheetScrollView>, som kopplas till kortets gest.
// Helskärm (brief 79): swipe nedåt stänger. Med en <SheetScrollView> i steget
// gäller det bara när listan står på toppen; längre ned skrollar draget listan.
// Kontroller som själva tar emot drag (t.ex. RangeSlider) låser gesten med
// useSheetDragLock().
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import {
  Animated,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  LayoutAnimation,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type KeyboardEvent,
  type ScrollViewProps,
} from 'react-native';
import Reanimated, {
  interpolate,
  scrollTo,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureDetector, useNativeGesture, usePanGesture, type PanGesture } from 'react-native-gesture-handler';
import {
  makeStyles,
  useTheme,
  typography,
  fonts,
  spacing,
  motion,
  edgeBlur,
  touchTarget,
  snackbar,
  control,
  radius,
  sheetCard,
} from '../theme';
import EdgeFade from './EdgeFade';
import { useReduceMotion } from '../hooks/useReduceMotion';
import IconButton from './IconButton';

export type SheetStep = {
  /** Titel centrerad i headern. */
  title: string;
  /** Stegets innehåll, normalt inslaget i <SheetContent>. */
  render: () => ReactNode;
  /** Swipe nedåt stänger lagret (standard). Av för steg med skrollande lista. */
  swipeToClose?: boolean;
  /** Anropas när lagret stängs (X, swipe, bakåt eller `close()`), för alla steg i stacken. */
  onClose?: () => void;
  /** 'card' = kort-sheet (brief 40); gäller hela flödet, styrs av första steget. */
  presentation?: 'fullscreen' | 'card';
  /** Högerställd textlänk på kortets rubrikrad (brief 41, t.ex. "Ny samling"). */
  headerAction?: { label: string; onPress: () => void };
};

type SheetApi = {
  /** Öppnar lagret med ett första steg (ersätter ev. öppet flöde). */
  open: (step: SheetStep) => void;
  /** Nästa steg i flödet (tillbaka-chevron i headern). */
  push: (step: SheetStep) => void;
  /** Ett steg tillbaka; i första steget stängs lagret. */
  pop: () => void;
  close: () => void;
  /** Byter rubrik på det aktuella steget (t.ex. Skapa samling → Skapa önskelista, brief 75). */
  setTitle: (title: string) => void;
};

const SheetContext = createContext<SheetApi | null>(null);

/** Headerns underkant i lagret (från SheetProvider), för stegens marginaler. */
const SheetLayoutContext = createContext(0);

/**
 * Kortets luft nedtill inne i kortet (rättelse efter brief 137): kortet ligger
 * `sheetCard.inset` från skärmens nederkant, som vid sidorna, och den del av
 * safe area som kortet täcker blir padding i innehållet (CTA och listor).
 */
const SheetCardBottomContext = createContext(0);

/** 'card' inne i kort-sheeten (brief 40), annars 'fullscreen'. */
const SheetPresentationContext = createContext<'fullscreen' | 'card'>('fullscreen');

/** Sheetens gest och skroll, för <SheetScrollView> (kort: brief 40, helskärm: brief 79). */
type CardScroll = {
  pan: PanGesture;
  scrollRef: ReturnType<typeof useAnimatedRef<Reanimated.ScrollView>>;
  scrollY: SharedValue<number>;
  hasScroll: SharedValue<boolean>;
};
const SheetCardScrollContext = createContext<CardScroll | null>(null);

/**
 * Låset för stängningsgesten (brief 79): en kontroll som tar emot drag sätter
 * värdet till true medan fingret är nere, så att draget inte stänger sheeten.
 */
const SheetDragLockContext = createContext<SharedValue<boolean> | null>(null);
export function useSheetDragLock() {
  return useContext(SheetDragLockContext);
}

/**
 * Skrollande lista i ett steg, kopplad till sheetens gest. I kort-sheeten:
 * skroll uppåt växer kortet först, skroll nedåt på toppen krymper/stänger det.
 * I helskärm (brief 79): drag nedåt på toppen flyttar lagret och stänger vid släpp.
 */
export function SheetScrollView(props: ScrollViewProps) {
  const card = useContext(SheetCardScrollContext);
  if (!card) return <ScrollView {...props} />;
  return <CardScrollView card={card} {...props} />;
}

function CardScrollView({ card, ...props }: ScrollViewProps & { card: CardScroll }) {
  const native = useNativeGesture({ simultaneousWith: card.pan });
  // Fånga bara shared values i workleten (inte gesten), annars fryses gestens
  // relationslista och kan inte uppdateras när listan monteras igen.
  const { scrollY, hasScroll } = card;
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  useEffect(() => {
    hasScroll.value = true;
    return () => {
      hasScroll.value = false;
    };
  }, [hasScroll]);
  return (
    <GestureDetector gesture={native}>
      <Reanimated.ScrollView
        {...props}
        ref={card.scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        // Ingen gummistuds överst: där tar kortets gest över.
        bounces={false}
      />
    </GestureDetector>
  );
}

/**
 * Hur mycket av tangentbordet som täcker en yta vars nederkant ligger
 * `bottomGap` över skärmens nederkant (0 när det är nere). Följer
 * tangentbordets animation med LayoutAnimation, som KeyboardAvoidingView.
 */
function useKeyboardLift(bottomGap: number): number {
  const [lift, setLift] = useState(0);
  useEffect(() => {
    const animate = (e: KeyboardEvent) => {
      if (e.duration) {
        LayoutAnimation.configureNext({
          duration: Math.max(e.duration, 10),
          update: { duration: Math.max(e.duration, 10), type: LayoutAnimation.Types[e.easing] ?? 'keyboard' },
        });
      }
    };
    const show = (e: KeyboardEvent) => {
      animate(e);
      setLift(Math.max(0, e.endCoordinates.height - bottomGap));
    };
    const hide = (e: KeyboardEvent) => {
      animate(e);
      setLift(0);
    };
    const ios = Platform.OS === 'ios';
    const subs = [
      Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', show),
      Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', hide),
    ];
    return () => subs.forEach((sub) => sub.remove());
  }, [bottomGap]);
  return lift;
}

/** Marginaler för skrollande innehåll i ett steg (brief 39). */
type SheetInsets = { top: number; bottom: number };
const SheetInsetsContext = createContext<SheetInsets>({ top: 0, bottom: 0 });

/**
 * Marginaler för en skrollande lista i ett steg (`edgeToEdge`): lägg dem som
 * `paddingTop`/`paddingBottom` i listans `contentContainerStyle`, så att första
 * raden börjar under headern och de fasta elementen och sista raden kan
 * skrollas fri från CTA:n. Listan skrollar bakom båda och blurras där.
 */
export function useSheetInsets() {
  return useContext(SheetInsetsContext);
}

export function useSheet(): SheetApi {
  const ctx = useContext(SheetContext);
  if (!ctx) throw new Error('useSheet måste användas inuti <SheetProvider>');
  return ctx;
}

export function SheetProvider({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const { scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const [steps, setSteps] = useState<SheetStep[]>([]);
  // Aktuell stack för pop och close (anrop från äldre closures ska inte läsa gamla värden).
  const depth = useRef(0);
  depth.current = steps.length;
  const stackRef = useRef<SheetStep[]>([]);
  stackRef.current = steps;
  // Riktning för senaste stegbytet: 1 = framåt (push), -1 = bakåt (pop).
  const [direction, setDirection] = useState<1 | -1>(1);
  // Kort-sheet: stängning animeras av CardLayer, som sedan anropar finishCardClose.
  const [cardClosing, setCardClosing] = useState(false);
  const presentation = steps[0]?.presentation ?? 'fullscreen';
  const presentationRef = useRef(presentation);
  presentationRef.current = presentation;
  const shown = useRef(new Animated.Value(0)).current;
  const stepIn = useRef(new Animated.Value(1)).current;
  // Swipe nedåt (helskärm, brief 79): lagrets förskjutning och listans skroll på UI-tråden.
  const drag = useSharedValue(0);
  const lastY = useSharedValue(0);
  const scrollY = useSharedValue(0);
  const hasScroll = useSharedValue(false);
  const scrollRef = useAnimatedRef<Reanimated.ScrollView>();
  const dragLock = useSharedValue(false);

  // Stegbyte: animationen startar när det nya steget har monterats (effekten
  // nedan) och körs med JS-driver: med native driver kopplades det nymonterade
  // stegets vy aldrig till animationen och blev kvar osynlig (brief 34).
  const pendingStep = useRef(false);
  const animateStep = useCallback(
    (dir: 1 | -1) => {
      setDirection(dir);
      stepIn.setValue(0);
      pendingStep.current = true;
    },
    [stepIn],
  );

  const open = useCallback(
    (step: SheetStep) => {
      setSteps([step]);
      setCardClosing(false);
      drag.value = 0;
      stepIn.setValue(1);
      shown.setValue(0);
      Animated.timing(shown, { toValue: 1, duration: motion.sheet.open, useNativeDriver: true }).start();
    },
    [drag, shown, stepIn],
  );

  const close = useCallback(() => {
    Keyboard.dismiss();
    stackRef.current.forEach((s) => s.onClose?.());
    if (presentationRef.current === 'card') {
      setCardClosing(true);
      return;
    }
    Animated.timing(shown, { toValue: 0, duration: motion.sheet.close, useNativeDriver: true }).start(
      ({ finished }) => {
        if (!finished) return;
        setSteps([]);
        drag.value = 0;
      },
    );
  }, [drag, shown]);

  const push = useCallback(
    (step: SheetStep) => {
      setSteps((prev) => [...prev, step]);
      animateStep(1);
    },
    [animateStep],
  );

  const pop = useCallback(() => {
    if (depth.current <= 1) {
      close();
      return;
    }
    setSteps((prev) => prev.slice(0, -1));
    animateStep(-1);
  }, [animateStep, close]);

  useEffect(() => {
    if (!pendingStep.current) return;
    pendingStep.current = false;
    Animated.timing(stepIn, { toValue: 1, duration: motion.sheet.step, useNativeDriver: false }).start();
  }, [steps.length, stepIn]);

  // Androids bakåt-gest/-knapp: ett steg tillbaka, eller stäng.
  useEffect(() => {
    if (steps.length === 0) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      pop();
      return true;
    });
    return () => sub.remove();
  }, [pop, steps.length]);

  const step = steps[steps.length - 1];

  // Swipe nedåt stänger (= X): lagret följer fingret, släpp efter `dismissDistance`
  // eller med fart. Med en SheetScrollView bara när listan står på toppen (brief 79):
  // samma koppling som kort-sheeten, listan låses på toppen medan lagret dras.
  const swipe = usePanGesture({
    enabled: !!step && step.swipeToClose !== false,
    activeOffsetY: [-motion.dismissActivationDistance, motion.dismissActivationDistance],
    failOffsetX: [-motion.dismissActivationDistance, motion.dismissActivationDistance],
    onBegin: () => {
      'worklet';
      lastY.value = 0;
    },
    onUpdate: (e) => {
      'worklet';
      const dy = e.translationY - lastY.value;
      lastY.value = e.translationY;
      if (dragLock.value) return;
      const atTop = !hasScroll.value || scrollY.value <= 0;
      if (drag.value > 0 || (dy > 0 && atTop)) {
        drag.value = Math.max(0, drag.value + dy);
        if (drag.value > 0 && hasScroll.value) scrollTo(scrollRef, 0, 0, false);
      }
    },
    onDeactivate: (e) => {
      'worklet';
      if (drag.value <= 0) return;
      if (drag.value > motion.sheet.dismissDistance || e.velocityY > motion.sheetCard.snapVelocity) {
        scheduleOnRN(close);
      } else {
        drag.value = withSpring(0, motion.spring);
      }
    },
  });
  const sheetScroll = useMemo(
    () => ({ pan: swipe, scrollRef, scrollY, hasScroll }),
    [swipe, scrollRef, scrollY, hasScroll],
  );
  const dragStyle = useAnimatedStyle(() => ({ transform: [{ translateY: drag.value }] }));
  const backdropDragStyle = useAnimatedStyle(() => ({
    opacity: interpolate(drag.value, [0, motion.sheet.dismissDistance * 2], [1, 0], 'clamp'),
  }));

  const setTitle = useCallback((title: string) => {
    setSteps((prev) =>
      prev.length === 0 || prev[prev.length - 1].title === title
        ? prev
        : [...prev.slice(0, -1), { ...prev[prev.length - 1], title }],
    );
  }, []);
  const api = useMemo(() => ({ open, push, pop, close, setTitle }), [open, push, pop, close, setTitle]);
  const finishCardClose = useCallback(() => {
    setSteps([]);
    setCardClosing(false);
  }, []);
  // Headerns underkant: stegens innehåll börjar (eller skrollar) under den.
  const headerBottom = insets.top + spacing.sm + touchTarget;

  // Bakgrunden tonar; innehållet tonar och stiger lätt (Minska rörelse: bara tonning).
  const rise = reduceMotion
    ? 0
    : shown.interpolate({ inputRange: [0, 1], outputRange: [motion.sheet.rise, 0] });
  const stepShift = reduceMotion
    ? 0
    : stepIn.interpolate({ inputRange: [0, 1], outputRange: [direction * motion.sheet.stepShift, 0] });

  return (
    <SheetContext.Provider value={api}>
      {children}
      {step && presentation === 'card' && (
        <CardLayer
          title={step.title}
          headerAction={step.headerAction}
          depth={steps.length}
          closing={cardClosing}
          onBack={pop}
          onRequestClose={close}
          onClosed={finishCardClose}
          stepStyle={{ opacity: stepIn, transform: [{ translateX: stepShift }] }}
          stepKey={steps.length}
        >
          {step.render()}
        </CardLayer>
      )}
      {step && presentation === 'fullscreen' && (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: shown }]}>
            <Reanimated.View style={[StyleSheet.absoluteFill, backdropDragStyle]}>
              <BlurView
                tint={scheme}
                intensity={edgeBlur.menuBackdropIntensity}
                blurMethod="dimezisBlurViewSdk31Plus"
                style={StyleSheet.absoluteFill}
              />
              <View style={[StyleSheet.absoluteFill, styles.scrim]} />
            </Reanimated.View>
          </Animated.View>

          <GestureDetector gesture={swipe}>
            <Animated.View
              style={[
                styles.content,
                {
                  opacity: shown,
                  transform: [{ translateY: rise }],
                },
              ]}
            >
              <Reanimated.View style={[styles.flex, dragStyle]}>
                {/* Stegets innehåll fyller hela lagret och kan skrolla bakom headern
                    (blurras där, se SheetContent); headern ligger ovanpå. */}
                <SheetLayoutContext.Provider value={headerBottom}>
                  <SheetCardScrollContext.Provider value={sheetScroll}>
                    <SheetDragLockContext.Provider value={dragLock}>
                      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
                        <Animated.View
                          key={steps.length}
                          style={[styles.flex, { opacity: stepIn, transform: [{ translateX: stepShift }] }]}
                        >
                          {step.render()}
                        </Animated.View>
                      </KeyboardAvoidingView>
                    </SheetDragLockContext.Provider>
                  </SheetCardScrollContext.Provider>
                </SheetLayoutContext.Provider>
                <View style={[styles.header, { top: insets.top + spacing.sm }]} pointerEvents="box-none">
                  {/* Tillbaka alltid till vänster (bara i senare steg), X alltid till
                      höger. Lika breda sidor, så att titeln står still mellan stegen. */}
                  <View style={styles.headerSide}>
                    {steps.length > 1 ? (
                      <IconButton tone="theme" name="back-arrow" accessibilityLabel="Tillbaka" onPress={pop} />
                    ) : null}
                  </View>
                  <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
                    {step.title}
                  </Text>
                  <View style={styles.headerSide}>
                    <IconButton tone="theme" name="close" accessibilityLabel="Stäng" onPress={close} />
                  </View>
                </View>
              </Reanimated.View>
            </Animated.View>
          </GestureDetector>
        </View>
      )}
    </SheetContext.Provider>
  );
}

/**
 * Kort-sheeten (brief 40). Bottenförankrat kort med luft runt om över en mörk
 * overlay; synlig höjd `h` är ett shared value med snapp-lägena 2/3 och full.
 * En pan-gest på kortet körs samtidigt med listans skroll (SheetScrollView):
 * fingret uppåt växer kortet till full höjd medan listan hålls på toppen,
 * därefter skrollar listan; fingret nedåt på listans topp krymper kortet, och
 * under 2/3 stängs det vid släpp efter avstånd eller fart. Allt på UI-tråden.
 * Minska rörelse: kortet tonar in/ut i stället för att glida.
 */
function CardLayer({
  title,
  headerAction,
  depth,
  closing,
  onBack,
  onRequestClose,
  onClosed,
  stepStyle,
  stepKey,
  children,
}: {
  title: string;
  headerAction?: SheetStep['headerAction'];
  depth: number;
  closing: boolean;
  onBack: () => void;
  onRequestClose: () => void;
  onClosed: () => void;
  stepStyle: object;
  stepKey: number;
  children: ReactNode;
}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const { height: windowHeight } = useWindowDimensions();
  // Lika mycket luft nedtill som vid sidorna; safe area hanteras inne i kortet.
  const bottomGap = sheetCard.inset;
  const safeInside = Math.max(0, insets.bottom - sheetCard.inset);
  const contentBottom = Math.max(spacing.lg, safeInside + spacing.sm);
  const full = windowHeight - insets.top - sheetCard.inset - bottomGap;
  // Tangentbordet (rättelse 2026-12-21): KeyboardAvoidingView räknar med att
  // vyn börjar överst på skärmen (dess onLayout-ram är relativ föräldern), så
  // i kortet blev lyftet bara en bråkdel av tangentbordets höjd och CTA:n
  // hamnade bakom det. Här: kortets innehåll får padding nedtill lika med den
  // del av tangentbordet som täcker kortet, och kortet växer till full höjd.
  const keyboardLift = useKeyboardLift(sheetCard.inset);

  const mid = Math.min(full, windowHeight * sheetCard.midRatio);
  const headerBottom = spacing.md + touchTarget;

  const h = useSharedValue(0);
  const fade = useSharedValue(reduceMotion ? 0 : 1);
  const lastY = useSharedValue(0);
  const scrollY = useSharedValue(0);
  const hasScroll = useSharedValue(false);
  const scrollRef = useAnimatedRef<Reanimated.ScrollView>();

  useEffect(() => {
    if (keyboardLift > 0 && !closing) h.value = reduceMotion ? full : withSpring(full, motion.spring);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyboardLift > 0]);

  // Öppna: glid upp till 2/3 (Minska rörelse: direkt på 2/3 och tona in).
  useEffect(() => {
    if (reduceMotion) {
      h.value = mid;
      fade.value = withTiming(1, { duration: motion.sheet.open });
    } else {
      h.value = withSpring(mid, motion.spring);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Senare steg (t.ex. Skapa samling) får full höjd.
  useEffect(() => {
    if (depth > 1) h.value = reduceMotion ? full : withSpring(full, motion.spring);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [depth]);

  // Stäng: glid ut (eller tona ut), sedan avmonteras lagret.
  useEffect(() => {
    if (!closing) return;
    const done = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(onClosed);
    };
    if (reduceMotion) fade.value = withTiming(0, { duration: motion.sheet.close }, done);
    else h.value = withTiming(0, { duration: motion.sheetCard.flyOut }, done);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);

  const snapTo = (target: number) => {
    'worklet';
    h.value = reduceMotion ? target : withSpring(target, motion.spring);
  };
  const lockScroll = () => {
    'worklet';
    if (hasScroll.value) scrollTo(scrollRef, 0, 0, false);
  };

  const pan = usePanGesture({
    activeOffsetY: [-motion.dismissActivationDistance, motion.dismissActivationDistance],
    failOffsetX: [-motion.dismissActivationDistance, motion.dismissActivationDistance],
    onBegin: () => {
      'worklet';
      lastY.value = 0;
    },
    onUpdate: (e) => {
      'worklet';
      const dy = e.translationY - lastY.value;
      lastY.value = e.translationY;
      if (dy < 0 && h.value < full) {
        // Fingret uppåt: kortet växer först, listan står still på toppen.
        h.value = Math.min(full, h.value - dy);
        lockScroll();
      } else if (dy > 0 && scrollY.value <= 0) {
        // Fingret nedåt med listan på toppen: kortet krymper (under 2/3 = stäng-drag).
        h.value = Math.max(0, h.value - dy);
        lockScroll();
      }
    },
    onDeactivate: (e) => {
      'worklet';
      const v = e.velocityY;
      const { snapVelocity, dismissDistance } = motion.sheetCard;
      if (h.value < mid - 1) {
        if (v > snapVelocity || h.value < mid - dismissDistance) scheduleOnRN(onRequestClose);
        else snapTo(mid);
        return;
      }
      if (v < -snapVelocity) snapTo(full);
      else if (v > snapVelocity) snapTo(mid);
      else snapTo(h.value > (mid + full) / 2 ? full : mid);
    },
  });

  const cardStyle = useAnimatedStyle(() => ({ height: h.value, opacity: fade.value }));
  const scrimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(h.value, [0, mid], [0, 1], 'clamp') * fade.value,
  }));
  const cardScroll = useMemo(() => ({ pan, scrollRef, scrollY, hasScroll }), [pan, scrollRef, scrollY, hasScroll]);

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Reanimated.View style={[StyleSheet.absoluteFill, scrimStyle]}>
        <Pressable
          style={[StyleSheet.absoluteFill, styles.cardScrim]}
          onPress={onRequestClose}
          accessibilityLabel="Stäng"
        />
      </Reanimated.View>
      <GestureDetector gesture={pan}>
        <Reanimated.View
          style={[
            styles.card,
            { left: sheetCard.inset, right: sheetCard.inset, bottom: bottomGap },
            cardStyle,
          ]}
        >
          <SheetPresentationContext.Provider value="card">
            <SheetCardScrollContext.Provider value={cardScroll}>
              <SheetLayoutContext.Provider value={headerBottom}>
                {/* Med tangentbordet uppe täcker det safe area: CTA:n spacing.lg ovanför det. */}
                <SheetCardBottomContext.Provider value={keyboardLift > 0 ? spacing.lg : contentBottom}>
                  <View style={[styles.flex, { paddingBottom: keyboardLift }]}>
                    <Animated.View key={stepKey} style={[styles.flex, stepStyle]}>
                      {children}
                    </Animated.View>
                  </View>
                </SheetCardBottomContext.Provider>
              </SheetLayoutContext.Provider>
            </SheetCardScrollContext.Provider>
          </SheetPresentationContext.Provider>
          {/* Vänsterställd rubrik; tillbaka-chevron i senare steg. Ingen X. */}
          <View style={styles.cardHeader} pointerEvents="box-none">
            {depth > 1 ? (
              <IconButton tone="theme" name="back-arrow" accessibilityLabel="Tillbaka" onPress={onBack} />
            ) : null}
            <Text style={styles.cardTitle} numberOfLines={1} accessibilityRole="header">
              {title}
            </Text>
            {headerAction ? (
              // Neutral textlänk (Instagram-mönstret), tryckyta ≥ 44, tonar vid tryck.
              <Pressable
                onPress={headerAction.onPress}
                accessibilityRole="button"
                hitSlop={spacing.sm}
                style={({ pressed }) => [styles.cardAction, pressed && styles.cardActionPressed]}
              >
                <Text style={styles.cardActionText}>{headerAction.label}</Text>
              </Pressable>
            ) : null}
          </View>
        </Reanimated.View>
      </GestureDetector>
    </View>
  );
}

/**
 * Ett stegs layout (brief 33, 38, 39). Innehållet fyller lagret och går bakom
 * headern, de fasta elementen (`header`, t.ex. produktchip + sök) och CTA-ytan
 * (`footer`), där det blurras progressivt med kantblurren (EdgeFade, samma som
 * skärmarnas kanter och flikfältet): suddigt närmast kanten, skarpt längre in.
 * - Vanligt innehåll (t.ex. Skapa samling) får marginalerna automatiskt.
 * - `edgeToEdge`: barnet är en skrollande lista som själv lägger
 *   `useSheetInsets()` i sin `contentContainerStyle`.
 * CTA:n ligger fast nederst och ovanför tangentbordet.
 */
export function SheetContent({
  children,
  header,
  footer,
  edgeToEdge = false,
}: {
  children: ReactNode;
  header?: ReactNode;
  footer?: ReactNode;
  edgeToEdge?: boolean;
}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const headerBottom = useContext(SheetLayoutContext);
  const presentation = useContext(SheetPresentationContext);
  const cardBottom = useContext(SheetCardBottomContext);
  const [fixedHeight, setFixedHeight] = useState(0);
  const [footerHeight, setFooterHeight] = useState(0);
  const fade = control.sheetFadeHeight;
  // Fasta element börjar en bit under headern; innehållet under dem.
  const fixedTop = headerBottom + spacing.lg;
  const top = header
    ? fixedTop + fixedHeight + spacing.md
    : headerBottom + (presentation === 'card' ? spacing.sm : spacing.xxl);
  // I kortet finns alltid luft och blur nedtill, även utan CTA (brief 41).
  const bottom = footer ? footerHeight : presentation === 'card' ? cardBottom : 0;
  const value = useMemo(() => ({ top, bottom }), [top, bottom]);

  // Fältet med fokus ska synas helt ovanför CTA:n och dess blur: när
  // tangentbordet har kommit upp mäts fältet och listan rullas vid behov.
  const bodyRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const bodyScrollY = useRef(0);
  const footerHeightRef = useRef(0);
  footerHeightRef.current = footer ? footerHeight : bottom;
  useEffect(() => {
    if (edgeToEdge) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sub = Keyboard.addListener('keyboardDidShow', (e) => {
      // Efter kortets lyft (tangentbordet och fjädern till full höjd) har satt sig.
      timer = setTimeout(() => {
        const input = TextInput.State.currentlyFocusedInput();
        if (!input || !bodyRef.current) return;
        input.measureInWindow((_x, y, _w, h) => {
          const visibleBottom = e.endCoordinates.screenY - footerHeightRef.current - fade;
          const overflow = y + h - visibleBottom;
          if (overflow > 0) bodyRef.current?.scrollTo({ y: bodyScrollY.current + overflow + spacing.sm, animated: true });
        });
      }, motion.duration.base);
    });
    return () => {
      sub.remove();
      clearTimeout(timer);
    };
  }, [edgeToEdge, fade]);

  return (
    <SheetInsetsContext.Provider value={value}>
      <View style={styles.flex}>
        {edgeToEdge ? (
          children
        ) : (
          // Skrollar (2026-12-21), så att ett fält kan rullas fram ovanför CTA:n
          // och dess blur när tangentbordet är uppe. Innehåll som får plats står still.
          <ScrollView
            ref={bodyRef}
            style={styles.flex}
            contentContainerStyle={[styles.body, { paddingTop: top, paddingBottom: bottom }]}
            alwaysBounceVertical={false}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            onScroll={(e) => {
              bodyScrollY.current = e.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={16}
          >
            {children}
          </ScrollView>
        )}

        {/* Progressiv blur upptill (bakom header och fasta element) och nedtill (bakom CTA). */}
        <EdgeFade position="top" variant="clear" height={top} />
        {footer || presentation === 'card' ? (
          <EdgeFade position="bottom" variant="clear" height={bottom + fade} />
        ) : null}

        {header ? (
          <View
            style={[styles.fixed, { top: fixedTop }]}
            onLayout={(e) => setFixedHeight(e.nativeEvent.layout.height)}
          >
            {header}
          </View>
        ) : null}
        {footer ? (
          <View
            onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}
            style={[
              styles.footer,
              // I kortet ligger CTA:n över safe area (minst spacing.lg från kortets kant); i helskärm över safe area.
              { paddingBottom: presentation === 'card' ? cardBottom : Math.max(insets.bottom, snackbar.bottomOffset) },
            ]}
          >
            {footer}
          </View>
        ) : null}
      </View>
    </SheetInsetsContext.Provider>
  );
}

const useStyles = makeStyles((t) => ({
  flex: {
    flex: 1,
  },
  scrim: {
    backgroundColor: t.colors.sheetScrim,
  },
  cardScrim: {
    backgroundColor: t.colors.sheetCardScrim,
  },
  card: {
    position: 'absolute',
    overflow: 'hidden',
    borderRadius: radius.sheetCard,
    borderCurve: 'continuous',
    backgroundColor: t.colors.sheetCard,
  },
  cardHeader: {
    position: 'absolute',
    top: spacing.md,
    left: 0,
    right: 0,
    height: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.screenMargin,
  },
  cardTitle: {
    ...typography.headline,
    color: t.colors.textPrimary,
    flex: 1,
  },
  cardAction: {
    minHeight: touchTarget,
    justifyContent: 'center',
  },
  cardActionPressed: {
    opacity: motion.pressedTextOpacity,
  },
  cardActionText: {
    ...typography.body,
    fontFamily: fonts.ui600,
    color: t.colors.textPrimary,
  },
  content: {
    ...StyleSheet.absoluteFill,
  },
  header: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screenMargin,
  },
  headerSide: {
    width: touchTarget,
  },
  title: {
    ...typography.headline,
    color: t.colors.textPrimary,
    flex: 1,
    textAlign: 'center',
  },
  // Innehållet i stegets ScrollView: fyller höjden (flexGrow, så att det kan skrolla när det inte får plats).
  body: {
    flexGrow: 1,
    paddingHorizontal: spacing.screenMargin,
  },
  fixed: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: spacing.screenMargin,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.screenMargin,
  },

}));
