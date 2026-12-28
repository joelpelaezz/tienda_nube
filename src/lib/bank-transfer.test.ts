import { describe, expect, it } from 'vitest';
import { getAliasError, getCbuError, hasBankDetails, normalizeCbu } from './bank-transfer';

describe('bank details', () => {
  it('accepts a CBU or CVU with its check digits', () => {
    expect(getCbuError('2850590940090418135201')).toBeNull();
    expect(getCbuError('28505909 40090418135201')).toBeNull();
    expect(normalizeCbu('28505909-40090418135201')).toBe('2850590940090418135201');
    expect(getCbuError('')).toBeNull();
  });
  it('catches a mistyped digit before a customer pays someone else', () => {
    expect(getCbuError('2850590940090418135211')).toMatch(/número/);
    expect(getCbuError('2850591940090418135201')).toMatch(/número/);
    expect(getCbuError('123')).toMatch(/22/);
  });
  it('checks the alias format', () => {
    expect(getAliasError('mi.tienda-24')).toBeNull();
    expect(getAliasError('')).toBeNull();
    expect(getAliasError('corto')).toMatch(/6/);
    expect(getAliasError('mi tienda')).not.toBeNull();
  });
  it('needs an alias or a CBU', () => {
    expect(hasBankDetails({ bankTransferAlias: '', bankTransferCbu: '' })).toBe(false);
    expect(hasBankDetails({ bankTransferAlias: 'mi.tienda', bankTransferCbu: '' })).toBe(true);
  });
});
