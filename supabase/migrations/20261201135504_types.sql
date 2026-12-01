-- Brief 86, migration 1: typer.
-- Fasta värdelistor som Postgres-enums (docs/fas05-datamodell.md, del 1a).
-- Schemat `private` exponeras inte via Data API och håller hjälpfunktioner
-- (RLS-hjälpare och triggerfunktioner).

create schema if not exists private;

-- Organisation: hur profilen presenteras ("Om varumärket/butiken/tjänsten").
create type public.profile_type as enum ('brand', 'store', 'secondhand');
-- Organisation och varumärke: synlig eller dold.
create type public.entity_status as enum ('active', 'hidden');
-- Kommersiellt läge (förbereds): nätverk, direkt eller inget (D5).
create type public.commercial_mode as enum ('network', 'direct', 'none');
create type public.membership_role as enum ('admin', 'member');

-- Samma värden som i types/product.ts.
create type public.gender as enum ('dam', 'herr', 'unisex');
create type public.age_group as enum ('ung', 'vuxen', 'senior');

-- Varifrån hållbarhetsindexet kommer. I 0.5 bara självrapporterat (1b).
create type public.sustainability_source as enum ('self_reported');
create type public.product_status as enum ('active', 'hidden', 'merged');

create type public.condition_type as enum ('new', 'used');
-- Svensk Handels skickskala: A som ny · B mycket gott · C gott · D acceptabelt
-- · E dåligt · F endast reservdelar.
create type public.condition_grade as enum ('A', 'B', 'C', 'D', 'E', 'F');
create type public.price_mode as enum ('fixed', 'auction');
create type public.stock_status as enum ('in_stock', 'low', 'out');
create type public.offer_status as enum ('active', 'expired', 'error');

create type public.collection_kind as enum ('collection', 'wishlist');
create type public.visibility as enum ('private', 'public');
create type public.selection_mode as enum ('handpicked', 'rule');
create type public.follow_target as enum ('brand', 'store', 'collection', 'area', 'person');
