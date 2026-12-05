type ProductionEnvironment = Record<string, string | undefined>;

type Mode = 'preflight' | 'apply';

const CONFIRMED_TARGET = 'tienda_nube/main/neondb';
const EXPECTED_DATABASE = 'neondb';
const EXPECTED_USER = 'neondb_owner';

function readOption(argv: string[], option: string): string | undefined {
  const positions = argv.flatMap((value, index) => value === option ? [index] : []);
  if (positions.length > 1) throw new Error(`Duplicate argument: ${option}`);
  if (positions.length === 0) return undefined;
  const value = argv[positions[0] + 1];
  if (!value || value.startsWith('--')) throw new Error(`Missing value for ${option}.`);
  return value;
}

export function prepareProductionBaselineInvocation(
  argv: string[],
  env: ProductionEnvironment = process.env,
): { runnerArgs: string[]; runnerEnvironment: NodeJS.ProcessEnv } {
  if (env.VERCEL_ENV !== 'production') throw new Error('VERCEL_ENV must be production.');

  const allowedOptions = new Set([
    '--mode', '--target-environment', '--confirm-production', '--confirm-database',
  ]);
  for (let index = 0; index < argv.length; index += 1) {
    const option = argv[index];
    if (!option.startsWith('--') || !allowedOptions.has(option)) {
      throw new Error('Unknown Production baseline argument.');
    }
    index += 1;
  }

  const mode = readOption(argv, '--mode');
  if (mode !== 'preflight' && mode !== 'apply') throw new Error('--mode must be preflight or apply.');
  if (readOption(argv, '--target-environment') !== 'production') {
    throw new Error('--target-environment must be production.');
  }
  if (readOption(argv, '--confirm-production') !== CONFIRMED_TARGET) {
    throw new Error(`Production target confirmation must be ${CONFIRMED_TARGET}.`);
  }

  const confirmation = readOption(argv, '--confirm-database');
  if (mode === 'apply') {
    if (env.BASELINE_PRODUCTION_APPLY !== '1') {
      throw new Error('BASELINE_PRODUCTION_APPLY=1 is required for Production apply.');
    }
    if (confirmation !== EXPECTED_DATABASE) {
      throw new Error(`--confirm-database ${EXPECTED_DATABASE} is required for Production apply.`);
    }
  } else if (confirmation) {
    throw new Error('--confirm-database is only valid for apply.');
  }

  const connectionString = env.POSTGRES_URL_NON_POOLING?.trim();
  if (!connectionString) throw new Error('POSTGRES_URL_NON_POOLING is required for Production baseline.');
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error('POSTGRES_URL_NON_POOLING must be a valid PostgreSQL URL.');
  }

  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname) {
    throw new Error('POSTGRES_URL_NON_POOLING must identify a PostgreSQL host.');
  }
  if (!env.PGHOST_UNPOOLED || url.hostname.toLowerCase() !== env.PGHOST_UNPOOLED.toLowerCase()) {
    throw new Error('Production connection host does not match PGHOST_UNPOOLED.');
  }
  if (decodeURIComponent(url.pathname.slice(1)) !== EXPECTED_DATABASE || env.PGDATABASE !== EXPECTED_DATABASE) {
    throw new Error(`Production connection database must be ${EXPECTED_DATABASE}.`);
  }
  if (decodeURIComponent(url.username) !== EXPECTED_USER || env.PGUSER !== EXPECTED_USER) {
    throw new Error(`Production connection role must be ${EXPECTED_USER}.`);
  }
  if (/(?:^|[-.])pooler(?:[-.]|$)/i.test(url.hostname)) {
    throw new Error('Production migration requires a direct PostgreSQL endpoint, not a pooler.');
  }

  return {
    runnerArgs: [
      '--mode', mode,
      '--expected-host', url.hostname,
      '--expected-database', EXPECTED_DATABASE,
      '--expected-user', EXPECTED_USER,
      '--target-environment', 'production',
      ...(mode === 'apply' ? ['--confirm-database', EXPECTED_DATABASE] : []),
    ],
    runnerEnvironment: {
      ...env,
      NODE_ENV: env.NODE_ENV === 'development' || env.NODE_ENV === 'test' || env.NODE_ENV === 'production'
        ? env.NODE_ENV
        : 'production',
      VERCEL_ENV: 'production',
      BASELINE_DATABASE_URL: connectionString,
    },
  };
}
