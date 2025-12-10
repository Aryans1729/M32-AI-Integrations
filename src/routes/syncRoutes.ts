import { Router } from 'express';
import { z } from 'zod';
import { syncAllDefault, syncEntities, type SyncEntity } from '../services/syncService';

const router = Router();

const entityEnum = z.enum(['organizations', 'contacts', 'deals']);
const bodySchema = z.object({
  entities: z.array(entityEnum).optional(),
});

router.post('/', async (req, res, next) => {
  try {
    const { entities } = bodySchema.parse(req.body ?? {});
    const defaultEntities: SyncEntity[] = [
      'organizations',
      'contacts',
      'deals',
    ];
    const toSync: SyncEntity[] = entities?.length ? entities : defaultEntities;
    const result = await syncEntities(toSync);
    res.json({ success: true, synced: result });
  } catch (err) {
    next(err);
  }
});

router.post('/all', async (_req, res, next) => {
  try {
    const result = await syncAllDefault();
    res.json({ success: true, synced: result });
  } catch (err) {
    next(err);
  }
});

export default router;

