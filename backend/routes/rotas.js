import { Router } from 'express';
import usuarioRotas from './usuarioRotas.js';
import { login, cadastrar } from '../controllers/AuthController.js';
import {
  criarCobrancaPix,
  simularConfirmacaoPix,
} from '../controllers/pagamentoController.js';

const router = Router();

router.post('/login', login);
router.post('/usuarios', cadastrar);
router.use('/usuarios', usuarioRotas);

router.post('/pagamentos/pix', criarCobrancaPix);
router.post('/pagamentos/:pagamentoId/simular-confirmacao', simularConfirmacaoPix);

export default router;