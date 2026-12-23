import { Router } from 'express';
import { listEngineers } from '../controllers/user.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { listEngineersQuerySchema } from '../validators/user.validators.js';

const router = Router();

router.use(authenticate);
router.get('/engineers', validate({ query: listEngineersQuerySchema }), listEngineers);

export default router;
