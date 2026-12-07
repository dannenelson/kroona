// Varumärkena (brief 112): alla aktiva varumärken, med eller utan ägare, så att
// varje varumärke får en sida (lib/brandPages.ts). En liten lista (namn och
// slug), hämtad en gång och cachad som återförsäljarna.
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../supabase';
import type { Brand } from '../brandPages';

export async function fetchBrands(): Promise<Brand[]> {
  const { data, error } = await supabase.from('brands').select('slug, name, owner_organization_id').order('name');
  if (error) throw new Error(error.message);
  return (data ?? []).map((b) => ({ slug: b.slug, name: b.name, owned: b.owner_organization_id !== null }));
}

export const brandsKey = ['brands'] as const;

export function useBrands() {
  return useQuery({ queryKey: brandsKey, queryFn: fetchBrands });
}
