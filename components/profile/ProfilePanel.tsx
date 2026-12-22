// Profilpanelen (brief 135): kommer in från vänster över appen, som syns
// nedtonad bakom. Öppnas med openProfilePanel() (lib/profilePanel.ts) och har en
// egen liten stack: Profil → Inställningar eller Hjälp → stegen.
//
// Gester, aldrig två samtidigt:
// - första sidan: drag åt vänster stänger panelen (halva vägen eller en flick),
// - undersida: drag från panelens vänsterkant åt höger går tillbaka, med samma
//   kant och tröskel som resten av appen (pushScreenOptions).
// Båda tar över alla drag i sidled, även de som inte gör något: annars räknas ett
// drag som slutar på samma rad som ett tryck på raden.
// Samma fjädrar som skärmövergångarna (motion.zoomSpec). Minska rörelse: bara toning.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, BackHandler, Keyboard, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Reanimated, {
  ReduceMotion,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { makeStyles, motion, profilePanel } from '../../theme';
import { reduceMotionShared } from '../../lib/lightboxStore';
import { removeProfilePanel, useProfilePanelRequest, type ProfilePanelRequest } from '../../lib/profilePanel';
import { PanelContext, PanelPageContext, type PanelApi, type PanelPageName } from './panelContext';
import ProfileHome from './ProfileHome';
import SettingsPage from './SettingsPage';
import ProfileSettingsPage from './ProfileSettingsPage';
import BioPage from './BioPage';
import SocialPage from './SocialPage';
import AppearancePage from './AppearancePage';
import AccountPage from './AccountPage';
import NotificationsSettingsPage from './NotificationsSettingsPage';
import NamePage from './NamePage';
import HandlePage from './HandlePage';
import FollowRequestsPage from './FollowRequestsPage';
import FollowersPage from './FollowersPage';
import BlockedPage from './BlockedPage';
import PublicProfilePage from './PublicProfilePage';
import DeleteAccountPage from './DeleteAccountPage';
import HelpPage from './HelpPage';

const PAGES: Record<PanelPageName, () => ReactNode> = {
  home: () => <ProfileHome />,
  settings: () => <SettingsPage />,
  notifications: () => <NotificationsSettingsPage />,
  profileSettings: () => <ProfileSettingsPage />,
  bio: () => <BioPage />,
  social: () => <SocialPage />,
  appearance: () => <AppearancePage />,
  account: () => <AccountPage />,
  name: () => <NamePage />,
  handle: () => <HandlePage />,
  publicProfile: () => <PublicProfilePage />,
  followRequests: () => <FollowRequestsPage />,
  followers: () => <FollowersPage />,
  blocked: () => <BlockedPage />,
  deleteAccount: () => <DeleteAccountPage />,
  help: () => <HelpPage />,
};

// Toningen i Minska rörelse ska spelas, därför Never (den bestäms i stilarna nedan).
const OPEN = { ...motion.zoomSpec.open, reduceMotion: ReduceMotion.Never };
const CLOSE = { ...motion.zoomSpec.close, reduceMotion: ReduceMotion.Never };
/** Så nära 0 räknas lagret som borta: fjäderns sista, osynliga del väntas inte in. */
const GONE = 0.01;

/** Ligger runt skärmarna: ritar panelen ovanpå och döljer appen bakom för skärmläsare. */
export default function ProfilePanelHost({ children }: { children: ReactNode }) {
  const request = useProfilePanelRequest();
  return (
    <View style={StyleSheet.absoluteFill}>
      <View
        style={StyleSheet.absoluteFill}
        accessibilityElementsHidden={!!request}
        importantForAccessibility={request ? 'no-hide-descendants' : 'auto'}
      >
        {children}
      </View>
      {request ? <Panel key={request.id} request={request} /> : null}
    </View>
  );
}

type Entry = { key: number; name: PanelPageName; closing: boolean; animated: boolean };

