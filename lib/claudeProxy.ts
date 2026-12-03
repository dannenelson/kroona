// lib/claudeProxy.ts
//
// Dialogens anrop till Claude går via Supabase Edge Function `claude-proxy`
// (Fas 0.5 steg A, brief 76). Anthropic-nyckeln finns bara som secret hos
// Supabase, aldrig i appen. Servern bestämmer modell och max_tokens och släpper
// bara verktygen search_products och show_products. Sedan brief 98 kör proxyn
// sökningarna själv (mot listmotorn) och svarar först när modellen är klar:
// ett användarmeddelande är ett anrop härifrån, med text och eventuella kort.
//
// Sedan brief 88 skickas användarens JWT (anonymt eller inloggat konto), och
// proxyn har ett tak per användare och dygn (429 över taket).
import { getAccessToken } from './session';

/** Texten i dialogen när dagens tak för frågor är nått (brief 88). */
export const DAILY_LIMIT_TEXT = 'Du har ställt många frågor i dag. Försök igen i morgon.';

/** Dagens tak för frågor är nått (proxyn svarade 429). */
export class DailyLimitError extends Error {
  constructor() {
    super('daily_limit');
    this.name = 'DailyLimitError';
  }
}

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export interface ClaudeMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AskClaudeOptions {
  messages: ClaudeMessage[];
  system: string;
  maxTokens?: number;
  /** Verktygsdefinitioner, DIALOG_TOOLS från kroonaSystemPrompt.ts */
  tools?: unknown[];
}

export interface AskClaudeResult {
  /** Modellens löptext, tom sträng om den bara anropade ett verktyg. */
  text: string;
  /** Produkt-id:n om modellen anropade show_products, annars tom array. */
  productIds: string[];
  raw: unknown;
}

/**
 * Skickar en kumulativ dialog via claude-proxy till Anthropics API. Klienten äger hela
 * konversationshistoriken (messages) och skickar den i sin helhet varje
 * anrop — API:t är statslöst.
 *
 * Kastar ett Error vid nätverksfel eller icke-2xx-svar; anroparen (Hitta-
 * skärmen) ansvarar för att visa ett vänligt felmeddelande i UI:t.
 */
export async function askClaude({
  messages,
  system,
  maxTokens = 1024,
  tools,
}: AskClaudeOptions): Promise<AskClaudeResult> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error('Saknar EXPO_PUBLIC_SUPABASE_URL eller EXPO_PUBLIC_SUPABASE_ANON_KEY — kolla .env');
  }

  // Användarens token; skapar en anonym session om den saknas.
  const accessToken = await getAccessToken();
  if (!accessToken) throw new Error('Ingen session (inget nät?)');

  const res = await fetch(`${SUPABASE_URL}/functions/v1/claude-proxy`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      apikey: SUPABASE_ANON_KEY,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      // Modellen väljs av servern; max_tokens klipps där till högst 1024.
      max_tokens: maxTokens,
      system,
      messages,
      ...(tools ? { tools } : {}),
    }),
  });

  if (res.status === 429) throw new DailyLimitError();
  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Claude API-fel (${res.status}): ${errBody}`);
  }

  const data = await res.json();
  const content: Array<Record<string, unknown>> = Array.isArray(data?.content) ? data.content : [];

  const textBlock = content.find((b) => b.type === 'text') as { text?: string } | undefined;
  const toolBlock = content.find((b) => b.type === 'tool_use' && b.name === 'show_products') as
    | { input?: { productIds?: unknown } }
    | undefined;

  const text = textBlock?.text ?? '';
  const productIds = Array.isArray(toolBlock?.input?.productIds)
    ? (toolBlock!.input!.productIds as string[])
    : [];

  if (!text && productIds.length === 0) {
    throw new Error('Oväntat svarsformat från Claude API');
  }

  return { text, productIds, raw: data };
}
