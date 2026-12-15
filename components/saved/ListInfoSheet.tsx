// "Samlingar och önskelistor" (brief 127): info-knappen i Sparat förklarar
// skillnaden i ett kort-sheet, i samma stil som "Så räknar vi".
import { StyleSheet, Text, View } from 'react-native';
import { makeStyles, typography, spacing, radius } from '../../theme';
import { SheetContent, useSheet } from '../Sheet';

const KINDS = [
  { title: 'Samling', text: 'Samla och visa upp. Kan vara publik, och andra kan följa den.' },
  { title: 'Önskelista', text: 'Saker du önskar dig. Alltid privat.' },
] as const;

export function useOpenListInfo() {
  const sheet = useSheet();
  return () =>
    sheet.open({ title: 'Samlingar och önskelistor', presentation: 'card', render: () => <ListInfo /> });
}

function ListInfo() {
  const styles = useStyles();
  return (
    <SheetContent>
      <View style={styles.body}>
        <View style={styles.group}>
          {KINDS.map((k, i) => (
            <View key={k.title} style={[styles.row, i > 0 && styles.divider]} accessible>
              <Text style={styles.title}>{k.title}</Text>
              <Text style={styles.text}>{k.text}</Text>
            </View>
          ))}
        </View>
      </View>
    </SheetContent>
  );
}

const useStyles = makeStyles((t) => ({
  body: {
    paddingTop: spacing.md,
  },
  group: {
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: t.colors.surface,
  },
  row: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.xs,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: t.colors.sep,
  },
  title: {
    ...typography.body,
    color: t.colors.textPrimary,
  },
  text: {
    ...typography.label,
    color: t.colors.textSecondary,
  },
}));
