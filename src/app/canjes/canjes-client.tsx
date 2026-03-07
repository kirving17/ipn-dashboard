"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Term = { id: string; year: number; name: string; start_date: string };
type Team = { id: string; team_name: string; username: string };
type Prize = { id: string; name: string; description: string | null; criteria_json: any };
type Redemption = { id: string; status: string; points_spent: number; created_at: string; prizes?: { name: string }[] };

function extractUsernameFromTeamEmail(email?: string | null) {
  const m = (email ?? "").match(/^team_(\d{1,10})@/);
  return m?.[1] ?? null;
}
function fmt(s?: string){ try { return new Date(s ?? "").toLocaleString(); } catch { return s ?? ""; } }

export default function CanjesClient() {
  const [teamUsername, setTeamUsername] = useState<string | null>(null);
  const [term, setTerm] = useState<Term | null>(null);
  const [team, setTeam] = useState<Team | null>(null);
  const [points, setPoints] = useState<number>(0);

  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [reqs, setReqs] = useState<Redemption[]>([]);

  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function loadAll() {
    setErr(null); setMsg(null); setLoading(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const uname = extractUsernameFromTeamEmail(u.user?.email ?? null);
      if (!uname) throw new Error("Debes entrar como equipo (/login).");
      setTeamUsername(uname);

      // term actual
      const { data: terms, error: tErr } = await supabase
        .from("terms")
        .select("id,year,name,start_date")
        .order("start_date", { ascending: false })
        .limit(1);
      if (tErr) throw tErr;
      const current = (terms as any)?.[0] ?? null;
      if (!current) throw new Error("No hay trimestre configurado.");
      setTerm(current);

      // team
      const { data: teams, error: teErr } = await supabase
        .from("teams")
        .select("id,team_name,username")
        .eq("username", uname)
        .limit(1);
      if (teErr) throw teErr;
      const trow = (teams as any)?.[0] ?? null;
      if (!trow) throw new Error("Tu equipo no existe o no está activo/visible todavía.");
      setTeam(trow);

      // puntos totales (sum ledger)
      const { data: led, error: lErr } = await supabase
        .from("points_ledger")
        .select("points")
        .eq("term_id", current.id)
        .eq("team_id", trow.id);
      if (lErr) throw lErr;
      const total = ((led as any) ?? []).reduce((a: number, r: any) => a + (r.points ?? 0), 0);
      setPoints(total);

      // premios activos
      const { data: pr, error: pErr } = await supabase
        .from("prizes")
        .select("id,name,description,criteria_json")
        .eq("is_active", true)
        .order("created_at", { ascending: false });
      if (pErr) throw pErr;
      setPrizes((pr as any) ?? []);

      // mis solicitudes
      const { data: rr, error: rErr } = await supabase
        .from("prize_redemptions")
        .select("id,status,points_spent,created_at, prizes(name)")
        .eq("term_id", current.id)
        .eq("team_username", uname)
        .order("created_at", { ascending: false })
        .limit(30);
      if (rErr) throw rErr;
      setReqs((rr as any) ?? []);
    } catch (e: any) {
      setErr(e?.message ?? "Error cargando canjes.");
    } finally {
      setLoading(false);
    }
  }

  async function requestRedeem(p: Prize) {
    setErr(null); setMsg(null); setLoading(true);
    try {
      if (!term?.id || !teamUsername) throw new Error("Sin sesión de equipo.");
      const c = p.criteria_json ?? {};
      const cost = Number(c.cost_points ?? 0); // opcional
      if (cost > 0 && points < cost) throw new Error(`No tienes puntos suficientes. Necesitas ${cost}.`);

      const { error } = await supabase.from("prize_redemptions").insert({
        term_id: term.id,
        team_username: teamUsername,
        prize_id: p.id,
        points_spent: cost,
        status: "pending",
      } as any);

      if (error) throw error;
      setMsg("✅ Solicitud de canje enviada (pendiente).");
      await loadAll();
    } catch (e: any) {
      setErr(e?.message ?? "Error solicitando canje.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadAll(); }, []);

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div>
            <div className="text-sm text-zinc-400">IPN • Canjes</div>
            <h1 className="text-lg font-semibold">{team?.team_name ?? "Equipo"}</h1>
            <div className="text-xs text-zinc-500">
              Usuario: {teamUsername ?? "—"} • Puntos: <span className="text-zinc-200 font-semibold">{points}</span>
            </div>
          </div>
          <div className="flex gap-2">
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/equipo">Equipo</a>
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/fichajes">Fichajes</a>
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/publico">Público</a>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-6 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm text-zinc-400">Premios disponibles</div>
              <div className="text-xs text-zinc-500">Si un premio tiene cost_points, se valida con tus puntos.</div>
            </div>
            <button onClick={loadAll} disabled={loading}
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm hover:bg-zinc-900 disabled:opacity-60">
              {loading ? "..." : "Recargar"}
            </button>
          </div>

          {err && <div className="mt-4 rounded-xl border border-red-900/40 bg-red-950/40 px-3 py-2 text-sm text-red-200">{err}</div>}
          {msg && <div className="mt-4 rounded-xl border border-emerald-900/40 bg-emerald-950/40 px-3 py-2 text-sm text-emerald-200">{msg}</div>}

          <div className="mt-4 space-y-3">
            {prizes.map(p => {
              const c = p.criteria_json ?? {};
              const cost = Number(c.cost_points ?? 0);
              return (
                <div key={p.id} className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
                  <div className="text-sm font-semibold">{p.name}</div>
                  <div className="text-xs text-zinc-400">{p.description ?? ""}</div>
                  <div className="mt-2 text-xs text-zinc-500">
                    {cost > 0 ? `Costo: ${cost} pts` : `Criterio: ${JSON.stringify(c)}`}
                  </div>
                  <button
                    disabled={loading}
                    onClick={() => requestRedeem(p)}
                    className="mt-3 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-200 disabled:opacity-60"
                  >
                    Solicitar canje
                  </button>
                </div>
              );
            })}
            {prizes.length === 0 && !err && (
              <div className="text-sm text-zinc-500">No hay premios activos.</div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <div className="text-sm text-zinc-400">Mis solicitudes</div>

          <div className="mt-4 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
            <table className="w-full text-sm">
              <thead className="bg-zinc-900 text-zinc-300">
                <tr>
                  <th className="px-4 py-3 text-left">Fecha</th>
                  <th className="px-4 py-3 text-left">Premio</th>
                  <th className="px-4 py-3 text-left">Estado</th>
                  <th className="px-4 py-3 text-right">Pts</th>
                </tr>
              </thead>
              <tbody>
                {reqs.map(r => (
                  <tr key={r.id} className="border-t border-zinc-800">
                    <td className="px-4 py-3">{fmt(r.created_at)}</td>
                    <td className="px-4 py-3">{(r as any).prizes?.[0]?.name ?? "—"}</td>
                    <td className="px-4 py-3">{r.status}</td>
                    <td className="px-4 py-3 text-right font-semibold">{r.points_spent}</td>
                  </tr>
                ))}
                {reqs.length === 0 && (
                  <tr><td className="px-4 py-10 text-center text-zinc-500" colSpan={4}>No has solicitado canjes.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-3 text-xs text-zinc-500">
            El admin aprobará o rechazará. (Luego automatizamos el descuento de puntos al aprobar.)
          </div>
        </div>
      </section>
    </main>
  );
}
