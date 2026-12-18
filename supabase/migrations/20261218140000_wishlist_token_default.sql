-- Brief 136, tillägg 2: db:seed skapade seedens delade önskelista bara till
-- hälften (rader men ingen länk, inga mottagare, inga reservationer).
--
-- Orsak: standardvärdet för wishlist_links.token var private.new_wishlist_token().
-- Execute på den är återkallat från public, så service_role (seeden, och allt
-- annat som skapar en länk med secret key) fick "permission denied for function
-- new_wishlist_token". USAGE på schemat private spelar ingen roll här: ett
-- standardvärde pekar på funktionen direkt och slås inte upp via schemat.
-- Funktionerna wishlist_share_link och wishlist_rotate_link körs som ägaren
-- och påverkades inte.
--
-- Rättelse: token räknas fram direkt i standardvärdet, utan funktion i
-- private. Samma värde som förut: 16 slumpbytes (128 bitar) som base64url
-- utan utfyllnad, 22 tecken. extensions.gen_random_bytes kan alla roller
-- redan anropa. Ingen roll får nya rättigheter, och reglerna för länkar,
-- mottagare och reservationer är orörda.
alter table public.wishlist_links
  alter column token set default translate(rtrim(encode(extensions.gen_random_bytes(16), 'base64'), '='), '+/', '-_');

drop function private.new_wishlist_token();
