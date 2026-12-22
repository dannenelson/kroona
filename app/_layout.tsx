import { useEffect, useMemo } from 'react';
import { ThemeProvider as NavigationThemeProvider, DarkTheme, DefaultTheme } from 'expo-router';
import { BlankStack } from 'react-native-screen-transitions/expo-router';
import {
  collectionScreenOptions,
  installDismissThresholds,
  lightboxScreenOptions,
  partnerScreenOptions,
  profileScreenOptions,
  productScreenOptions,
  pushScreenOptions,
  searchScreenOptions,
  tabsScreenOptions,
} from '../components/product/productTransition';
import { installReduceMotionSync } from '../lib/lightboxStore';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import {
  GoogleSansFlex_400Regular,
  GoogleSansFlex_500Medium,
  GoogleSansFlex_600SemiBold,
} from '@expo-google-fonts/google-sans-flex';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ThemeProvider, useTheme } from '../theme';
import { NotificationsProvider } from '../context/NotificationsContext';
import { ArchiveProvider } from '../context/ArchiveContext';
import { SavedProductsProvider } from '../context/SavedProductsContext';
import { FollowedCollectionsProvider } from '../context/FollowedCollectionsContext';
import { UserCollectionsProvider } from '../context/UserCollectionsContext';
import { FollowedPeopleProvider } from '../context/FollowedPeopleContext';
import { ContextMenuProvider } from '../components/ProductContextMenu';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '../lib/db/hooks';
import { SnackbarProvider } from '../components/Snackbar';
import SystemAppearance from '../components/SystemAppearance';
import UserDataErrors from '../components/UserDataErrors';
import PendingWishlistJoin from '../components/wishlist/PendingWishlistJoin';
import { removeObsoleteKeys } from '../lib/localData';
import { SheetProvider } from '../components/Sheet';
import ProfilePanelHost from '../components/profile/ProfilePanel';
import GuidelinesGate from '../components/auth/GuidelinesGate';
import { AnchoredMenuProvider } from '../components/AnchoredMenu';

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    GoogleSansFlex_400Regular,
    GoogleSansFlex_500Medium,
    GoogleSansFlex_600SemiBold,
  });

  return (
    // GestureHandlerRootView krävs av react-native-gesture-handler (långt tryck-menyn).
    <GestureHandlerRootView style={StyleSheet.absoluteFill}>
      {/* Tema (brief 64): Ljust / Mörkt / System väljs i Inställningar och sparas lokalt. */}
      <ThemeProvider defaultPreference="dark">
        <SystemAppearance />
        <ThemeGate fontsLoaded={fontsLoaded} />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

/** Väntar på typsnitten och det sparade temavalet, så att fel tema inte blinkar vid start. */
function ThemeGate({ fontsLoaded }: { fontsLoaded: boolean }) {
  const { ready } = useTheme();
  return fontsLoaded && ready ? <AppShell /> : <FontLoading />;
}

function FontLoading() {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', alignItems: 'center' }}>
      <ActivityIndicator color={colors.textSecondary} />
    </View>
  );
}

