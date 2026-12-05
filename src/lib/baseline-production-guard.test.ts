import { describe, expect, it } from 'vitest';
import { prepareProductionBaselineInvocation } from '../../scripts/baseline-production-guard';
import { runBaseline } from '../../scripts/baseline-runner';

const targetConfirmation = 'tienda_nube/main/neondb';
const productionEnvironment = {
  VERCEL_ENV: 'production',
  POSTGRES_URL_NON_POOLING: 'postgresql://neondb_owner@main-branch.neon.tech/neondb?sslmode=require',
  PGHOST_UNPOOLED: 'main-branch.neon.tech',
  PGDATABASE: 'neondb',
  PGUSER: 'neondb_owner',
};

function args(mode: 'preflight' | 'apply', confirmProduction = targetConfirmation, confirmDatabase?: string) {
  return [
    '--mode', mode,
    '--target-environment', 'production',
    '--confirm-production', confirmProduction,
    ...(confirmDatabase ? ['--confirm-database', confirmDatabase] : []),
  ];
}

describe('manual Production baseline guard', () => {
  it('prepares a read-only preflight only for the exact Production main target', () => {
    const invocation = prepareProductionBaselineInvocation(args('preflight'), productionEnvironment);

    expect(invocation.runnerArgs).toEqual([
      '--mode', 'preflight',
      '--expected-host', 'main-branch.neon.tech',
      '--expected-database', 'neondb',
      '--expected-user', 'neondb_owner',
      '--target-environment', 'production',
    ]);
    expect(invocation.runnerEnvironment.VERCEL_ENV).toBe('production');
    expect(invocation.runnerEnvironment.BASELINE_DATABASE_URL).toBe(productionEnvironment.POSTGRES_URL_NON_POOLING);
  });

  it('refuses to run from a non-Production Vercel environment', () => {
    expect(() => prepareProductionBaselineInvocation(args('preflight'), {
      ...productionEnvironment,
      VERCEL_ENV: 'preview',
    })).toThrow('VERCEL_ENV must be production.');
  });

  it('refuses a connection host that does not match Neon unpooled host', () => {
    expect(() => prepareProductionBaselineInvocation(args('preflight'), {
      ...productionEnvironment,
      PGHOST_UNPOOLED: 'different-host.neon.tech',
    })).toThrow('Production connection host does not match PGHOST_UNPOOLED.');
  });

  it('refuses a different project, branch, or database confirmation', () => {
    expect(() => prepareProductionBaselineInvocation(args('preflight', 'tienda_nube/preview/neondb'), productionEnvironment))
      .toThrow('Production target confirmation must be tienda_nube/main/neondb.');
  });

  it('requires the one-time apply flag and exact database confirmation for writes', () => {
    expect(() => prepareProductionBaselineInvocation(args('apply', targetConfirmation, 'neondb'), productionEnvironment))
      .toThrow('BASELINE_PRODUCTION_APPLY=1 is required for Production apply.');

    expect(() => prepareProductionBaselineInvocation(args('apply'), {
      ...productionEnvironment,
      BASELINE_PRODUCTION_APPLY: '1',
    })).toThrow('--confirm-database neondb is required for Production apply.');
  });

  it('prepares an apply only when both manual acknowledgements are present', () => {
    const invocation = prepareProductionBaselineInvocation(args('apply', targetConfirmation, 'neondb'), {
      ...productionEnvironment,
      BASELINE_PRODUCTION_APPLY: '1',
    });

    expect(invocation.runnerArgs).toEqual([
      '--mode', 'apply',
      '--expected-host', 'main-branch.neon.tech',
      '--expected-database', 'neondb',
      '--expected-user', 'neondb_owner',
      '--target-environment', 'production',
      '--confirm-database', 'neondb',
    ]);
  });

  it('keeps the general runner closed to Production', async () => {
    await expect(runBaseline([
      '--mode', 'preflight',
      '--expected-host', 'main-branch.neon.tech',
      '--expected-database', 'neondb',
      '--expected-user', 'neondb_owner',
      '--target-environment', 'production',
    ], {
      NODE_ENV: 'production',
      VERCEL_ENV: 'production',
      BASELINE_DATABASE_URL: productionEnvironment.POSTGRES_URL_NON_POOLING,
    } as NodeJS.ProcessEnv)).rejects.toThrow(
      'Production target is refused by the general runner; use the guarded manual Production entrypoint.'
    );
  });
});
