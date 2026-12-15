import { describe, expect, it } from 'vitest';
import { buildSignature, isSignable, stripSignature } from './signature';

describe('buildSignature', () => {
  it('uses the first name', () => {
    expect(buildSignature('  Andi  Beispiel ')).toBe('– Andi, Bosch Service Sichler');
  });

  it('is null without a usable name', () => {
    expect(buildSignature('')).toBeNull();
    expect(buildSignature(null)).toBeNull();
    expect(buildSignature('andi@example.com')).toBeNull();
  });
});

describe('stripSignature', () => {
  it('removes only a trailing signature', () => {
    expect(stripSignature('Hallo\n\n– Andi, Bosch Service Sichler')).toBe('Hallo');
    expect(stripSignature('– Andi, Bosch Service Sichler\n\nHallo')).toBe(
      '– Andi, Bosch Service Sichler\n\nHallo'
    );
  });
});

describe('isSignable', () => {
  it('signs text and typed captions', () => {
    expect(isSignable({ messageType: 'text', contentText: 'Hallo' })).toBe(true);
    expect(isSignable({ messageType: 'image', contentText: 'So sieht es aus' })).toBe(true);
  });

  it('leaves everything else alone', () => {
    expect(isSignable({ messageType: 'image', contentText: undefined })).toBe(false);
    expect(
      isSignable({ messageType: 'document', contentText: 'a.pdf', filename: 'a.pdf' })
    ).toBe(false);
    expect(isSignable({ messageType: 'template', contentText: 'Hallo' })).toBe(false);
    expect(isSignable({ messageType: 'audio', contentText: 'x' })).toBe(false);
  });
});
