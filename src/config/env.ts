import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().default(3000),
  PIPEDRIVE_API_TOKEN: z
    .string()
    .min(1, 'PIPEDRIVE_API_TOKEN is required for Pipedrive API access'),
  PIPEDRIVE_BASE_URL: z
    .string()
    .url()
    .default('https://api.pipedrive.com/v1'),
  WEBHOOK_PUBLIC_URL: z.string().url().optional(),
  PIPEDRIVE_WEBHOOK_SECRET: z.string().optional(),
});

const env = envSchema.parse(process.env);

export default env;

