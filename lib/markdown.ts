// Liten markdowntolk för dialogens svar (brief 81). Stöder bara det svaren
// behöver: **fet** och punktlistor ("- ", "* " eller "• "). Rubriker ("# ")
// visas som vanlig text utan #. Länkar, tabeller och annat lämnas som text.
// Tål ofullständig markdown: en ensam ** utan partner visas som den är.

export type Span = { text: string; bold: boolean };
export type Block = { kind: 'paragraph' | 'bullet'; spans: Span[] } | { kind: 'gap' };

const BULLET = /^\s*[-*•]\s+/;
const HEADING = /^\s*#{1,6}\s+/;

/** **fet** inom en rad. Ett udda antal ** gör att den sista visas som text. */
export function parseInline(line: string): Span[] {
  const parts = line.split('**');
  // Jämnt antal markörer = udda antal delar. Annars hör den sista ** till texten.
  if (parts.length % 2 === 0) {
    const last = parts.pop() ?? '';
    parts[parts.length - 1] = `${parts[parts.length - 1]}**${last}`;
  }
  return parts
    .map((text, i) => ({ text, bold: i % 2 === 1 }))
    .filter((s) => s.text.length > 0);
}

/** Text → block: stycken, punkter och luft för tomma rader (flera tomma = en). */
export function parseMarkdown(text: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of text.replace(/\r\n/g, '\n').split('\n')) {
    if (raw.trim() === '') {
      if (blocks.length > 0 && blocks[blocks.length - 1].kind !== 'gap') blocks.push({ kind: 'gap' });
      continue;
    }
    if (BULLET.test(raw)) {
      blocks.push({ kind: 'bullet', spans: parseInline(raw.replace(BULLET, '')) });
    } else {
      blocks.push({ kind: 'paragraph', spans: parseInline(raw.replace(HEADING, '')) });
    }
  }
  while (blocks.length > 0 && blocks[blocks.length - 1].kind === 'gap') blocks.pop();
  return blocks;
}
