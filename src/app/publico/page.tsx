import PublicoClient from "./publico-client";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

type LeaderRow = {
  team_id: string;
  team_name: string;
  username: string;
  classroom: string;
  total_points: number;
};

type MemberRow = {
  team_id: string;
  role: string;
  students: { first_name: string; last_name: string }[]; // <- viene como array
};

function supabaseServer() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  return createClient(url, anon);
}

export default async function PublicoPage() {
  const supabase = supabaseServer();

  const { data: leaderboard, error: lbErr } = await supabase
    .from("v_team_leaderboard")
    .select("*")
    .order("total_points", { ascending: false });

  const { data: members, error: memErr } = await supabase
    .from("team_memberships")
    .select("team_id, role, students(first_name,last_name)")
    .eq("is_active", true);

  if (lbErr) return <div style={{ padding: 24 }}>Error leaderboard: {lbErr.message}</div>;
  if (memErr) return <div style={{ padding: 24 }}>Error miembros: {memErr.message}</div>;

  return (
    <PublicoClient
      leaderboard={(leaderboard ?? []) as LeaderRow[]}
      members={(members ?? []) as unknown as MemberRow[]}
    />
  );
}