function Panel({ request }: { request: ProfilePanelRequest }) {
  const styles = useStyles();
  const { width: windowWidth } = useWindowDimensions();
  const width = Math.round(windowWidth * profilePanel.widthRatio);
  const progress = useSharedValue(0);
  const dragFrom = useSharedValue(1);
  const closingShared = useSharedValue(false);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const afterClose = useRef<(() => void) | null>(null);
  const nextKey = useRef(request.pages.length + 1);
  const [pages, setPages] = useState<Entry[]>(() => [
    { key: 0, name: 'home', closing: false, animated: false },
    ...request.pages.map((name, i) => ({ key: i + 1, name, closing: false, animated: false })),
  ]);
  const open = pages.filter((p) => !p.closing);
  const activeKey = open[open.length - 1].key;
  const depth = open.length;

  useEffect(() => {
    progress.value = withSpring(1, OPEN);
  }, [progress]);

  const finished = useRef(false);
  const dismiss = useCallback(
    (then: (() => void) | null) => {
      if (closingRef.current) {
        // Redan på väg ut (t.ex. tryck på bakgrunden medan en radering väntade):
        // det som skulle hända efteråt får ändå hända (brief 148).
        if (then) {
          if (finished.current) then();
          else if (!afterClose.current) afterClose.current = then;
        }
        return;
      }
      closingRef.current = true;
      afterClose.current = then;
      Keyboard.dismiss();
      setClosing(true);
      closingShared.value = true;
      progress.value = withSpring(0, CLOSE);
    },
    [closingShared, progress],
  );

  const finish = useCallback(() => {
    finished.current = true;
    removeProfilePanel();
    if (afterClose.current) afterClose.current();
    else if (request.opener) {
      // Appen bakom måste hinna bli synlig för skärmläsaren igen.
      const opener = request.opener;
      setTimeout(() => AccessibilityInfo.sendAccessibilityEvent(opener, 'focus'), motion.duration.fast);
    }
  }, [request.opener]);
  useAnimatedReaction(
    () => closingShared.value && progress.value <= GONE,
    (gone, before) => {
      if (gone && !before) scheduleOnRN(finish);
    },
  );

  const api = useMemo<PanelApi>(() => {
    const close = () => dismiss(null);
    return {
      push: (name) => setPages((prev) => [...prev, { key: nextKey.current++, name, closing: false, animated: true }]),
      pop: () => {
        Keyboard.dismiss();
        if (depth <= 1) close();
        else setPages((prev) => prev.map((p) => (p.key === activeKey ? { ...p, closing: true } : p)));
      },
      close,
      leave: (then) => dismiss(then),
    };
  }, [activeKey, depth, dismiss]);

  const remove = useCallback((key: number) => setPages((prev) => prev.filter((p) => p.key !== key)), []);

  // Androids bakåt: en undersida tillbaka, annars stängs panelen.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      api.pop();
      return true;
    });
    return () => sub.remove();
  }, [api]);

  const drag = usePanGesture({
    enabled: depth === 1 && !closing,
    activeOffsetX: [-motion.dismissActivationDistance, motion.dismissActivationDistance],
    failOffsetY: [-motion.dismissActivationDistance, motion.dismissActivationDistance],
    onActivate: () => {
      'worklet';
      dragFrom.value = progress.value;
    },
    onUpdate: (e) => {
      'worklet';
      if (closingShared.value) return;
      progress.value = Math.min(1, Math.max(0, dragFrom.value + e.translationX / width));
    },
    onDeactivate: (e) => {
      'worklet';
      if (closingShared.value) return;
      const flick = Math.abs(e.velocityX) > motion.pageFlickVelocity;
      if (flick ? e.velocityX < 0 : progress.value < 0.5) scheduleOnRN(dismiss, null);
      else progress.value = withSpring(1, OPEN);
    },
  });

  const scrimStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, progress.value)) }));
  const panelStyle = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, progress.value));
    return reduceMotionShared.value
      ? { opacity: p, transform: [{ translateX: 0 }] }
      : { opacity: 1, transform: [{ translateX: (p - 1) * width }] };
  });

  return (
    <PanelContext.Provider value={api}>
      <View
        style={StyleSheet.absoluteFill}
        accessibilityViewIsModal
        onAccessibilityEscape={api.pop}
        pointerEvents={closing ? 'none' : 'auto'}
      >
        <GestureDetector gesture={drag}>
          <Reanimated.View style={[styles.panel, { width }, panelStyle]}>
            <View style={styles.clip}>
              {pages.map((page, i) => (
                <PanelLayer
                  key={page.key}
                  page={page}
                  width={width}
                  root={i === 0}
                  active={page.key === activeKey && !closing}
                  onBack={api.pop}
                  onGone={remove}
                >
                  {PAGES[page.name]()}
                </PanelLayer>
              ))}
            </View>
          </Reanimated.View>
        </GestureDetector>
        {/* Efter panelen i ordningen, så att skärmläsaren börjar i panelen; ritas under den (zIndex). */}
        <Reanimated.View style={[StyleSheet.absoluteFill, styles.scrimLayer, scrimStyle]}>
          <Pressable
            style={[StyleSheet.absoluteFill, styles.scrim]}
            onPress={api.close}
            accessibilityRole="button"
            accessibilityLabel="Stäng panelen"
          />
        </Reanimated.View>
      </View>
    </PanelContext.Provider>
  );
}

