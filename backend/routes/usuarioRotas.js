import { Router } from 'express';
import { buscarHomeUsuario } from '../controllers/usuariosController.js';

const router = Router();

router.get('/:id/home', buscarHomeUsuario);

export default router;