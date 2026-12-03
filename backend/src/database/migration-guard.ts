//only these local databases run without confirmation; everything else (including Aiven) must be confirmed.
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1'];
const LOCAL_DATABASES = ['fitapp_dev', 'fitapp_test'];

//deliberately has no password field, so a password can never end up in the printed text.
export interface MigrationTarget {
  host: string;
  port: number;
  user: string;
  database: string;
}

export function describeTarget(target: MigrationTarget): string {
  return `${target.user}@${target.host}:${target.port}/${target.database}`;
}

//a known database name on a remote host still requires confirmation.
export function requiresConfirmation(target: MigrationTarget): boolean {
  const isLocalHost = LOCAL_HOSTS.includes(target.host.toLowerCase());
  const isKnownDatabase = LOCAL_DATABASES.includes(target.database);
  return !(isLocalHost && isKnownDatabase);
}
