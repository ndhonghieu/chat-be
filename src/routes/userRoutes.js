// routes/userRoutes.js
import express from 'express';
import authenticate from '../apps/middlewares/auth.js';
import { syncUsers } from '../apps/controllers/userController.js';

const router = express.Router();

router.post('/sync', authenticate, syncUsers);

export default router;
