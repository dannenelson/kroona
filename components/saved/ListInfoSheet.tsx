// "Samlingar och önskelistor" (brief 127, 129): info-knappen i Sparats
// verktygsrad förklarar de två typerna och hur man sparar, i ett kort-sheet.
// Texten om delning och reservation beskriver något som inte är byggt än:
// avsiktligt (Daniel 2026-12-15, docs/spec-forslag.md K).
import { Text, View } from 'react-native';
import { makeStyles, typography, spacing } from '../../theme';
import { SheetContent, SheetScrollView, useSheet, useSheetInsets } from '../Sheet';

const SECTIONS = [
  {
    title: 'Samling',
    text: 'För att samla produkter kring en idé, ett rum eller en stil. Håll den privat eller gör den publik, så kan andra hitta och följa den. Bra för inspiration och för att jämföra alternativ innan du bestämmer dig.',
  },
  {
    title: 'Önskelista',
    text: 'För saker du själv önskar dig, till exempel inför en födelsedag, jul eller ett bröllop. Listan är privat, men du kan dela den med vänner och familj. De kan reservera det de tänker köpa utan att du ser vad, så överraskningen finns kvar.',
  },
  {
    title: 'Så sparar du',
    text: 'Tryck på bokmärket för att spara en produkt i Sparade produkter. Håll inne bokmärket eller välj Spara i … för att lägga den i en samling eller önskelista.',
  },
] as const;

export function useOpenListInfo() {
  const sheet = useSheet();
  return () =>
    sheet.open({
      title: 'Samlingar och önskelistor',
      presentation: 'card',
      render: () => (
        <SheetContent edgeToEdge>
          <ListInfo />
        </SheetContent>
      ),
    });
}

/** Skrollar med kortets gest när texten inte ryms (små skärmar). */
function ListInfo() {
  const styles = useStyles();
  const insets = useSheetInsets();
  return (
    <SheetScrollView
      style={styles.scroll}
      contentContainerStyle={[
        styles.body,
        { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.lg },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {SECTIONS.map((s) => (
        <View key={s.title} style={styles.section}>
          <Text style={styles.title} accessibilityRole="header">
            {s.title}
          </Text>
          <Text style={styles.text}>{s.text}</Text>
        </View>
      ))}
    </SheetScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: {
    flex: 1,
  },
  body: {
    gap: spacing.xl,
    paddingHorizontal: spacing.screenMargin,
  },
  section: {
    gap: spacing.xs,
  },
  title: {
    ...typography.headline,
    color: t.colors.textPrimary,
  },
  text: {
    ...typography.body,
    color: t.colors.textSecondary,
  },
}));
