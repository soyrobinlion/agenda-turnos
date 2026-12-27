import { Logger } from '@nestjs/common';

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}

// ok: Expo aceptó el mensaje. invalidToken: el dispositivo ya no existe y su
// token debe borrarse.
export type PushOutcome =
  | { ok: true }
  | { ok: false; invalidToken: boolean; error: string };

// Contrato propio: así se puede cambiar de proveedor sin tocar el resto de la API.
export interface PushProvider {
  // Devuelve un resultado por mensaje, en el mismo orden.
  send(messages: PushMessage[]): Promise<PushOutcome[]>;
}

export const PUSH_PROVIDER = Symbol('PUSH_PROVIDER');

export const EXPO_TOKEN_REGEX = /^(Exponent|Expo)PushToken\[[A-Za-z0-9_-]{8,}\]$/;

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const BATCH_SIZE = 100; // máximo de mensajes por petición
const UNEXPECTED = 'Respuesta inesperada de Expo';

// Desarrollo: no envía nada; imprime la notificación en la consola de la API.
export class ConsolePushProvider implements PushProvider {
  private readonly logger = new Logger('Push (consola)');

  send(messages: PushMessage[]): Promise<PushOutcome[]> {
    for (const message of messages) {
      this.logger.log(`Para ${message.to}\n${message.title}\n${message.body}`);
    }
    return Promise.resolve(messages.map((): PushOutcome => ({ ok: true })));
  }
}

// Interpreta la respuesta de Expo: un "ticket" por mensaje, en el mismo orden.
export function parseExpoResponse(
  body: unknown,
  expected: number,
): PushOutcome[] {
  const data =
    typeof body === 'object' && body !== null && 'data' in body
      ? (body as { data?: unknown }).data
      : undefined;
  const tickets: unknown[] = Array.isArray(data)
    ? data
    : data === undefined || data === null
      ? []
      : [data];

  return Array.from({ length: expected }, (_, index): PushOutcome => {
    const ticket = tickets[index] as
      | { status?: string; message?: string; details?: { error?: string } }
      | undefined;
    if (ticket?.status === 'ok') return { ok: true };
    return {
      ok: false,
      invalidToken: ticket?.details?.error === 'DeviceNotRegistered',
      error: ticket?.message ?? UNEXPECTED,
    };
  });
}

// Producción: servicio de notificaciones push de Expo.
export class ExpoPushProvider implements PushProvider {
  private readonly logger = new Logger('Push (Expo)');

  constructor(private readonly accessToken?: string) {}

  async send(messages: PushMessage[]): Promise<PushOutcome[]> {
    const outcomes: PushOutcome[] = [];
    for (let index = 0; index < messages.length; index += BATCH_SIZE) {
      outcomes.push(
        ...(await this.sendBatch(messages.slice(index, index + BATCH_SIZE))),
      );
    }
    return outcomes;
  }

  private async sendBatch(batch: PushMessage[]): Promise<PushOutcome[]> {
    const failure = (error: string): PushOutcome[] =>
      batch.map((): PushOutcome => ({ ok: false, invalidToken: false, error }));

    try {
      const response = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(this.accessToken
            ? { Authorization: `Bearer ${this.accessToken}` }
            : {}),
        },
        body: JSON.stringify(
          batch.map((message) => ({
            to: message.to,
            title: message.title,
            body: message.body,
            data: message.data,
            sound: 'default',
          })),
        ),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) return failure(`Expo respondió ${response.status}`);
      return parseExpoResponse(await response.json(), batch.length);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`No se pudo contactar a Expo: ${message}`);
      return failure(message);
    }
  }
}
