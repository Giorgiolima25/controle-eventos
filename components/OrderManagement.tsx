import React, { useEffect, useState } from 'react';
import { db } from '../services/supabaseClient';
import { escapeCompanyHtml, formatCompanyAddress, getCompanyProfile } from '../services/companyProfile';
import { PLAN_PLUS_ENABLED } from '../services/plan';
// --- IMPORTANTE: Importar o som de notificação ---

const OrderManagement: React.FC = () => {
  
  const [clientes, setClientes] = useState<any[]>([]);
  const [reservas, setReservas] = useState<any[]>([]);
  const [estoque, setEstoque] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [avisoPlanoPlusAberto, setAvisoPlanoPlusAberto] = useState(false);
  const [busca, setBusca] = useState('');
  const [filtroUrgentes, setFiltroUrgentes] = useState(false);

  // Estados para pedidos online e controle de lista negra
  const [pedidosOnline, setPedidosOnline] = useState<any[]>([]);
  const [blacklist, setBlacklist] = useState<any[]>([]);
  
  // NOVO ESTADO: Para armazenar os dados da tabela reservas_futuras do banco
  const [reservasFuturasBanco, setReservasFuturasBanco] = useState<any[]>([]);

  // Referência para armazenar a quantidade anterior de pedidos para comparação

  // Estados para o Modal de Edição
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoData, setEditandoData] = useState(false);
  const [editandoEvento, setEditandoEvento] = useState(false);
  const [editandoDevolucao, setEditandoDevolucao] = useState(false);
  const [pedidoEmEdicao, setPedidoEmEdicao] = useState<any[]>([]);
  const [dadosPedidoFixo, setDadosPedidoFixo] = useState<any>(null);
  const [novoItemSelecionado, setNovoItemSelecionado] = useState('');
  const [novaQtdItem, setNovaQtdItem] = useState(1);
  const [adiantamentoEdicao, setAdiantamentoEdicao] = useState(0);
  const [taxaEntregaEdicao, setTaxaEntregaEdicao] = useState(0);
  const [descontoEdicao, setDescontoEdicao] = useState(0);
  const [observacoesBaseEdicao, setObservacoesBaseEdicao] = useState('');
  const [complementoEdicao, setComplementoEdicao] = useState('');
  const [enderecoSecundarioEdicao, setEnderecoSecundarioEdicao] = useState('');
  
  // NOVO ESTADO: Armazena a data original para garantir que o update encontre o registro certo
  const [dataEventoOriginal, setDataEventoOriginal] = useState('');

  const fetchData = async () => {
    try {
      const [resClientes, resReservas, resEstoque, resPedidosOnline, resBlacklist, resReservasFuturas] = await Promise.all([
        db.from('clientes').select('*'),
        db.from('reservas').select('*').order('data_evento', { ascending: false }),
        db.from('estoque').select('*').order('item'),
        db.from('pedidos_online').select('*').order('created_at', { ascending: false }),
        db.from('blacklist').select('documento'),
        db.from('reservas_futuras').select('*').order('data_evento', { ascending: true }) 
      ]);
      setClientes(resClientes.data || []);
      setReservas(resReservas.data || []);
      setEstoque(resEstoque.data || []);
      setPedidosOnline(resPedidosOnline.data || []);
      setBlacklist(resBlacklist.data || []);
      setReservasFuturasBanco(resReservasFuturas.data || []); 
    } catch (err: any) {
      console.error("Erro ao sincronizar dados:", err.message);
    } finally {
      setLoading(false); 
    }
  };

  useEffect(() => {
    setLoading(true); 
    fetchData();
  }, []);

  useEffect(() => {
    const atualizarQuandoMudar = (event?: StorageEvent) => {
      if (event?.key && event.key !== 'gestao_eventos_dados_v1') return;
      if (document.visibilityState === 'visible') fetchData();
    };
    const intervalo = setInterval(() => atualizarQuandoMudar(), 5000);
    window.addEventListener('storage', atualizarQuandoMudar);
    window.addEventListener('focus', atualizarQuandoMudar);
    document.addEventListener('visibilitychange', atualizarQuandoMudar);
    return () => {
      clearInterval(intervalo);
      window.removeEventListener('storage', atualizarQuandoMudar);
      window.removeEventListener('focus', atualizarQuandoMudar);
      document.removeEventListener('visibilitychange', atualizarQuandoMudar);
    };
  }, []);

  const verificarSeEstaNaListaNegra = (documentoPedido: string) => {
    if (!documentoPedido) return false;
    const docLimpoPedido = documentoPedido.replace(/\D/g, '');
    return clientes.some(c =>
      (c['identificação'] || "").replace(/\D/g, '') === docLimpoPedido && c.lista_negra === true
    );
  };

  const handleAceitarPedido = async (pedido: any) => {
    if (!window.confirm(`Deseja aceitar o pedido de ${pedido.cliente_nome}?`)) return;
    try {
      setLoading(true);
      if (pedido.id === undefined || pedido.id === null) throw new Error('Não foi possível identificar o pedido online.');

      const [resEstoque, resReservas, resReservasFuturas, resClientes] = await Promise.all([
        db.from('estoque').select('*'),
        db.from('reservas').select('*'),
        db.from('reservas_futuras').select('*'),
        db.from('clientes').select('*')
      ]);
      if (resEstoque.error) throw resEstoque.error;
      if (resReservas.error) throw resReservas.error;
      if (resReservasFuturas.error) throw resReservasFuturas.error;
      if (resClientes.error) throw resClientes.error;

      const reservasExistentes = resReservas.data || [];
      const reservasFuturasExistentes = resReservasFuturas.data || [];
      const reservaJaCriada = reservasExistentes.some((reserva: any) => String(reserva.pedido_online_id || '') === String(pedido.id));
      if (reservaJaCriada) {
        const { error } = await db.from('pedidos_online').delete().eq('id', pedido.id);
        if (error) throw error;
        await fetchData();
        alert('Este pedido já estava aceito. Ele foi removido da lista de pedidos online.');
        return;
      }

      const somenteDigitos = (valor: any) => String(valor || '').replace(/\D/g, '');
      const documentoPedido = somenteDigitos(pedido.cliente_whatsapp);
      const nomePedido = String(pedido.cliente_nome || '').trim().toLocaleLowerCase('pt-BR');
      const cliente = (resClientes.data || []).find((item: any) => String(item.id) === String(pedido.cliente_id || ''))
        || (resClientes.data || []).find((item: any) => {
          const documentos = [item['identificação'], item.identificacao, item.documento];
          return documentoPedido && documentos.some((documento: any) => somenteDigitos(documento) === documentoPedido);
        })
        || (resClientes.data || []).find((item: any) => String(item.cliente || '').trim().toLocaleLowerCase('pt-BR') === nomePedido);
      if (!cliente?.id) throw new Error('Não encontrei o cadastro deste cliente. Confirme o cadastro e tente novamente.');

      const itensSolicitados = String(pedido.itens_texto || '').split(', ').map((linha: string) => {
        const match = linha.match(/(\d+)x (.+)/);
        return match ? { item: match[2].trim(), quantidade: Number.parseInt(match[1], 10) } : null;
      }).filter((item: any) => item && item.item && item.quantidade > 0);
      if (!itensSolicitados.length) throw new Error('O pedido não contém produtos válidos.');

      const dataEvento = String(pedido.data_reserva || '').slice(0, 10);
      const dataDevolucao = String(pedido.data_devolucao || '').slice(0, 10);
      if (!dataEvento || !dataDevolucao || dataDevolucao < dataEvento) throw new Error('As datas de retirada e devolução do pedido estão inválidas.');
      const hoje = new Date().toLocaleDateString('en-CA');
      const statusReserva = dataEvento <= hoje ? 'Em Aluguel' : 'Pendente';
      const normalizarNome = (valor: any) => String(valor || '').trim().toLocaleLowerCase('pt-BR');
      const planoAceitacao = itensSolicitados.map((solicitado: any) => {
        const produto = (resEstoque.data || []).find((item: any) => normalizarNome(item.item) === normalizarNome(solicitado.item));
        if (!produto) throw new Error(`O item "${solicitado.item}" não existe mais no inventário.`);
        const reservasAtivasDoProduto = reservasExistentes.filter((reserva: any) =>
          normalizarNome(reserva.item) === normalizarNome(produto.item) &&
          !['finalizado', 'cancelado', 'cancelada', 'excluido', 'excluida'].includes(String(reserva.status || '').trim().toLocaleLowerCase('pt-BR'))
        );
        const futurasAtivasDoProduto = reservasFuturasExistentes.filter((reserva: any) =>
          String(reserva.item_id) === String(produto.id)
        );
        const quantidadeReservadaComRegistro = [...reservasAtivasDoProduto, ...futurasAtivasDoProduto]
          .reduce((total: number, reserva: any) => total + Math.max(0, Number(reserva.quantidade || 0)), 0);
        // Versões anteriores baixavam o estoque antes de falhar ao remover o pedido (dummyId).
        // Quantidade reservada sem reserva registrada identifica essa baixa incompleta.
        const reservaSemPedido = Math.max(0, Number(produto.reservado || 0) - quantidadeReservadaComRegistro);
        const quantidadeJaBaixada = Math.min(solicitado.quantidade, reservaSemPedido);
        const disponivelParaAceitar = Number(produto.disponivel || 0) + quantidadeJaBaixada;
        if (disponivelParaAceitar < solicitado.quantidade) {
          throw new Error(`Estoque insuficiente para "${produto.item}". Há ${disponivelParaAceitar} unidade(s) livres para esta solicitação de ${solicitado.quantidade}.`);
        }
        return { produto, item: produto.item, quantidade: solicitado.quantidade, quantidadeJaBaixada };
      });

      const reservasParaInserir = planoAceitacao.map(({ produto, item, quantidade }: any) => ({
        cliente_id: cliente.id,
        item,
        quantidade,
        data_evento: dataEvento,
        data_festa: null,
        data_devolucao: dataDevolucao,
        status: statusReserva,
        forma_pagamento: 'Pedido Online',
        valor_total: Number(produto.preco || 0) * quantidade,
        taxa_entrega: 0,
        desconto: 0,
        codigo_item: produto.codigo_interno || produto.codigo || 'S/C',
        observacoes: 'Pedido enviado pelo catálogo online.',
        pedido_online_id: pedido.id
      }));

      const { data: reservasInseridas, error: erroInserirReservas } = await db.from('reservas').insert(reservasParaInserir).select('id');
      if (erroInserirReservas) throw erroInserirReservas;

      const estoquesAtualizados: any[] = [];
      try {
        for (const plano of planoAceitacao) {
          const { produto, quantidade, quantidadeJaBaixada } = plano;
          const disponivelRecuperado = Number(produto.disponivel || 0) + quantidadeJaBaixada;
          const reservadoRecuperado = Math.max(0, Number(produto.reservado || 0) - quantidadeJaBaixada);
          const atualizacao = {
            disponivel: disponivelRecuperado - quantidade,
            reservado: statusReserva === 'Pendente' ? reservadoRecuperado + quantidade : reservadoRecuperado,
            alugado: statusReserva === 'Em Aluguel' ? Number(produto.alugado || 0) + quantidade : Number(produto.alugado || 0)
          };
          const { error } = await db.from('estoque').update(atualizacao).eq('id', produto.id);
          if (error) throw error;
          estoquesAtualizados.push(produto);
        }
      } catch (error) {
        for (const produto of estoquesAtualizados) {
          await db.from('estoque').update({
            disponivel: Number(produto.disponivel || 0),
            reservado: Number(produto.reservado || 0),
            alugado: Number(produto.alugado || 0)
          }).eq('id', produto.id);
        }
        if (reservasInseridas?.length) await db.from('reservas').delete().in('id', reservasInseridas.map((reserva: any) => reserva.id));
        throw error;
      }

      const { error: erroRemoverPedido } = await db.from('pedidos_online').delete().eq('id', pedido.id);
      if (erroRemoverPedido) throw erroRemoverPedido;
      alert('Pedido aceito e movido para Gestão de Pedidos.');
      fetchData();
    } catch (err: any) {
      alert("Erro ao processar aceitação: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const formatarDataBR = (dataString: string) => {
    if (!dataString) return '--/--/----';
    const parteData = dataString.split('T')[0];
    const [ano, mes, dia] = parteData.split('-');
    return `${dia}/${mes}/${ano}`;
  };

  const verificarAtraso = (dataDevolucao: string) => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const dataDev = new Date(dataDevolucao);
    dataDev.setMinutes(dataDev.getMinutes() + dataDev.getTimezoneOffset());
    return hoje > dataDev;
  };

  const verificarUrgencia = (dataDevolucao: string) => {
    const hoje = new Date();
    const dataDev = new Date(dataDevolucao);
    dataDev.setMinutes(dataDev.getMinutes() + dataDev.getTimezoneOffset());
    const dMs = dataDev.getTime() - hoje.getTime();
    const dH = dMs / (1000 * 60 * 60);
    return dH > 0 && dH <= 24;
  };

  const formatarMoeda = (valor: number) => Number(valor || 0).toFixed(2).replace('.', ',');

  const parseValorBR = (texto: string) => {
    const normalizado = texto.replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, '');
    return Number.parseFloat(normalizado) || 0;
  };

  const removerDadosClienteAvulso = (observacoes: string) => {
    const texto = observacoes || '';
    if (!texto.trim().toUpperCase().startsWith('DADOS DO CLIENTE AVULSO:')) return texto.trim();
    return texto
      .replace(/^DADOS DO CLIENTE AVULSO:[\s\S]*?(?:\n\s*\n|$)/i, '')
      .trim();
  };

  const extrairFinanceiroDasObservacoes = (observacoes: string) => {
    const texto = removerDadosClienteAvulso(observacoes);
    const matchAdiantamento = texto.match(/ADIANTAMENTO:\s*R\$\s*([\d.,]+)/i);
    const textoLimpo = texto
      .replace(/\n?ADIANTAMENTO:\s*R\$\s*[\d.,]+\s*\|\s*SALDO RESTANTE:\s*R\$\s*[\d.,]+/i, '')
      .trim();

    return {
      adiantamento: matchAdiantamento ? parseValorBR(matchAdiantamento[1]) : 0,
      observacoesBase: textoLimpo
    };
  };

  const extrairComplementoDasObservacoes = (observacoes: string) => {
    const texto = observacoes || '';
    const matchComplemento = texto.match(/COMPLEMENTO:\s*(.+)/i);
    const matchEnderecoSecundario = texto.match(/ENDERE(?:Ç|C)O SECUND(?:Á|A)RIO:\s*(.+)/i);
    const textoLimpo = texto
      .replace(/\n?COMPLEMENTO:\s*.+/i, '')
      .replace(/\n?ENDERE(?:Ç|C)O SECUND(?:Á|A)RIO:\s*.+/i, '')
      .trim();

    return {
      complemento: matchComplemento ? matchComplemento[1].trim() : '',
      enderecoSecundario: matchEnderecoSecundario ? matchEnderecoSecundario[1].trim() : '',
      observacoesBase: textoLimpo
    };
  };

  const ordenarItensPedido = (itens: any[] = []) => {
    return [...itens].sort((a, b) => {
      const dataA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const dataB = b.created_at ? new Date(b.created_at).getTime() : 0;

      if (dataA !== dataB) return dataA - dataB;
      return Number(a.id || 0) - Number(b.id || 0);
    });
  };

  const calcularSubtotalEdicao = () => {
    return pedidoEmEdicao.reduce((acc, item) => {
      if (item._deleted) return acc;
      const precoUnitario = item._basePrice || (Number(item.valor_total || 0) / Number(item._originalQty || item.quantidade || 1));
      return acc + (precoUnitario * Number(item.quantidade || 0));
    }, 0);
  };

  const calcularTotalEdicao = () => {
    return Math.max(0, calcularSubtotalEdicao() + taxaEntregaEdicao - descontoEdicao);
  };

  const calcularSaldoEdicao = () => Math.max(0, calcularTotalEdicao() - adiantamentoEdicao);

  const montarObservacoesComFinanceiro = () => {
    const saldo = calcularSaldoEdicao();
    return [
      observacoesBaseEdicao,
      complementoEdicao ? `COMPLEMENTO: ${complementoEdicao}` : '',
      enderecoSecundarioEdicao ? `ENDEREÇO SECUNDÁRIO: ${enderecoSecundarioEdicao}` : '',
      adiantamentoEdicao > 0
        ? `ADIANTAMENTO: R$ ${formatarMoeda(adiantamentoEdicao)} | SALDO RESTANTE: R$ ${formatarMoeda(saldo)}`
        : ''
    ].filter(Boolean).join('\n');
  };

  const handleAbrirEdicao = (pedidoAgrupado: any) => {
    const itensFormatados = ordenarItensPedido(pedidoAgrupado.itens).map((i: any) => ({ ...i, _originalQty: i.quantidade }));
    const financeiro = extrairFinanceiroDasObservacoes(pedidoAgrupado.observacoes || pedidoAgrupado.itens[0]?.observacoes || '');
    const dadosEndereco = extrairComplementoDasObservacoes(financeiro.observacoesBase);
    setPedidoEmEdicao(itensFormatados);
    setAdiantamentoEdicao(financeiro.adiantamento);
    setTaxaEntregaEdicao(Number(pedidoAgrupado.itens[0]?.taxa_entrega || 0));
    setDescontoEdicao(Number(pedidoAgrupado.itens[0]?.desconto || 0));
    setObservacoesBaseEdicao(dadosEndereco.observacoesBase);
    setComplementoEdicao(dadosEndereco.complemento);
    setEnderecoSecundarioEdicao(dadosEndereco.enderecoSecundario);
    setDataEventoOriginal(pedidoAgrupado.itens[0].data_evento);
    setDadosPedidoFixo({
      cliente_id: pedidoAgrupado.cliente_id,
      data_evento: pedidoAgrupado.itens[0].data_evento,
      data_festa: pedidoAgrupado.itens[0].data_festa || '',
      data_devolucao: pedidoAgrupado.dataDevolucao
    });
    setEditandoData(false);
    setEditandoEvento(false);
    setEditandoDevolucao(false);
    setModalAberto(true);
  };

  const handleAlterarQtdExistente = (index: number, novaQtd: number) => {
    const lista = [...pedidoEmEdicao];
    lista[index].quantidade = novaQtd;
    setPedidoEmEdicao(lista);
  };

  const handleRemoverItemLista = (index: number) => {
    if (!window.confirm("Tem certeza que deseja remover este item?")) return;
    const lista = [...pedidoEmEdicao];
    if (lista[index].id) {
      lista[index]._deleted = true;
    } else {
      lista.splice(index, 1);
    }
    setPedidoEmEdicao(lista);
  };

  const handleAdicionarNovoItem = () => {
    if (!novoItemSelecionado) return alert("Selecione um produto.");
    if (novaQtdItem < 1) return alert("Quantidade inválida.");
    const produtoEstoque = estoque.find(e => e.item === novoItemSelecionado);
    if (!produtoEstoque) return;
    setPedidoEmEdicao([...pedidoEmEdicao, {
      item: produtoEstoque.item,
      quantidade: novaQtdItem,
      valor_total: produtoEstoque.preco * novaQtdItem,
      codigo_item: produtoEstoque.codigo_interno,
      _isNew: true,
      _basePrice: produtoEstoque.preco
    }]);
    setNovoItemSelecionado('');
    setNovaQtdItem(1);
  };

  const handleSalvarAlteracoes = async () => {
    if (!dadosPedidoFixo) return;
    setLoading(true);
    try {
      const observacoesAtualizadas = montarObservacoesComFinanceiro();
      await db.from('reservas')
        .update({ 
            data_devolucao: dadosPedidoFixo.data_devolucao,
            data_evento: dadosPedidoFixo.data_evento,
            data_festa: dadosPedidoFixo.data_festa || null,
            observacoes: observacoesAtualizadas,
            taxa_entrega: taxaEntregaEdicao,
            desconto: descontoEdicao
        })
        .eq('cliente_id', dadosPedidoFixo.cliente_id)
        .eq('data_evento', dataEventoOriginal);

      for (const item of pedidoEmEdicao) {
        const produtoEstoque = estoque.find(e => e.item === item.item);
        if (!produtoEstoque) continue;
        if (item._deleted) {
          await db.from('estoque').update({
            disponivel: Number(produtoEstoque.disponivel || 0) + Math.min(Number(item._originalQty || 0), Number(produtoEstoque.reservado || 0)),
            reservado: Math.max(0, produtoEstoque.reservado - item._originalQty)
          }).eq('id', produtoEstoque.id);
          await db.from('reservas').delete().eq('id', item.id);
          continue;
        }
        if (item._isNew) {
          if (produtoEstoque.disponivel < item.quantidade) {
            alert(`Estoque insuficiente para adicionar: ${item.item}`);
            throw new Error("Estoque insuficiente");
          }
          await db.from('estoque').update({
            disponivel: produtoEstoque.disponivel - item.quantidade,
            reservado: produtoEstoque.reservado + item.quantidade
          }).eq('id', produtoEstoque.id);
          await db.from('reservas').insert([{
            cliente_id: dadosPedidoFixo.cliente_id,
            item: item.item,
            quantidade: item.quantidade,
            data_evento: dadosPedidoFixo.data_evento,
            data_festa: dadosPedidoFixo.data_festa || null,
            data_devolucao: dadosPedidoFixo.data_devolucao,
            status: 'Pendente',
            forma_pagamento: 'Ajuste',
            valor_total: item.valor_total,
            taxa_entrega: taxaEntregaEdicao,
            desconto: descontoEdicao,
            codigo_item: item.codigo_item,
            observacoes: observacoesAtualizadas
          }]);
          continue;
        }
        if (item.quantidade !== item._originalQty) {
          const diderenca = item.quantidade - item._originalQty;
          if (diderenca > 0 && diderenca > produtoEstoque.disponivel) {
            alert(`Estoque insuficiente para aumentar qtd de: ${item.item}`);
            throw new Error("Estoque insuficiente");
          }
          await db.from('estoque').update({
            disponivel: produtoEstoque.disponivel - diderenca,
            reservado: produtoEstoque.reservado + diderenca
          }).eq('id', produtoEstoque.id);
          const precoUnitario = item.valor_total / item._originalQty;
          const novoTotal = precoUnitario * item.quantidade;
          await db.from('reservas').update({
            quantidade: item.quantidade,
            valor_total: novoTotal
          }).eq('id', item.id);
        }
      }
      setModalAberto(false);
      fetchData();
    } catch (err: any) {
      console.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const gerarContrato = (pedido: any) => {
    const empresa = getCompanyProfile();
    const nomeEmpresa = escapeCompanyHtml(empresa.name);
    const cnpjEmpresa = escapeCompanyHtml(empresa.cnpj || 'CNPJ não informado');
    const telefoneEmpresa = escapeCompanyHtml(empresa.phone || 'Contato não informado');
    const enderecoEmpresa = escapeCompanyHtml(formatCompanyAddress(empresa) || 'Endereço não informado');
    const logoEmpresa = escapeCompanyHtml(localStorage.getItem('gestao_eventos_empresa_logo_v1') || '');
    const logoHTML = logoEmpresa ? `<img src="${logoEmpresa}" alt="Logo ${nomeEmpresa}">` : 'GE';
    const cliente = clientes.find(c => c.id === pedido.cliente_id) || {};
    const itensOrdenados = ordenarItensPedido(pedido.itens);
    const subtotalItens = itensOrdenados.reduce((acc: number, cur: any) => acc + (cur.valor_total || 0), 0);
    const taxaEntrega = itensOrdenados[0].taxa_entrega || 0;
    const desconto = itensOrdenados[0].desconto || 0;
    const totalGeral = subtotalItens + taxaEntrega - desconto;
    const financeiroObservacoes = extrairFinanceiroDasObservacoes(pedido.observacoes || '');
    const adiantamento = financeiroObservacoes.adiantamento;
    const saldoRestante = Math.max(0, totalGeral - adiantamento);
    const complementoObservacoes = extrairComplementoDasObservacoes(financeiroObservacoes.observacoesBase);
    const observacoesContrato = complementoObservacoes.observacoesBase;
    const primeiroItem = itensOrdenados[0] || {};
    const enderecoSecundario = primeiroItem.endereco_secundario || complementoObservacoes.enderecoSecundario || '';
    const usaEnderecoSecundario = Boolean(enderecoSecundario);
    const enderecoContrato = enderecoSecundario || cliente.endereco || '____________________';
    const numeroContrato = usaEnderecoSecundario ? primeiroItem.numero_secundario : cliente.numero;
    const complementoEndereco = usaEnderecoSecundario
      ? primeiroItem.complemento_secundario
      : (complementoObservacoes.complemento || cliente.complemento || '');
    const localidadeContrato = usaEnderecoSecundario
      ? `, Bairro: <strong>${primeiroItem.bairro_secundario || '_________________'} - Município: ${(primeiroItem.municipio_secundario || '_________________').toUpperCase()}</strong>`
      : `, Bairro: <strong>${cliente.bairro || '_________________'} ${cliente.municipio ? ` - Município: ${cliente.municipio.toUpperCase()}` : ''}</strong>`;
    const numeroEComplementoContrato = [numeroContrato, complementoEndereco].filter(Boolean).join(' - ');
    const dEnt = formatarDataBR(itensOrdenados[0].data_evento);
    const dataEventoPedido = itensOrdenados[0].data_festa || itensOrdenados[0].data_evento;
    const dEvento = formatarDataBR(dataEventoPedido);
    const dRec = formatarDataBR(pedido.dataDevolucao);
    
    const diasSemana = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
    const getDiaSemana = (dataStr: string) => {
      if (!dataStr) return '';
      const d = new Date(dataStr);
      d.setMinutes(d.getMinutes() + d.getTimezoneOffset());
      return diasSemana[d.getDay()];
    };
    const diaSemanaEnt = getDiaSemana(itensOrdenados[0].data_evento);
    const diaSemanaEvento = getDiaSemana(dataEventoPedido);
    const diaSemanaRec = getDiaSemana(pedido.dataDevolucao);

    const telefoneWhatsApp = String(pedido.telefone || cliente.telefone || '').replace(/\D/g, '');
    const numeroWhatsApp = telefoneWhatsApp.startsWith('55') ? telefoneWhatsApp : `55${telefoneWhatsApp}`;
    const resumoItens = itensOrdenados.map((item: any) => `${item.quantidade}x ${item.item}`).join('\n');
    const mensagemWhatsApp = encodeURIComponent(
      `Olá, ${pedido.nomeCliente}! Seguem os dados do seu contrato com a Gestão de Eventos:\n\n` +
      `${resumoItens}\n\nEntrega: ${dEnt} (${diaSemanaEnt})\nData do evento: ${dEvento} (${diaSemanaEvento})\nRecolhimento: ${dRec} (${diaSemanaRec})\n` +
      `Total: R$ ${totalGeral.toFixed(2).replace('.', ',')}\n` +
      (adiantamento > 0 ? `Adiantamento: R$ ${adiantamento.toFixed(2).replace('.', ',')}\nSaldo restante: R$ ${saldoRestante.toFixed(2).replace('.', ',')}\n` : '') +
      `\nPara enviar o documento em PDF, use Imprimir > Salvar como PDF e anexe o arquivo nesta conversa.`
    );
    const whatsappUrl = telefoneWhatsApp
      ? `https://wa.me/${numeroWhatsApp}?text=${mensagemWhatsApp}`
      : `https://wa.me/?text=${mensagemWhatsApp}`;
    const numeroClienteValido = Boolean(telefoneWhatsApp);

    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    printWindow.document.write(`
      <html>
        <head>
          <title>CONTRATO - ${pedido.nomeCliente}</title>
          <script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
          <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
          <style>
            @page { 
                size: A4; 
                margin: 0;
            }
            body { 
                font-family: Arial, Helvetica, sans-serif; 
                margin: 0; 
                padding: 0;
                width: 210mm;
                min-height: 107mm;
                display: flex;
                justify-content: center;
                box-sizing: border-box;
                padding-top: 5mm;
                padding-bottom: 5mm;
            }
            .preview-toolbar {
                position: fixed; top: 16px; right: 20px; z-index: 10;
                display: flex; gap: 10px; padding: 10px; border-radius: 16px;
                background: rgba(255,255,255,.96); box-shadow: 0 8px 30px rgba(0,0,0,.18);
            }
            .preview-action {
                border: 0; border-radius: 999px; padding: 11px 16px;
                color: white; font-weight: 800; cursor: pointer; font-size: 13px;
            }
            .preview-action.print { background: #2563eb; }
            .preview-action.whatsapp { background: #16a34a; }
            .plus-notice { display: none; position: fixed; inset: 0; z-index: 30; align-items: center; justify-content: center; padding: 20px; background: rgba(15,23,42,.58); backdrop-filter: blur(5px); }
            .plus-notice.open { display: flex; }
            .plus-notice-card { width: min(100%, 380px); border-radius: 24px; padding: 28px; background: white; box-shadow: 0 24px 70px rgba(0,0,0,.25); text-align: center; color: #111827; }
            .plus-notice-card button { margin-top: 20px; width: 100%; border: 0; border-radius: 12px; padding: 12px; background: #1e40af; color: white; font-weight: 800; cursor: pointer; }
            @media print { .preview-toolbar { display: none !important; } }
            .page-container {
                width: 200mm;
                padding: 10px;
                border: 2px solid black;
                box-sizing: border-box;
                display: flex;
                flex-direction: column;
                min-height: 105mm;
            }
            .header {
                margin-bottom: 15px;
                display: flex;
                justify-content: space-between;
                align-items: center;
            }
            .company-info {
                flex: 1;
            }
            .logo-box {
                width: 80px;
                height: 80px;
                display: flex;
                align-items: center;
                justify-content: center;
                margin-left: 10px;
                border-radius: 50%;
                overflow: hidden;
                ${logoEmpresa ? 'border: none;' : 'border: 2px solid #1e40af;'}
                color: #1e40af;
                font-size: 22px;
                font-weight: 900;
            }
            .logo-box img { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; }
            .company-name {
                font-weight: 900;
                font-size: 16px;
                color: #1e40af;
                text-decoration: underline;
            }
            .contract-title {
                text-align: center;
                font-weight: 900;
                font-size: 18px;
                margin: 15px 0;
                letter-spacing: 2px;
            }
            .intro-text strong {
                text-transform: uppercase;
            }
            .intro-text {
                text-align: justify;
                margin-bottom: 15px;
                font-size: 11px;
                line-height: 1.3;
            }
            table { 
                width: 100%;
                border-collapse: collapse; 
                margin-bottom: 15px; 
                font-size: 11px;
            }
            th, td { 
                border: 1px solid #000; 
                padding: 4px; 
                text-align: center; 
            }
            th {
                background-color: #eee;
                font-weight: 900;
            }
            .align-left { 
                text-align: left; 
                padding-left: 5px; 
            }
            .clauses {
                text-align: justify;
                font-size: 10px; 
                margin-bottom: 10px;
            }
            .clause-item {
                margin-bottom: 5px;
            }
            .obs-container { 
                border: 1px solid #000; 
                padding: 5px; 
                margin-top: 10px;
                margin-bottom: 10px; 
                font-size: 10px; 
                min-height: 50px;
            }
            .signatures {
                display: flex;
                justify-content: space-between;
                margin-top: 20px;
                margin-bottom: 5px;
            }
            .sig-box {
                width: 40%;
                text-align: center;
                border-top: 1px solid #000;
                padding-top: 5px;
                font-weight: bold;
                font-size: 10px;
            }
            .dates-info {
                font-weight: 900;
                margin-top: 10px;
                margin-bottom: 15px;
                font-size: 11px;
            }
            .money {
                display: grid;
                grid-template-columns: 28px 1fr;
                gap: 2px;
                align-items: center;
                width: 100%;
            }
            .currency {
                text-align: left;
                white-space: nowrap;
            }
            .amount {
                text-align: right;
            }
          </style>
        </head>
        <body>
          <div id="plus-notice" class="plus-notice" onclick="fecharAvisoPlus()">
            <div class="plus-notice-card" role="alertdialog" aria-modal="true" aria-labelledby="plus-notice-title" onclick="event.stopPropagation()">
              <div style="margin:0 auto 14px;display:grid;place-items:center;width:52px;height:52px;border-radius:50%;background:#fff1f2;color:#e11d48;font-size:20px;">⚡</div>
              <h2 id="plus-notice-title" style="margin:0;font-size:18px;">Assine o Plano Plus para usar essa função</h2>
              <button type="button" onclick="fecharAvisoPlus()">Entendi</button>
            </div>
          </div>
          <div class="preview-toolbar">
            <button class="preview-action print" type="button" onclick="window.print()">Imprimir</button>
            <button class="preview-action whatsapp" type="button" onclick="abrirConversaWhatsApp()">Conversar no WhatsApp</button>
          </div>
          
          <div id="contrato-pdf" class="page-container">
              <div class="header">
                 <div class="company-info">
                    <div class="company-name">${nomeEmpresa}</div>
                    <div style="font-weight: 900; font-size: 12px;">Contato: ${telefoneEmpresa}</div>
                    <div style="font-size: 10px;">Endereço: ${enderecoEmpresa}</div>
                    <div style="font-size: 10px;">CNPJ: ${cnpjEmpresa}</div>
                    <div style="font-size: 9px; margin-top: 2px;">${new Date().toLocaleString('pt-BR')}</div>
                 </div>
                 <div class="logo-box" aria-label="Logo ${nomeEmpresa}">${logoHTML}</div>
              </div>

              <div class="contract-title">CONTRATO</div>

              <div class="intro-text">
                Este instrumento particular, abaixo assinado, LOCADORA <strong>${nomeEmpresa}</strong>, CNPJ <strong>${cnpjEmpresa}</strong> e como
                locatário, <strong>${pedido.nomeCliente.toUpperCase()} - ID: ${pedido.idPersonalizado || '---'}</strong>, IDENTIFICAÇÃO: <strong>${cliente['identificação'] || '_________________'}</strong>, com endereço de entrega em <strong>${enderecoContrato}${numeroEComplementoContrato ? ` - ${numeroEComplementoContrato.toUpperCase()}` : ''}</strong>${localidadeContrato}, 
                tem ajustado the presente contrato de locação dos equipamentos e utensílios (denominados diante
                descritos, sobre as cláusulas e condições seguintes).
                <br>
                Os bens a que se refere o presente contrato, todos de propriedade da LOCADORA, são:
              </div>

              <div style="font-weight: 900; font-size: 11px; margin-bottom: 2px; display: flex; justify-content: space-between;">
                 <span>DESCRIÇÃO DO BEM</span>
                 <span>Telefone do cliente: ${pedido.telefone || cliente.telefone || '_____________'}</span>
              </div>

              <table>
                <thead>
                  <tr>
                    <th style="width: 40px;">QTD</th>
                    <th>DESCRIÇÃO</th>
                    <th style="width: 80px;">VALOR</th>
                    <th style="width: 80px;">TOTAL</th>
                  </tr>
                </thead>
                <tbody>
                  ${itensOrdenados.map((i: any) => `
                    <tr>
                      <td>${i.quantidade}</td>
                      <td class="align-left">${i.item.toUpperCase()}</td>
                      <td><span class="money"><span class="currency">R$</span><span class="amount">${(i.valor_total / i.quantidade).toFixed(2).replace('.', ',')}</span></span></td>
                      <td><span class="money"><span class="currency">R$</span><span class="amount">${i.valor_total.toFixed(2).replace('.', ',')}</span></span></td>
                    </tr>
                  `).join('')}
                  
                  <tr>
                    <td>1</td>
                    <td class="align-left">TAXA DE ENTREGA</td>
                    <td><span class="money"><span class="currency">R$</span><span class="amount">${taxaEntrega.toFixed(2).replace('.', ',')}</span></span></td>
                    <td><span class="money"><span class="currency">R$</span><span class="amount">${taxaEntrega.toFixed(2).replace('.', ',')}</span></span></td>
                  </tr>

                  ${desconto > 0 ? `
                  <tr>
                     <td>1</td>
                     <td class="align-left" style="color:red;">DESCONTO PROMOCIONAL</td>
                     <td style="color:red;"><span class="money"><span class="currency">- R$</span><span class="amount">${desconto.toFixed(2).replace('.', ',')}</span></span></td>
                     <td style="color:red;"><span class="money"><span class="currency">- R$</span><span class="amount">${desconto.toFixed(2).replace('.', ',')}</span></span></td>
                  </tr>` : ''}

                  ${adiantamento > 0 ? `
                  <tr>
                     <td>1</td>
                     <td class="align-left" style="color:#1d4ed8;">ADIANTAMENTO</td>
                     <td style="color:#1d4ed8;"><span class="money"><span class="currency">- R$</span><span class="amount">${adiantamento.toFixed(2).replace('.', ',')}</span></span></td>
                     <td style="color:#1d4ed8;"><span class="money"><span class="currency">- R$</span><span class="amount">${adiantamento.toFixed(2).replace('.', ',')}</span></span></td>
                  </tr>
                  <tr>
                     <td colspan="3" style="text-align: right; font-weight: 900; color:#1d4ed8; border-right: none;">SALDO RESTANTE R$</td>
                     <td style="font-weight: 900; color:#1d4ed8;"><span class="money"><span class="currency">R$</span><span class="amount">${saldoRestante.toFixed(2).replace('.', ',')}</span></span></td>
                  </tr>` : ''}

                  <tr>
                    <td colspan="3" style="text-align: right; font-weight: 900; border-right: none;">TOTAL GERAL</td>
                    <td style="font-weight: 900; background-color: #eee;"><span class="money"><span class="currency">R$</span><span class="amount">${totalGeral.toFixed(2).replace('.', ',')}</span></span></td>
                  </tr>
                </tbody>
              </table>

              <div class="clauses">
                 <div class="clause-item"><strong>Cláusula 1ª.</strong> O presente contrato tem como utensílios para a festa, todas em bom estado de conservação e limpeza, de propriedade da LOCADORA, que serão locadas ao ( ) LOCATÁRIO (a).</div>
                 
                 <div class="clause-item"><strong>Cláusula 2ª.</strong> É vedado ao ( ) LOCATÁRIO (a) transferir, sublocar, ceder ou emprestar os bens ora locados a terceiros.</div>
                 
                 <div class="clause-item"><strong>Cláusula 3ª.</strong> A locação terá duração conforme data abaixo descrita quando os bens serão entregues pelo (a) LOCADOR (A) no endereço indicado pelo (a) LOCATÁRIO, e finalizando no dia combinada abaixo quando os bens serão retirados pelo (a) LOCADOR (a).</div>
                 
                 <div class="clause-item"><strong>Cláusula 4ª.</strong> A LOCADORA se isenta de qualquer erro de manuseio do usuário LOCATÁRIO, que venha acarretar acidentes durante a locação.</div>
                 
                 <div class="clause-item"><strong>Cláusula 5ª.</strong> Na quebra de utensílios será cobrado. (Mesa R$80,00 - cadeira R$ 45,00 - prato R$ 15,00 - talher unid. R$ 8,00 - taça R$ 10,00 - toalha Oxford 1,50mt. R$ 25,00 - toalha Oxford 2,80mt. 35,00 - toalha amas. 2,80mt R$ 25,00. (Outros produtos serão avaliados o valor)</div>
              </div>

              <div class="obs-container">
                <strong>OBS:</strong> ${observacoesContrato || ''}
              </div>

              <div class="dates-info">
                 ENTREGAR: ${dEnt} <span style="color: blue;">${diaSemanaEnt}</span><br>
                 DATA DO EVENTO: ${dEvento} <span style="color: blue;">${diaSemanaEvento}</span><br>
                 RECOLHER: ${dRec} <span style="color: blue;">${diaSemanaRec}</span>
              </div>

              <div class="signatures">
                <div class="sig-box">LOCATÁRIO</div>
                <div class="sig-box">${nomeEmpresa}</div>
              </div>
          </div>

          
          <script>
            const planoPlusAtivo = ${PLAN_PLUS_ENABLED ? 'true' : 'false'};
            const clienteTemTelefone = ${numeroClienteValido ? 'true' : 'false'};
            const urlConversaWhatsApp = '${whatsappUrl}';
            function fecharAvisoPlus() { document.getElementById('plus-notice').classList.remove('open'); }
            function abrirConversaWhatsApp() {
              if (!planoPlusAtivo) {
                document.getElementById('plus-notice').classList.add('open');
                return;
              }
              if (!clienteTemTelefone) { alert('Cadastre o telefone do cliente para abrir a conversa no WhatsApp.'); return; }
              window.open(urlConversaWhatsApp, '_blank', 'noopener,noreferrer');
            }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const pedidosAgrupadosEFiltrados = () => {
    const pendentes = reservas.filter(r => r.status?.toLowerCase() !== 'finalizado');
    const grupos: { [key: string]: any } = {};
    
    // Processar reservas normais (pendentes)
    pendentes.forEach(r => {
      const cliente = clientes.find(c => c.id === r.cliente_id);
      const nomeCliente = cliente ? cliente.cliente : 'Desconhecido';
      const bateBusca = !busca || nomeCliente.toLowerCase().includes(busca.toLowerCase()) || String(r.cliente_id).includes(busca);
      if (bateBusca && (!filtroUrgentes || verificarUrgencia(r.data_devolucao))) {
        const chave = `${r.cliente_id}_${r.data_evento}`;
        if (!grupos[chave]) {
          grupos[chave] = {
            nomeCliente,
            telefone: cliente?.telefone,
            dataDevolucao: r.data_devolucao,
            cliente_id: r.cliente_id,
            idPersonalizado: cliente?.['id-client'],
            observacoes: extrairComplementoDasObservacoes(
              extrairFinanceiroDasObservacoes(r.observacoes || '').observacoesBase
            ).observacoesBase,
            statusEstoque: r.status_estoque,
            origem: r.origem,
            itens: []
          };
        }
        grupos[chave].itens.push(r);
      }
    });

    // UNIFICAR: Processar reservas_futuras do banco e adicionar à lista principal
    reservasFuturasBanco.forEach(res => {
      const cliente = clientes.find(c => c.id === res.cliente_id);
      const nomeCliente = cliente ? cliente.cliente : 'ID: ' + res.cliente_id;
      const bateBusca = !busca || nomeCliente.toLowerCase().includes(busca.toLowerCase()) || String(res.cliente_id).includes(busca);
      
      if (bateBusca && (!filtroUrgentes || verificarUrgencia(res.data_devolucao))) {
        const chave = `${res.cliente_id}_${res.data_evento}`;
        if (!grupos[chave]) {
          grupos[chave] = {
            nomeCliente,
            telefone: cliente?.telefone,
            dataDevolucao: res.data_devolucao,
            cliente_id: res.cliente_id,
            idPersonalizado: cliente?.['id-client'],
            observacoes: 'Reserva Salva no Banco',
            statusEstoque: 'pendente',
            origem: 'banco',
            isFutura: true, // Tag interna
            idFutura: res.id, // ID para cancelamento
            itens: []
          };
        }
        
        // Encontrar info do estoque para compor o item
        const itemEstoque = estoque.find(e => e.id === res.item_id);
        grupos[chave].itens.push({
          id: res.id,
          item: itemEstoque?.item || 'Item ' + res.item_id,
          quantidade: res.quantidade,
          data_evento: res.data_evento,
          codigo_item: itemEstoque?.codigo_interno || 'S/C',
          valor_total: (itemEstoque?.preco || 0) * res.quantidade
        });
      }
    });

    return Object.values(grupos)
      .map((grupo: any) => ({ ...grupo, itens: ordenarItensPedido(grupo.itens) }))
      .sort((a: any, b: any) => new Date(a.dataDevolucao).getTime() - new Date(b.dataDevolucao).getTime());
  };

  const handleCancelarReservaFutura = async (id: string, nomeCliente: string) => {
    if (!window.confirm(`Tem certeza que deseja CANCELAR e apagar permanentemente a reserva de ${nomeCliente}?`)) return;
    try {
      setLoading(true);
      const { error } = await db.from('reservas_futuras').delete().eq('id', id);
      if (error) throw error;
      alert("Reserva futura cancelada com sucesso!");
      fetchData();
    } catch (err: any) {
      alert("Erro ao cancelar reserva: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const totalUrgentes = Object.values(
    reservas.filter(r => r.status?.toLowerCase() !== 'finalizado')
      .reduce((acc: any, r) => {
        if (verificarUrgencia(r.data_devolucao)) acc[`${r.cliente_id}_${r.data_evento}`] = true;
        return acc;
      }, {})
  ).length;

  const handleRecusarPedido = async (id: number) => {
    if (!window.confirm("Deseja recusar e apagar este pedido online?")) return;
    try {
      await db.from('pedidos_online').delete().eq('id', id);
      fetchData();
    } catch (err: any) {
      alert("Erro ao recusar: " + err.message);
    }
  };

  const devolverItemAoEstoque = async (item: any) => {
    const { data: est, error: erroBusca } = await db
      .from('estoque')
      .select('*')
      .eq('item', item.item)
      .single();
    if (erroBusca) throw erroBusca;
    if (!est) return;

    const quantidadePedido = Math.max(0, Number(item.quantidade || 0));
    const alugadoAtual = Math.max(0, Number(est.alugado || 0));
    const reservadoAtual = Math.max(0, Number(est.reservado || 0));
    const disponivelAtual = Math.max(0, Number(est.disponivel || 0));
    const estavaEmAluguel = String(item.status || '').trim().toLowerCase() === 'em aluguel';

    let restante = quantidadePedido;
    let retirarAlugado = 0;
    let retirarReservado = 0;

    if (estavaEmAluguel) {
      retirarAlugado = Math.min(restante, alugadoAtual);
      restante -= retirarAlugado;
      retirarReservado = Math.min(restante, reservadoAtual);
    } else {
      retirarReservado = Math.min(restante, reservadoAtual);
      restante -= retirarReservado;
      retirarAlugado = Math.min(restante, alugadoAtual);
    }

    const quantidadeRealmenteDevolvida = retirarAlugado + retirarReservado;
    const totalFisicoAntes = disponivelAtual + alugadoAtual + reservadoAtual;
    const { error: erroEstoque } = await db.from('estoque').update({
      disponivel: Math.min(totalFisicoAntes, disponivelAtual + quantidadeRealmenteDevolvida),
      alugado: alugadoAtual - retirarAlugado,
      reservado: reservadoAtual - retirarReservado
    }).eq('id', est.id);
    if (erroEstoque) throw erroEstoque;
  };

  const handleCancelarPedido = async (pedido: any) => {
    // Se for uma reserva vinda da tabela 'reservas_futuras', chama o cancelamento específico
    if (pedido.isFutura) {
       return handleCancelarReservaFutura(pedido.idFutura, pedido.nomeCliente);
    }

    if (!window.confirm(`Deseja cancelar permanentemente o pedido de ${pedido.nomeCliente}? Todos os produtos retornarão ao estoque disponível.`)) return;
    try {
      setLoading(true);
      for (const item of pedido.itens) {
        const { data: reservasRemovidas, error: erroRemocao } = await db
          .from('reservas')
          .delete()
          .eq('id', item.id)
          .select('id');
        if (erroRemocao) throw erroRemocao;
        if (!reservasRemovidas?.length) continue;

        await devolverItemAoEstoque(item);
      }
      alert("Pedido cancelado e produtos devolvidos ao estoque!");
      fetchData(); 
    } catch (err: any) {
      alert("Erro ao cancelar pedido: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const confirmarDevolucao = async (pedido: any) => {
    if (!window.confirm(`Confirmar devolução física de ${pedido.nomeCliente}?`)) return;
    try {
      setLoading(true);
      for (const item of pedido.itens) {
        // Se for reserva_futura, deleta do banco. Se for reserva ativa, atualiza status para Finalizado.
        let reservaProcessada = false;
        if (pedido.isFutura) {
           const { data, error } = await db.from('reservas_futuras').delete().eq('id', item.id).select('id');
           if (error) throw error;
           reservaProcessada = Boolean(data?.length);
        } else {
           const { data, error } = await db
             .from('reservas')
             .update({ status: 'Finalizado' })
             .eq('id', item.id)
             .neq('status', 'Finalizado')
             .select('id');
           if (error) throw error;
           reservaProcessada = Boolean(data?.length);
        }

        if (!reservaProcessada) continue;

        await devolverItemAoEstoque(item);
        continue;

        // Devolve os itens ao estoque disponível buscando a origem correta do desconto
        const { data: est } = await db.from('estoque').select('*').eq('item', item.item).single();
        if (est) {
          // SE O ITEM ESTAVA EM ALUGUEL HOJE, DA BAIXA NA COLUNA ALUGADO. CASO CONTRÁRIO, DA BAIXA NA RESERVADO.
          const deOndeRetirar = item.status?.toLowerCase() === 'em aluguel' ? 'alugado' : 'reservado';
          const valorAtualDeOndeRetirar = est[deOndeRetirar] || 0;

          const quantidadeRealmenteRetirada = Math.min(
            Number(item.quantidade || 0),
            Number(valorAtualDeOndeRetirar || 0)
          );

          const { error: erroEstoque } = await db.from('estoque').update({
            disponivel: Number(est.disponivel || 0) + quantidadeRealmenteRetirada,
            [deOndeRetirar]: Math.max(0, Number(valorAtualDeOndeRetirar || 0) - quantidadeRealmenteRetirada)
          }).eq('item', item.item);
          if (erroEstoque) throw erroEstoque;
        }
      }
      fetchData();
      alert("Material devolvido e estoque atualizado com sucesso!");
    } catch (err: any) { 
      alert("Erro ao processar devolução: " + err.message); 
    } finally {
      setLoading(false);
    }
  };

  const abrirWhatsApp = (pedido: any) => {
    if (!PLAN_PLUS_ENABLED) {
      setAvisoPlanoPlusAberto(true);
      return;
    }
    if (!pedido.telefone) return alert("Telefone não cadastrado.");
    const numero = pedido.telefone.replace(/\D/g, '');
    const numeroInternacional = numero.startsWith('55') ? numero : `55${numero}`;
    window.open(`https://wa.me/${numeroInternacional}`, '_blank', 'noopener,noreferrer');
  };

  const gerarRomaneio = (pedido: any) => {
    const itensOrdenados = ordenarItensPedido(pedido.itens);
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    printWindow.document.write(`
      <html>
        <head><title>ROMANEIO - ${pedido.nomeCliente}</title>
        <style>body { font-family: sans-serif; padding: 20px; } table { width: 100%; border-collapse: collapse; } th, td { border: 1px solid #ddd; padding: 10px; text-align: center; }</style></head>
        <body>
          <h2 style="text-align: center">📋 ROMANEIO DE CONFERÊNCIA</h2>
          <p><strong>OBS:</strong> ${pedido.observacoes || '--'}</p>
          <table>
            <thead><tr><th>CÓDIGO</th><th>ITEM</th><th>QTD</th></tr></thead>
            <tbody>
              ${itensOrdenados.map((i: any) => `
                <tr><td>${i.codigo_item || '--'}</td><td>${i.item.toUpperCase()}</td><td>${i.quantidade}</td></tr>
              `).join('')}
            </tbody>
          </table>
          <script>window.onload = () => { window.print(); window.close(); }</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  if (loading && !modalAberto) return <div className="p-20 text-center text-[var(--brand-600)] font-bold uppercase tracking-widest">Carregando Gestão...</div>;

  return (
    <div className="max-w-[1400px] mx-auto pb-20 animate-in fade-in duration-700">
      <header className="mb-12 text-center">
        <h1 className="text-4xl font-black text-gray-800 italic uppercase">Gestão de Pedidos</h1>
        <div className="flex flex-col items-center gap-4 mt-8">
          <input type="text" placeholder="PROCURAR POR NOME OU ID..." value={busca} onChange={(e) => setBusca(e.target.value)} className="w-full max-w-md px-6 py-4 bg-white border-2 border-gray-100 rounded-full text-xs text-center font-bold outline-none focus:border-[var(--brand-600)] shadow-sm transition-all" />
          <button onClick={() => setFiltroUrgentes(!filtroUrgentes)} className={`px-6 py-3 rounded-full font-black text-[10px] uppercase border-2 flex items-center gap-3 ${filtroUrgentes ? 'bg-white border-amber-500 text-amber-600 shadow-lg' : 'bg-white border-gray-100 text-gray-600 hover:border-amber-200'}`}>
            {filtroUrgentes ? '✕ Mostrar todos' : `⏳ Ver devoluções em 24h`}
            {totalUrgentes > 0 && !filtroUrgentes && <span className="bg-amber-500 text-white px-2 py-0.5 rounded-full text-[9px] animate-pulse">{totalUrgentes}</span>}
          </button>
        </div>
      </header>

      <div className="flex flex-col lg:flex-row gap-8 items-start justify-center">

        <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-8 w-full">
          {pedidosAgrupadosEFiltrados().map((pedido: any, idx) => {
            const atrasado = verificarAtraso(pedido.dataDevolucao);
            const urgente = verificarUrgencia(pedido.dataDevolucao);
            const corBotaoConfirmar = pedido.statusEstoque === 'processado' ? 'bg-orange-500' : 'bg-green-600';
            const isOnline = pedido.origem === 'online';

            return (
              <div key={idx} className={`w-full rounded-[45px] p-8 border-2 shadow-xl ${atrasado ? 'bg-red-50 border-red-200' : urgente ? 'bg-amber-50 border-amber-200' : 'bg-white border-gray-50'}`}>
                <div className="flex flex-wrap justify-between items-start gap-4 mb-6">
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {atrasado ? <span className="text-[10px] font-black px-4 py-2 rounded-full uppercase bg-red-500 text-white animate-pulse" style={{ animationDuration: '1s' }}>⚠ï¸ ATRASADO</span> : urgente ? <span className="text-[10px] font-black px-4 py-2 rounded-full uppercase bg-amber-500 text-white">⏳ EM BREVE</span> : <span className="text-[10px] font-black px-4 py-2 rounded-full uppercase bg-orange-600 text-white">NO PRAZO</span>}
                      {isOnline && <span className="text-[9px] font-black px-3 py-1.5 rounded-full uppercase bg-blue-600 text-white shadow-sm border border-blue-400">Online</span>}
                      {pedido.isFutura && <span className="text-[9px] font-black px-3 py-1.5 rounded-full uppercase bg-gray-800 text-white shadow-sm border border-gray-600">Reserva Futura</span>}
                    </div>
                    <span className="text-[9px] font-bold text-gray-600 ml-2 uppercase">ID CLIENTE: {pedido.idPersonalizado || '---'}</span>
                  </div>
                  <div className="flex flex-wrap gap-2 justify-end">
                    <button onClick={() => abrirWhatsApp(pedido)} className="w-9 h-9 bg-green-500 text-white rounded-full flex items-center justify-center text-sm shadow-sm hover:scale-105 transition-transform"><i className="fa-brands fa-whatsapp"></i></button>
                    <button onClick={() => gerarRomaneio(pedido)} className="w-9 h-9 bg-purple-600 text-white rounded-full flex items-center justify-center text-sm shadow-sm hover:scale-105 transition-transform"><i className="fa-solid fa-list-check"></i></button>
                    <button onClick={() => gerarContrato(pedido)} className="w-9 h-9 bg-blue-500 text-white rounded-full flex items-center justify-center text-sm shadow-sm hover:scale-105 transition-transform"><i className="fa-solid fa-file-contract"></i></button>
                    
                    <button onClick={() => handleCancelarPedido(pedido)} className="w-9 h-9 bg-red-600 text-white rounded-full flex items-center justify-center text-sm shadow-sm hover:scale-105 transition-transform" title="Cancelar Pedido e Estornar Estoque"><i className="fa-solid fa-trash-can"></i></button>

                    <button onClick={() => confirmarDevolucao(pedido)} className={`w-10 h-10 ${corBotaoConfirmar} text-white rounded-full flex items-center justify-center text-base shadow-md hover:scale-105 transition-transform`}>
                      <i className="fa-solid fa-check"></i>
                    </button>
                  </div>
                </div>

                <h3 className="font-black text-3xl text-gray-800 uppercase tracking-tighter mb-1">{pedido.nomeCliente}</h3>
                <button onClick={() => handleAbrirEdicao(pedido)} className="mt-2 mb-6 border-2 border-black text-black text-[10px] font-black uppercase px-6 py-2 rounded-full hover:bg-black hover:text-white transition-all shadow-sm">Editar Pedido</button>
                <p className={`text-[10px] font-bold uppercase mb-8 ${atrasado ? 'text-red-600' : urgente ? 'text-amber-600' : 'text-gray-600'}`}>Devolução: {formatarDataBR(pedido.dataDevolucao)}</p>

                <div className="space-y-4 border-t border-gray-100 pt-8 mb-6">
                  {pedido.itens.map((i: any) => (
                    <div key={i.id} className="flex flex-col gap-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="uppercase text-gray-500 italic">• {i.item} <span className="text-blue-600 font-bold ml-2">[{i.codigo_item || 'S/C'}]</span></span>
                        <span className="font-black text-gray-900">x{i.quantidade}</span>
                      </div>
                      <span className="text-[9px] text-gray-600 font-bold uppercase ml-4">CÓDIGO INTERNO: {i.codigo_item || 'S/C'}</span>
                    </div>
                  ))}
                </div>

                {pedido.observacoes && (
                  <div className="bg-gray-50 p-5 rounded-[25px] border border-dashed border-gray-200">
                    <span className="text-[9px] font-black text-[var(--brand-600)] uppercase tracking-widest block mb-2">Notas da Reserva:</span>
                    <p className="text-xs font-bold text-gray-600 italic">"{pedido.observacoes}"</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <aside className="w-full lg:w-[350px] shrink-0 space-y-8 sticky top-4">
          <div>
            <div className="rounded-t-[35px] p-6 flex items-center justify-center gap-3" style={{ backgroundColor: 'var(--brand-600)' }}>
              <i className="fa-solid fa-earth-americas text-white text-xl"></i>
              <div className="text-center">
                <h2 className="text-white font-black uppercase italic tracking-wider leading-none">Pedidos Online</h2>
                <p className="text-white/60 text-[8px] font-bold uppercase mt-1">Solicitações via Web App</p>
              </div>
            </div>
            <div className="bg-white border-2 rounded-b-[35px] p-8 shadow-xl min-h-[300px] flex flex-col items-center justify-start" style={{ borderColor: 'color-mix(in srgb, var(--brand-600) 20%, transparent)' }}>
              {pedidosOnline.length > 0 ? (
                <div className="w-full space-y-4">
                  {pedidosOnline.map((po) => {
                    const estaBloqueado = verificarSeEstaNaListaNegra(po.cliente_whatsapp);
                    const itensParaImprimir = po.itens_texto ? po.itens_texto.split(', ').map((str: string) => {
                      const match = str.match(/(\d+)x (.+)/);
                      const nomeItem = String(match?.[2] || str).trim();
                      const produtoEstoque = estoque.find((produto) =>
                        String(produto.item || '').trim().toLocaleLowerCase('pt-BR') === nomeItem.toLocaleLowerCase('pt-BR')
                      );
                      return {
                        quantidade: match ? parseInt(match[1], 10) : 1,
                        item: nomeItem,
                        codigo_item: produtoEstoque?.codigo_interno || produtoEstoque?.codigo || 'S/C',
                        valor_total: 0,
                        data_evento: po.created_at
                      };
                    }) : [];
                    const identificacaoOnline = String(po.cliente_whatsapp || '').replace(/\D/g, '');
                    const clienteExistente = clientes.find(c => po.cliente_id && String(c.id) === String(po.cliente_id))
                      || clientes.find(c => String(c['identificação'] || c.identificacao || c.documento || '').replace(/\D/g, '') === identificacaoOnline)
                      || clientes.find(c => String(c.telefone || '').replace(/\D/g, '') === String(po.cliente_telefone || '').replace(/\D/g, ''))
                      || {};
                    const telefonePedido = po.cliente_telefone || clienteExistente.telefone || '';
                    const pedidoAdaptado = {
                      id: po.id,
                      nomeCliente: po.cliente_nome,
                      cliente_id: po.cliente_id || clienteExistente.id || 0,
                      telefone: telefonePedido,
                      dataDevolucao: po.created_at, 
                      itens: itensParaImprimir,
                      observacoes: 'Solicitação Online - Aguardando Approvação',
                      taxa_entrega: 0,
                      desconto: 0
                    };
                    return (
                      <div key={po.id} className={`bg-gray-50 border p-4 rounded-3xl transition-all ${estaBloqueado ? 'border-red-600 shadow-[0_0_15px_rgba(239,68,68,0.25)]' : 'border-gray-100'}`}>
                        {estaBloqueado && (
                          <div className="flex items-center justify-center gap-2 mb-3 bg-red-600 text-white py-1.5 rounded-xl animate-pulse">
                            <i className="fa-solid fa-circle-exclamation"></i>
                            <span className="font-black text-[10px] uppercase tracking-tighter">Atenção: Lista Negra</span>
                          </div>
                        )}
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <h4 className={`font-black text-sm uppercase ${estaBloqueado ? 'text-red-600' : 'text-gray-800'}`}>{po.cliente_nome}</h4>
                            <p className="text-[9px] font-bold text-gray-600 uppercase mt-1">{formatarDataBR(po.created_at)}</p>
                          </div>
                          <div className="flex gap-1 ml-2">
                             <button onClick={() => abrirWhatsApp({ telefone: telefonePedido })} className="w-8 h-8 bg-green-500 text-white rounded-full flex items-center justify-center shadow-sm"><i className="fa-brands fa-whatsapp text-xs"></i></button>
                             <button onClick={() => gerarRomaneio(pedidoAdaptado)} className="w-8 h-8 bg-purple-600 text-white rounded-full flex items-center justify-center shadow-sm"><i className="fa-solid fa-list-check text-xs"></i></button>
                          </div>
                        </div>
                        <div className="mt-3 bg-white/50 p-3 rounded-xl border border-dashed border-gray-200">
                          <p className="text-[10px] font-bold text-gray-600 leading-tight">{po.itens_texto}</p>
                        </div>
                        <div className="flex gap-2 mt-4">
                          <button onClick={() => handleAceitarPedido(po)} className="flex-1 bg-green-500 text-white py-2 rounded-full text-[9px] font-black uppercase">Aceitar</button>
                          <button onClick={() => handleRecusarPedido(po.id)} className="bg-white border-2 border-red-500 text-red-500 px-4 py-2 rounded-full text-[9px] font-black uppercase">Recusar</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center mt-10 text-gray-600 uppercase font-black text-[9px]">Sem novos pedidos.</div>
              )}
            </div>
          </div>
        </aside>
      </div>

      {modalAberto && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-[35px] p-8 w-full max-w-2xl shadow-2xl border border-gray-100 animate-in zoom-in duration-300 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start mb-6">
              <div>
                <h3 className="text-xl font-black text-gray-800 uppercase italic">Editar Pedido</h3>
                <div className="flex items-center gap-2 mt-1">
                    {editandoData ? (
                        <input type="date" className="text-[10px] font-bold text-gray-600 border rounded px-1 outline-none" value={dadosPedidoFixo?.data_evento?.split('T')[0]} onChange={(e) => setDadosPedidoFixo({ ...dadosPedidoFixo, data_evento: e.target.value })} onBlur={() => setEditandoData(false)} autoFocus />
                    ) : (
                        <p className="text-[10px] font-bold text-gray-600 uppercase">Reserva: {formatarDataBR(dadosPedidoFixo?.data_evento)}</p>
                    )}
                    <button onClick={() => setEditandoData(!editandoData)} className="text-gray-600 hover:text-gray-600 transition-colors"><i className="fa-solid fa-pencil text-[9px]"></i></button>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  {editandoEvento ? (
                    <input type="date" aria-label="Data do evento" className="text-[10px] font-bold text-gray-600 border rounded px-1 outline-none" value={dadosPedidoFixo?.data_festa?.split('T')[0] || ''} onChange={(e) => setDadosPedidoFixo({ ...dadosPedidoFixo, data_festa: e.target.value })} onBlur={() => setEditandoEvento(false)} autoFocus />
                  ) : (
                    <p className="text-[10px] font-bold text-gray-600 uppercase">Data evento: {formatarDataBR(dadosPedidoFixo?.data_festa)}</p>
                  )}
                  <button aria-label="Editar data do evento" onClick={() => setEditandoEvento(!editandoEvento)} className="text-gray-600 hover:text-gray-600 transition-colors"><i className="fa-solid fa-pencil text-[9px]"></i></button>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  {editandoDevolucao ? (
                    <input type="date" className="text-[10px] font-bold text-gray-600 border rounded px-1 outline-none" min={new Date().toISOString().split('T')[0]} value={dadosPedidoFixo?.data_devolucao?.split('T')[0]} onChange={(e) => setDadosPedidoFixo({ ...dadosPedidoFixo, data_devolucao: e.target.value })} onBlur={() => setEditandoDevolucao(false)} autoFocus />
                  ) : (
                    <p className="text-[10px] font-bold text-gray-600 uppercase">Retirada: {formatarDataBR(dadosPedidoFixo?.data_devolucao)}</p>
                  )}
                  <button onClick={() => setEditandoDevolucao(!editandoDevolucao)} className="text-gray-600 hover:text-gray-600 transition-colors"><i className="fa-solid fa-pencil text-[9px]"></i></button>
                </div>
              </div>
              <button onClick={() => { setModalAberto(false); setEditandoDevolucao(false); setEditandoData(false); setEditandoEvento(false); }} className="text-gray-600 hover:text-red-500 text-2xl">×</button>
            </div>
            <div className="bg-gray-50 rounded-3xl p-6 mb-6">
              <h4 className="text-[9px] font-black text-gray-600 uppercase tracking-widest mb-4">Itens no Pedido</h4>
              <div className="space-y-3">
                {pedidoEmEdicao.map((item, idx) => {
                  if (item._deleted) return null;
                  return (
                    <div key={idx} className="flex items-center justify-between bg-white p-3 rounded-xl border border-gray-100 shadow-sm">
                      <div className="flex-1"><p className="text-xs font-black text-gray-700 uppercase">{item.item} {item._isNew && <span className="text-green-500 text-[8px] ml-2">(NOVO)</span>}</p></div>
                      <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2 bg-gray-50 px-3 py-1 rounded-lg"><span className="text-[8px] font-bold text-gray-600 uppercase">Qtd:</span><input type="number" className="w-12 bg-transparent text-center font-black text-sm outline-none" value={item.quantidade} min="1" onChange={(e) => handleAlterarQtdExistente(idx, parseInt(e.target.value))} /></div>
                        <button onClick={() => handleRemoverItemLista(idx)} className="text-red-500 hover:text-red-700 transition-colors"><i className="fa-solid fa-trash-can"></i></button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="border-t border-dashed border-gray-200 pt-6 mb-8">
              <h4 className="text-[9px] font-black text-[var(--brand-600)] uppercase tracking-widest mb-4">+ Adicionar Novo Item</h4>
              <div className="flex gap-3">
                <select className="flex-1 p-3 bg-gray-50 border-2 border-gray-100 rounded-xl outline-none font-bold text-xs text-gray-600" value={novoItemSelecionado} onChange={(e) => setNovoItemSelecionado(e.target.value)}>
                  <option value="">Selecione um produto...</option>
                  {estoque.map(e => (<option key={e.id} value={e.item}>{e.item} (Disp: {e.disponivel})</option>))}
                </select>
                <input type="number" min="1" placeholder="Qtd" className="w-20 p-3 bg-gray-50 border-2 border-gray-100 rounded-xl outline-none font-bold text-xs text-center" value={novaQtdItem} onChange={(e) => setNovaQtdItem(parseInt(e.target.value))} />
                <button onClick={handleAdicionarNovoItem} className="bg-green-500 hover:bg-green-600 text-white w-12 rounded-xl flex items-center justify-center transition-all shadow-lg"><i className="fa-solid fa-plus"></i></button>
              </div>
            </div>
            <div className="bg-gray-50 rounded-3xl p-6 mb-8 border border-gray-100">
              <label htmlFor="observacoes-edicao" className="text-[9px] font-black text-[var(--brand-600)] uppercase tracking-widest mb-3 block">OBS:</label>
              <textarea
                id="observacoes-edicao"
                rows={4}
                className="w-full p-4 bg-white border-2 border-gray-200 rounded-2xl text-sm font-bold text-gray-700 outline-none focus:border-[var(--brand-600)] resize-y"
                placeholder="Digite as observações do pedido..."
                value={observacoesBaseEdicao}
                onChange={(e) => setObservacoesBaseEdicao(e.target.value)}
              />
            </div>
            <div className="bg-gray-50 rounded-3xl p-6 mb-8 border border-gray-100">
              <h4 className="text-[9px] font-black text-blue-600 uppercase tracking-widest mb-4">Ajuste de Pagamento</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-[9px] font-black text-gray-600 uppercase mb-2 block">Taxa de entrega (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="w-full p-4 bg-white border-2 border-gray-200 rounded-2xl text-center font-black text-xl text-gray-700 outline-none focus:border-[var(--brand-600)]"
                    value={taxaEntregaEdicao}
                    onChange={(e) => setTaxaEntregaEdicao(Math.max(0, parseFloat(e.target.value) || 0))}
                  />
                </div>
                <div>
                  <label className="text-[9px] font-black text-red-500 uppercase mb-2 block">Desconto (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="w-full p-4 bg-red-50 border-2 border-red-200 rounded-2xl text-center font-black text-xl text-red-500 outline-none"
                    value={descontoEdicao}
                    onChange={(e) => setDescontoEdicao(Math.max(0, parseFloat(e.target.value) || 0))}
                  />
                </div>
                <div>
                  <label className="text-[9px] font-black text-blue-600 uppercase mb-2 block">Adiantamento (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="w-full p-4 bg-blue-50 border-2 border-blue-200 rounded-2xl text-center font-black text-xl text-blue-600 outline-none"
                    value={adiantamentoEdicao}
                    onChange={(e) => setAdiantamentoEdicao(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div>
                  <label className="text-[9px] font-black text-[var(--brand-600)] uppercase mb-2 block">Saldo Restante (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="w-full p-4 bg-orange-50 border-2 border-orange-200 rounded-2xl text-center font-black text-xl text-[var(--brand-600)] outline-none"
                    value={calcularSaldoEdicao()}
                    onChange={(e) => {
                      const novoSaldo = parseFloat(e.target.value) || 0;
                      setAdiantamentoEdicao(Math.max(0, calcularTotalEdicao() - novoSaldo));
                    }}
                  />
                </div>
              </div>
              <div className="mt-4 flex justify-between border-t border-gray-200 pt-3 text-xs font-black uppercase text-gray-700">
                <span>Total do Pedido:</span>
                <span>R$ {formatarMoeda(calcularTotalEdicao())}</span>
              </div>
            </div>
            <div className="flex gap-3">
              <button onClick={() => { setModalAberto(false); setEditandoDevolucao(false); setEditandoData(false); }} className="flex-1 p-4 bg-gray-100 text-gray-600 rounded-2xl font-black uppercase text-[10px] tracking-widest hover:bg-gray-200">Cancelar</button>
              <button onClick={handleSalvarAlteracoes} className="flex-1 p-4 bg-[var(--brand-600)] text-white rounded-2xl font-black uppercase text-[10px] tracking-widest shadow-lg">Salvar Alterações</button>
            </div>
          </div>
        </div>
      )}

      {avisoPlanoPlusAberto && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm" onClick={() => setAvisoPlanoPlusAberto(false)}>
          <section role="alertdialog" aria-modal="true" aria-labelledby="aviso-whatsapp-plus-titulo" className="w-full max-w-sm rounded-3xl bg-white p-7 text-center text-slate-800 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-rose-50 text-xl text-rose-600"><i className="fa-solid fa-bolt" /></span>
            <h2 id="aviso-whatsapp-plus-titulo" className="text-lg font-black">Assine o Plano Plus para usar essa função</h2>
            <button type="button" autoFocus onClick={() => setAvisoPlanoPlusAberto(false)} className="mt-6 w-full rounded-xl bg-[var(--brand-600)] px-4 py-3 text-sm font-bold text-white shadow-sm hover:brightness-95">Entendi</button>
          </section>
        </div>
      )}
    </div>
  );
};

export default OrderManagement;


