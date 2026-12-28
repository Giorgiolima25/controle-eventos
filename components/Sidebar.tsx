import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ActiveUserPresence, Screen } from '../types';
import { PLAN_PLUS_ENABLED } from '../services/plan';
import { getCompanyProfile } from '../services/companyProfile';
interface SidebarProps {
  toolbarContainer: HTMLElement | null;
  activeScreen: Screen;
  onNavigate: (screen: Screen) => void;
  activeUsers?: number;
  activeUserDetails?: ActiveUserPresence[];
  currentPresenceSessionId?: string;
  onLogoutSession?: (sessionId: string) => void;
  onLogout?: () => void;
  onOpenAdmin?: () => void;
}

interface WeatherData {
  temp: number;
  humidity: number;
  windSpeed: number;
  isRain: boolean;
  isDay: boolean; // Nova propriedade para controlar dia/noite vinda da API
}

// Cidades principais para navegação rápida nas setas
const DEFAULT_CITIES = [
  { name: 'Biguaçu, SC', lat: -27.4939, lon: -48.6592 },
  { name: 'Florianópolis, SC', lat: -27.5954, lon: -48.5480 },
  { name: 'São José, SC', lat: -27.6146, lon: -48.6334 },
  { name: 'Palhoça, SC', lat: -27.6458, lon: -48.6701 },
  { name: 'Balneário Camboriú, SC', lat: -26.9926, lon: -48.6346 },
  { name: 'Joinville, SC', lat: -26.3045, lon: -48.8434 },
  { name: 'Blumenau, SC', lat: -26.9194, lon: -49.0661 },
  { name: 'Chapecó, SC', lat: -27.1008, lon: -52.6152 },
  { name: 'Lages, SC', lat: -27.8161, lon: -50.3262 },
  { name: 'Criciúma, SC', lat: -28.6775, lon: -49.3701 }
];

export interface SidebarTheme {
  month: number;
  name: string;
  label: string;
  primary: string;
  secondary: string;
  accent: string;
  text: string;
  badgeBackground: string;
  badgeText: string;
}

const SIDEBAR_THEMES: SidebarTheme[] = [
  { month: 1, name: 'Janeiro Branco', label: 'Saude mental', primary: '#f8fafc', secondary: '#e2e8f0', accent: '#0f172a', text: '#0f172a', badgeBackground: '#ffffff', badgeText: '#111827' },
  { month: 2, name: 'Fevereiro Roxo', label: 'Conscientizacao', primary: '#7c3aed', secondary: '#a855f7', accent: '#f5d0fe', text: '#ffffff', badgeBackground: '#7c3aed', badgeText: '#ffffff' },
  { month: 3, name: 'Marco Lilas', label: 'Saude da mulher', primary: '#9333ea', secondary: '#c084fc', accent: '#f3e8ff', text: '#ffffff', badgeBackground: '#c084fc', badgeText: '#111827' },
  { month: 4, name: 'Abril Azul', label: 'Inclusao e autismo', primary: '#2563eb', secondary: '#38bdf8', accent: '#dbeafe', text: '#ffffff', badgeBackground: '#2563eb', badgeText: '#ffffff' },
  { month: 5, name: 'Maio Amarelo', label: 'Atencao no transito', primary: '#ca8a04', secondary: '#facc15', accent: '#fef3c7', text: '#ffffff', badgeBackground: '#facc15', badgeText: '#111827' },
  { month: 6, name: 'Junho Vermelho', label: 'Doacao de sangue', primary: '#b91c1c', secondary: '#ef4444', accent: '#fee2e2', text: '#ffffff', badgeBackground: '#ef4444', badgeText: '#ffffff' },
  { month: 7, name: 'Julho Amarelo', label: 'Hepatites virais', primary: 'var(--brand-600)', secondary: 'var(--brand-600)', accent: '#fff7ed', text: '#ffffff', badgeBackground: '#facc15', badgeText: '#111827' },
  { month: 8, name: 'Agosto Dourado', label: 'Amamentacao', primary: '#a16207', secondary: '#eab308', accent: '#fef9c3', text: '#ffffff', badgeBackground: '#eab308', badgeText: '#111827' },
  { month: 9, name: 'Setembro Amarelo', label: 'Valorizacao da vida', primary: '#b45309', secondary: '#fbbf24', accent: '#fef3c7', text: '#ffffff', badgeBackground: '#fbbf24', badgeText: '#111827' },
  { month: 10, name: 'Outubro Rosa', label: 'Prevencao', primary: '#be185d', secondary: '#f472b6', accent: '#fce7f3', text: '#ffffff', badgeBackground: '#f472b6', badgeText: '#111827' },
  { month: 11, name: 'Novembro Azul', label: 'Saude do homem', primary: '#1d4ed8', secondary: '#60a5fa', accent: '#dbeafe', text: '#ffffff', badgeBackground: '#1d4ed8', badgeText: '#ffffff' },
  { month: 12, name: 'Dezembro Vermelho', label: 'Conscientizacao', primary: '#b91c1c', secondary: '#f97316', accent: '#ffedd5', text: '#ffffff', badgeBackground: '#ef4444', badgeText: '#ffffff' }
];

