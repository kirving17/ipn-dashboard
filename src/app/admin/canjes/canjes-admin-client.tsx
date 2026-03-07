"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Row = {
  id: string;
  term_id: string;
  team_username: string;
  points_spent: number;
  status: string;
  note: string | null;
  created_at: string;
  prizes?: { name: string }[];
};

function fmt(s?: string){
  if(!s) return "";
  try { return new Date(s).toLocaleString(); } catch { return s; }
}

export default function CanjesAdminClient(){
  const [rows,setRows]=useState<Row[]>([]);
  const [loading,setLoading]=useState(false);
  const [msg,setMsg]=useState<string|null>(null);
  const [err,setErr]=useState<string|null>(null);

  async function load(){
    setErr(null); setMsg(null); setLoading(true);
    try{
      const { data: u } = await supabase.auth.getUser();
      if(!u.user) throw new Error("Inicia sesión en /admin primero.");

      const { data, error } = await supabase
        .from("prize_redemptions")
        .select("id,term_id,team_username,points_spent,status,note,created_at, prizes(name)")
        .order("created_at", { ascending: false })
        .limit(100);

      if(error) throw error;
      setRows((data as any) ?? []);
    } catch(e:any){
      setErr(e?.message ?? "Error cargando canjes.");
    } finally {
      setLoading(false);
    }
  }

  async function decide(r: Row, status: "approved"|"rejected"){
    setErr(null); setMsg(null); setLoading(true);
    try{
      const { data: u } = await supabase.auth.getUser();
      const uid = u.user?.id ?? null;
      if(!uid) throw new Error("Inicia sesión admin.");

      const { error: upErr } = await supabase
        .from("prize_redemptions")
        .update({ status, decided_at: new Date().toISOString(), decided_by: uid } as any)
        .eq("id", r.id);
      if(upErr) throw upErr;

      // Si apruebas y points_spent > 0, descuenta en ledger (opcional)
      if(status === "approved" && (r.points_spent ?? 0) > 0){
        const prizeName = (r as any).prizes?.[0]?.name ?? "Premio";
        const cost = Math.abs(Number(r.points_spent));

        const { data: tdata, error: tErr } = await supabase
          .from("teams")
          .select("id")
          .eq("username", r.team_username)
          .limit(1);
        if(tErr) throw tErr;
        const teamId = (tdata as any)?.[0]?.id;
        if(!teamId) throw new Error("No existe equipo para descontar puntos.");

        const { error: lErr } = await supabase.from("points_ledger").insert({
          term_id: r.term_id,
          team_id: teamId,
          points: -cost,
          category: "premio_canje",
          description: `Canje aprobado: ${prizeName} (-${cost} pts)`,
        } as any);
        if(lErr) throw lErr;
      }

      setMsg(`✅ Canje ${status === "approved" ? "aprobado" : "rechazado"}.`);
      await load();
    } catch(e:any){
      setErr(e?.message ?? "Error decidiendo canje.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(()=>{ load(); },[]);

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div>
            <div className="text-sm text-zinc-400">IPN • Admin</div>
            <h1 className="text-lg font-semibold">Canjes de premios</h1>
            <div className="text-xs text-zinc-500">Tabla: prize_redemptions</div>
          </div>
          <div className="flex gap-2">
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/admin">Admin</a>
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/premios">Premios</a>
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/publico">Público</a>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-6">
        <div className="flex items-center justify-between">
          <div className="text-sm text-zinc-400">Total: {rows.length}</div>
          <button onClick={load} disabled={loading}
            className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm hover:bg-zinc-900 disabled:opacity-60">
            {loading ? "..." : "Recargar"}
          </button>
        </div>

        {err && <div className="mt-4 rounded-xl border border-red-900/40 bg-red-950/40 px-3 py-2 text-sm text-red-200">{err}</div>}
        {msg && <div className="mt-4 rounded-xl border border-emerald-900/40 bg-emerald-950/40 px-3 py-2 text-sm text-emerald-200">{msg}</div>}

        <div className="mt-4 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
          <table className="w-full text-sm">
            <thead className="bg-zinc-900 text-zinc-300">
              <tr>
                <th className="px-4 py-3 text-left">Fecha</th>
                <th className="px-4 py-3 text-left">Equipo</th>
                <th className="px-4 py-3 text-left">Premio</th>
                <th className="px-4 py-3 text-right">Pts</th>
                <th className="px-4 py-3 text-left">Estado</th>
                <th className="px-4 py-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id} className="border-t border-zinc-800">
                  <td className="px-4 py-3">{fmt(r.created_at)}</td>
                  <td className="px-4 py-3 font-semibold">{r.team_username}</td>
                  <td className="px-4 py-3">{(r as any).prizes?.[0]?.name ?? "—"}</td>
                  <td className="px-4 py-3 text-right font-semibold">{r.points_spent}</td>
                  <td className="px-4 py-3">{r.status}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      <button disabled={loading || r.status !== "pending"} onClick={()=>decide(r,"approved")}
                        className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-200 disabled:opacity-50">
                        Aprobar
                      </button>
                      <button disabled={loading || r.status !== "pending"} onClick={()=>decide(r,"rejected")}
                        className="rounded-xl border border-red-900/40 bg-red-950/40 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-950/60 disabled:opacity-50">
                        Rechazar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length===0 && !err && (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-zinc-500">No hay solicitudes de canje.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
