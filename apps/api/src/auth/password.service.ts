import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';

@Injectable()
export class PasswordService {
  private dummyHash: Promise<string> | null = null;

  // argon2id con los parámetros por defecto de la librería.
  hash(password: string): Promise<string> {
    return argon2.hash(password);
  }

  // Devuelve false si la contraseña no coincide o si el hash guardado es inválido.
  async verify(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  // Gasta el mismo tiempo que una verificación real cuando el usuario no existe,
  // para que la respuesta no delate qué correos están registrados.
  async verifyDummy(password: string): Promise<void> {
    this.dummyHash ??= argon2.hash(randomBytes(16).toString('hex'));
    await this.verify(await this.dummyHash, password);
  }
}