const SIDEBAR_BRAND_COLOR = 'var(--brand-600)';
const PAGE_TONE_STORAGE_KEY = 'gestao_eventos_page_tone';
const COMPANY_LOGO_STORAGE_KEY = 'gestao_eventos_empresa_logo_v1';
const BRAND_COLOR_STORAGE_KEY = 'gestao_eventos_brand_color_v1';
const CATALOG_BRAND_COLOR_STORAGE_KEY = 'gestao_eventos_catalog_brand_color_v1';
const PAGE_BACKGROUND_COLOR = '#fdf8f6';
const BRAND_COLOR_OPTIONS = [
  '#B24D2D', '#9A3412', '#9F1239', '#B91C1C', '#854D0E', '#166534',
  '#0F766E', '#0E7490', '#0369A1', '#1D4ED8', '#4338CA', '#6B21A8',
  '#86198F', '#334155', '#1F2937', '#111827',
  '#F97316', '#FACC15', '#14B8A6', '#38BDF8'
];
const getContrastWithWhite = (hex: string) => {
  const values = hex.replace('#', '').match(/.{2}/g)?.map((part) => parseInt(part, 16) / 255) || [0, 0, 0];
  const channels = values.map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  return 1.05 / (luminance + 0.05);
};

const mixColor = (hex: string, other: string, amount: number) => {
  const first = hex.replace('#', '').match(/.{2}/g)?.map((part) => parseInt(part, 16)) || [0, 0, 0];
  const second = other.replace('#', '').match(/.{2}/g)?.map((part) => parseInt(part, 16)) || [0, 0, 0];
  return `#${first.map((value, index) => Math.round(value * (1 - amount) + second[index] * amount).toString(16).padStart(2, '0')).join('')}`;
};

const adjustHexColor = (hex: string, amount: number) => {
  const value = hex.replace('#', '');
  const numeric = parseInt(value, 16);
  const red = Math.max(0, Math.min(255, (numeric >> 16) + amount));
  const green = Math.max(0, Math.min(255, ((numeric >> 8) & 0x00ff) + amount));
  const blue = Math.max(0, Math.min(255, (numeric & 0x0000ff) + amount));

  return `#${((red << 16) | (green << 8) | blue).toString(16).padStart(6, '0')}`;
};

export const getSidebarTheme = () => {
  const currentMonth = new Date().getMonth() + 1;
  return SIDEBAR_THEMES.find(theme => theme.month === currentMonth) || SIDEBAR_THEMES[0];
};

