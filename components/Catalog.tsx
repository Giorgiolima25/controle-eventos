import React, { useEffect, useState } from 'react';
import { db } from '../services/supabaseClient';
import { contarDigitos, formatarCpfCnpj, formatarTelefoneBR } from '../services/brInputMasks';

const CATALOG_BRAND_COLOR_STORAGE_KEY = 'gestao_eventos_catalog_brand_color_v1';
const COMPANY_LOGO_STORAGE_KEY = 'gestao_eventos_empresa_logo_v1';
const DEFAULT_COMPANY_LOGO = '/sua%20logo.png';

const mixCatalogThemeColor = (hex: string, other: string, amount: number) => {
  const first = hex.replace('#', '').match(/.{2}/g)?.map((part) => parseInt(part, 16)) || [0, 0, 0];
  const second = other.replace('#', '').match(/.{2}/g)?.map((part) => parseInt(part, 16)) || [0, 0, 0];
  return `#${first.map((value, index) => Math.round(value * (1 - amount) + second[index] * amount).toString(16).padStart(2, '0')).join('')}`;
};

const Catalog: React.FC = () => {
  const [estoque, setEstoque] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState('');
  const [carrinho, setCarrinho] = useState<{ [key: string]: number }>({});
  const [quantidadesEscolhidas, setQuantidadesEscolhidas] = useState<{ [key: string]: number }>({});
  const [categoriaAtiva, setCategoriaAtiva] = useState('Todos os produtos');
  const [mostrarCarrinho, setMostrarCarrinho] = useState(false);
  const [mostrarPedidoCliente, setMostrarPedidoCliente] = useState(false);
  const [mostrarModalConfirma, setMostrarModalConfirma] = useState(false);
  const [ajusteCarrinhoPendente, setAjusteCarrinhoPendente] = useState<{ item: any; quantidadeAtual: number; quantidadeNova: number; disponivel: number } | null>(null);
  
  // --- ESTADOS DE LOGIN ---
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [nomeCliente, setNomeCliente] = useState('');
  const [identificacaoCliente, setIdentificacaoCliente] = useState('');
  const [verificandoAcesso, setVerificandoAcesso] = useState(false);
  const [clienteEncontrado, setClienteEncontrado] = useState<any>(null);
  const [mensagemBuscaCliente, setMensagemBuscaCliente] = useState('');
  const [pedidosOnlineDoCliente, setPedidosOnlineDoCliente] = useState<any[]>([]);
  const [reservasAtivasDoCliente, setReservasAtivasDoCliente] = useState<any[]>([]);
  const [verificandoPedidoCliente, setVerificandoPedidoCliente] = useState(false);
  const [pedidoClienteCarregado, setPedidoClienteCarregado] = useState(false);
  
  // NOVO ESTADO: Controle se o login falhou (usuário não encontrado)
  const [usuarioNaoEncontrado, setUsuarioNaoEncontrado] = useState(false);

  // --- ESTADOS DO CADASTRO ---
  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [regNome, setRegNome] = useState('');
  const [regTelefone, setRegTelefone] = useState('');
  const [regDocumento, setRegDocumento] = useState('');
  const [regEndereco, setRegEndereco] = useState('');
  const [regCep, setRegCep] = useState('');
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [mensagemCep, setMensagemCep] = useState('');
  const [regNumero, setRegNumero] = useState('');
  const [regComplemento, setRegComplemento] = useState('');
  const [regBairro, setRegBairro] = useState('');
  const [regMunicipio, setRegMunicipio] = useState('Biguaçu'); 
  const [regIdPersonalizado, setRegIdPersonalizado] = useState('');
  const [registering, setRegistering] = useState(false);

  const buscarEnderecoPorCep = async (cepFormatado: string) => {
    const cep = cepFormatado.replace(/\D/g, '');
    if (cep.length !== 8) return;

    setBuscandoCep(true);
    setMensagemCep('Buscando endereço...');
    try {
      const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      if (!response.ok) throw new Error('Não foi possível consultar o CEP.');
      const endereco = await response.json();
      if (endereco.erro) throw new Error('CEP não encontrado.');

      if (endereco.logradouro) setRegEndereco(String(endereco.logradouro).toLocaleUpperCase('pt-BR'));
      if (endereco.bairro) setRegBairro(String(endereco.bairro).toLocaleUpperCase('pt-BR'));
      if (endereco.localidade) setRegMunicipio(String(endereco.localidade).toLocaleUpperCase('pt-BR'));
      setMensagemCep('Endereço preenchido pelo CEP.');
    } catch (error: any) {
      setMensagemCep(error?.message || 'Não foi possível buscar o CEP. Você pode preencher o endereço manualmente.');
    } finally {
      setBuscandoCep(false);
    }
  };

  // --- AJUSTE AQUI: NOVOS ESTADOS PARA AS DATAS ---
  const [dataReserva, setDataReserva] = useState(''); // Estado para a data da reserva
  const [dataDevolucao, setDataDevolucao] = useState('');
  const [reservasSistema, setReservasSistema] = useState<any[]>([]);
  const [verificandoDisponibilidade, setVerificandoDisponibilidade] = useState(false);
  const [erroConsultaDisponibilidade, setErroConsultaDisponibilidade] = useState('');
  const [logoEmpresa, setLogoEmpresa] = useState(() => window.localStorage.getItem(COMPANY_LOGO_STORAGE_KEY) || DEFAULT_COMPANY_LOGO);
  const dataHoje = new Date().toISOString().split('T')[0];

  useEffect(() => {
    const aplicarCorCatalogo = (cor: string) => {
      if (!/^#[0-9a-f]{6}$/i.test(cor)) return;
      const tons: Record<string, string> = {
        '50': mixCatalogThemeColor(cor, '#ffffff', 0.96),
        '100': mixCatalogThemeColor(cor, '#ffffff', 0.88),
        '200': mixCatalogThemeColor(cor, '#ffffff', 0.72),
        '300': mixCatalogThemeColor(cor, '#ffffff', 0.5),
        '400': cor,
        '500': cor,
        '600': cor,
        '700': mixCatalogThemeColor(cor, '#000000', 0.12),
        '800': mixCatalogThemeColor(cor, '#000000', 0.24),
        '900': mixCatalogThemeColor(cor, '#000000', 0.38)
      };
      Object.entries(tons).forEach(([tom, corDaEscala]) => document.documentElement.style.setProperty(`--brand-${tom}`, corDaEscala));
    };
    aplicarCorCatalogo(window.localStorage.getItem(CATALOG_BRAND_COLOR_STORAGE_KEY) || '#B24D2D');
    const sincronizarCor = (event: StorageEvent) => {
      if (event.key === CATALOG_BRAND_COLOR_STORAGE_KEY && event.newValue) aplicarCorCatalogo(event.newValue);
    };
    window.addEventListener('storage', sincronizarCor);
    return () => window.removeEventListener('storage', sincronizarCor);
  }, []);

  useEffect(() => {
    const sincronizarLogo = (event: StorageEvent) => {
      if (event.key === COMPANY_LOGO_STORAGE_KEY) setLogoEmpresa(event.newValue || DEFAULT_COMPANY_LOGO);
    };
    window.addEventListener('storage', sincronizarLogo);
    return () => window.removeEventListener('storage', sincronizarLogo);
  }, []);

  const fetchCatalog = async (mostrarCarregamento = true) => {
    try {
      if (mostrarCarregamento) setLoading(true);
      const { data, error } = await db
        .from('estoque')
        .select('*')
        .order('item');
      if (error) throw error;
      setEstoque(data || []);
    } catch (err: any) {
      console.error("Erro ao carregar catálogo:", err.message);
    } finally {
      if (mostrarCarregamento) setLoading(false);
    }
  };

  const fetchPedidosDoCliente = async (mostrarCarregamento = false) => {
    if (!isLoggedIn) return;
    if (mostrarCarregamento) setVerificandoPedidoCliente(true);
    try {
      const [resOnline, resReservas, resFuturas, resEstoque] = await Promise.all([
        db.from('pedidos_online').select('*'),
        db.from('reservas').select('*'),
        db.from('reservas_futuras').select('*'),
        db.from('estoque').select('*')
      ]);
      if (resOnline.error) throw resOnline.error;
      if (resReservas.error) throw resReservas.error;
      if (resFuturas.error) throw resFuturas.error;
      if (resEstoque.error) throw resEstoque.error;

      const idCliente = String(clienteEncontrado?.id || '');
      const identificadores = [
        identificacaoCliente,
        clienteEncontrado?.['identificação'],
        clienteEncontrado?.identificacao,
        clienteEncontrado?.documento,
        clienteEncontrado?.telefone
      ].map((valor) => String(valor || '').replace(/\D/g, '')).filter(Boolean);
      const nomeNormalizado = String(clienteEncontrado?.cliente || nomeCliente || '').trim().toLocaleLowerCase('pt-BR');
      const onlineDoCliente = (resOnline.data || []).filter((pedido: any) => {
        if (idCliente && pedido.cliente_id && String(pedido.cliente_id) === idCliente) return true;
        const documentosPedido = [pedido.cliente_whatsapp, pedido.cliente_telefone].map((valor) => String(valor || '').replace(/\D/g, ''));
        if (identificadores.some((valor) => documentosPedido.includes(valor))) return true;
        return !pedido.cliente_id && String(pedido.cliente_nome || '').trim().toLocaleLowerCase('pt-BR') === nomeNormalizado;
      });
      const statusEncerrados = ['finalizado', 'cancelado', 'cancelada', 'excluido', 'excluida'];
      const reservasDoCliente = (resReservas.data || []).filter((reserva: any) =>
        idCliente && String(reserva.cliente_id || '') === idCliente &&
        !statusEncerrados.includes(String(reserva.status || '').trim().toLocaleLowerCase('pt-BR'))
      );
      const futurasDoCliente = (resFuturas.data || [])
        .filter((reserva: any) => idCliente && String(reserva.cliente_id || '') === idCliente)
        .map((reserva: any) => ({
          ...reserva,
          item: reserva.item || (resEstoque.data || []).find((produto: any) => String(produto.id) === String(reserva.item_id))?.item || 'Produto'
        }));

      setPedidosOnlineDoCliente(onlineDoCliente);
      setReservasAtivasDoCliente([...reservasDoCliente, ...futurasDoCliente]);
      setPedidoClienteCarregado(true);
    } catch (error) {
      console.error('Erro ao consultar os pedidos do cliente:', error);
      setPedidosOnlineDoCliente([]);
      setReservasAtivasDoCliente([]);
      setPedidoClienteCarregado(true);
    } finally {
      if (mostrarCarregamento) setVerificandoPedidoCliente(false);
    }
  };

  useEffect(() => {
    if (!isLoggedIn) return;
    fetchCatalog();
    setPedidoClienteCarregado(false);
    setVerificandoPedidoCliente(true);
    fetchPedidosDoCliente(true);
    const atualizarCatalogo = (event?: StorageEvent) => {
      if (event?.key && event.key !== 'gestao_eventos_dados_v1') return;
      if (document.visibilityState === 'visible') {
        fetchCatalog(false);
        fetchPedidosDoCliente(false);
      }
    };
    const intervalo = setInterval(() => atualizarCatalogo(), 5000);
    window.addEventListener('storage', atualizarCatalogo);
    window.addEventListener('focus', atualizarCatalogo);
    document.addEventListener('visibilitychange', atualizarCatalogo);
    return () => {
      clearInterval(intervalo);
      window.removeEventListener('storage', atualizarCatalogo);
      window.removeEventListener('focus', atualizarCatalogo);
      document.removeEventListener('visibilitychange', atualizarCatalogo);
    };
  }, [isLoggedIn, clienteEncontrado?.id, identificacaoCliente]);

  useEffect(() => {
    if (!mostrarModalConfirma) return;
    let ativo = true;
    const carregarReservasParaConsulta = async () => {
      setVerificandoDisponibilidade(true);
      setErroConsultaDisponibilidade('');
      try {
        const [reservasAtivas, reservasFuturas] = await Promise.all([
          db.from('reservas').select('*'),
          db.from('reservas_futuras').select('*')
        ]);
        if (reservasAtivas.error) throw reservasAtivas.error;
        if (reservasFuturas.error) throw reservasFuturas.error;
        const futurasNormalizadas = (reservasFuturas.data || []).map((reserva: any) => ({
          ...reserva,
          item: reserva.item || estoque.find((produto) => String(produto.id) === String(reserva.item_id))?.item
        }));
        if (ativo) setReservasSistema([...(reservasAtivas.data || []), ...futurasNormalizadas]);
      } catch (error: any) {
        if (ativo) setErroConsultaDisponibilidade(error?.message || 'Não foi possível consultar as reservas.');
      } finally {
        if (ativo) setVerificandoDisponibilidade(false);
      }
    };
    carregarReservasParaConsulta();
    return () => { ativo = false; };
  }, [mostrarModalConfirma]);

  useEffect(() => {
    if (isLoggedIn || showRegisterForm) return;
    const documento = identificacaoCliente.replace(/\D/g, '');
    if (![11, 14].includes(documento.length)) {
      setClienteEncontrado(null);
      setMensagemBuscaCliente('');
      setUsuarioNaoEncontrado(false);
      return;
    }

    let ativo = true;
    const timer = window.setTimeout(async () => {
      setVerificandoAcesso(true);
      setMensagemBuscaCliente('Localizando seu cadastro...');
      try {
        const { data, error } = await db.from('clientes').select('*');
        if (error) throw error;
        const cadastro = (data || []).find((item: any) => String(item['identificação'] || '').replace(/\D/g, '') === documento);
        if (!ativo) return;

        if (cadastro) {
          setClienteEncontrado(cadastro);
          setNomeCliente(String(cadastro.cliente || ''));
          setUsuarioNaoEncontrado(false);
          setMensagemBuscaCliente('Cadastro localizado. Confira seu nome e entre no catálogo.');
        } else {
          setClienteEncontrado(null);
          setNomeCliente('');
          setUsuarioNaoEncontrado(true);
          setMensagemBuscaCliente('Não encontrei cadastro para este documento.');
        }
      } catch {
        if (ativo) {
          setClienteEncontrado(null);
          setMensagemBuscaCliente('Não foi possível consultar o cadastro. Tente novamente.');
        }
      } finally {
        if (ativo) setVerificandoAcesso(false);
      }
    }, 350);

    return () => {
      ativo = false;
      window.clearTimeout(timer);
    };
  }, [identificacaoCliente, isLoggedIn, showRegisterForm]);

  // --- LÓGICA PARA SUGERIR O PRÓXIMO ID (CORRIGIDA) ---
  useEffect(() => {
    if (showRegisterForm) {
        const fetchNextId = async () => {
            const { data } = await db.from('clientes').select('*');
            if (data && data.length > 0) {
                const ids = data
                    .map(d => parseInt(String(d['id-client'] || d.id || ''), 10))
                    .filter(n => !isNaN(n));
                const maxId = ids.length > 0 ? Math.max(...ids) : 99;
                setRegIdPersonalizado(String(maxId + 1));
            } else {
                setRegIdPersonalizado('100'); 
            }
        };
        fetchNextId();
    }
  }, [showRegisterForm]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (![11, 14].includes(contarDigitos(identificacaoCliente))) {
      alert('Digite um CPF com 11 dígitos ou CNPJ com 14 dígitos.');
      return;
    }
    if (!clienteEncontrado) {
      setUsuarioNaoEncontrado(true);
      setMensagemBuscaCliente('Não encontrei cadastro para este documento. Faça seu cadastro para continuar.');
      return;
    }
    setNomeCliente(String(clienteEncontrado.cliente || ''));
    setIsLoggedIn(true);
  };

  // --- CADASTRO LOCAL ---
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regNome.includes(' ')) return alert("Por favor, digite Nome e Sobrenome.");
    if (![10, 11].includes(contarDigitos(regTelefone))) return alert('Digite um telefone com DDD e 10 ou 11 dígitos.');
    if (![11, 14].includes(contarDigitos(regDocumento))) return alert('Digite um CPF com 11 dígitos ou CNPJ com 14 dígitos.');
    
    setRegistering(true);
    try {
        const { data, error } = await db.from('clientes').insert([{
            cliente: regNome.toUpperCase(),
            telefone: regTelefone,
            'identificação': regDocumento, 
            cep: regCep.replace(/\D/g, ''),
            endereco: regEndereco.toUpperCase(),
            numero: regNumero.trim().toUpperCase(),
            complemento: regComplemento.trim().toUpperCase(),
            bairro: regBairro.toUpperCase(),
            municipio: regMunicipio.toUpperCase(),
            'id-client': regIdPersonalizado, 
            lista_negra: false
        }]).select('*');

        if (error) throw error;

        setClienteEncontrado(data?.[0] || null);
        alert('Cadastro realizado com sucesso! Entrando...');
        
        setNomeCliente(regNome);
        setIdentificacaoCliente(regDocumento);
        setIsLoggedIn(true);
        setShowRegisterForm(false);

    } catch (err: any) {
        console.error(err);
        alert("Erro ao cadastrar. Verifique se o CPF ou ID já existem.");
    } finally {
        setRegistering(false);
    }
  };

  const handleLogout = () => {
    setCarrinho({});
    setNomeCliente('');
    setIdentificacaoCliente('');
    setIsLoggedIn(false);
    setUsuarioNaoEncontrado(false);
    setPedidosOnlineDoCliente([]);
    setReservasAtivasDoCliente([]);
    setPedidoClienteCarregado(false);
  };

  const alterarQuantidade = (nomeItem: string, delta: number, max: number) => {
    setCarrinho(prev => {
      const novaQtde = (prev[nomeItem] || 0) + delta;
      if (novaQtde <= 0) {
        const novoCarrinho = { ...prev };
        delete novoCarrinho[nomeItem];
        return novoCarrinho;
      }
      return { ...prev, [nomeItem]: Math.min(novaQtde, max) };
    });
  };

  const alterarQuantidadeEscolhida = (nomeItem: string, delta: number, max: number) => {
    setQuantidadesEscolhidas((previous) => ({
      ...previous,
      [nomeItem]: Math.max(1, Math.min(max || 1, (previous[nomeItem] || 1) + delta))
    }));
  };

  const adicionarAoCarrinho = (nomeItem: string, quantidade: number, max: number) => {
    const unidades = Math.max(1, Math.min(max, quantidade));
    setCarrinho((previous) => ({
      ...previous,
      [nomeItem]: Math.min(max, (previous[nomeItem] || 0) + unidades)
    }));
  };

  const solicitarAjusteCarrinho = (item: any, delta: number, disponivel: number) => {
    const quantidadeAtual = Number(carrinho[item.item] || 0);
    const quantidadeNova = Math.max(0, Math.min(disponivel, quantidadeAtual + delta));
    if (quantidadeNova === quantidadeAtual) return;
    setAjusteCarrinhoPendente({ item, quantidadeAtual, quantidadeNova, disponivel });
  };

  const alterarQuantidadeAjustePendente = (delta: number) => {
    setAjusteCarrinhoPendente((pendente) => {
      if (!pendente) return null;
      return {
        ...pendente,
        quantidadeNova: Math.max(0, Math.min(pendente.disponivel, pendente.quantidadeNova + delta))
      };
    });
  };

  const definirQuantidadeAjustePendente = (valor: string) => {
    const quantidade = Number(valor);
    if (!Number.isFinite(quantidade)) return;
    setAjusteCarrinhoPendente((pendente) => pendente
      ? { ...pendente, quantidadeNova: Math.max(0, Math.min(pendente.disponivel, Math.floor(quantidade))) }
      : null);
  };

  const confirmarAjusteCarrinho = () => {
    if (!ajusteCarrinhoPendente) return;
    const delta = ajusteCarrinhoPendente.quantidadeNova - ajusteCarrinhoPendente.quantidadeAtual;
    alterarQuantidade(ajusteCarrinhoPendente.item.item, delta, ajusteCarrinhoPendente.disponivel);
    setAjusteCarrinhoPendente(null);
  };

  const obterCategoria = (item: any) => {
    const categoriaSalva = item.categoria || item.grupo || item.tipo;
    if (categoriaSalva) return String(categoriaSalva);
    const nome = String(item.item || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
    if (/brinquedo|trampolim|cama elastica|escorregador|piscina de bolinha/.test(nome)) return 'Brinquedos';
    if (/cadeira/.test(nome)) return 'Cadeiras';
    if (/louca|prato|copo|taca|talher|travessa/.test(nome)) return 'Louças';
    if (/mesa/.test(nome)) return 'Mesas';
    if (/tenda/.test(nome)) return 'Tendas';
    if (/toalha/.test(nome)) return 'Toalhas';
    return 'Outros';
  };
  const categorias = [...new Set(estoque.map(obterCategoria))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const itensFiltrados = estoque.filter(item => {
    const correspondeBusca = String(item.item || '').toLocaleLowerCase('pt-BR').includes(busca.toLocaleLowerCase('pt-BR'));
    const correspondeCategoria = categoriaAtiva === 'Todos os produtos' || obterCategoria(item) === categoriaAtiva;
    return correspondeBusca && correspondeCategoria;
  });

  const resumoCarrinho = estoque.filter(item => carrinho[item.item]);
  const totalItens = Object.values(carrinho).reduce((a, b) => a + b, 0);
  const totalCarrinho = resumoCarrinho.reduce((total, item) => total + Number(item.preco || 0) * Number(carrinho[item.item] || 0), 0);
  const formatarMoeda = (valor: number) => valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const formatarDataPedidoCliente = (valor: string) => {
    const data = String(valor || '').slice(0, 10);
    const partes = data.split('-');
    return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : 'A definir';
  };
  const temPedidoEmAndamento = pedidoClienteCarregado && (pedidosOnlineDoCliente.length > 0 || reservasAtivasDoCliente.length > 0);

  const normalizarNomeProduto = (valor: string) => String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('pt-BR');
  const obterLimiteTotalEstoque = (produto: any) => {
    const totalInformado = Number(produto.quantidade_total ?? produto.total ?? 0);
    if (totalInformado > 0) return Math.floor(totalInformado);
    return Math.max(0, Number(produto.disponivel || 0) + Number(produto.reservado || 0) + Number(produto.alugado || 0));
  };
  const intervaloDatasValido = Boolean(dataReserva && (!dataDevolucao || dataDevolucao >= dataReserva));
  const dataFimConsulta = dataDevolucao || dataReserva;
  const disponibilidadeDaSelecao = intervaloDatasValido
    ? resumoCarrinho.map((produto) => {
        const totalFisico = obterLimiteTotalEstoque(produto);
        const nomeNormalizado = normalizarNomeProduto(produto.item);
        const quantidadeOcupadaNoPeriodo = reservasSistema
          .filter((reserva) => {
            const status = String(reserva.status || '').trim().toLocaleLowerCase('pt-BR');
            if (['finalizado', 'cancelado', 'cancelada', 'excluido', 'excluida'].includes(status)) return false;
            if (normalizarNomeProduto(reserva.item) !== nomeNormalizado) return false;
            const inicioReserva = String(reserva.data_evento || '').slice(0, 10);
            const fimReserva = String(reserva.data_devolucao || reserva.data_evento || '').slice(0, 10);
            return Boolean(inicioReserva && fimReserva && inicioReserva <= dataFimConsulta && fimReserva >= dataReserva);
          })
          .reduce((total, reserva) => total + Math.max(0, Number(reserva.quantidade || 0)), 0);
        const disponivelNoPeriodo = Math.max(0, totalFisico - quantidadeOcupadaNoPeriodo);
        const quantidadeSolicitada = Number(carrinho[produto.item] || 0);
        return { item: produto.item, quantidadeSolicitada, disponivelNoPeriodo, suficiente: disponivelNoPeriodo >= quantidadeSolicitada };
      })
    : [];
  const itensSemDisponibilidade = disponibilidadeDaSelecao.filter((item) => !item.suficiente);
  const consultaDisponibilidadePronta = intervaloDatasValido && !verificandoDisponibilidade && !erroConsultaDisponibilidade;

  const confirmarPedidoFinal = async () => {
    // --- AJUSTE NA VALIDAÇÃO ---
    if (!dataReserva || !dataDevolucao || dataDevolucao < dataReserva || !consultaDisponibilidadePronta || itensSemDisponibilidade.length > 0) return;

    const itensTexto = resumoCarrinho
      .map(item => `${carrinho[item.item]}x ${item.item}`)
      .join(', ');
    
    try {
        const { error } = await db.from('pedidos_online').insert([{
            cliente_id: clienteEncontrado?.id || null,
            cliente_nome: nomeCliente,
            cliente_whatsapp: identificacaoCliente, 
            cliente_telefone: clienteEncontrado?.telefone || '',
            itens_texto: itensTexto,
            data_reserva: dataReserva, // Enviando a nova data
            data_devolucao: dataDevolucao 
        }]);

        if (error) throw error;

        setMostrarModalConfirma(false);
        setCarrinho({});
        setDataReserva('');
        setDataDevolucao('');
        await fetchPedidosDoCliente(true);
    } catch (err: any) {
        console.error("Erro ao registrar pedido:", err.message);
        alert("Erro ao enviar pedido. Tente novamente.");
    }
  };

  // --- TELA DE LOGIN E CADASTRO ---
  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-[#fafafa] flex items-center justify-center px-4 py-8 text-gray-900 w-full overflow-hidden">
        <div className={`w-full bg-white rounded-[32px] p-8 shadow-2xl transition-all duration-500 ${showRegisterForm ? 'max-w-2xl' : 'max-w-sm text-center'}`}>
          
          <div className="text-center mb-6">
             <h1 className="text-3xl font-black uppercase italic tracking-tighter mb-1 leading-none mt-2">
                Catálogo <span className="text-[var(--brand-600)]">de produtos</span>
             </h1>
             <p className="text-gray-600 text-[10px] font-bold uppercase tracking-widest">Agilize o seu pedido</p>
          </div>

          {showRegisterForm ? (
            // --- FORMULÁRIO DE CADASTRO ---
            <form onSubmit={handleRegister} className="flex flex-col gap-4 animate-in fade-in slide-in-from-right duration-300 text-left">
                <h2 className="text-[var(--brand-600)] font-black uppercase tracking-tight text-xl mb-4 border-b border-gray-100 pb-2">Novo Cadastro</h2>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label className="text-[9px] font-black text-gray-600 uppercase tracking-widest ml-2 mb-1 block">Nome Completo</label>
                        <input type="text" className="w-full px-5 py-4 bg-gray-50 rounded-2xl font-bold uppercase outline-none focus:ring-2 ring-[var(--brand-600)]/20 transition-all text-sm" 
                            value={regNome} onChange={e => setRegNome(e.target.value)} required placeholder="Ex: GABRIEL LIMA" />
                    </div>
                    <div>
                        <label className="text-[9px] font-black text-gray-600 uppercase tracking-widest ml-2 mb-1 block">Telefone</label>
                        <input type="tel" inputMode="numeric" maxLength={15} className="w-full px-5 py-4 bg-gray-50 rounded-2xl font-bold uppercase outline-none focus:ring-2 ring-[var(--brand-600)]/20 transition-all text-sm" 
                            value={regTelefone} onChange={e => setRegTelefone(formatarTelefoneBR(e.target.value))} required placeholder="(99) 99999-9999" />
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label className="text-[9px] font-black text-gray-600 uppercase tracking-widest ml-2 mb-1 block">CPF ou CNPJ</label>
                        <input type="text" inputMode="numeric" maxLength={18} className="w-full px-5 py-4 bg-gray-50 rounded-2xl font-bold uppercase outline-none focus:ring-2 ring-[var(--brand-600)]/20 transition-all text-sm" 
                            value={regDocumento} onChange={e => setRegDocumento(formatarCpfCnpj(e.target.value))} required placeholder="000.000.000-00" />
                    </div>
                    <div>
                        <label className="text-[9px] font-black text-gray-600 uppercase tracking-widest ml-2 mb-1 block">ID Personalizado (Auto)</label>
                        <input type="text" className="w-full px-5 py-4 bg-gray-100 text-gray-500 rounded-2xl font-bold uppercase outline-none text-sm cursor-not-allowed" 
                            value={regIdPersonalizado} readOnly />
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label className="text-[9px] font-black text-gray-600 uppercase tracking-widest ml-2 mb-1 block">CEP (opcional)</label>
                        <input type="text" inputMode="numeric" maxLength={9} className="w-full px-5 py-4 bg-gray-50 rounded-2xl font-bold uppercase outline-none focus:ring-2 ring-[var(--brand-600)]/20 transition-all text-sm"
                            value={regCep}
                            onChange={e => {
                                const cep = e.target.value.replace(/\D/g, '').slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2');
                                setRegCep(cep);
                                setMensagemCep('');
                                if (cep.replace(/\D/g, '').length === 8) void buscarEnderecoPorCep(cep);
                            }}
                            placeholder="00000-000" />
                        {mensagemCep && <span className={`mt-1 block px-2 text-[10px] ${buscandoCep ? 'text-slate-500' : mensagemCep.includes('preenchido') ? 'text-green-700' : 'text-red-600'}`}>{mensagemCep}</span>}
                    </div>
                    <div>
                        <label className="text-[9px] font-black text-gray-600 uppercase tracking-widest ml-2 mb-1 block">Rua / Endereço</label>
                        <input type="text" className="w-full px-5 py-4 bg-gray-50 rounded-2xl font-bold uppercase outline-none focus:ring-2 ring-[var(--brand-600)]/20 transition-all text-sm"
                            value={regEndereco} onChange={e => setRegEndereco(e.target.value)} required placeholder="RUA OU AVENIDA" />
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label className="text-[9px] font-black text-gray-600 uppercase tracking-widest ml-2 mb-1 block">Nº</label>
                        <input type="text" className="w-full px-5 py-4 bg-gray-50 rounded-2xl font-bold uppercase outline-none focus:ring-2 ring-[var(--brand-600)]/20 transition-all text-sm"
                            value={regNumero} onChange={e => setRegNumero(e.target.value)} required placeholder="Número ou S/N" />
                    </div>
                    <div>
                        <label className="text-[9px] font-black text-gray-600 uppercase tracking-widest ml-2 mb-1 block">Complemento</label>
                        <input type="text" className="w-full px-5 py-4 bg-gray-50 rounded-2xl font-bold uppercase outline-none focus:ring-2 ring-[var(--brand-600)]/20 transition-all text-sm"
                            value={regComplemento} onChange={e => setRegComplemento(e.target.value)} placeholder="Apartamento, casa, bloco..." />
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label className="text-[9px] font-black text-gray-600 uppercase tracking-widest ml-2 mb-1 block">Bairro</label>
                        <input type="text" className="w-full px-5 py-4 bg-gray-50 rounded-2xl font-bold uppercase outline-none focus:ring-2 ring-[var(--brand-600)]/20 transition-all text-sm" 
                            value={regBairro} onChange={e => setRegBairro(e.target.value)} required />
                    </div>
                    <div>
                        <label className="text-[9px] font-black text-gray-600 uppercase tracking-widest ml-2 mb-1 block">Município</label>
                        <input type="text" className="w-full px-5 py-4 bg-gray-50 rounded-2xl font-bold uppercase outline-none focus:ring-2 ring-[var(--brand-600)]/20 transition-all text-sm" 
                            value={regMunicipio} onChange={e => setRegMunicipio(e.target.value)} required />
                    </div>
                </div>

                <div className="flex gap-3 mt-6">
                    <button type="button" onClick={() => setShowRegisterForm(false)} className="flex-1 bg-gray-200 text-gray-600 py-4 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-gray-300 transition-all">
                        Voltar
                    </button>
                    <button type="submit" disabled={registering} className="flex-[2] bg-[var(--brand-600)] text-white py-4 rounded-xl font-black text-[10px] uppercase tracking-widest shadow-lg hover:bg-orange-800 transition-all">
                        {registering ? 'Salvando...' : 'Concluir Cadastro'}
                    </button>
                </div>
            </form>
          ) : (
            // --- FORMULÁRIO DE LOGIN ---
            <form onSubmit={handleLogin} className="flex flex-col gap-4 animate-in fade-in slide-in-from-left duration-300">
                <label className="block text-left text-[10px] font-black uppercase tracking-widest text-gray-600">
                  CPF ou CNPJ
                <input 
                    type="text" 
                    inputMode="numeric"
                    maxLength={18}
                    placeholder="Digite seu CPF ou CNPJ" 
                    className="mt-2 w-full rounded-2xl border-none bg-gray-50 px-5 py-4 text-center text-base font-bold uppercase outline-none transition-all focus:ring-2 ring-[var(--brand-600)]/20"
                    value={identificacaoCliente}
                    onChange={(e) => {
                        setIdentificacaoCliente(formatarCpfCnpj(e.target.value));
                        setClienteEncontrado(null);
                        setNomeCliente('');
                        setMensagemBuscaCliente('');
                        setUsuarioNaoEncontrado(false);
                    }}
                    required
                />
                </label>
                <div aria-live="polite" className={`min-h-6 text-center text-xs ${clienteEncontrado ? 'font-semibold text-emerald-700' : usuarioNaoEncontrado ? 'text-red-600' : 'text-gray-500'}`}>
                  {verificandoAcesso ? 'Localizando cadastro...' : mensagemBuscaCliente}
                  {clienteEncontrado && <p className="mt-1 text-sm font-black text-slate-900">{nomeCliente}</p>}
                </div>
                <button type="submit" disabled={verificandoAcesso || !clienteEncontrado} className="w-full bg-gray-900 text-white py-5 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-xl transition-all mt-2 active:scale-95 touch-manipulation hover:bg-[var(--brand-600)] disabled:cursor-not-allowed disabled:opacity-50">
                {verificandoAcesso ? 'Verificando...' : 'Entrar no Catálogo'}
                </button>

                <button 
                type="button"
                onClick={() => setShowRegisterForm(true)} 
                className={`w-full py-5 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all mt-1 active:scale-95 touch-manipulation border-2
                    ${usuarioNaoEncontrado 
                        ? 'bg-red-500 border-red-500 text-white animate-pulse shadow-lg'
                        : 'bg-white border-gray-100 text-gray-600 hover:border-[var(--brand-600)] hover:text-[var(--brand-600)]'
                    }`}
                >
                {usuarioNaoEncontrado ? 'SEM CADASTRO? FAÇA SEU CADASTRO' : 'Não tenho cadastro'}
                </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // --- ÁREA DO CATÁLOGO (APÓS LOGIN) ---
  return (
    <div className="flex min-h-screen flex-col bg-[#fffdf9] font-sans text-slate-900 pb-28 lg:pb-0">
      <header className="sticky top-0 z-30 border-b border-amber-200 bg-[#fff5aa] shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:flex-nowrap">
          <div className="flex min-w-[170px] flex-1 items-center gap-3 lg:flex-none">
            <img
              src={logoEmpresa}
              alt="Logo da empresa"
              className="h-24 w-24 shrink-0 rounded-full bg-white object-contain p-1 shadow-sm"
              onError={(event) => {
                if (event.currentTarget.src !== new URL(DEFAULT_COMPANY_LOGO, window.location.href).href) {
                  event.currentTarget.src = DEFAULT_COMPANY_LOGO;
                }
              }}
            />
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-orange-700">Catálogo</p>
              <p className="text-sm font-bold text-slate-900">Escolha seus produtos</p>
            </div>
          </div>
          <label className="relative order-3 w-full lg:order-none lg:flex-1">
            <i className="fa-solid fa-magnifying-glass absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              placeholder="Buscar produtos..."
              value={busca}
              onChange={(event) => setBusca(event.target.value)}
              className="h-11 w-full rounded-xl border border-amber-200 bg-white pl-11 pr-4 text-sm outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-200"
            />
          </label>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-xs text-slate-600 sm:inline">Olá, {nomeCliente.split(' ')[0]}</span>
            {temPedidoEmAndamento ? (
              <button type="button" onClick={() => setMostrarPedidoCliente(true)} className="inline-flex h-11 items-center gap-2 rounded-xl bg-orange-600 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-orange-700">
                <i className="fa-solid fa-clipboard-list" /> Seu pedido
              </button>
            ) : (
              <button type="button" onClick={() => setMostrarCarrinho(true)} disabled={!pedidoClienteCarregado} className="inline-flex h-11 items-center gap-2 rounded-xl bg-orange-600 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-orange-700 disabled:opacity-70">
                <i className="fa-solid fa-cart-shopping" />
                {pedidoClienteCarregado ? 'Carrinho' : 'Consultando...'}
                <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs">{totalItens}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="grid h-11 w-11 place-items-center rounded-xl border border-amber-200 bg-white text-slate-700 transition hover:text-orange-700"
              title="Sair da conta"
              aria-label="Sair da conta"
            >
              <i className="fa-solid fa-right-from-bracket" />
            </button>
          </div>
        </div>
      </header>

      <div className="bg-orange-600 px-4 py-2 text-center text-xs font-semibold text-white sm:text-sm">
        Escolha os produtos e informe as datas do evento ao finalizar o pedido.
      </div>

      <main className="mx-auto grid w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-8 lg:py-8">
        <aside className="min-w-0">
          <h2 className="mb-3 hidden text-xs font-black uppercase tracking-widest text-slate-500 lg:block">Categorias</h2>
          <nav aria-label="Categorias de produtos" className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible">
            {['Todos os produtos', ...categorias].map((categoria) => {
              const quantidade = categoria === 'Todos os produtos'
                ? estoque.length
                : estoque.filter((item) => obterCategoria(item) === categoria).length;
              const ativa = categoriaAtiva === categoria;
              return (
                <button
                  key={categoria}
                  type="button"
                  onClick={() => setCategoriaAtiva(categoria)}
                  className={`flex shrink-0 items-center justify-between gap-5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition lg:w-full ${ativa ? 'bg-orange-50 text-orange-700 ring-1 ring-orange-200' : 'bg-white text-slate-700 hover:bg-orange-50/60'}`}
                >
                  <span>{categoria}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs ${ativa ? 'bg-orange-100 text-orange-700' : 'bg-slate-100 text-slate-600'}`}>{quantidade}</span>
                </button>
              );
            })}
          </nav>
          <div className="mt-5 hidden rounded-2xl bg-amber-100 p-4 text-sm lg:block">
            <p className="font-bold">Ficou com dúvida?</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">Adicione os itens ao carrinho e escolha as datas para enviar seu pedido.</p>
          </div>
        </aside>

        <section className="min-w-0">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <p className="mb-1 text-xs font-bold uppercase tracking-widest text-orange-700">Produtos disponíveis</p>
              <h1 className="text-2xl font-black uppercase tracking-tight sm:text-3xl">{categoriaAtiva}</h1>
            </div>
            <span className="shrink-0 pb-1 text-xs text-slate-500">{itensFiltrados.length} {itensFiltrados.length === 1 ? 'item' : 'itens'}</span>
          </div>

          {loading ? (
            <div className="rounded-2xl bg-white p-12 text-center text-sm font-semibold text-slate-500">Carregando produtos...</div>
          ) : itensFiltrados.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <i className="fa-solid fa-box-open mb-3 text-3xl text-slate-300" />
              <p className="font-semibold text-slate-700">Nenhum produto encontrado.</p>
              <p className="mt-1 text-sm text-slate-500">Tente outra busca ou categoria.</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {itensFiltrados.map((prod) => {
                const quantidadeNoCarrinho = carrinho[prod.item] || 0;
                const quantidadeEscolhida = quantidadesEscolhidas[prod.item] || 1;
                const quantidadeMostrada = quantidadeNoCarrinho || quantidadeEscolhida;
                const limiteEstoque = obterLimiteTotalEstoque(prod);
                const imagemProduto = prod.imagem || prod.foto || prod.image_url || prod.url_imagem || prod.image;
                const descricao = prod.descricao || prod.detalhes || prod.observacoes || 'Consulte a disponibilidade para a data do evento.';
                return (
                  <article key={prod.id || prod.item} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                    <div className="relative aspect-[4/3] overflow-hidden bg-white">
                      <div className="absolute inset-0 grid place-items-center text-5xl text-orange-200"><i className="fa-solid fa-box-open" /></div>
                      {imagemProduto && <img src={String(imagemProduto)} alt={String(prod.item)} loading="lazy" className="absolute inset-0 h-full w-full object-contain p-3" onError={(event) => { event.currentTarget.style.display = 'none'; }} />}
                      <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-orange-700 shadow-sm">{obterCategoria(prod)}</span>
                    </div>
                    <div className="flex flex-1 flex-col p-4">
                      <h2 className="line-clamp-2 min-h-12 text-base font-bold leading-snug">{prod.item}</h2>
                      <p className="mt-1 line-clamp-2 min-h-10 text-xs leading-relaxed text-slate-500">{descricao}</p>
                      <p className="mt-3 text-xl font-black text-orange-700">{formatarMoeda(Number(prod.preco) || 0)}</p>
                      <div className="mt-4 flex items-center gap-2">
                        <div className="flex h-11 items-center rounded-xl border border-slate-200">
                          <button type="button" aria-label={`Diminuir ${prod.item}`} disabled={temPedidoEmAndamento || quantidadeMostrada <= 1} onClick={() => quantidadeNoCarrinho ? solicitarAjusteCarrinho(prod, -1, limiteEstoque) : alterarQuantidadeEscolhida(prod.item, -1, limiteEstoque)} className="grid h-10 w-9 place-items-center text-slate-500 hover:text-orange-700 disabled:text-slate-300">−</button>
                          <span className="min-w-6 text-center text-sm font-bold">{quantidadeMostrada}</span>
                          <button type="button" aria-label={`Aumentar ${prod.item}`} disabled={temPedidoEmAndamento || quantidadeMostrada >= limiteEstoque} onClick={() => quantidadeNoCarrinho ? solicitarAjusteCarrinho(prod, 1, limiteEstoque) : alterarQuantidadeEscolhida(prod.item, 1, limiteEstoque)} className="grid h-10 w-9 place-items-center text-orange-700 disabled:text-slate-300">+</button>
                        </div>
                        <button
                          type="button"
                          disabled={!limiteEstoque || temPedidoEmAndamento}
                          onClick={() => quantidadeNoCarrinho ? setMostrarCarrinho(true) : adicionarAoCarrinho(prod.item, quantidadeEscolhida, limiteEstoque)}
                          className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-orange-600 px-3 text-sm font-bold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                        >
                          <i className={`fa-solid ${temPedidoEmAndamento ? 'fa-clipboard-list' : quantidadeNoCarrinho ? 'fa-cart-shopping' : 'fa-cart-plus'}`} /> {temPedidoEmAndamento ? 'Pedido em andamento' : quantidadeNoCarrinho ? 'Ver carrinho' : 'Adicionar'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="mt-8 border-t border-amber-200 bg-[#fff5aa] px-4 py-7 sm:px-6 sm:py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 text-center sm:flex-row sm:items-center sm:gap-6 sm:text-left">
          <img
            src={logoEmpresa}
            alt="Logo da empresa"
            className="h-20 w-20 shrink-0 rounded-full bg-white object-contain p-1 shadow-sm"
            onError={(event) => {
              if (event.currentTarget.src !== new URL(DEFAULT_COMPANY_LOGO, window.location.href).href) {
                event.currentTarget.src = DEFAULT_COMPANY_LOGO;
              }
            }}
          />
          <div className="text-sm">
            <p className="font-black text-slate-900">Sua empresa</p>
            <p className="mt-1 text-xs text-slate-600">Endereço: não informado</p>
            <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-700"><i className="fa-regular fa-comment-dots text-slate-800" />Fale conosco</p>
            <p className="mt-2 text-xs text-slate-500">© {new Date().getFullYear()} Sua empresa</p>
          </div>
        </div>
      </footer>

      {totalItens > 0 && !temPedidoEmAndamento && (
        <div className="fixed bottom-4 left-0 right-0 z-30 px-4 pb-[env(safe-area-inset-bottom)] sm:hidden">
          <button type="button" onClick={() => setMostrarCarrinho(true)} className="flex w-full items-center justify-between rounded-2xl bg-orange-600 px-5 py-4 text-left text-white shadow-xl">
            <span className="font-bold"><i className="fa-solid fa-cart-shopping mr-2" />Ver carrinho ({totalItens})</span>
            <span className="font-black">{formatarMoeda(totalCarrinho)}</span>
          </button>
        </div>
      )}

      {mostrarPedidoCliente && temPedidoEmAndamento && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={() => setMostrarPedidoCliente(false)}>
          <section role="dialog" aria-modal="true" aria-labelledby="pedido-cliente-titulo" className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6" onClick={(event) => event.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-orange-700">Acompanhamento</p>
                <h2 id="pedido-cliente-titulo" className="text-2xl font-black">Seu pedido</h2>
              </div>
              <button type="button" onClick={() => setMostrarPedidoCliente(false)} aria-label="Fechar pedido" className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"><i className="fa-solid fa-xmark" /></button>
            </div>
            <div className="space-y-4">
              {pedidosOnlineDoCliente.map((pedido: any) => (
                <article key={`online-${pedido.id}`} className="rounded-2xl border border-orange-100 bg-orange-50/50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-bold">Solicitação enviada</h3>
                    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">Aguardando confirmação</span>
                  </div>
                  <p className="mt-3 text-sm text-slate-600">Retirada: <strong className="text-slate-900">{formatarDataPedidoCliente(pedido.data_reserva)}</strong></p>
                  <p className="text-sm text-slate-600">Devolução: <strong className="text-slate-900">{formatarDataPedidoCliente(pedido.data_devolucao)}</strong></p>
                  <div className="mt-3 rounded-xl border border-white bg-white p-3 text-sm font-semibold text-slate-800">{pedido.itens_texto || 'Itens da solicitação'}</div>
                </article>
              ))}
              {reservasAtivasDoCliente.map((reserva: any) => (
                <article key={`reserva-${reserva.id}`} className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-bold">Pedido confirmado</h3>
                    <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">{reserva.status || 'Em andamento'}</span>
                  </div>
                  <div className="mt-3 flex items-start justify-between gap-4 rounded-xl bg-slate-50 p-3">
                    <span className="font-semibold text-slate-800">{reserva.item || 'Produto'}</span>
                    <span className="shrink-0 font-black">{Number(reserva.quantidade || 0)} un.</span>
                  </div>
                  <p className="mt-3 text-sm text-slate-600">Retirada: <strong className="text-slate-900">{formatarDataPedidoCliente(reserva.data_evento || reserva.data_reserva)}</strong></p>
                  <p className="text-sm text-slate-600">Devolução: <strong className="text-slate-900">{formatarDataPedidoCliente(reserva.data_devolucao)}</strong></p>
                </article>
              ))}
            </div>
            <p className="mt-5 text-center text-xs text-slate-500">Este botão volta a ser “Carrinho” quando o pedido for finalizado e devolvido.</p>
          </section>
        </div>
      )}

      {mostrarCarrinho && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={() => setMostrarCarrinho(false)}>
          <section role="dialog" aria-modal="true" aria-labelledby="cart-title" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6" onClick={(event) => event.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-orange-700">Sua seleção</p>
                <h2 id="cart-title" className="text-2xl font-black">Carrinho ({totalItens})</h2>
              </div>
              <button type="button" onClick={() => setMostrarCarrinho(false)} aria-label="Fechar carrinho" className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"><i className="fa-solid fa-xmark" /></button>
            </div>
            {resumoCarrinho.length === 0 ? (
              <div className="py-10 text-center text-slate-500"><i className="fa-solid fa-cart-shopping mb-3 text-3xl text-slate-300" /><p>Seu carrinho está vazio.</p></div>
            ) : (
              <div className="space-y-3">
                {resumoCarrinho.map((item) => (
                  <div key={item.item} className="flex items-center gap-3 rounded-2xl border border-slate-100 p-3">
                    <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-600"><i className="fa-solid fa-box" /></div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{item.item}</p>
                      <p className="text-xs text-slate-500">{formatarMoeda(Number(item.preco) || 0)} cada</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => solicitarAjusteCarrinho(item, -1, obterLimiteTotalEstoque(item))} className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100">−</button>
                      <span className="w-5 text-center text-sm font-bold">{carrinho[item.item]}</span>
                      <button type="button" onClick={() => solicitarAjusteCarrinho(item, 1, obterLimiteTotalEstoque(item))} disabled={carrinho[item.item] >= obterLimiteTotalEstoque(item)} className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 disabled:opacity-40">+</button>
                    </div>
                    <span className="hidden w-20 text-right text-sm font-bold sm:block">{formatarMoeda((Number(item.preco) || 0) * carrinho[item.item])}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-lg font-black">
                  <span>Total estimado</span><span className="text-orange-700">{formatarMoeda(totalCarrinho)}</span>
                </div>
                <p className="text-xs text-slate-500">A disponibilidade final será confirmada para as datas escolhidas.</p>
                <button type="button" onClick={() => { setMostrarCarrinho(false); setVerificandoDisponibilidade(true); setMostrarModalConfirma(true); }} className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-orange-600 font-bold text-white hover:bg-orange-700">
                  Continuar para as datas <i className="fa-solid fa-arrow-right" />
                </button>
              </div>
            )}
          </section>
        </div>
      )}

      {ajusteCarrinhoPendente && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm" onClick={() => setAjusteCarrinhoPendente(null)}>
          <section role="dialog" aria-modal="true" aria-labelledby="ajuste-carrinho-titulo" className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-orange-50 text-xl text-orange-700"><i className="fa-solid fa-cart-shopping" /></div>
            <h2 id="ajuste-carrinho-titulo" className="text-xl font-black text-slate-900">Deseja ajustar as unidades?</h2>
            <p className="mt-2 font-semibold text-slate-700">{ajusteCarrinhoPendente.item.item}</p>
            <p className="mt-2 text-sm text-slate-500">No carrinho: {ajusteCarrinhoPendente.quantidadeAtual} {ajusteCarrinhoPendente.quantidadeAtual === 1 ? 'unidade' : 'unidades'}</p>
            <p className="mt-4 text-xs font-bold uppercase tracking-wider text-slate-500">Nova quantidade</p>
            <div className="mx-auto mt-2 flex h-12 w-40 items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-2">
              <button type="button" aria-label="Diminuir nova quantidade" disabled={ajusteCarrinhoPendente.quantidadeNova <= 0} onClick={() => alterarQuantidadeAjustePendente(-1)} className="grid h-9 w-9 place-items-center rounded-lg bg-white text-lg font-bold text-slate-700 disabled:opacity-40">−</button>
              <input aria-label="Nova quantidade no carrinho" type="number" min="0" max={ajusteCarrinhoPendente.disponivel} step="1" value={ajusteCarrinhoPendente.quantidadeNova} onChange={(event) => definirQuantidadeAjustePendente(event.target.value)} className="w-14 bg-transparent text-center text-lg font-black text-slate-900 outline-none" />
              <button type="button" aria-label="Aumentar nova quantidade" disabled={ajusteCarrinhoPendente.quantidadeNova >= ajusteCarrinhoPendente.disponivel} onClick={() => alterarQuantidadeAjustePendente(1)} className="grid h-9 w-9 place-items-center rounded-lg bg-white text-lg font-bold text-orange-700 disabled:opacity-40">+</button>
            </div>
            <p className="mt-2 text-xs text-slate-500">{ajusteCarrinhoPendente.quantidadeNova === 0 ? 'O item será removido do carrinho.' : `Será ajustado para ${ajusteCarrinhoPendente.quantidadeNova} ${ajusteCarrinhoPendente.quantidadeNova === 1 ? 'unidade' : 'unidades'}.`}</p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setAjusteCarrinhoPendente(null)} className="h-11 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-50">Cancelar</button>
              <button type="button" onClick={confirmarAjusteCarrinho} className="h-11 rounded-xl bg-orange-600 font-bold text-white hover:bg-orange-700">OK, ajustar</button>
            </div>
          </section>
        </div>
      )}

      {/* --- MODAL AJUSTADO CONFORME SEU DESENHO --- */}
      {mostrarModalConfirma && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMostrarModalConfirma(false)}></div>
          <div className="relative bg-white w-full max-w-sm rounded-[32px] p-6 shadow-2xl text-center animate-in slide-in-from-bottom duration-300 mb-[env(safe-area-inset-bottom)]">
            
            {/* Ícone de Calendário Verde */}
            <div className="w-14 h-14 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4 text-xl">
              <i className="fa-solid fa-calendar-day"></i>
            </div>

            {/* BLOCO NOVO: DATA DA RESERVA */}
            <div className="mb-4">
              <h2 className="text-lg font-black uppercase italic mb-1 tracking-tight">Data da Reserva</h2>
              <p className="text-[9px] font-black text-gray-600 uppercase tracking-widest block mb-2">Selecione a data de retirada</p>
              <input 
                type="date" 
                min={dataHoje} 
                value={dataReserva} 
                onChange={(e) => { setDataReserva(e.target.value); if (dataDevolucao && e.target.value > dataDevolucao) setDataDevolucao(''); }}
                className="w-full p-4 bg-gray-50 border-none rounded-2xl text-base font-black outline-none focus:ring-2 ring-green-100 transition-all text-center"
              />
            </div>

            {/* BLOCO ORIGINAL: DATA DE DEVOLUÇÃO */}
            <div className="mb-6">
              <h2 className="text-lg font-black uppercase italic mb-1 tracking-tight text-[var(--brand-600)]">Quando irá devolver?</h2>
              <p className="text-[9px] font-black text-gray-600 uppercase tracking-widest block mb-2">Selecione a data prevista</p>
              <input 
                type="date" 
                min={dataReserva || dataHoje} 
                value={dataDevolucao} 
                onChange={(e) => setDataDevolucao(e.target.value)}
                className="w-full p-4 bg-gray-50 border-none rounded-2xl text-base font-black outline-none focus:ring-2 ring-green-100 transition-all text-center"
              />
            </div>

            {erroConsultaDisponibilidade ? (
              <div role="alert" className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-left text-sm text-red-800">
                <p className="font-black">Não foi possível verificar o estoque</p>
                <p className="mt-1">Tente novamente antes de enviar o pedido. {erroConsultaDisponibilidade}</p>
              </div>
            ) : verificandoDisponibilidade ? (
              <div role="status" className="mb-4 rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm font-semibold text-blue-800">
                <i className="fa-solid fa-spinner mr-2 animate-spin" />Consultando reservas e disponibilidade...
              </div>
            ) : consultaDisponibilidadePronta ? (
              itensSemDisponibilidade.length > 0 ? (
                <div role="alert" className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-left text-sm text-red-800">
                  <p className="font-black">Estoque insuficiente para as datas escolhidas</p>
                  <p className="mt-1">Alguns itens estão reservados ou alugados nesse período:</p>
                  <ul className="mt-2 space-y-1">
                    {itensSemDisponibilidade.map((item) => (
                      <li key={item.item}><strong>{item.item}:</strong> pediu {item.quantidadeSolicitada}, disponível {item.disponivelNoPeriodo}.</li>
                    ))}
                  </ul>
                  <p className="mt-2">Escolha outras datas ou ajuste as quantidades no carrinho.</p>
                </div>
              ) : (
                <div role="status" className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
                  <i className="fa-solid fa-circle-check mr-2" />Estoque disponível para o período selecionado.
                  {dataDevolucao ? '' : ' Informe também a data de devolução para concluir a consulta.'}
                </div>
              )
            ) : null}

            {/* Botões de Ação */}
            <div className="flex flex-col gap-2">
              <button 
                onClick={confirmarPedidoFinal} 
                disabled={!dataReserva || !dataDevolucao || dataDevolucao < dataReserva || !consultaDisponibilidadePronta || itensSemDisponibilidade.length > 0}
                className={`w-full py-4 rounded-xl font-black text-xs uppercase tracking-widest transition-all 
                  ${(!dataReserva || !dataDevolucao || dataDevolucao < dataReserva || !consultaDisponibilidadePronta || itensSemDisponibilidade.length > 0) ? 'bg-gray-100 text-gray-600 cursor-not-allowed' : 'bg-[#25D366] text-white shadow-md active:scale-95'}`}
              >
                Sim, Finalizar!
              </button>
              
              <button 
                onClick={() => {setMostrarModalConfirma(false); setDataReserva(''); setDataDevolucao('');}} 
                className="w-full py-4 text-gray-600 font-black text-xs uppercase tracking-widest"
              >
                Cancelar
              </button>
            </div>

          </div>
        </div>
      )}
    </div>
  );
};

export default Catalog;


