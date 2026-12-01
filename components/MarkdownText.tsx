// Dialogens svarstext (brief 81): **fet** som 600 och punktlistor som rader med
// punkt och indrag, via lib/markdown.ts. Allt annat som vanlig text.
import { Text, View, type StyleProp, type TextStyle } from 'react-native';
import { makeStyles, fonts, spacing } from '../theme';
import { parseMarkdown, type Span } from '../lib/markdown';

export default function MarkdownText({ text, style }: { text: string; style: StyleProp<TextStyle> }) {
  const styles = useStyles();
  const blocks = parseMarkdown(text);
  const spans = (list: Span[]) =>
    list.map((s, i) => (
      <Text key={i} style={s.bold ? styles.bold : undefined}>
        {s.text}
      </Text>
    ));
  return (
    <View>
      {blocks.map((b, i) => {
        if (b.kind === 'gap') return <View key={i} style={styles.gap} />;
        if (b.kind === 'bullet') {
          return (
            <View key={i} style={styles.bulletRow}>
              <Text style={[style, styles.bulletMark]}>•</Text>
              <Text style={[style, styles.bulletText]}>{spans(b.spans)}</Text>
            </View>
          );
        }
        return (
          <Text key={i} style={style}>
            {spans(b.spans)}
          </Text>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  bold: {
    fontFamily: fonts.ui600,
  },
  gap: {
    height: spacing.sm,
  },
  bulletRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingLeft: spacing.xs,
  },
  bulletMark: {},
  bulletText: {
    flex: 1,
  },
}));