const Sidebar: React.FC<SidebarProps> = ({
  activeScreen,
  onNavigate,
  activeUsers = 0,
  activeUserDetails = [],
  currentPresenceSessionId,
  onLogoutSession,
  onLogout,
  onOpenAdmin,
  toolbarContainer
}) => {
  const currentTheme = getSidebarTheme();
  const [sidebarTone, setSidebarTone] = useState<number>(() => {
    const storedTone = window.localStorage.getItem(PAGE_TONE_STORAGE_KEY);
    return storedTone ? Number(storedTone) : 0;
  });
  const [isToneControlOpen, setIsToneControlOpen] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isCatalogPaletteOpen, setIsCatalogPaletteOpen] = useState(false);
  const [isPalettePlanNoticeOpen, setIsPalettePlanNoticeOpen] = useState(false);
  const [isPlanPlusInfoOpen, setIsPlanPlusInfoOpen] = useState(false);
  const [planContactError, setPlanContactError] = useState('');
  const [catalogBrandColor, setCatalogBrandColor] = useState(() => window.localStorage.getItem(CATALOG_BRAND_COLOR_STORAGE_KEY) || '#B24D2D');
  const [brandColor, setBrandColor] = useState(() => window.localStorage.getItem(BRAND_COLOR_STORAGE_KEY) || '#B24D2D');
  const [isPresenceOpen, setIsPresenceOpen] = useState(false);
  const [companyLogo, setCompanyLogo] = useState(() => window.localStorage.getItem(COMPANY_LOGO_STORAGE_KEY) || '');
  const pageBackgroundColor = adjustHexColor(PAGE_BACKGROUND_COLOR, sidebarTone);
  const controlBorderOpacity = Math.min(0.35, 0.08 + Math.abs(sidebarTone) / 130);
  const menuItems: Array<{ id: Screen | 'NFSE-BIGUACU'; label: string; icon: string; href?: string }> = [
    { id: 'LISTAGEM', label: 'Clientes', icon: 'fa-users' },
    { id: 'RESERVA', label: 'Reservas', icon: 'fa-calendar-check' },
    { id: 'PEDIDOS', label: 'Pedidos', icon: 'fa-rectangle-list' },
    { id: 'ORCAMENTO', label: 'Orçamento', icon: 'fa-file-signature' },
    { id: 'ESTOQUE', label: 'Estoque', icon: 'fa-boxes-stacked' },
    { id: 'CAIXA', label: 'Caixa', icon: 'fa-file-invoice-dollar' },
    {
      id: 'NFSE-BIGUACU',
      label: 'NFSe-Biguaçu',
      icon: 'fa-file-shield',
      href: 'https://nfse-bigua.atende.net/autoatendimento/servicos/nfse?redirected=1'
    }
  ];

  useEffect(() => {
    window.localStorage.setItem(PAGE_TONE_STORAGE_KEY, String(sidebarTone));
    document.documentElement.style.setProperty('--gestao-eventos-page-bg', pageBackgroundColor);
  }, [sidebarTone]);

  useEffect(() => {
    const shades: Record<string, string> = {
      '50': mixColor(brandColor, '#ffffff', 0.96),
      '100': mixColor(brandColor, '#ffffff', 0.88),
      '200': mixColor(brandColor, '#ffffff', 0.72),
      '400': brandColor,
      '500': brandColor,
      '600': brandColor,
      '700': mixColor(brandColor, '#000000', 0.12),
      '800': mixColor(brandColor, '#000000', 0.24),
      '900': mixColor(brandColor, '#000000', 0.38)
    };
    Object.entries(shades).forEach(([shade, color]) => document.documentElement.style.setProperty(`--brand-${shade}`, color));
    document.documentElement.style.setProperty('--brand-300', mixColor(brandColor, '#ffffff', 0.5));
    window.localStorage.setItem(BRAND_COLOR_STORAGE_KEY, brandColor);
  }, [brandColor]);

  useEffect(() => {
    window.localStorage.setItem(CATALOG_BRAND_COLOR_STORAGE_KEY, catalogBrandColor);
  }, [catalogBrandColor]);

  const handleCompanyLogoChange = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      window.alert('Selecione um arquivo de imagem para a logo.');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => window.alert('Não foi possível abrir essa imagem. Tente selecionar outro arquivo.');
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => window.alert('Não foi possível carregar essa imagem. Tente selecionar outro arquivo.');
      image.onload = () => {
        const maxDimension = 512;
        const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext('2d');
        if (!context) {
          window.alert('Não foi possível processar essa imagem.');
          return;
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const optimizedLogo = canvas.toDataURL('image/webp', 0.84);
        try {
          window.localStorage.setItem(COMPANY_LOGO_STORAGE_KEY, optimizedLogo);
          setCompanyLogo(optimizedLogo);
        } catch {
          window.alert('Não foi possível salvar a logo. Escolha uma imagem menor.');
        }
      };
      image.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleContactAboutPlan = () => {
    const digits = String(getCompanyProfile().phone || '').replace(/\D/g, '');
    const phone = digits.startsWith('55') ? digits : digits.length === 10 || digits.length === 11 ? `55${digits}` : '';
    if (!phone) {
      setPlanContactError('Cadastre o telefone da empresa nos dados do administrador para habilitar o contato.');
      return;
    }
    const message = encodeURIComponent('Olá! Gostaria de contratar o Plano Plus.');
    window.open(`https://wa.me/${phone}?text=${message}`, '_blank', 'noopener,noreferrer');
  };

  // Busca o clima baseado na latitude e longitude atuais (incluindo o parâmetro is_day)
  return (
    <div
      className="management-sidebar-content relative w-full h-full flex flex-col p-6 shadow-2xl overflow-y-auto transition-colors duration-700"
      style={{
        background: SIDEBAR_BRAND_COLOR,
        color: '#ffffff'
      }}
    >
      {toolbarContainer && createPortal(<div className="relative z-[90] flex items-center gap-3">
        <div className="relative flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (!PLAN_PLUS_ENABLED) {
                setIsPaletteOpen(false);
                setIsCatalogPaletteOpen(false);
                setIsToneControlOpen(false);
                setIsPalettePlanNoticeOpen(true);
                return;
              }
              setIsPalettePlanNoticeOpen(false);
              setIsPaletteOpen(!isPaletteOpen);
              setIsToneControlOpen(false);
              setIsCatalogPaletteOpen(false);
            }}
            className="w-12 h-12 rounded-xl border border-orange-100 bg-white text-[var(--brand-600)] shadow-sm flex items-center justify-center transition-all hover:scale-105 active:scale-95"
            title={PLAN_PLUS_ENABLED ? 'Escolher paleta de cores' : 'Contrate o Plano Plus para ajustar as cores'}
            aria-label={PLAN_PLUS_ENABLED ? 'Escolher paleta de cores' : 'Paleta bloqueada: contrate o Plano Plus'}
            aria-expanded={isPaletteOpen}
          >
            <i className="fa-solid fa-palette text-sm"></i>
          </button>
          <button
            type="button"
            onClick={() => { setIsToneControlOpen(!isToneControlOpen); setIsPaletteOpen(false); setIsCatalogPaletteOpen(false); }}
            className="w-12 h-12 rounded-xl border border-orange-100 bg-white text-[var(--brand-600)] shadow-sm flex items-center justify-center transition-all hover:scale-105 active:scale-95"
            title="Ajustar cor da barra lateral"
          >
            <i className="fa-solid fa-sliders text-sm"></i>
          </button>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="w-12 h-12 rounded-xl border border-orange-100 bg-white text-[var(--brand-600)] shadow-sm flex items-center justify-center transition-all hover:scale-105 active:scale-95"
            title="Administrador"
          >
            <i className="fa-solid fa-gear text-sm"></i>
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                if (!PLAN_PLUS_ENABLED) {
                  setIsPaletteOpen(false);
                  setIsCatalogPaletteOpen(false);
                  setIsToneControlOpen(false);
                  setIsPalettePlanNoticeOpen(true);
                  return;
                }
                setIsPalettePlanNoticeOpen(false);
                setIsCatalogPaletteOpen(!isCatalogPaletteOpen);
                setIsPaletteOpen(false);
                setIsToneControlOpen(false);
              }}
              className="w-12 h-12 rounded-xl border border-orange-100 bg-white text-[var(--brand-600)] shadow-sm flex items-center justify-center transition-all hover:scale-105 active:scale-95"
              title={PLAN_PLUS_ENABLED ? 'Ajustar cor da página do cliente' : 'Contrate o Plano Plus para ajustar as cores'}
              aria-label={PLAN_PLUS_ENABLED ? 'Ajustar cor da página do cliente' : 'Paleta do catálogo bloqueada: contrate o Plano Plus'}
              aria-expanded={isCatalogPaletteOpen}
            >
              <i className="fa-solid fa-fill-drip text-sm"></i>
            </button>
            {isCatalogPaletteOpen && (
              <div className="absolute left-full top-0 z-[100] ml-3 w-72 rounded-2xl border border-slate-200 bg-white p-4 text-slate-800 shadow-2xl">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-black uppercase tracking-wider">Cores do catálogo</p>
                    <p className="mt-1 text-[10px] text-slate-500">Escolha a cor das barras e dos botões.</p>
                  </div>
                  <button type="button" onClick={() => setIsCatalogPaletteOpen(false)} aria-label="Fechar paleta do catálogo" className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600"><i className="fa-solid fa-xmark text-xs" /></button>
                </div>
                <div className="grid grid-cols-5 gap-2" role="group" aria-label="Cores das barras e dos botões do catálogo">
                  {BRAND_COLOR_OPTIONS.map((color) => {
                    const permitido = getContrastWithWhite(color) >= 4.5;
                    const selecionado = catalogBrandColor.toLocaleLowerCase() === color.toLocaleLowerCase();
                    return (
                      <button
                        key={color}
                        type="button"
                        disabled={!permitido}
                        onClick={() => { setCatalogBrandColor(color); setIsCatalogPaletteOpen(false); }}
                        title={permitido ? `Selecionar cor ${color} para barras e botões` : 'Esta cor não pode ser usada: o texto branco ficaria sem contraste suficiente.'}
                        aria-label={permitido ? `Selecionar cor ${color} para barras e botões` : `Cor ${color} indisponível por baixo contraste`}
                        className={`relative h-8 rounded-lg border-2 transition ${permitido ? 'hover:scale-105' : 'cursor-not-allowed opacity-40 grayscale'} ${selecionado ? 'border-slate-900 ring-2 ring-slate-300' : 'border-slate-200 shadow-sm'}`}
                        style={{ backgroundColor: color }}
                      >
                        {selecionado && <i className="fa-solid fa-check text-xs text-white drop-shadow" />}
                        {!permitido && <i className="fa-solid fa-triangle-exclamation absolute -right-1 -top-1 rounded-full bg-white p-0.5 text-[10px] text-red-600" />}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-2.5 text-[10px] leading-relaxed text-amber-900">
                  <i className="fa-solid fa-triangle-exclamation mt-0.5 text-amber-700" /> Cores claras estão desativadas para manter o texto branco dos botões legível.
                </p>
              </div>
            )}
          </div>
        </div>

        {isToneControlOpen && (
          <div
            className="absolute left-full top-0 z-[100] ml-3 w-44 rounded-2xl border bg-white p-3 text-gray-700"
            style={{
              borderColor: `rgba(178, 77, 45, ${controlBorderOpacity})`,
              boxShadow: `0 18px 36px rgba(0,0,0,${controlBorderOpacity})`
            }}
          >
            <div className="mb-2 flex items-center justify-between text-[10px] font-black uppercase tracking-wider">
              <span>Cor</span>
              <button
                type="button"
                onClick={() => setSidebarTone(0)}
                className="text-[var(--brand-600)] hover:underline"
              >
                Padrão
              </button>
            </div>
            <input
              type="range"
              min="-35"
              max="15"
              value={sidebarTone}
              onChange={(event) => setSidebarTone(Number(event.target.value))}
              className="w-full accent-[var(--brand-600)]"
              aria-label="Clarear ou escurecer a barra lateral"
            />
            <div className="mt-1 flex justify-between text-[9px] font-bold uppercase text-gray-600">
              <span>Escura</span>
              <span>Clara</span>
            </div>
          </div>
        )}
        {isPaletteOpen && (
          <div className="absolute left-full top-0 z-[100] ml-3 w-72 rounded-2xl border border-slate-200 bg-white p-4 text-slate-800 shadow-2xl">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-black uppercase tracking-wider">Paleta do sistema</p>
                <p className="mt-1 text-[10px] text-slate-500">A cor escolhida atualiza os destaques.</p>
              </div>
              <button type="button" onClick={() => setIsPaletteOpen(false)} aria-label="Fechar paleta" className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600"><i className="fa-solid fa-xmark text-xs" /></button>
            </div>
            <div className="grid grid-cols-5 gap-2" role="group" aria-label="Cores da paleta">
              {BRAND_COLOR_OPTIONS.map((color) => {
                const permitido = getContrastWithWhite(color) >= 4.5;
                const selecionado = brandColor.toLocaleLowerCase() === color.toLocaleLowerCase();
                return (
                  <button
                    key={color}
                    type="button"
                    disabled={!permitido}
                    onClick={() => { setBrandColor(color); setIsPaletteOpen(false); }}
                    title={permitido ? `Selecionar ${color}` : 'Esta cor não pode ser usada: o texto branco ficaria sem contraste suficiente.'}
                    aria-label={permitido ? `Selecionar cor ${color}` : `Cor ${color} indisponível por baixo contraste`}
                    className={`relative h-9 rounded-lg border-2 transition ${permitido ? 'hover:scale-105' : 'cursor-not-allowed opacity-35 grayscale'} ${selecionado ? 'border-slate-900 ring-2 ring-slate-300' : 'border-white shadow-sm'}`}
                    style={{ backgroundColor: color }}
                  >
                    {selecionado && <i className="fa-solid fa-check text-xs text-white drop-shadow" />}
                    {!permitido && <i className="fa-solid fa-triangle-exclamation absolute -right-1 -top-1 rounded-full bg-white p-0.5 text-[10px] text-red-600" />}
                  </button>
                );
              })}
            </div>
            <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-2.5 text-[10px] leading-relaxed text-amber-900">
              <i className="fa-solid fa-triangle-exclamation mt-0.5 text-amber-700" /> As cores marcadas estão desativadas porque não oferecem contraste suficiente para manter o texto legível.
            </p>
          </div>
        )}
        {isPalettePlanNoticeOpen && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm" onClick={() => setIsPalettePlanNoticeOpen(false)}>
            <section role="alertdialog" aria-modal="true" aria-labelledby="paleta-plano-plus-titulo" className="w-full max-w-sm rounded-3xl bg-white p-7 text-center text-slate-800 shadow-2xl" onClick={(event) => event.stopPropagation()}>
              <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-rose-50 text-xl text-rose-600"><i className="fa-solid fa-lock" /></span>
              <h2 id="paleta-plano-plus-titulo" className="text-lg font-black">Contrate o Plano Plus para ajustar as cores</h2>
              <p className="mt-2 text-sm text-slate-500">Os ajustes de cores do painel e do catálogo estão disponíveis no Plano Plus.</p>
              <button type="button" autoFocus onClick={() => setIsPalettePlanNoticeOpen(false)} className="mt-6 w-full rounded-xl bg-[var(--brand-600)] px-4 py-3 text-sm font-bold text-white shadow-sm hover:brightness-95">Entendi</button>
            </section>
          </div>
        )}
      </div>

      , toolbarContainer)}

      {/* Cabeçalho / Logo */}
      <div className="management-sidebar-brand mb-0 mt-4 text-center">
        <button type="button" onClick={() => { setPlanContactError(''); setIsPlanPlusInfoOpen(true); }} title="Ver informações do Plano Plus" aria-label="Ver informações do Plano Plus" className="mx-auto mb-3 flex w-fit -translate-y-4 items-center justify-center gap-2.5 rounded-full border border-white/15 bg-black/20 px-4 py-2 shadow-[0_6px_18px_rgba(0,0,0,0.28)] backdrop-blur-sm transition hover:bg-black/30 focus:outline-none focus:ring-2 focus:ring-white/70">
          <strong className="bg-gradient-to-b from-[#FFE878] via-[#D4AF37] to-[#9A6800] bg-clip-text text-sm font-black uppercase tracking-wider text-transparent drop-shadow-sm">
            Plano Plus
          </strong>
          <span
            className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-[#292929] to-[#080808] shadow-[0_2px_5px_rgba(0,0,0,0.35)]"
            title={PLAN_PLUS_ENABLED ? 'Plano Plus ativo' : 'Plano Plus desativado'}
            aria-label={PLAN_PLUS_ENABLED ? 'Plano Plus ativo' : 'Plano Plus desativado'}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M13.2 2.8 4.9 13.1c-.5.6-.1 1.5.7 1.5h6.1l-.8 6.1c-.1.9 1 1.3 1.6.6l7.1-10.2c.4-.6 0-1.4-.7-1.4h-5.4l1.3-6.1c.2-.9-1-1.4-1.6-.8Z" fill={PLAN_PLUS_ENABLED ? '#76FF03' : '#e11d48'}/>
            </svg>
          </span>
        </button>
        <div className="relative mb-3 inline-flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPresenceOpen(!isPresenceOpen)}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-white/95 px-3 py-1.5 text-[9px] font-black uppercase tracking-widest text-[var(--brand-600)] shadow-sm transition-all hover:bg-white active:scale-95"
            title="Ver dispositivos conectados"
          >
            <span className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.18)]"></span>
            <span>{activeUsers || 0} {activeUsers === 1 ? 'usuario online' : 'usuarios online'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (window.confirm('Deseja sair do sistema?')) onLogout?.();
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-red-50 px-3 py-1.5 text-[9px] font-black uppercase tracking-widest text-red-600 shadow-sm transition-all hover:bg-red-600 hover:text-white active:scale-95"
            title="Sair do sistema"
            aria-label="Sair do sistema"
          >
            <i className="fa-solid fa-right-from-bracket"></i>
            <span>Sair</span>
          </button>

          {isPresenceOpen && (
            <div className="absolute left-1/2 top-full z-30 mt-2 w-56 -translate-x-1/2 rounded-2xl bg-white p-3 text-left text-gray-800 shadow-xl border border-orange-100">
              <p className="mb-2 text-[9px] font-black uppercase tracking-widest text-gray-600">Conectados agora</p>
              <div className="space-y-2">
                {activeUserDetails.length > 0 ? (
                  activeUserDetails.map((user, index) => (
                    <div key={`${user.sessionId}-${index}`} className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 px-3 py-2">
                      <div className="flex items-center gap-2">
                        <i className={`fa-solid ${user.device === 'Celular' ? 'fa-mobile-screen-button' : 'fa-desktop'} text-[var(--brand-600)] text-xs`}></i>
                        <div>
                          <p className="text-[10px] font-black uppercase leading-tight">{user.device}</p>
                          <p className="text-[9px] font-bold uppercase text-gray-600 leading-tight">{user.platform}</p>
                          {user.city && (
                            <p className="text-[9px] font-bold uppercase text-gray-600 leading-tight">
                              <i className="fa-solid fa-location-dot mr-1 text-[8px]"></i>{user.city}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
                        <button
                          type="button"
                          onClick={() => onLogoutSession?.(user.sessionId)}
                          className="w-7 h-7 rounded-full bg-red-50 text-red-500 flex items-center justify-center transition-all hover:bg-red-500 hover:text-white active:scale-95"
                          title={user.sessionId === currentPresenceSessionId ? 'Deslogar esta sessao' : 'Deslogar esta pessoa'}
                        >
                          <i className="fa-solid fa-right-from-bracket text-[10px]"></i>
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="py-3 text-center text-[10px] font-black uppercase tracking-widest text-gray-600">Nenhuma sessao ativa.</p>
                )}
              </div>
            </div>
          )}
        </div>
        <div className="management-sidebar-social mb-5 flex items-center justify-center gap-3">
          <label className="group relative flex h-20 w-20 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-white/80 bg-white text-3xl text-[var(--brand-600)] shadow-md transition hover:scale-105" title={companyLogo ? 'Trocar logo da empresa' : 'Adicionar logo da empresa'}>
            <input type="file" accept="image/*" className="sr-only" aria-label="Adicionar ou trocar logo da empresa" onChange={(event) => {
              handleCompanyLogoChange(event.currentTarget.files?.[0]);
              event.currentTarget.value = '';
            }} />
            {companyLogo ? (
              <img src={companyLogo} alt="Logo da empresa" className="h-full w-full object-contain p-1" />
            ) : (
              <i className="fa-solid fa-image" aria-hidden="true" />
            )}
            <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-xs font-black uppercase tracking-wide text-white opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
              {companyLogo ? 'Trocar' : 'Adicionar'}
            </span>
          </label>
        </div>
      </div>

      

      {/* Menu de Navegação */}
      <nav className="management-sidebar-nav flex-1 space-y-2">
        {menuItems.map((item) => (
          <button
            key={item.id}
            onClick={() => {
              if (item.href) {
                window.open(item.href, '_blank', 'noopener,noreferrer');
                return;
              }

              onNavigate(item.id);
            }}
            className={`w-full flex items-center gap-4 px-6 py-4 rounded-2xl font-bold transition-all duration-300 transform-gpu hover:scale-110 hover:-translate-y-2 hover:shadow-[0_18px_35px_rgba(0,0,0,0.32)] active:scale-[0.98] ${
              activeScreen === item.id 
                ? 'bg-white shadow-xl scale-[1.05]' 
                : 'hover:bg-white/10 text-white/80'
            }`}
            style={activeScreen === item.id ? { color: SIDEBAR_BRAND_COLOR } : undefined}
          >
            <i className={`fa-solid ${item.icon} text-lg w-6 text-center`}></i>
            <span className="text-sm tracking-wide uppercase">{item.label}</span>
          </button>
        ))}

      </nav>

      {isPlanPlusInfoOpen && createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm" onClick={() => setIsPlanPlusInfoOpen(false)}>
          <section role="dialog" aria-modal="true" aria-labelledby="plano-plus-info-titulo" className="relative w-full max-w-sm rounded-3xl bg-white p-7 text-center text-slate-800 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <button type="button" onClick={() => setIsPlanPlusInfoOpen(false)} aria-label="Fechar" className="absolute right-5 top-5 grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"><i className="fa-solid fa-xmark" /></button>
            <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-rose-50 text-2xl text-rose-600"><i className="fa-solid fa-bolt" /></span>
            <h2 id="plano-plus-info-titulo" className="text-xl font-black">Contrate o Modo Plus</h2>
            <p className="mt-2 text-sm text-slate-500">Fale conosco para conhecer e contratar os recursos do Plano Plus.</p>
            {planContactError && <p role="alert" className="mt-3 rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">{planContactError}</p>}
            <button type="button" autoFocus onClick={handleContactAboutPlan} className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-green-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-green-700">
              <i className="fa-regular fa-comment-dots" /> Fale conosco
            </button>
          </section>
        </div>,
        document.body
      )}


    </div>
  );
};

export default Sidebar;





