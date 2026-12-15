import { describe, expect, it } from 'vitest';
import { buildReplySignature, signReply } from './reply-signature';

describe('buildReplySignature', () => {
  it('uses the first name and the company', () => {
    expect(buildReplySignature('  Erika Mustermann ')).toBe(
      '– Erika, Bosch Service Sichler'
    );
  });

  it.each([null, undefined, '  ', 'Bosch Service Sichler'])(
    'uses only the company for %j',
    (name) => {
      expect(buildReplySignature(name)).toBe('– Bosch Service Sichler');
    }
  );
});

describe('signReply', () => {
  const signature = '– Erika, Bosch Service Sichler';

  it('puts the signature on its own line', () => {
    expect(signReply('Hallo', signature, 4096)).toBe(`Hallo\n${signature}`);
  });

  it('does not sign twice', () => {
    const signed = signReply('Hallo', signature, 4096);
    expect(signReply(signed, signature, 4096)).toBe(signed);
  });

  it('leaves the text alone when signing would exceed the limit', () => {
    expect(signReply('x'.repeat(1020), signature, 1024)).toHaveLength(1020);
  });

  it('never turns an empty text into a message', () => {
    expect(signReply('', signature, 4096)).toBe('');
  });
});
