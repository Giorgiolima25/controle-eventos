-- Move existing customer data from public.cadastro into public.clientes.
-- Handles either the original table name or the archive name left by an
-- earlier attempt. No helper table is used, so this works in Supabase SQL Editor.

begin;

alter table public.clientes add column if not exists "identificação" text;
alter table public.clientes add column if not exists documento text;
alter table public.clientes add column if not exists cep text;
alter table public.clientes add column if not exists numero text;
alter table public.clientes add column if not exists complemento text;
alter table public.clientes add column if not exists municipio text;
alter table public.clientes add column if not exists "id-client" text;
alter table public.clientes add column if not exists nome_fantasia text;
alter table public.clientes add column if not exists lista_negra boolean not null default false;
alter table public.clientes add column if not exists motivo text;

alter table public.reservas drop constraint if exists reservas_cliente_id_fkey;
alter table public.reservas_futuras drop constraint if exists reservas_futuras_cliente_id_fkey;
alter table public.pedidos_online drop constraint if exists pedidos_online_cliente_id_fkey;
alter table public.orcamentos drop constraint if exists orcamentos_cliente_id_fkey;
alter table public.movimentacao_caixa drop constraint if exists movimentacao_caixa_cliente_id_fkey;
alter table public.reservas drop constraint if exists reservas_cliente_id_clientes_fkey;
alter table public.reservas_futuras drop constraint if exists reservas_futuras_cliente_id_clientes_fkey;
alter table public.pedidos_online drop constraint if exists pedidos_online_cliente_id_clientes_fkey;
alter table public.orcamentos drop constraint if exists orcamentos_cliente_id_clientes_fkey;
alter table public.movimentacao_caixa drop constraint if exists movimentacao_caixa_cliente_id_clientes_fkey;

do $$
declare
  origem record;
  tabela_origem text;
  conflito_ids boolean;
begin
  if to_regclass('public.cadastro') is not null then
    tabela_origem := 'public.cadastro';
  elsif to_regclass('public.cadastro_arquivado_20261229') is not null then
    tabela_origem := 'public.cadastro_arquivado_20261229';
  else
    raise exception 'Não encontrei a tabela cadastro nem cadastro_arquivado_20261229.';
  end if;

  execute format($sql$
    select exists (
      select 1
      from %s origem
      join public.clientes destino on destino.id = origem.id
      where not (
        (nullif(origem."identificação", '') is not null
          and destino."identificação" = origem."identificação")
        or (lower(trim(destino.cliente)) = lower(trim(origem.cliente))
          and coalesce(destino.telefone, '') = coalesce(origem.telefone, ''))
      )
    )
  $sql$, tabela_origem) into conflito_ids;

  if conflito_ids then
    raise exception 'Há IDs iguais com clientes diferentes em cadastro e clientes. Migração cancelada para evitar sobrescrever dados.';
  end if;

  execute format($sql$
    insert into public.clientes (
      id, cliente, telefone, "identificação", documento, cep, endereco,
      numero, complemento, bairro, municipio, "id-client", nome_fantasia,
      lista_negra, motivo, local, created_at
    )
    select
      id, cliente, telefone, "identificação", documento, cep, endereco,
      numero, complemento, bairro, municipio, "id-client", nome_fantasia,
      coalesce(lista_negra, false), motivo, local, coalesce(created_at, now())
    from %s
    on conflict (id) do update set
      cliente = excluded.cliente,
      telefone = excluded.telefone,
      "identificação" = coalesce(excluded."identificação", public.clientes."identificação"),
      documento = coalesce(excluded.documento, public.clientes.documento),
      cep = coalesce(excluded.cep, public.clientes.cep),
      endereco = coalesce(excluded.endereco, public.clientes.endereco),
      numero = coalesce(excluded.numero, public.clientes.numero),
      complemento = coalesce(excluded.complemento, public.clientes.complemento),
      bairro = coalesce(excluded.bairro, public.clientes.bairro),
      municipio = coalesce(excluded.municipio, public.clientes.municipio),
      "id-client" = coalesce(excluded."id-client", public.clientes."id-client"),
      nome_fantasia = coalesce(excluded.nome_fantasia, public.clientes.nome_fantasia),
      lista_negra = coalesce(excluded.lista_negra, public.clientes.lista_negra),
      motivo = coalesce(excluded.motivo, public.clientes.motivo),
      local = coalesce(excluded.local, public.clientes.local)
  $sql$, tabela_origem);

  execute format($sql$
    update public.reservas r
    set cliente_id = coalesce((
      select c.id from public.clientes c
      where nullif(origem."identificação", '') is not null
        and c."identificação" = origem."identificação"
      order by c.id limit 1
    ), origem.id)
    from %s origem where r.cliente_id = origem.id
  $sql$, tabela_origem);

  execute format($sql$
    update public.reservas_futuras r
    set cliente_id = coalesce((
      select c.id from public.clientes c
      where nullif(origem."identificação", '') is not null
        and c."identificação" = origem."identificação"
      order by c.id limit 1
    ), origem.id)
    from %s origem where r.cliente_id = origem.id
  $sql$, tabela_origem);

  execute format($sql$
    update public.pedidos_online p
    set cliente_id = coalesce((
      select c.id from public.clientes c
      where nullif(origem."identificação", '') is not null
        and c."identificação" = origem."identificação"
      order by c.id limit 1
    ), origem.id)
    from %s origem where p.cliente_id = origem.id
  $sql$, tabela_origem);

  execute format($sql$
    update public.orcamentos o
    set cliente_id = coalesce((
      select c.id from public.clientes c
      where nullif(origem."identificação", '') is not null
        and c."identificação" = origem."identificação"
      order by c.id limit 1
    ), origem.id)
    from %s origem where o.cliente_id = origem.id
  $sql$, tabela_origem);

  execute format($sql$
    update public.movimentacao_caixa m
    set cliente_id = coalesce((
      select c.id from public.clientes c
      where nullif(origem."identificação", '') is not null
        and c."identificação" = origem."identificação"
      order by c.id limit 1
    ), origem.id)
    from %s origem where m.cliente_id = origem.id
  $sql$, tabela_origem);

  if to_regclass('public.cadastro') is not null then
    execute 'drop policy if exists admin_cadastro_all on public.cadastro';
    alter table public.cadastro rename to cadastro_arquivado_20261229;
  end if;
end $$;

drop table if exists public.cadastro_arquivado_20261229;

alter table public.reservas add constraint reservas_cliente_id_clientes_fkey
  foreign key (cliente_id) references public.clientes(id) on delete set null;
alter table public.reservas_futuras add constraint reservas_futuras_cliente_id_clientes_fkey
  foreign key (cliente_id) references public.clientes(id) on delete set null;
alter table public.pedidos_online add constraint pedidos_online_cliente_id_clientes_fkey
  foreign key (cliente_id) references public.clientes(id) on delete set null;
alter table public.orcamentos add constraint orcamentos_cliente_id_clientes_fkey
  foreign key (cliente_id) references public.clientes(id) on delete set null;
alter table public.movimentacao_caixa add constraint movimentacao_caixa_cliente_id_clientes_fkey
  foreign key (cliente_id) references public.clientes(id) on delete set null;

select setval(
  pg_get_serial_sequence('public.clientes', 'id'),
  greatest(coalesce((select max(id) from public.clientes), 1), 1),
  exists (select 1 from public.clientes)
);

commit;
