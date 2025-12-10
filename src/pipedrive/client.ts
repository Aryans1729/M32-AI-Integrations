import type { AxiosInstance, AxiosRequestConfig } from 'axios';
import axios from 'axios';
import retry from 'retry';
import env from '../config/env';
import logger from '../logger';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type PaginationInfo = {
  more_items_in_collection?: boolean;
  next_start?: number;
  start?: number;
  limit?: number;
};

export type PipedriveListResponse<T> = {
  data: T[];
  additional_data?: {
    pagination?: PaginationInfo;
  };
};

class PipedriveClient {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: env.PIPEDRIVE_BASE_URL,
      timeout: 15_000,
      params: { api_token: env.PIPEDRIVE_API_TOKEN },
    });
  }

  async request<T>(config: AxiosRequestConfig): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const operation = retry.operation({
        retries: 3,
        factor: 2,
        minTimeout: 500,
        maxTimeout: 4000,
      });

      operation.attempt(async (currentAttempt: number) => {
        try {
          const response = await this.client.request<T>(config);
          resolve(response.data);
        } catch (error: unknown) {
          const isAxios = axios.isAxiosError(error);
          const status = isAxios ? error.response?.status : undefined;
          const retryable = !status || status >= 500 || status === 429;

          if (retryable && operation.retry(error as Error)) {
            const retryAfterSeconds = isAxios
              ? Number(error.response?.headers?.['retry-after'])
              : NaN;
            const baseDelay = Math.min(500 * Math.pow(2, currentAttempt - 1), 4000);
            const delay = Number.isFinite(retryAfterSeconds)
              ? retryAfterSeconds * 1000
              : baseDelay;

            logger.warn(
              {
                attempt: currentAttempt,
                status,
                path: config.url,
                retryAfterMs: delay,
              },
              'Retrying Pipedrive request',
            );
            if (delay) {
              await wait(delay);
            }
            return;
          }

          reject(operation.mainError() || error);
        }
      });
    });
  }

  async getAll<T>(
    path: string,
    params?: Record<string, unknown>,
  ): Promise<T[]> {
    const items: T[] = [];
    let start = 0;
    const limit = 50;
    let more = true;

    while (more) {
      const response = await this.request<PipedriveListResponse<T>>({
        method: 'get',
        url: path,
        params: {
          ...params,
          start,
          limit,
        },
      });

      if (Array.isArray(response.data)) {
        items.push(...response.data);
      }

      const pagination = response.additional_data?.pagination;
      more = Boolean(pagination?.more_items_in_collection);
      start = pagination?.next_start ?? start + limit;
    }

    return items;
  }
}

const pipedriveClient = new PipedriveClient();

export default pipedriveClient;

