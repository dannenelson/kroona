-- Brief 147: Apples refresh-token per användare, så att kopplingen kan
-- återkallas när kontot raderas (App Store 5.1.1(v); fas05-datamodell, Del 2,
-- beslut 7). Edge Function apple-token sparar token efter inloggningen och
-- delete-account läser den innan användaren raderas. Båda läser användaren ur
-- JWT:n och anropar funktionerna med service role.
--
-- Ingen klient når en token: schemat private exponeras inte, RLS är på utan
-- regler, tabellen saknar rättigheter för public, anon och authenticated, och
-- funktionerna går bara att köra som service_role. Raden försvinner med
-- användaren (on delete cascade).

create table private.apple_tokens (
  user_id uuid primary key references auth.users (id) on delete cascade,
  refresh_token text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table private.apple_tokens enable row level security;
revoke all on private.apple_tokens from public, anon, authenticated;

-- Sparar token för användaren; en ny inloggning skriver över den gamla.
create function public.save_apple_token(p_user uuid, p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.apple_tokens (user_id, refresh_token)
  values (p_user, p_token)
  on conflict (user_id) do update
    set refresh_token = excluded.refresh_token,
        updated_at = now();
$$;
revoke all on function public.save_apple_token(uuid, text) from public, anon, authenticated;
grant execute on function public.save_apple_token(uuid, text) to service_role;

-- Användarens token, eller null.
create function public.get_apple_token(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select refresh_token from private.apple_tokens where user_id = p_user;
$$;
revoke all on function public.get_apple_token(uuid) from public, anon, authenticated;
grant execute on function public.get_apple_token(uuid) to service_role;
