-- Rättelse till 20261221140000_profile_top (brief 143): triggern
-- private.check_profile_extras körs som den inloggade användaren och anropar
-- private.social_username_valid, som hade execute indraget för authenticated.
-- Då nekades varje ändring av kanalerna med 42501. Funktionen är ren (immutable,
-- läser inga tabeller) och schemat private nås inte via API:t, så det är
-- ofarligt att ge authenticated execute, som för övriga hjälpfunktioner i private.
grant execute on function private.social_username_valid(text, text) to authenticated;
