-- Execute depois de supabase_schema.sql no SQL Editor.
-- Cria acesso administrativo autenticado e libera apenas leitura de estoque
-- para o catálogo público. Não habilite cadastro público de usuários no Auth.

begin;

alter table public.estoque enable row level security;
alter table public.reservas enable row level security;
alter table public.reservas_futuras enable row level security;
alter table public.pedidos_online enable row level security;
alter table public.orcamentos enable row level security;
alter table public.orcamento_itens enable row level security;
alter table public.movimentacao_caixa enable row level security;
alter table public.lista_negra enable row level security;
alter table public.clientes enable row level security;

grant usage on schema public to anon, authenticated;
grant select on public.estoque to anon;
grant select, insert, update, delete on public.estoque,
  public.reservas, public.reservas_futuras, public.pedidos_online,
  public.orcamentos, public.orcamento_itens, public.movimentacao_caixa,
  public.lista_negra, public.clientes to authenticated;
grant usage, select on all sequences in schema public to authenticated;

drop policy if exists public_catalog_stock_read on public.estoque;
create policy public_catalog_stock_read on public.estoque for select to anon
  using (true);
drop policy if exists admin_estoque_all on public.estoque;
create policy admin_estoque_all on public.estoque for all to authenticated
  using (true) with check (true);

drop policy if exists admin_reservas_all on public.reservas;
create policy admin_reservas_all on public.reservas for all to authenticated
  using (true) with check (true);
drop policy if exists admin_reservas_futuras_all on public.reservas_futuras;
create policy admin_reservas_futuras_all on public.reservas_futuras for all to authenticated
  using (true) with check (true);
drop policy if exists admin_pedidos_online_all on public.pedidos_online;
create policy admin_pedidos_online_all on public.pedidos_online for all to authenticated
  using (true) with check (true);
drop policy if exists admin_orcamentos_all on public.orcamentos;
create policy admin_orcamentos_all on public.orcamentos for all to authenticated
  using (true) with check (true);
drop policy if exists admin_orcamento_itens_all on public.orcamento_itens;
create policy admin_orcamento_itens_all on public.orcamento_itens for all to authenticated
  using (true) with check (true);
drop policy if exists admin_movimentacao_caixa_all on public.movimentacao_caixa;
create policy admin_movimentacao_caixa_all on public.movimentacao_caixa for all to authenticated
  using (true) with check (true);
drop policy if exists admin_lista_negra_all on public.lista_negra;
create policy admin_lista_negra_all on public.lista_negra for all to authenticated
  using (true) with check (true);
drop policy if exists admin_clientes_all on public.clientes;
create policy admin_clientes_all on public.clientes for all to authenticated
  using (true) with check (true);

commit;
