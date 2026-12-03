// Sökläget (brief 53): fullskärm med aktivt fält (ikonen `find` som på Hem
// och Hitta, brief 81). Två rader speglar texten: "Fråga om" (Dialog med texten
// som första fråga) först, eftersom dialogen är det primära sättet (brief 81),
// och "Sök efter" (Sökresultat direkt). Enter gör en vanlig sökning. Därunder förslag som matchar texten, eller senaste sökningar
// när fältet är tomt. Nås från fältet på Hem, Hitta och Sökresultat.
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme, typography, fonts, spacing, radius, control, iconSize, touchTarget } from '../theme';
import Icon, { type IconName } from '../components/Icon';
import EdgeFade from '../components/EdgeFade';
import { searchSuggestions, suggestionCandidates } from '../lib/search';
import { useAreas, useCollections } from '../lib/db/hooks';
import { useSearchSuggestions } from '../lib/db/list';
import { useArchive } from '../context/ArchiveContext';

/** Så många senaste sökningar visas i sökläget (arkivet har fler, brief 66). */
const RECENT_SHOWN = 5;

export default function SearchScreen() {
  // fromQ / fromIdea: sökläget öppnades från Sökresultat och ersatte det (brief 54).
  const { q, fromQ, fromIdea } = useLocalSearchParams<{ q?: string; fromQ?: string; fromIdea?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useStyles();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  // Fältradens höjd (utan safe area): listans luft överst (brief 82).
  const [fieldRowHeight, setFieldRowHeight] = useState(control.fieldHeight + spacing.sm * 2);
  const [text, setText] = useState(typeof q === 'string' ? q : '');
  const trimmed = text.trim();
  // Senaste sökningar ur arkivet (brief 66, samma lagring som Hitta och Arkiv).
  const { entries, addSearch } = useArchive();
  const recent = entries.flatMap((e) => (e.kind === 'search' ? [e.query] : [])).slice(0, RECENT_SHOWN);

  // Sökläget ersätter sig självt med målet, så att tillbaka leder dit man kom ifrån.
  const search = (term: string) => {
    const t = term.trim();
    if (!t) return;
    addSearch(t);
    Keyboard.dismiss();
    router.replace({ pathname: '/results', params: { q: t } });
  };
  const ask = (term: string) => {
    const t = term.trim();
    if (!t) return;
    Keyboard.dismiss();
    router.replace({ pathname: '/dialog', params: { query: t } });
  };

  // Avbryt: tillbaka, eller återställ resultatet som sökläget ersatte.
  const cancel = () => {
    Keyboard.dismiss();
    if (fromIdea) router.replace({ pathname: '/results', params: { idea: fromIdea } });
    else if (fromQ) router.replace({ pathname: '/results', params: { q: fromQ } });
    else router.back();
  };

  // Förslagen: kandidaterna (typer, områden, samlingar) kontrolleras en gång av
  // listmotorn (brief 95) och cachas; inga förslag förrän det är klart.
  const areas = useAreas().data;
  const collections = useCollections().data;
  const candidates = useMemo(
    () =>
      areas && collections
        ? suggestionCandidates({ areas, collections: collections.collections, retailerCollections: collections.retailerCollections })
        : [],
    [areas, collections],
  );
  const validTerms = useSearchSuggestions(candidates).data;
  const suggestions = trimmed && validTerms ? searchSuggestions(trimmed, validTerms) : [];

  return (
    <View style={styles.container}>
      {/* Fältet ligger fast överst; listan skrollar bakom kantblurren (brief 82). */}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.list, { paddingTop: insets.top + fieldRowHeight + spacing.sm }]}
      >
        {trimmed ? (
          <>
            <ActionRow
              icon="stars"
              title={`Fråga om ”${trimmed}”`}
              subtitle="Få hjälp att välja"
              onPress={() => ask(trimmed)}
            />
            <ActionRow
              icon="search"
              title={`Sök efter ”${trimmed}”`}
              subtitle="Visa träffar direkt"
              onPress={() => search(trimmed)}
            />
            {suggestions.length > 0 ? (
              <View style={styles.group}>
                <Text style={styles.groupTitle}>Förslag</Text>
                {suggestions.map((s) => (
                  <TermRow key={s} term={s} onPress={() => { setText(s); search(s); }} />
                ))}
              </View>
            ) : null}
          </>
        ) : recent.length > 0 ? (
          <View style={styles.group}>
            <Text style={styles.groupTitle}>Senaste sökningar</Text>
            {recent.map((s) => (
              <TermRow key={s} term={s} onPress={() => { setText(s); search(s); }} />
            ))}
          </View>
        ) : null}
      </ScrollView>
      <EdgeFade position="top" height={insets.top + fieldRowHeight + spacing.lg} />
      <View
        style={[styles.fieldRow, { paddingTop: insets.top + spacing.sm }]}
        onLayout={(e) => setFieldRowHeight(e.nativeEvent.layout.height - insets.top)}
      >
        <View style={styles.field}>
          <Icon name="find" color={colors.textPrimary} size={iconSize.md} />
          <TextInput
            ref={inputRef}
            style={styles.input}
            value={text}
            onChangeText={setText}
            placeholder="Ställ en fråga eller sök"
            placeholderTextColor={colors.textSecondary}
            selectionColor={colors.textPrimary}
            autoFocus
            returnKeyType="search"
            onSubmitEditing={() => search(text)}
            autoCorrect={false}
          />
          {text.length > 0 ? (
            <Pressable
              onPress={() => {
                setText('');
                inputRef.current?.focus();
              }}
              hitSlop={(touchTarget - iconSize.md) / 2}
              accessibilityRole="button"
              accessibilityLabel="Rensa"
              style={styles.clear}
            >
              <Icon name="close" color={colors.bg} size={iconSize.xs} />
            </Pressable>
          ) : null}
        </View>
        <Pressable onPress={cancel} accessibilityRole="button" hitSlop={spacing.sm}>
          <Text style={styles.cancel}>Avbryt</Text>
        </Pressable>
      </View>

    </View>
  );
}

