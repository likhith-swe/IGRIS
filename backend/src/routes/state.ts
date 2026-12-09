import { Router } from 'express';
import { getState, updateState } from '../controllers/state';
import { authenticateJWT } from '../middleware/auth';

const router = Router();
router.use(authenticateJWT);

router.get('/', getState);
router.put('/', updateState);

export default router;
