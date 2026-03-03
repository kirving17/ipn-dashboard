import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url) throw new Error("Missing env var: NEXT_PUBLIC_SUPABASE_URL (check .env.local)");
if (!anon) throw new Error("Missing env var: NEXT_PUBLIC_SUPABASE_ANON_KEY (check .env.local)");

export const supabase = createClient(url, anon);
