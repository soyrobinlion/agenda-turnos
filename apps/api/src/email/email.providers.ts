import { Logger } from '@nestjs/common';
import { Resend } from 'resend';

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

// Contrato propio: así se puede cambiar de proveedor sin tocar el resto de la API.
export interface EmailProvider {
  send(message: EmailMessage): Promise<void>;
}

export const EMAIL_PROVIDER = Symbol('EMAIL_PROVIDER');

// Desarrollo: no envía nada; imprime el correo en la consola de la API.
export class ConsoleEmailProvider implements EmailProvider {
  private readonly logger = new Logger('Correo (consola)');

  send(message: EmailMessage): Promise<void> {
    this.logger.log(
      `\n--- Correo para ${message.to} ---\nAsunto: ${message.subject}\n${message.text}\n--- fin del correo ---`,
    );
    return Promise.resolve();
  }
}

// Producción: Resend. El remitente debe pertenecer a un dominio verificado.
export class ResendEmailProvider implements EmailProvider {
  private readonly client: Resend;

  constructor(
    apiKey: string,
    private readonly from: string,
  ) {
    this.client = new Resend(apiKey);
  }

  async send(message: EmailMessage): Promise<void> {
    const { error } = await this.client.emails.send({
      from: this.from,
      to: [message.to],
      subject: message.subject,
      html: message.html,
      text: message.text,
    });
    if (error) {
      throw new Error(`Resend rechazó el correo: ${JSON.stringify(error)}`);
    }
  }
}
