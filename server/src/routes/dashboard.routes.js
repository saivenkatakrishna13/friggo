import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { Router } from 'express';
import { getDashboardStats } from '../controllers/dashboard.controller.js';
import { authenticate } from '../middleware/authenticate.js';

const router = Router();

router.use(authenticate);
router.get('/stats', validate({ query: z.strictObject({}) }), getDashboardStats);

export default router;
