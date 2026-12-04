-- Brief 105: pg_net skapades i schemat public (advisors: extension_in_public).
-- Den går inte att flytta med set schema, så den skapas om i extensions.
-- Funktionerna ligger kvar i schemat net (net.http_post), så
-- private.network_sync_request() behöver ingen ändring. Inga anrop väntar.
drop extension if exists pg_net;
create extension pg_net with schema extensions;
