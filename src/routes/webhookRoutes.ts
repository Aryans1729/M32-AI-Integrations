import { Router } from 'express';
import { z } from 'zod';
import {
  listWebhookEvents,
  registerWebhook,
  storeWebhookEvent,
  verifyWebhookSignature,
  type RegisterWebhookInput,
} from '../services/webhookService';

const router = Router();

const registerSchema = z.object({
  subscriptionUrl: z.string().url().optional(),
  eventAction: z.string().optional(),
  eventObject: z.string().optional(),
  secret: z.string().optional(),
});

router.post('/register', async (req, res, next) => {
  try {
    const body = registerSchema.parse(
      req.body ?? {},
    ) as RegisterWebhookInput;
    
    const response = await registerWebhook(body);
    res.json({ success: true, webhook: response });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const logger = (await import('../logger')).default;
    const rawBody = req.body as Buffer;
    
    if (!Buffer.isBuffer(rawBody)) {
      res.status(400).json({ error: 'Expected raw JSON body' });
      return;
    }

    const signature = req.header('x-pipedrive-signature') ?? undefined;
    const signatureValid = verifyWebhookSignature(rawBody, signature);

    const payload = rawBody.length ? JSON.parse(rawBody.toString('utf8')) : {};
    
    logger.info({ 
      eventAction: (payload as any)?.event || (payload as any)?.event_action,
      eventObject: (payload as any)?.meta?.object || (payload as any)?.event_object,
      signatureValid 
    }, 'Webhook event received from Pipedrive');
    
    await storeWebhookEvent(payload, req.headers, signatureValid ?? null);

    res.status(200).json({ received: true, signatureValid });
  } catch (err) {
    next(err);
  }
});

router.get('/events', async (req, res, next) => {
  try {
    const limit = req.query.limit
      ? z.coerce.number().min(1).max(200).parse(req.query.limit)
      : 50;
    const events = await listWebhookEvents(limit);
    res.json({ data: events });
  } catch (err) {
    next(err);
  }
});

export default router;

