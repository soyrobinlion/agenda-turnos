import { EXPO_TOKEN_REGEX, parseExpoResponse } from './push.providers';

describe('parseExpoResponse', () => {
  it('interpreta tickets correctos, uno por mensaje y en orden', () => {
    const outcomes = parseExpoResponse(
      { data: [{ status: 'ok', id: 'a' }, { status: 'ok', id: 'b' }] },
      2,
    );
    expect(outcomes).toEqual([{ ok: true }, { ok: true }]);
  });

  it('marca como inválido el token que Expo ya no reconoce', () => {
    const outcomes = parseExpoResponse(
      {
        data: [
          { status: 'ok', id: 'a' },
          {
            status: 'error',
            message: 'no registrado',
            details: { error: 'DeviceNotRegistered' },
          },
        ],
      },
      2,
    );
    expect(outcomes[0]).toEqual({ ok: true });
    expect(outcomes[1]).toEqual({
      ok: false,
      invalidToken: true,
      error: 'no registrado',
    });
  });

  it('un error distinto no invalida el token', () => {
    const outcomes = parseExpoResponse(
      { data: [{ status: 'error', message: 'mensaje muy grande' }] },
      1,
    );
    expect(outcomes[0]).toEqual({
      ok: false,
      invalidToken: false,
      error: 'mensaje muy grande',
    });
  });

  it('acepta un solo ticket sin lista', () => {
    expect(parseExpoResponse({ data: { status: 'ok', id: 'a' } }, 1)).toEqual([
      { ok: true },
    ]);
  });

  it('trata una respuesta inesperada como fallo de todos los mensajes', () => {
    const outcomes = parseExpoResponse('basura', 2);
    expect(outcomes).toHaveLength(2);
    expect(outcomes.every((outcome) => !outcome.ok)).toBe(true);
  });
});

describe('EXPO_TOKEN_REGEX', () => {
  it('acepta tokens de Expo y rechaza el resto', () => {
    expect(
      EXPO_TOKEN_REGEX.test('ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]'),
    ).toBe(true);
    expect(EXPO_TOKEN_REGEX.test('ExpoPushToken[abcDEF123_-xyz]')).toBe(true);
    expect(EXPO_TOKEN_REGEX.test('cualquier-cosa')).toBe(false);
    expect(EXPO_TOKEN_REGEX.test('ExponentPushToken[]')).toBe(false);
  });
});
