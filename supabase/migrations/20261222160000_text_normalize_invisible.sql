-- Rättelse till 20261222150000_moderation (brief 145): osynliga tecken
-- (mjukt bindestreck, nollbreddstecken) delade ett ord i två, så "Hora­zio" med
-- ett mjukt bindestreck stoppades som "hora". De tas nu bort före kontrollen,
-- vilket också hindrar att ett grovt ord smugglas förbi med ett osynligt tecken.
create or replace function private.text_normalize(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select translate(
    lower(regexp_replace(coalesce(p_text, ''), '[\u00AD\u200B-\u200D\u2060\uFEFF]', '', 'g')),
    '013457@$éèü',
    'oieastaseeu'
  );
$$;
revoke all on function private.text_normalize(text) from public, anon, authenticated;
