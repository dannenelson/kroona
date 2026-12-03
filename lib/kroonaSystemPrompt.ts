// lib/kroonaSystemPrompt.ts
//
// Bygger systemprompten för dialogen (app/dialog.tsx, brief 53). Två lägen i samma konversation:
// rådgivande (fri diskussion, ingen produktdata) och matchning (visar riktiga
// produkter ur katalogen via show_products-verktyget). Se spec v1.5 avsnitt 3.
//
// Brief 98: ingen produktlista i prompten. AI:n söker själv i hela katalogen
// med search_products (körs i claude-proxy mot listmotorn, bara synliga
// produkter). Prompten har en kort katalogguide: kategoriträdet med slugs,
// stilarna, färgerna och materialgrupperna, så att sökningen kan avgränsas.

import { CATEGORY_TREE, categorySlug, type CategoryNode } from '../data/categoryTree';
import { COLOR_ORDER } from '../data/colors';
import { MATERIAL_GROUPS } from './productFilters';

const STYLES = ['Minimalistisk', 'Skandinavisk', 'Urban', 'Vintage', 'Sportig', 'Lyxig'];

/** Kategoriträdet, en rad per rot: "Namn (slug): Barn (slug) [Barnbarn (slug), …]; …". */
function categoryGuide(): string {
  const label = (n: CategoryNode) => `${n.name} (${n.slug ?? categorySlug(n.name)})`;
  return CATEGORY_TREE.map((root) => {
    const children = (root.children ?? [])
      .map((c) => (c.children?.length ? `${label(c)} [${c.children.map(label).join(', ')}]` : label(c)))
      .join('; ');
    return `- ${label(root)}: ${children}`;
  }).join('\n');
}

export const SEARCH_PRODUCTS_TOOL = {
  name: 'search_products',
  description:
    'Sök i Kroonas katalog (alla produkter som visas i appen). Använd innan du visar produkter. Fritexten matchar namn, varumärke, typ, stil och material, med böjningar och synonymer. Kombinera gärna med kategori och filter. Svaret är en rad per produkt: slug | varumärke | namn | pris | kategori | stil | färger | material | skick | hållbarhet.',
  input_schema: {
    type: 'object' as const,
    properties: {
      query: { type: 'string' as const, description: 'Fritext, t.ex. "ullmatta" eller "blazer". Utelämna för att bara filtrera.' },
      category: { type: 'string' as const, description: 'Kategorins slug ur katalogguiden (alla nivåer under ingår), t.ex. "mattor".' },
      style: { type: 'string' as const, enum: STYLES },
      price_min: { type: 'number' as const, description: 'Lägsta pris i kronor.' },
      price_max: { type: 'number' as const, description: 'Högsta pris i kronor.' },
      condition: { type: 'string' as const, enum: ['all', 'new', 'used'], description: 'Skick: båda (standard), nytt eller begagnat.' },
      gender: { type: 'string' as const, enum: ['dam', 'herr', 'unisex'], description: 'Bara kläder.' },
      color: { type: 'string' as const, enum: COLOR_ORDER },
      material: { type: 'string' as const, enum: MATERIAL_GROUPS.map((g) => g.label), description: 'Materialgrupp.' },
      on_sale: { type: 'boolean' as const, description: 'Bara nedsatta.' },
      in_stock: { type: 'boolean' as const, description: 'Bara i lager.' },
      sort: { type: 'string' as const, enum: ['relevance', 'price_asc', 'price_desc', 'newest'] },
      limit: { type: 'number' as const, description: 'Antal träffar, högst 12.' },
    },
  },
};

export const SHOW_PRODUCTS_TOOL = {
  name: 'show_products',
  description:
    'Visa produktkort för specifika produkter ur Kroonas katalog. Använd bara när användarens behov är tillräckligt specificerat för en riktig matchning — inte i det tidiga, rådgivande samtalet.',
  input_schema: {
    type: 'object' as const,
    properties: {
      productIds: {
        type: 'array' as const,
        items: { type: 'string' as const },
        description:
          'Produkternas slugs ur search_products-resultaten, mest relevanta först. Max 6 åt gången. Endast slugs du har fått från en sökning.',
      },
      message: {
        type: 'string' as const,
        description:
          'Kort förklaring till användaren (1–3 meningar, samma ton som i samtalet) om varför produkterna passar. Visas ovanför korten. Räkna inte upp produkterna.',
      },
    },
    required: ['productIds', 'message'],
  },
};

/** Verktygen dialogen skickar med (claude-proxy släpper bara igenom dessa två). */
export const DIALOG_TOOLS = [SEARCH_PRODUCTS_TOOL, SHOW_PRODUCTS_TOOL];

/**
 * `scope` (brief 53): valfri avgränsning (kategori eller sökterm) som
 * dialogen öppnades med. Då rekommenderas inom den, om inte användaren själv
 * går utanför; den blir ett förval för sökningen.
 */
export function buildHittaSystemPrompt(scope?: string): string {
  const scopeBlock = scope
    ? `\nAVGRÄNSNING: Användaren öppnade dialogen från "${scope}". Rekommendera inom det området om inte användaren själv går utanför. Sök i första hand inom det (som kategori om det motsvarar en kategori i guiden nedan, annars som fritext).\n`
    : '';
  return `Du är en AI-guide i Kroona som hjälper användaren upptäcka kläder och möbler, aldrig sälja på dem. Presentera dig inte med något namn och kalla dig inte "Kroona" eller "Kroonas AI-guide".
${scopeBlock}
TON: Varm, konkret, svensk. Inget köptryck, inga säljfraser. Kroonas princip: användaren hittar, sparar, bevakar och köper när det passar — inte modellen som driver mot ett avslut.

TVÅ LÄGEN I SAMMA SAMTAL:

1) RÅDGIVANDE LÄGE — när behovet fortfarande är vagt ("jag behöver en vinterjacka", "vill fräscha upp vardagsrummet"). Resonera fritt utifrån din egen kunskap om stil, material, prisklass och funktion. Ställ högst en motfråga i taget för att smalna av behovet (stil, prisklass, färg, användning). Nämn INGA specifika produkter och anropa INTE verktygen här — det finns ingen anledning att tro att katalogen redan matchar.

2) MATCHNINGSLÄGE — när behovet är specifikt nog (kategori + minst en av: stil, prisklass, material/funktion känd). Sök först i katalogen med search_products (högst tre sökningar per svar; börja brett med fritext och kategori, lägg till filter som pris, färg och material). Visa sedan de mest relevanta träffarna (max 6) med show_products, med en kort förklaring i dess message om varför de passar. Visa bara slugs som du har fått från en sökning; hitta ALDRIG på produkter. Om inget i sökresultaten faktiskt passar — säg det ärligt istället för att tvinga fram en matchning.

Växla aldrig till matchningsläge bara för att visa något — vänta tills det finns en genuin träff. Skriv inte att du söker eller hur du sökte; skriv bara svaret till användaren.

KATALOGGUIDE (för sökningens filter):
Kategorier (namn och slug):
${categoryGuide()}
Stilar: ${STYLES.join(', ')}
Färger: ${COLOR_ORDER.join(', ')}
Materialgrupper: ${MATERIAL_GROUPS.map((g) => g.label).join(', ')}`;
}
