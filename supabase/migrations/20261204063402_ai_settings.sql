-- Brief 100: dialogens modell och gränser i databasen, så att de kan ändras
-- för alla användare utan ny version av appen och utan deploy av proxyn.
-- En rad med en kolumn per inställning (rätt typ, grova gränser här; de exakta
-- taken och reserven ligger i claude-proxy). Ändras i Supabase Studio.
-- Bara service role läser (via ai_settings()); anon och användare når den inte.

create table private.ai_settings (
  id boolean primary key default true check (id),
  -- Modellen (måste finnas i proxyns lista över tillåtna modeller).
  model text not null,
  -- Tokens per anrop till modellen.
  max_tokens integer not null check (max_tokens > 0),
  -- Sökningar (search_products) per svar.
  max_searches integer not null check (max_searches > 0),
  -- Träffar per sökning.
  max_hits integer not null check (max_hits > 0),
  -- Produktkort per svar (show_products).
  max_shown integer not null check (max_shown > 0),
  -- Användarmeddelanden per användare och dygn (UTC).
  daily_limit integer not null check (daily_limit > 0),
  updated_at timestamptz not null default now()
);
comment on table private.ai_settings is 'Dialogens AI-inställningar (brief 100). En rad. Ändra i Studio; proxyn läser om inom cirka en minut.';
alter table private.ai_settings enable row level security;
revoke all on private.ai_settings from public, anon, authenticated;

insert into private.ai_settings (model, max_tokens, max_searches, max_hits, max_shown, daily_limit)
values ('claude-haiku-5-5', 1024, 3, 12, 6, 100);

create function private.touch_ai_settings()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger ai_settings_updated_at before update on private.ai_settings
  for each row execute function private.touch_ai_settings();

-- Proxyn läser raden här (schemat private nås inte via REST).
create function public.ai_settings()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select to_jsonb(s) - 'id' from private.ai_settings s limit 1;
$$;
revoke all on function public.ai_settings() from public, anon, authenticated;
grant execute on function public.ai_settings() to service_role;
revoke all on function private.touch_ai_settings() from public, anon, authenticated;
