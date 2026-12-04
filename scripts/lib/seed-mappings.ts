/// <reference types="node" />
// Kategorimappningens startvärden (brief 102). Databasen är master: portalen
// ändrar, lägger till och tar bort regler. Seed skriver därför bara filens
// regler för en källa som saknar mappningar helt, annars rörs inget (en regel
// som tagits bort i portalen ska inte komma tillbaka).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { FEED_SOURCES } from '../../data/feedSources';

/** Läser en mappningsfil: rader som börjar med # är kommentarer, första övriga raden är rubriken. */
export function readMappingFile(file: string): { prefix: string; target: string }[] {
  return readFileSync(path.join(__dirname, '..', '..', file), 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .slice(1)
    .map((l) => {
      const [prefix, target] = l.split('|');
      return { prefix, target };
    });
}

/** Skriver startvärden för källor utan mappningar. Returnerar de källor som fick regler. */
export async function seedCategoryMappings(db: SupabaseClient, sourceId: Map<string, string>): Promise<string[]> {
  const { data: cats, error: catError } = await db.from('categories').select('id, slug');
  if (catError) throw new Error(`categories: ${catError.message}`);
  const categoryId = new Map((cats as { id: string; slug: string }[]).map((c) => [c.slug, c.id]));
  const seeded: string[] = [];
  for (const src of FEED_SOURCES) {
    const id = sourceId.get(src.slug);
    if (!id) continue;
    const { count, error } = await db.from('category_mappings').select('id', { count: 'exact', head: true }).eq('source_id', id);
    if (error) throw new Error(`category_mappings: ${error.message}`);
    if ((count ?? 0) > 0) continue;
    const rows = readMappingFile(src.mappingFile).map(({ prefix, target }) => {
      if (target !== '-' && !categoryId.has(target)) throw new Error(`${src.mappingFile}: okänd kategori ${target}`);
      return { source_id: id, prefix, category_id: target === '-' ? null : categoryId.get(target) };
    });
    const { error: insertError } = await db.from('category_mappings').insert(rows);
    if (insertError) throw new Error(`category_mappings: ${insertError.message}`);
    seeded.push(src.slug);
  }
  return seeded;
}
