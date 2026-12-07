// Dialog (brief 53): chatten som tidigare låg i Hitta-fliken, nu en egen
// stackskärm utan flikfält. Params: `query` (första frågan, skickas
// automatiskt) och `scope` (valfri avgränsning: kategori eller sökterm, visas
// som pill och läggs i systemprompten). Inget namn på AI:n visas i UI.
// Arkiv (brief 66): dialogen sparas lokalt när den fått minst ett svar och
// uppdateras efter varje svar; `id` öppnar en sparad dialog med hela
// historiken, och den kan fortsätta.
// Kantblur (brief 80): meddelandena skrollar bakom toppen (tillbaka och
// avgränsning) och bakom inmatningsfältet nederst, med EdgeFade topp och botten
// (botten som flikfältets). Listan har marginaler som motsvarar topp och fält.
import { Component, ReactNode, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Keyboard,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Text,
  View,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { makeStyles, useTheme, typography, fonts, spacing, radius, iconSize, touchTarget } from '../theme';
import { useProductsBySlugs } from '../lib/db/hooks';
import { cardImage } from '../lib/catalog';
import { Product } from '../types/product';
import { askClaude, ClaudeMessage, DAILY_LIMIT_TEXT, DailyLimitError } from '../lib/claudeProxy';
import { buildHittaSystemPrompt, DIALOG_TOOLS } from '../lib/kroonaSystemPrompt';
import ProductShelf from '../components/ProductShelf';
import TopBar from '../components/TopBar';
import Pill from '../components/Pill';
import Icon from '../components/Icon';
import DialogInput from '../components/DialogInput';
import TypingDots from '../components/TypingDots';
import MarkdownText from '../components/MarkdownText';
import EdgeFade from '../components/EdgeFade';
import { useArchive } from '../context/ArchiveContext';
import { currentSlug } from '../data/productSlugs';

// Startförslag när konversationen är tom (brief 53).
const SCOPED_STARTERS = ['Till vardagsrummet', 'Liten yta', 'Under 3 000 kr', 'Jag vet inte än'];
const GENERAL_STARTERS = ['Bröllopspresent', 'Inreda ett litet kök', 'Något till en kollega'];

type ChatRole = 'user' | 'assistant' | 'error';

interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  productIds?: string[];
}


function genId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function resolveProducts(ids: string[] | undefined, PRODUCTS: readonly Product[]): Product[] {
  if (!ids || ids.length === 0) return [];
  return ids
    // Arkivet kan ha dummyprodukternas gamla slugs ("7"), brief 95.
    .map((id) => PRODUCTS.find((p) => p.id === currentSlug(id)))
    .filter((p): p is Product => Boolean(p))
    // Korten visar tumnageln; originalet förhämtas vid tryck (brief 97).
    .map((p) => ({ ...p, imageUrl: cardImage(p) ?? p.imageUrl, fullImageUrl: p.imageUrl }));
}

function toClaudeMessages(messages: ChatMessage[]): ClaudeMessage[] {
  return messages
    .filter((m): m is ChatMessage & { role: 'user' | 'assistant' } => m.role !== 'error')
    .map((m) => ({ role: m.role, content: m.text }));
}

// Fångar renderingsfel i produkthyllan (t.ex. om en uppslagen produkt saknar ett
// fält ProductCard förutsätter) så en trasig produktrendering inte tystnar
// hela chattskärmen utan synligt fel.
class ProductGridErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(error: unknown) {
    console.error('[Dialog] Produkthyllan kastade vid render', error);
    return { hasError: true };
  }

  componentDidCatch(error: unknown, info: unknown) {
    console.error('[Dialog] Rendering av produkthyllan kraschade', error, info);
  }

  render() {
    if (this.state.hasError) {
      return <ProductGridErrorText />;
    }
    return this.props.children;
  }
}

// Klasskomponenten ovan kan inte använda hooks, så felraden är en egen
// funktionskomponent som läser temat.
function ProductGridErrorText() {
  const styles = useStyles();
  return <Text style={styles.bubbleTextError}>Kunde inte visa produkterna.</Text>;
}

