export function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v || !v.trim()) {
    throw new Error(`Missing env var: ${name}. Add it to .env.local (local) and Vercel env vars.`);
  }
  return v;
}
