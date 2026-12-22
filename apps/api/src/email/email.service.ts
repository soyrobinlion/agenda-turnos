import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EMAIL_PROVIDER,
  type EmailMessage,
  type EmailProvider,
} from './email.providers';

function escapeHtml(value: string): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };
  return value.replace(/[&<>"']/g, (char) => map[char] ?? char);
}

// Los métodos públicos nunca lanzan errores: si el envío falla, se registra en el
// log. Así una caída del proveedor no cambia la respuesta de la API.
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    @Inject(EMAIL_PROVIDER) private readonly provider: EmailProvider,
    private readonly config: ConfigService,
  ) {}

  private get appName(): string {
    return String(this.config.get('APP_NAME') ?? 'Agenda de turnos');
  }

  private get webUrl(): string {
    return String(this.config.get('WEB_APP_URL') ?? 'http://localhost:3001');
  }

  sendVerificationEmail(to: string, name: string, token: string): Promise<void> {
    const url = `${this.webUrl}/verify-email?token=${encodeURIComponent(token)}`;
    return this.deliver(
      this.compose(
        to,
        `Verifica tu correo en ${this.appName}`,
        name,
        [
          'Gracias por registrarte. Confirma tu correo para activar tu cuenta.',
          'El enlace vence en 24 horas.',
        ],
        { label: 'Verificar mi correo', url },
      ),
    );
  }

  sendPasswordResetEmail(to: string, name: string, token: string): Promise<void> {
    const url = `${this.webUrl}/reset-password?token=${encodeURIComponent(token)}`;
    return this.deliver(
      this.compose(
        to,
        `Restablece tu contraseña en ${this.appName}`,
        name,
        [
          'Recibimos una solicitud para restablecer tu contraseña.',
          'El enlace vence en 1 hora. Si no fuiste tú, ignora este mensaje.',
        ],
        { label: 'Restablecer contraseña', url },
      ),
    );
  }

  sendAccountExistsEmail(to: string, name: string): Promise<void> {
    return this.deliver(
      this.compose(
        to,
        `Ya tienes una cuenta en ${this.appName}`,
        name,
        [
          'Alguien intentó crear una cuenta con este correo, pero ya tienes una.',
          'Si fuiste tú, inicia sesión o restablece tu contraseña. Si no, ignora este mensaje.',
        ],
        {
          label: 'Restablecer contraseña',
          url: `${this.webUrl}/forgot-password`,
        },
      ),
    );
  }

  sendPasswordChangedEmail(to: string, name: string): Promise<void> {
    return this.deliver(
      this.compose(to, `Tu contraseña de ${this.appName} cambió`, name, [
        'Tu contraseña se cambió correctamente y se cerraron tus sesiones abiertas.',
        'Si no fuiste tú, restablece tu contraseña de inmediato y contacta a soporte.',
      ]),
    );
  }

  private compose(
    to: string,
    subject: string,
    name: string,
    paragraphs: string[],
    action?: { label: string; url: string },
  ): EmailMessage {
    const app = this.appName;
    const text = [
      `Hola ${name},`,
      '',
      ...paragraphs,
      ...(action ? ['', `${action.label}: ${action.url}`] : []),
      '',
      `— ${app}`,
    ].join('\n');

    const body = paragraphs
      .map((p) => `<p style="margin:0 0 12px">${escapeHtml(p)}</p>`)
      .join('');
    const button = action
      ? `<p style="margin:20px 0"><a href="${escapeHtml(action.url)}" style="background:#2563eb;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none">${escapeHtml(action.label)}</a></p><p style="font-size:12px;color:#666">Si el botón no funciona, copia este enlace: ${escapeHtml(action.url)}</p>`
      : '';
    const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#111"><p>Hola ${escapeHtml(name)},</p>${body}${button}<p style="color:#666">— ${escapeHtml(app)}</p></div>`;

    return { to, subject, html, text };
  }

  private async deliver(message: EmailMessage): Promise<void> {
    try {
      await this.provider.send(message);
    } catch (error) {
      this.logger.error(
        `No se pudo enviar el correo "${message.subject}": ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