function ActionRow({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={styles.rowIcon}>
        <Icon name={icon} color={colors.textPrimary} size={iconSize.md} />
      </View>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.rowSubtitle}>{subtitle}</Text>
      </View>
    </Pressable>
  );
}

function TermRow({ term, onPress }: { term: string; onPress: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Sök efter ${term}`}
      style={({ pressed }) => [styles.termRow, pressed && styles.rowPressed]}
    >
      <Icon name="search" color={colors.textSecondary} size={iconSize.sm} />
      <Text style={styles.term} numberOfLines={1}>
        {term}
      </Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  fieldRow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.screenMargin,
    paddingVertical: spacing.sm,
  },
  field: {
    flex: 1,
    height: control.fieldHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: t.colors.surfaceRaised,
    borderRadius: radius.full,
    paddingHorizontal: spacing.lg,
  },
  input: {
    flex: 1,
    ...typography.body,
    lineHeight: undefined, // TextInput: låt plattformen styra radhöjden
    color: t.colors.textPrimary,
    padding: 0,
  },
  clear: {
    width: iconSize.md,
    height: iconSize.md,
    borderRadius: radius.full,
    backgroundColor: t.colors.textSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancel: {
    ...typography.body,
    color: t.colors.textPrimary,
  },
  list: {
    paddingBottom: spacing.xxxl,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.screenMargin,
    paddingVertical: spacing.md,
  },
  rowPressed: {
    backgroundColor: t.colors.pressed,
  },
  rowIcon: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.full,
    backgroundColor: t.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 2, // lokal optisk luft: titel → undertext
  },
  rowTitle: {
    ...typography.headline,
    color: t.colors.textPrimary,
  },
  rowSubtitle: {
    ...typography.caption,
    color: t.colors.textSecondary,
  },
  group: {
    marginTop: spacing.lg,
  },
  groupTitle: {
    ...typography.label,
    color: t.colors.textSecondary,
    paddingHorizontal: spacing.screenMargin,
    paddingBottom: spacing.xs,
  },
  termRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: touchTarget,
    paddingHorizontal: spacing.screenMargin,
  },
  term: {
    flex: 1,
    ...typography.body,
    fontFamily: fonts.ui400,
    color: t.colors.textPrimary,
  },
}));
