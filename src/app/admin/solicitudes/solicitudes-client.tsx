"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Row = {
  id: string;
  team_name: string;
  username: string;
  is_active: boolean;
  created_at: string;
  classrooms?: { name: string } | null;
};

function fmt(s?: string){
  if(!s) return "";
  try { return new Date(s).toLocaleString(); } catch { return s; }
}

export default function SolicitudesClient(){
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
        .from("teams")
        .select("id,team_name,username,is_active,created_at,classrooms(name)")
        .order("created_at",{ascending:false})
        .limit(50);

      if(error) throw error;

      // pendientes = is_active=false
      const pending = ((data as any) ?? []).filter((r:any)=> r.is_active === false);
      setRows(pending);
    }catch(e:any){
      setErr(e?.message ?? "Error cargando solicitudes.");
    }finally{
      setLoading(false);
    }
  }

  async function approve(id:string){
    setErr(null); setMsg(null); setLoading(true);
    try{
      const { error } = await supabase.from("teams").update({is_active:true} as any).eq("id",id);
      if(error) throw error;
      setMsg("✅ Equipo aprobado (activo).");
      await load();
    }catch(e:any){
      setErr(e?.message ?? "Error aprobando.");
    }finally{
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
            <h1 className="text-lg font-semibold">Solicitudes</h1>
            <div className="text-xs text-zinc-500">Equipos pendientes (is_active=false)</div>
          </div>
          <div className="flex gap-2">
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/admin">Admin</a>
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/puntos">Puntos</a>
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/publico">Público</a>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-6">
        <div className="flex items-center justify-between">
          <div className="text-sm text-zinc-400">Pendientes: {rows.length}</div>
          <button onClick={load} disabled={loading}
            className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm hover:bg-zinc-900 disabled:opacity-60">
            {loading ? "Cargando..." : "Recargar"}
          </button>
        </div>

        {err && <div className="mt-4 rounded-xl border border-red-900/40 bg-red-950/40 px-3 py-2 text-sm text-red-200">{err}</div>}
        {msg && <div className="mt-4 rounded-xl border border-emerald-900/40 bg-emerald-950/40 px-3 py-2 text-sm text-emerald-200">{msg}</div>}

        <div className="mt-4 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
          <table className="w-full text-sm">
            <thead className="bg-zinc-900 text-zinc-300">
              <tr>
                <th className="px-4 py-3 text-left">Fecha</th>
                <th className="px-4 py-3 text-left">Salón</th>
                <th className="px-4 py-3 text-left">Equipo</th>
                <th className="px-4 py-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r=>(
                <tr key={r.id} className="border-t border-zinc-800">
                  <td className="px-4 py-3">{fmt(r.created_at)}</td>
                  <td className="px-4 py-3">{(r as any).classrooms?.name ?? "—"}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold">{r.team_name}</div>
                    <div className="text-xs text-zinc-500">username: {r.username}</div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={()=>approve(r.id)} disabled={loading}
                      className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-200 disabled:opacity-60">
                      Aprobar
                    </button>
                  </td>
                </tr>
              ))}
              {rows.length===0 && !err && (
                <tr><td className="px-4 py-10 text-center text-zinc-500" colSpan={4}>No hay solicitudes pendientes.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
