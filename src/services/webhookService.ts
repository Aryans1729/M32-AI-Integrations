import crypto from 'crypto';
import { IncomingHttpHeaders } from 'http';
import axios from 'axios';
import env from '../config/env';
import pipedriveClient from '../pipedrive/client';
import prisma from '../lib/prisma';
import logger from '../logger';

export type RegisterWebhookInput = Partial<{
  subscriptionUrl: string;
  eventAction: string;
  eventObject: string;
  secret: string;
}>;

export async function registerWebhook(input: RegisterWebhookInput) {
  let subscriptionUrl = input.subscriptionUrl;
  if (!subscriptionUrl) {
    subscriptionUrl = env.WEBHOOK_PUBLIC_URL;
  }
  
  if (!subscriptionUrl) {
    throw new Error(
      'Provide WEBHOOK_PUBLIC_URL in env or subscriptionUrl in request body',
    );
  }

  subscriptionUrl = subscriptionUrl.trim().replace(/\/+$/, '');
  if (!subscriptionUrl.endsWith('/webhook')) {
    subscriptionUrl = subscriptionUrl + '/webhook';
  }

  if (subscriptionUrl.startsWith('http://') && !subscriptionUrl.includes('localhost')) {
    throw new Error('Pipedrive requires HTTPS URLs for webhooks (use ngrok or similar)');
  }

  const secret = input.secret ?? env.PIPEDRIVE_WEBHOOK_SECRET;

  const body: Record<string, string> = {
    subscription_url: subscriptionUrl,
    event_action: input.eventAction ?? '*',
    event_object: input.eventObject ?? '*',
  };

  if (secret && secret.trim()) {
    body.secret = secret.trim();
  }

  logger.info(
    { subscriptionUrl, eventAction: body.event_action, eventObject: body.event_object },
    'Registering webhook with Pipedrive',
  );

  try {
    const response = await pipedriveClient.request<{
      data: { id: number };
      success: boolean;
      error?: string;
      error_info?: string;
    }>({
      method: 'post',
      url: '/webhooks',
      data: body,
    });

    logger.info(
      { webhookId: response?.data?.id, eventAction: body.event_action },
      'Webhook registered with Pipedrive',
    );

    return response;
  } catch (error: unknown) {
    if (axios.isAxiosError(error) && error.response) {
      const errorData = error.response.data as {
        error?: string;
        error_info?: string;
        error_code?: number;
        [key: string]: unknown;
      };
      
      const errorMessage = 
        errorData.error || 
        errorData.error_info || 
        JSON.stringify(errorData) ||
        error.message;

      logger.error(
        {
          status: error.response.status,
          statusText: error.response.statusText,
          error: errorData.error,
          errorInfo: errorData.error_info,
          errorCode: errorData.error_code,
          fullErrorData: errorData,
          requestBody: body,
          subscriptionUrl,
        },
        'Pipedrive webhook registration failed',
      );
      
      throw new Error(
        `Pipedrive webhook registration failed (${error.response.status}): ${errorMessage}`,
      );
    }
    throw error;
  }
}

const safeEqual = (a: string, b: string) => {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
};

export function verifyWebhookSignature(
  rawBody: Buffer,
  signatureHeader?: string,
): boolean | null {
  if (!env.PIPEDRIVE_WEBHOOK_SECRET) {
    return null;
  }

  if (!signatureHeader) {
    return false;
  }

  const expectedHex = crypto
    .createHmac('sha256', env.PIPEDRIVE_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');

  const expectedBase64 = crypto
    .createHmac('sha256', env.PIPEDRIVE_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('base64');

  return safeEqual(signatureHeader, expectedHex) || safeEqual(signatureHeader, expectedBase64);
}

export async function storeWebhookEvent(
  payload: unknown,
  headers: IncomingHttpHeaders,
  signatureValid: boolean | null,
) {
  const eventAction =
    (payload as any)?.event || (payload as any)?.event_action || 'unknown';
  const eventObject =
    (payload as any)?.meta?.object ||
    (payload as any)?.event_object ||
    'unknown';
  const pipedriveEventId =
    (payload as any)?.meta?.id ?? (payload as any)?.id ?? null;

  await prisma.webhookEvent.create({
    data: {
      eventAction: String(eventAction),
      eventObject: String(eventObject),
      pipedriveEventId:
        typeof pipedriveEventId === 'number' ? pipedriveEventId : null,
      payload: JSON.stringify(payload),
      signatureValid,
      rawHeaders: JSON.stringify(headers ?? {}),
    },
  });
}

export async function listWebhookEvents(limit = 50) {
  return prisma.webhookEvent.findMany({
    orderBy: { receivedAt: 'desc' },
    take: limit,
  });
}

