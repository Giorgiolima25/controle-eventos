export const COMPANY_PROFILE_STORAGE_KEY = 'gestao_eventos_company_profile_v2';

export interface CompanyProfile {
  name: string;
  cnpj: string;
  phone: string;
  cep: string;
  address: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
}

export const DEFAULT_COMPANY_PROFILE: CompanyProfile = {
  name: '',
  cnpj: '',
  phone: '',
  cep: '',
  address: '',
  number: '',
  complement: '',
  neighborhood: '',
  city: '',
  state: ''
};

export const formatCompanyDocument = (value: string) => {
  let digits = String(value || '').replace(/\D/g, '').slice(0, 14);
  if (digits.length > 11) {
    digits = digits.replace(/^(\d{2})(\d)/, '$1.$2');
    digits = digits.replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3');
    digits = digits.replace(/\.(\d{3})(\d)/, '.$1/$2');
    digits = digits.replace(/(\d{4})(\d)/, '$1-$2');
    return digits;
  }
  digits = digits.replace(/(\d{3})(\d)/, '$1.$2');
  digits = digits.replace(/(\d{3})(\d)/, '$1.$2');
  digits = digits.replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  return digits;
};

export const formatCompanyPhone = (value: string) => {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits ? `(${digits}` : '';
  const ddd = digits.slice(0, 2);
  const number = digits.slice(2);
  if (number.length <= 4) return `(${ddd}) ${number}`;
  return `(${ddd}) ${number.slice(0, -4)}-${number.slice(-4)}`;
};

export const formatCompanyCep = (value: string) => {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 8);
  return digits.replace(/^(\d{5})(\d)/, '$1-$2');
};

export const getCompanyProfile = (): CompanyProfile => {
  try {
    const saved = localStorage.getItem(COMPANY_PROFILE_STORAGE_KEY);
    const profile = saved ? { ...DEFAULT_COMPANY_PROFILE, ...JSON.parse(saved) } : DEFAULT_COMPANY_PROFILE;
    return {
      ...profile,
      cnpj: formatCompanyDocument(profile.cnpj),
      phone: formatCompanyPhone(profile.phone),
      cep: formatCompanyCep(profile.cep)
    };
  } catch {
    return DEFAULT_COMPANY_PROFILE;
  }
};

export const saveCompanyProfile = (profile: CompanyProfile) => {
  localStorage.setItem(COMPANY_PROFILE_STORAGE_KEY, JSON.stringify({
    ...profile,
    cnpj: formatCompanyDocument(profile.cnpj),
    phone: formatCompanyPhone(profile.phone),
    cep: formatCompanyCep(profile.cep)
  }));
};

export const formatCompanyAddress = (profile: CompanyProfile) =>
  [
    [profile.address, profile.number].filter(Boolean).join(', '),
    profile.complement,
    profile.neighborhood,
    [profile.city, profile.state].filter(Boolean).join(' - '),
    profile.cep ? `CEP ${profile.cep}` : ''
  ].filter(Boolean).join(' - ');

export const escapeCompanyHtml = (value: unknown) => String(value || '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