/** En sida i panelen. Alla utom den första glider in från höger inom panelens bredd. */
function PanelLayer({
  page,
  width,
  root,
  active,
  onBack,
  onGone,
  children,
}: {
  page: Entry;
  width: number;
  root: boolean;
  active: boolean;
  onBack: () => void;
  onGone: (key: number) => void;
  children: ReactNode;
}) {
  const styles = useStyles();
  const progress = useSharedValue(page.animated ? 0 : 1);
  const closingShared = useSharedValue(false);
  /** Började draget vid panelens vänsterkant? */
  const fromEdge = useSharedValue(false);
  const { key, closing, animated } = page;

  useEffect(() => {
    if (closing) {
      closingShared.value = true;
      progress.value = withSpring(0, CLOSE);
    } else if (animated) {
      progress.value = withSpring(1, OPEN);
    }
  }, [animated, closing, closingShared, progress]);

  useAnimatedReaction(
    () => closingShared.value && progress.value <= GONE,
    (gone, before) => {
      if (gone && !before) scheduleOnRN(onGone, key);
    },
  );

  const swipeBack = usePanGesture({
    enabled: !root && active,
    activeOffsetX: [-motion.dismissActivationDistance, motion.dismissActivationDistance],
    failOffsetY: [-motion.dismissActivationDistance, motion.dismissActivationDistance],
    onBegin: (e) => {
      'worklet';
      fromEdge.value = e.x <= motion.dismissEdgeWidth;
    },
    onUpdate: (e) => {
      'worklet';
      if (closingShared.value || !fromEdge.value) return;
      progress.value = Math.min(1, Math.max(0, 1 - e.translationX / width));
    },
    onDeactivate: (e) => {
      'worklet';
      if (closingShared.value || !fromEdge.value) return;
      const travelled = (e.translationX + e.velocityX * motion.dismissVelocityImpact) / width;
      if (travelled > 0.5) scheduleOnRN(onBack);
      else progress.value = withSpring(1, OPEN);
    },
  });

  const style = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, progress.value));
    return reduceMotionShared.value
      ? { opacity: p, transform: [{ translateX: 0 }] }
      : { opacity: 1, transform: [{ translateX: (1 - p) * width }] };
  });
  const context = useMemo(() => ({ active, root }), [active, root]);

  return (
    <GestureDetector gesture={swipeBack}>
      <Reanimated.View
        style={[StyleSheet.absoluteFill, styles.layer, style]}
        pointerEvents={active ? 'auto' : 'none'}
        accessibilityElementsHidden={!active}
        importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      >
        <PanelPageContext.Provider value={context}>{children}</PanelPageContext.Provider>
      </Reanimated.View>
    </GestureDetector>
  );
}

const useStyles = makeStyles((t) => ({
  scrimLayer: {
    zIndex: 0,
  },
  scrim: {
    backgroundColor: t.colors.panelScrim,
  },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    zIndex: 1,
    backgroundColor: t.colors.surface,
    boxShadow: t.shadows.panel,
  },
  // Eget lager: undersidorna klipps vid panelens kant utan att skuggan klipps.
  clip: {
    flex: 1,
    overflow: 'hidden',
  },
  layer: {
    backgroundColor: t.colors.surface,
  },
}));
