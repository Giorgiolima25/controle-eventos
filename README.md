# Gestão de Eventos

Aplicação local para cadastro de clientes, reservas, pedidos, orçamentos, estoque e caixa.

## Como abrir

1. Instale o Node.js.
2. Abra esta pasta no terminal e execute `npm install`.
3. Execute `npm run dev` e abra o endereço que o Vite mostrar.

Também é possível usar `ABRIR-APLICATIVO.cmd` no Windows.

## Onde os dados ficam

Os dados operacionais (clientes, reservas, estoque, pedidos, orçamentos e caixa) são carregados do Supabase configurado em `.env.local`. Configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` e crie a conta administrativa no Supabase Auth. O login do sistema usa o e-mail e a senha dessa conta.

Preferências visuais e configurações locais ficam no `localStorage` deste navegador e dispositivo. A senha de confirmação das configurações administrativas começa em `123456` e pode ser alterada depois do login; ela não substitui a senha da conta do Supabase.
