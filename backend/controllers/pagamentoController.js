import crypto from 'crypto';
import prisma from '../config/prisma.js';

function gerarSenhaPasse() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let senha = '';
  for (let i = 0; i < 8; i++) {
    senha += chars[crypto.randomInt(0, chars.length)];
  }
  return senha;
}

// POST /api/pagamentos/pix -> Cria Compra + Pagamento PENDENTE
export async function criarCobrancaPix(req, res, next) {
  try {
    const { usuarioId, valorCentavos, tipo } = req.body;
    const valorNumerico = Number(valorCentavos);

    if (!usuarioId || !valorNumerico || valorNumerico < 710 || valorNumerico % 710 !== 0) {
      return res.status(400).json({
        erro: 'O valor da recarga deve ser um múltiplo de R$ 7,10.',
      });
    }

    const usuario = await prisma.usuario.findUnique({ where: { id: usuarioId } });
    if (!usuario) {
      return res.status(404).json({ erro: 'Usuário não encontrado.' });
    }

    const tipoCompra =
      tipo || (usuario.tipo === 'VISITANTE' ? 'REFEICAO_VISITANTE' : 'RECARGA_CREDITO');

    const expiraEm = new Date(Date.now() + 15 * 60 * 1000);
    const idExterno = `SIM_${crypto.randomUUID()}`;
    const pixCopiaECola = `00020126580014br.gov.bcb.pix0136${idExterno}5204000053039865406${(
      valorNumerico / 100
    ).toFixed(2)}5802BR5913REFE UFABC6009SAO PAULO62070503***6304ABCD`;

    const compra = await prisma.compra.create({
      data: {
        usuarioId,
        tipo: tipoCompra,
        valorCentavos: valorNumerico,
        status: 'PENDENTE',
        expiraEm,
        pagamentos: {
          create: {
            provedor: 'SIMULADO',
            idExterno,
            metodo: 'PIX',
            status: 'PENDENTE',
            valorCentavos: valorNumerico, 
            pixCopiaECola,
            expiraEm,
            simulado: true,
          },
        },
      },
      include: {
        pagamentos: true,
      },
    });

    const pagamento = compra.pagamentos[0];

    return res.status(201).json({
      compraId: compra.id,
      pagamentoId: pagamento.id,
      tipo: compra.tipo,
      valorCentavos: pagamento.valorCentavos,
      pixCopiaECola: pagamento.pixCopiaECola,
      status: pagamento.status,
    });
  } catch (error) {
    next(error);
  }
}

// POST /api/pagamentos/:pagamentoId/simular-confirmacao -> Confirma Pix e credita saldo ou gera passe
export async function simularConfirmacaoPix(req, res, next) {
  try {
    const { pagamentoId } = req.params;

    const pagamento = await prisma.pagamento.findUnique({
      where: { id: pagamentoId },
      include: { compra: true },
    });

    if (!pagamento) {
      return res.status(404).json({ erro: 'Pagamento não encontrado.' });
    }

    if (pagamento.status === 'CONFIRMADO') {
      return res.json({ mensagem: 'Pagamento já confirmado.', status: 'CONFIRMADO' });
    }

    const resultado = await prisma.$transaction(async (tx) => {
      const agora = new Date();

      await tx.pagamento.update({
        where: { id: pagamento.id },
        data: { status: 'CONFIRMADO', confirmadoEm: agora },
      });

      await tx.compra.update({
        where: { id: pagamento.compraId },
        data: { status: 'PAGA', pagaEm: agora },
      });

      if (pagamento.compra.tipo === 'RECARGA_CREDITO') {
        const conta = await tx.contaCredito.upsert({
          where: { usuarioId: pagamento.compra.usuarioId },
          update: { saldoCentavos: { increment: pagamento.valorCentavos } },
          create: {
            usuarioId: pagamento.compra.usuarioId,
            saldoCentavos: pagamento.valorCentavos,
          },
        });

        await tx.movimentacao.create({
          data: {
            contaId: conta.id,
            tipo: 'CREDITO_RECARGA',
            valorCentavos: pagamento.valorCentavos,
            saldoAposCentavos: conta.saldoCentavos,
            compraId: pagamento.compraId,
            descricao: 'Recarga via Pix (Simulado)',
          },
        });

        return { saldoCentavos: conta.saldoCentavos, passe: null };
      } else {
        const passe = await tx.passe.create({
          data: {
            compraId: pagamento.compraId,
            usuarioId: pagamento.compra.usuarioId,
            senha: gerarSenhaPasse(),
            status: 'ATIVO',
            expiraEm: new Date(Date.now() + 120 * 60 * 1000), // 2h de validade
          },
        });

        return { saldoCentavos: null, passe };
      }
    });

    return res.json({
      mensagem: 'Pagamento Pix confirmado com sucesso!',
      status: 'CONFIRMADO',
      ...resultado,
    });
  } catch (error) {
    next(error);
  }
}