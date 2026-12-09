import { Router } from 'express';
import { createStrategy, getStrategies, getStrategy, updateStrategy, deleteStrategy, compareStrategies } from '../controllers/strategies';
import { authenticateJWT } from '../middleware/auth';

const router = Router();

// Guard strategy endpoints
router.use(authenticateJWT);

router.post('/', createStrategy);
router.get('/', getStrategies);
router.post('/compare', compareStrategies);
router.get('/:id', getStrategy);
router.put('/:id', updateStrategy);
router.delete('/:id', deleteStrategy);

export default router;