export default function DialogScreen() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useStyles();
  const listRef = useRef<ComponentRef<typeof ScrollView>>(null);
  // Skrollposition (brief 82, som ChatGPT och Claude-appen): den senast skickade
  // frågan (ankaret) hamnar överst under toppen, och listan står still medan
  // svaret växer fram. Luft i botten gör att det går även när svaret är kort.
  const [viewportHeight, setViewportHeight] = useState(0);
  const [messagesHeight, setMessagesHeight] = useState(0);
  const [anchorId, setAnchorId] = useState<string | null>(null);
  const [anchorY, setAnchorY] = useState<number | null>(null);
  const pendingScroll = useRef<{ animated: boolean } | null>(null);
  // Höjd på toppen och fältet: listans marginaler, så att allt kan skrollas fram (brief 80).
  const [topHeight, setTopHeight] = useState(0);
  const [inputHeight, setInputHeight] = useState(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  // Svarets id bestäms när frågan skickas (brief 81): skriver-indikatorn och
  // svaret är samma rad i listan, så att punkterna byts mot texten i samma bubbla.
  const [replyId, setReplyId] = useState(genId);
  const router = useRouter();
  const params = useLocalSearchParams<{ query?: string; scope?: string; id?: string }>();
  const { getDialog, saveDialog, ready: archiveReady } = useArchive();
  // Dialogens id i arkivet: ny dialog får ett eget, återupptagen behåller sitt.
  const dialogId = useRef(`d-${genId()}`);
  // Senast sparade/inlästa meddelandelista: en återupptagen dialog flyttas
  // inte upp i listan förrän något nytt sagts.
  const lastSaved = useRef<ChatMessage[] | null>(null);
  const [resumedScope, setResumedScope] = useState<string | undefined>();
  // Återuppta (brief 66): när `id` och arkivet finns, läs in historik och avgränsning en gång.
  const resumedId = useRef<string | null>(null);
  useEffect(() => {
    const id = typeof params.id === 'string' ? params.id : undefined;
    if (!id || !archiveReady || resumedId.current === id) return;
    const saved = getDialog(id);
    if (!saved) return;
    resumedId.current = id;
    dialogId.current = saved.id;
    lastSaved.current = saved.messages;
    setResumedScope(saved.scope);
    setMessages(saved.messages);
    // Sparad dialog: den senaste frågan överst, som efter en skickad fråga.
    const lastQuestion = [...saved.messages].reverse().find((m) => m.role === 'user');
    if (lastQuestion) {
      setAnchorId(lastQuestion.id);
      setAnchorY(null);
      pendingScroll.current = { animated: false };
    }
  }, [params.id, archiveReady, getDialog]);
  const scopeParam = typeof params.scope === 'string' && params.scope.trim() ? params.scope.trim() : undefined;
  const scope = resumedScope ?? scopeParam;
  const autoSentQuery = useRef<string | null>(null);

  // Brief 98: AI:n söker själv i katalogen (search_products i claude-proxy).
  // Korten hämtas bara för de produkter som visas i dialogen, via slug.
  const systemPrompt = useMemo(() => buildHittaSystemPrompt(scope), [scope]);
  const shownSlugs = useMemo(() => messages.flatMap((m) => m.productIds ?? []), [messages]);
  const PRODUCTS = useProductsBySlugs(shownSlugs).products;

  // resetConversation styr om det nya meddelandet läggs till på en
  // pågående dialog (vanliga skicka-knappen) eller startar om helt (en ny
  // fråga från Hem — "ny konversation", se useEffect nedan). Måste
  // beräknas HÄR, inte via en separat setMessages([]) innan anropet — annars
  // skulle nextMessages byggas på den gamla (icke uppdaterade) messages-
  // closure-variabeln eftersom React-statuppdateringar inte är synkrona.
  const sendMessage = async (text: string, resetConversation = false) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMessage: ChatMessage = { id: genId(), role: 'user', text: trimmed };
    const baseMessages = resetConversation ? [] : messages;
    const nextMessages = [...baseMessages, userMessage];

    const id = genId();
    setReplyId(id);
    // Tangentbordet stängs (brief 82): svaret får mer plats. Frågan läggs överst.
    Keyboard.dismiss();
    setAnchorId(userMessage.id);
    setAnchorY(null);
    pendingScroll.current = { animated: true };
    setMessages(nextMessages);
    setInputText('');
    setLoading(true);

    try {
      const result = await askClaude({
        messages: toClaudeMessages(nextMessages),
        system: systemPrompt,
        tools: DIALOG_TOOLS,
      });

      let productIds: string[] = [];
      try {
        productIds = Array.isArray(result.productIds) ? result.productIds : [];
      } catch (err) {
        console.error('[Dialog] Kunde inte tolka productIds från svaret', err, result);
      }

      setMessages((prev) => [
        ...prev,
        { id, role: 'assistant', text: result.text, productIds },
      ]);
    } catch (err) {
      console.error('[Dialog] askClaude() misslyckades', err);
      setMessages((prev) => [
        ...prev,
        {
          id,
          role: 'error',
          text:
            err instanceof DailyLimitError
              ? DAILY_LIMIT_TEXT
              : 'Kunde inte nå dialogen just nu. Kontrollera uppkopplingen och försök igen.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  // Spara i arkivet när dialogen har minst ett svar, och efter varje nytt svar.
  // Titeln är första frågan. Laddningsraden och felrader räknas inte som svar.
  useEffect(() => {
    if (messages === lastSaved.current) return;
    if (!messages.some((m) => m.role === 'assistant')) return;
    const first = messages.find((m) => m.role === 'user');
    if (!first) return;
    lastSaved.current = messages;
    saveDialog({ kind: 'dialog', id: dialogId.current, title: first.text, messages, scope, at: Date.now() });
  }, [messages]);

  const handleSend = () => sendMessage(inputText);

  // Första frågan (param `query`, från sökläget eller Sökresultat) skickas
  // automatiskt en gång när skärmen öppnas. Skärmen monteras på nytt för
  // varje dialog, så jämförelsen mot autoSentQuery räcker.
  useEffect(() => {
    const q = typeof params.query === 'string' ? params.query : undefined;
    if (q && q !== autoSentQuery.current) {
      autoSentQuery.current = q;
      sendMessage(q, true);
    }
  }, [params.query]);

  const starters = scope ? SCOPED_STARTERS : GENERAL_STARTERS;

  const data: (ChatMessage & { typing?: boolean })[] = loading
    ? [...messages, { id: replyId, role: 'assistant', text: '', typing: true }]
    : messages;

  // Luften i botten: innehållet räcker minst en skärmhöjd under ankaret.
  const fixedContent = topHeight + spacing.sm + messagesHeight + inputHeight + spacing.lg;
  const spacer = anchorId && anchorY !== null ? Math.max(0, anchorY + viewportHeight - fixedContent) : 0;

  // Skrolla en gång när ankaret har mätts och luften är på plats (inte när svaret kommer).
  useEffect(() => {
    if (!pendingScroll.current || anchorY === null) return;
    const { animated } = pendingScroll.current;
    pendingScroll.current = null;
    requestAnimationFrame(() => listRef.current?.scrollTo({ y: anchorY, animated }));
  }, [anchorY, spacer]);

  const renderMessage = (item: ChatMessage & { typing?: boolean }) => {
    const products = resolveProducts(item.productIds, PRODUCTS);
    // Svar med produkter tar hela bredden (raden krymper annars till
    // bubblans innehåll). Bubblan behåller sin max-bredd, och hyllan under
    // den går ut till skärmkanterna (brief 107).
    const withProducts = products.length > 0;
    const hasText = item.text.trim().length > 0;

    return (
      <View
        key={item.id}
        onLayout={item.id === anchorId ? (e) => setAnchorY(e.nativeEvent.layout.y) : undefined}
        style={[
          styles.messageRow,
          item.role === 'user' ? styles.messageRowUser : styles.messageRowAssistant,
          withProducts && styles.messageRowWithProducts,
        ]}
      >
        {item.typing || hasText || !withProducts ? (
          <View
            style={[
              styles.bubble,
              item.role === 'user' && styles.bubbleUser,
              item.role === 'assistant' && styles.bubbleAssistant,
              item.role === 'error' && styles.bubbleError,
              withProducts && styles.bubbleInWideRow,
            ]}
          >
            {item.typing ? (
              <TypingDots />
            ) : item.role === 'assistant' ? (
              // Fet text och punktlistor (brief 81).
              <MarkdownText text={item.text} style={styles.bubbleText} />
            ) : (
              <Text style={[styles.bubbleText, item.role === 'error' && styles.bubbleTextError]}>
                {item.text}
              </Text>
            )}
          </View>
        ) : null}
        {products.length > 0 && (
          <ProductGridErrorBoundary>
            <ProductShelf products={products} style={styles.shelf} />
          </ProductGridErrorBoundary>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Ytan krymper med tangentbordet; listan fyller den och skrollar bakom fältet. */}
        <View style={styles.flex}>
          <ScrollView
            style={StyleSheet.absoluteFill}
            ref={listRef}
            onLayout={(e) => setViewportHeight(e.nativeEvent.layout.height)}
            contentContainerStyle={{
              paddingTop: topHeight + spacing.sm,
              paddingHorizontal: spacing.screenMargin,
              paddingBottom: inputHeight + spacing.lg,
              flexGrow: 1,
            }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {data.length === 0 ? (
                <View style={styles.emptyState}>
                  <Icon name="stars" color={colors.textPrimary} size={iconSize.lg} />
                  <Text style={styles.emptyTitle}>Vad letar du efter?</Text>
                  <Text style={styles.emptyHint}>
                    {scope
                      ? `Berätta mer, så hjälper jag dig välja inom ${scope}.`
                      : 'Berätta om kläder eller möbler du har i åtanke, så hjälper jag dig hitta rätt.'}
                  </Text>
                  <View style={styles.starters}>
                    {starters.map((s) => (
                      <Pill key={s} onPress={() => sendMessage(s)}>
                        {s}
                      </Pill>
                    ))}
                  </View>
                </View>
            ) : (
              <View style={styles.messages} onLayout={(e) => setMessagesHeight(e.nativeEvent.layout.height)}>
                {data.map(renderMessage)}
              </View>
            )}
            {/* Luft i botten (brief 82), så att den senaste frågan kan ligga överst
                även när svaret är kort. Krymper när svaret växer. */}
            <View style={{ height: spacer }} />
          </ScrollView>

          <EdgeFade position="bottom" />
          <View
            style={[styles.inputRow, { paddingBottom: insets.bottom + spacing.sm }]}
            onLayout={(e) => setInputHeight(e.nativeEvent.layout.height)}
          >
            <DialogInput value={inputText} onChangeText={setInputText} onSend={handleSend} busy={loading} />
          </View>
        </View>
      </KeyboardAvoidingView>

      <EdgeFade position="top" height={topHeight + spacing.lg} />
      <View
        style={[styles.top, { paddingTop: insets.top }]}
        pointerEvents="box-none"
        onLayout={(e) => setTopHeight(e.nativeEvent.layout.height)}
      >
        <View>
          <TopBar left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: () => router.back() }} />
          {/* Centrerad titel, avgränsningen som undertext (brief 81). */}
          <View style={styles.titleBlock} pointerEvents="none">
            <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
              Fråga AI
            </Text>
            {scope ? (
              <Text style={styles.scope} numberOfLines={1}>
                {scope}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  flex: {
    flex: 1,
  },
  // Toppen ligger fast ovanpå listan (brief 80).
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  // Titeln centrerad mellan tillbaka och en lika bred tom plats till höger.
  titleBlock: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: spacing.screenMargin + touchTarget + spacing.sm,
    right: spacing.screenMargin + touchTarget + spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...typography.headline,
    color: t.colors.textPrimary,
  },
  scope: {
    ...typography.caption,
    color: t.colors.textSecondary,
  },
  messages: {
    gap: spacing.lg,
  },
  starters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.xxxl,
    gap: spacing.sm,
  },
  emptyTitle: {
    ...typography.body,
    color: t.colors.textPrimary,
    textAlign: 'center',
  },
  emptyHint: {
    ...typography.label,
    fontFamily: fonts.ui400, // regular som tidigare
    color: t.colors.textSecondary,
    textAlign: 'center',
  },
  messageRow: {
    maxWidth: '82%',
  },
  messageRowUser: {
    alignSelf: 'flex-end',
  },
  messageRowAssistant: {
    alignSelf: 'flex-start',
  },
  // Svar med produktkort: hela bredden (korten behöver en bredd att dela på).
  messageRowWithProducts: {
    alignSelf: 'stretch',
    maxWidth: '100%',
  },
  // Produkthyllan (brief 107): under bubblan, ut till skärmkanterna (listan
  // har skärmmarginal), korten börjar vid marginalen.
  shelf: {
    marginTop: spacing.md,
    marginHorizontal: -spacing.screenMargin,
  },
  // Bubblan i en sådan rad behåller pratbubblans vänsterställning och max-bredd.
  bubbleInWideRow: {
    alignSelf: 'flex-start',
    maxWidth: '82%',
  },
  bubble: {
    borderRadius: radius.card,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  bubbleUser: {
    backgroundColor: t.colors.surfaceRaised,
    borderColor: t.colors.border,
    borderBottomRightRadius: 4, // lokal: bubblans "svans"-hörn
  },
  bubbleAssistant: {
    backgroundColor: t.colors.surface,
    borderColor: t.colors.border,
    borderBottomLeftRadius: 4, // lokal: bubblans "svans"-hörn
  },
  bubbleError: {
    backgroundColor: t.colors.surface,
    borderColor: t.colors.warning,
    borderBottomLeftRadius: 4, // lokal: bubblans "svans"-hörn
  },
  bubbleText: {
    ...typography.body,
    color: t.colors.textPrimary,
  },
  bubbleTextError: {
    color: t.colors.warning,
  },
  // Fältet ligger fast nederst ovanpå kantblurren (brief 80, 81): ingen egen
  // bakgrund eller kant, listan skrollar bakom.
  inputRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.md,
  },
}));
