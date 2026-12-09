import { Router } from 'express';
import { createJournalEntry, deleteJournalEntry, getJournalEntries } from '../controllers/journal';
import { authenticateJWT } from '../middleware/auth';

const router = Router();
router.use(authenticateJWT);

router.get('/', getJournalEntries);
router.post('/', createJournalEntry);
router.delete('/:id', deleteJournalEntry);

export default router;