function AppShell() {
  const { scheme, colors } = useTheme();
  // Tröskel för distansbaserad stängning av Produktdetalj (patchat bibliotek).
  useEffect(() => installDismissThresholds(), []);
  useEffect(() => installReduceMotionSync(), []);
  // Nycklar som inte används längre (brief 91).
  useEffect(() => removeObsoleteKeys(), []);
  // Navigationens tema följer vårt tema (spik brief 16): native-stackens
  // container får sin bakgrund härifrån och syns bakom en skärm som krymper
  // (zoom-stängning). Utan detta syntes standardtemats ljusa grå.
  const navigationTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, background: colors.bg, card: colors.bg } };
  }, [scheme, colors.bg]);
  return (
    <NavigationThemeProvider value={navigationTheme}>
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    {/* Katalogdata från Supabase (brief 87): cache och hämtning för alla skärmar. */}
    <QueryClientProvider client={queryClient}>
    <SavedProductsProvider>
      <UserCollectionsProvider>
      <FollowedCollectionsProvider>
      <FollowedPeopleProvider>
      <NotificationsProvider>
      <ArchiveProvider>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        {/* Kontextmenyn ritas ovanför alla skärmar (ingen Modal, se ProductContextMenu). */}
        <ContextMenuProvider>
          {/* Bekräftelser (snackbar, brief 33) ovanför alla skärmar och lager. */}
          <SnackbarProvider>
          {/* Snackbar när en ändring i sparat, listor eller följningar inte sparades (brief 88). */}
          <UserDataErrors />
          {/* En delad önskelista som väntade på en inloggning när appen stängdes (brief 137). */}
          <PendingWishlistJoin />
          {/* Förankrad meny vid knappar (⋯, brief 70), ovanför skärmar och sheets. */}
          <AnchoredMenuProvider>
          {/* Helskärmslager för miniflöden (Sheet, brief 33). */}
          <SheetProvider>
            {/* Riktlinjerna vid start för konton som inte har godkänt (brief 145). */}
            <GuidelinesGate />
            {/* Profilpanelen (brief 135) från vänster: över skärmarna, under arken. */}
            <ProfilePanelHost>
            {/* Spik (brief 18): blank stack från react-native-screen-transitions.
                Skärmarna är JS-vyer, så föregående skärm finns kvar bakom när
                Produktdetalj dras. Flikarna (skärm 1) behåller sin senaste bild
                ('pause') så att de syns bakom. */}
            <BlankStack>
              <BlankStack.Screen name="(tabs)" options={tabsScreenOptions} />
              <BlankStack.Screen name="product/[id]" options={productScreenOptions} />
              <BlankStack.Screen name="collection/[id]" options={collectionScreenOptions} />
              <BlankStack.Screen name="partner/[id]" options={partnerScreenOptions} />
              <BlankStack.Screen name="profile/[id]" options={profileScreenOptions} />
              <BlankStack.Screen name="lightbox/[id]" options={lightboxScreenOptions} />
              {/* Hitta (brief 53): sökläge, sökresultat och dialog, utan flikfält. */}
              <BlankStack.Screen name="search" options={searchScreenOptions} />
              <BlankStack.Screen name="results" options={pushScreenOptions} />
              <BlankStack.Screen name="dialog" options={pushScreenOptions} />
              {/* Brief 54: kategorier, områden och idéer. */}
              <BlankStack.Screen name="category/[id]" options={pushScreenOptions} />
              <BlankStack.Screen name="categories" options={pushScreenOptions} />
              <BlankStack.Screen name="areas" options={pushScreenOptions} />
              <BlankStack.Screen name="area/[id]" options={pushScreenOptions} />
              <BlankStack.Screen name="ideas" options={pushScreenOptions} />
              {/* Brief 127: "Mer som <samling>" och allt man följer av en typ. */}
              <BlankStack.Screen name="more-like/[id]" options={pushScreenOptions} />
              {/* Brief 131: "Liknande <produkt>". */}
              <BlankStack.Screen name="similar/[id]" options={pushScreenOptions} />
              <BlankStack.Screen name="following/[type]" options={pushScreenOptions} />
              {/* Brief 137: länken till en delad önskelista (kroona://o/<token>). */}
              <BlankStack.Screen name="o/[token]" options={pushScreenOptions} />
              {/* Brief 64: notiser (från klockan, från höger) och dev-sidan. */}
              <BlankStack.Screen name="notifications" options={pushScreenOptions} />
              <BlankStack.Screen name="components" options={pushScreenOptions} />
              {/* Brief 66: Arkiv över tidigare dialoger och sökningar (från Hitta). */}
              <BlankStack.Screen name="archive" options={pushScreenOptions} />
            </BlankStack>
            </ProfilePanelHost>
          </SheetProvider>
          </AnchoredMenuProvider>
          </SnackbarProvider>
        </ContextMenuProvider>
      </ArchiveProvider>
      </NotificationsProvider>
      </FollowedPeopleProvider>
      </FollowedCollectionsProvider>
      </UserCollectionsProvider>
    </SavedProductsProvider>
    </QueryClientProvider>
    </View>
    </NavigationThemeProvider>
  );
}
