import { execFileSync } from 'node:child_process';

/** Reads the local server's addresses and keys, so none are stored in the project. */
export default function globalSetup(): void {
  const output = execFileSync('npx', ['supabase', 'status', '-o', 'json'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const status = JSON.parse(output.slice(output.indexOf('{'))) as Record<string, string>;
  for (const name of ['API_URL', 'PUBLISHABLE_KEY', 'SECRET_KEY']) {
    const value = status[name];
    if (!value) throw new Error(`"npx supabase start" is not running (${name} missing)`);
    process.env[`LOCAL_${name}`] = value;
  }
}
