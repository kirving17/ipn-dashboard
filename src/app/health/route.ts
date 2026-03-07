import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const missing: string[] = [];
  if (!url) missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!anon) missing.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");

  let dbOk = false;
  let dbError: string | null = null;

  if (missing.length === 0) {
    try {
      const supabase = createClient(url!, anon!);
      const { error } = await supabase.from("terms").select("id").limit(1);
      if (error) throw error;
      dbOk = true;
    } catch (e: any) {
      dbError = e?.message ?? String(e);
    }
  }

  return NextResponse.json({
    ok: missing.length === 0 && dbOk,
    env: { missing },
    db: { ok: dbOk, error: dbError },
    ts: new Date().toISOString(),
  });
}
