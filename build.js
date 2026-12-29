import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const dist = join(root, 'dist');

const supabaseUrl =
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  '';
const supabaseAnonKey =
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

if (!existsSync(dist)) mkdirSync(dist, { recursive: true });

let html = readFileSync(join(root, 'index.html'), 'utf8');
html = html
  .replaceAll('https://xysxwvritzldrdpatbxj.supabase.co', supabaseUrl)
  .replaceAll('sb_publishable_Rq2gT5H79eve5hRpx4fGKg_-mpeJXIY', supabaseAnonKey);
writeFileSync(join(dist, 'index.html'), html, 'utf8');

if (existsSync(join(root, 'js'))) {
  cpSync(join(root, 'js'), join(dist, 'js'), { recursive: true });
}
if (existsSync(join(root, 'assets'))) {
  cpSync(join(root, 'assets'), join(dist, 'assets'), { recursive: true });
}

console.log('[build] dist ready. Supabase configured:', Boolean(supabaseUrl && supabaseAnonKey));