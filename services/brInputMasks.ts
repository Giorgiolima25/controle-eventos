export const formatarCpfCnpj = (valor: string) => {
  const numeros = String(valor || '').replace(/\D/g, '').slice(0, 14);

  if (numeros.length <= 11) {
    return numeros
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/^(\d{3})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3-$4');
  }

  return numeros
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/^(\d{2})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3/$4')
    .replace(/^(\d{2})\.(\d{3})\.(\d{3})\/(\d{4})(\d)/, '$1.$2.$3/$4-$5');
};

export const formatarTelefoneBR = (valor: string) => {
  const numeros = String(valor || '').replace(/\D/g, '').slice(0, 11);
  if (numeros.length <= 2) return numeros ? `(${numeros}` : '';

  const ddd = numeros.slice(0, 2);
  const assinante = numeros.slice(2);
  const tamanhoPrefixo = numeros.length > 10 ? 5 : 4;
  if (assinante.length <= tamanhoPrefixo) return `(${ddd}) ${assinante}`;
  return `(${ddd}) ${assinante.slice(0, tamanhoPrefixo)}-${assinante.slice(tamanhoPrefixo)}`;
};

export const contarDigitos = (valor: string) => String(valor || '').replace(/\D/g, '').length;
