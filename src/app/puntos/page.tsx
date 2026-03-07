"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Term = { id: string; year: number; name: string; start_date: string };
type Team = { id: string; team_name: string; username: string; is_active: boolean; classrooms?: { name: string }[] };

type LedgerRow = {
  id: string;
  points: number;
  description: string;
  category: string;
  created_at: string;
  teams?: { team_name: string; username: string }[]; 
};

const CATEGORIES = [
  { key: "fecha_liga", label: "Fecha de liga (ganador = 5)" },
  { key: "fallback_rubric", label: "Fallback (rubrica semanal)" },
  { key: "asistencia_equipo", label: "Asistencia equipo" },
  { key: "puntualidad_equipo", label: "Puntualidad equipo" },
  { key: "comportamiento_equipo", label: "Comportamiento/participación" },
  { key: "quiz_grupal", label: "Quiz grupal" },
  { key: "reto_stem", label: "Reto STEM" },
  { key: "proyecto", label: "Proyecto" },
  { key: "bonus", label: "Bonus" },
  { key: "penalidad", label: "Penalidad" },
] as const;

function fmt(s?: string) {
  if (!s) return "";
  try { return new Date(s).toLocaleString(); } catch { return s; }
}

export default function PuntosPage() {
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [terms, setTerms] = useState<Term[]>([]);
  const [termId, setTermId] = useState<string>("");
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamId, setTeamId] = useState<string>("");

  const [category, setCategory] = useState<string>("asistencia_equipo");
  const [points, setPoints] = useState<number>(1);
  const [desc, setDesc] = useState<string>("");

  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [ledger, setLedger] = useState<LedgerRow[]>([]);

  async function refreshUser() {
    const { data } = await supabase.auth.getUser();
    setAuthEmail(data.user?.email ?? null);
  }

  async function loadTerms() {
    const { data, error } = await supabase
      .from("terms")
      .select("id,year,name,start_date")
      .order("start_date", { ascending: false });
    if (error) { setErr(error.message); return; }
    const list = (data as any) ?? [];
    setTerms(list);
    if (!termId && list[0]?.id) setTermId(list[0].id);
  }

  async function loadTeams() {
    const { data, error } = await supabase
      .from("teams")
      .select("id,team_name,username,is_active, classrooms(name)")
      .eq("is_active", true)
      .order("team_name", { ascending: true });
    if (error) { setErr(error.message); return; }
    const list = (data as any) ?? [];
    setTeams(list);
    if (!teamId && list[0]?.id) setTeamId(list[0].id);
  }

  async function loadLedger() {
    if (!termId) return;
    const { data, error } = await supabase
      .from("points_ledger")
      .select("id,points,description,category,created_at, teams(team_name,username)")
      .eq("term_id", termId)
      .order("created_at", { ascending: false })
      .limit(30);
    if (error) { setErr(error.message); return; }
    setLedger((data as any) ?? []);
  }

  useEffect(() => {
    refreshUser();
    loadTerms();
    loadTeams();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadLedger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [termId]);

  const selectedTeam = useMemo(() => teams.find(t => t.id === teamId), [teams, teamId]);

  async function addPoints() {
    setMsg(null); setErr(null);
    if (!authEmail) { setErr("Inicia sesión en /admin (auth) antes de agregar puntos."); return; }
    if (!termId) { setErr("No hay trimestre seleccionado."); return; }
    if (!teamId) { setErr("Selecciona un equipo."); return; }
    if (!desc.trim()) { setErr("Agrega una descripción."); return; }
    if (!Number.isFinite(points) || points === 0) { setErr("Puntos inválidos (puede ser negativo, pero no 0)."); return; }

    setLoading(true);
    try {
      const { error } = await supabase.from("points_ledger").insert({
        term_id: termId,
        team_id: teamId,
        points,
        category,
        description: desc.trim(),
      } as any);
      if (error) throw error;

      setMsg("✅ Puntos guardados.");
      setDesc("");
      setPoints(1);
      setCategory("asistencia_equipo");
      await loadLedger();
    } catch (e: any) {
      setErr(e?.message ?? "Error agregando puntos.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div>
            <div className="text-sm text-zinc-400">IPN</div>
            <h1 className="text-lg font-semibold">Admin — Puntos</h1>
          </div>
          <div className="flex gap-2">
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/admin">Admin</a>
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/publico">Público</a>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-6 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <div className="text-sm text-zinc-400">Agregar puntos</div>

          <div className="mt-4 grid gap-3">
            <label className="grid gap-1">
              <span className="text-sm text-zinc-300">Trimestre</span>
              <select value={termId} onChange={(e)=>setTermId(e.target.value)}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none">
                {terms.map(t => (
                  <option key={t.id} value={t.id}>{t.year} {t.name}</option>
                ))}
              </select>
            </label>

            <label className="grid gap-1">
              <span className="text-sm text-zinc-300">Equipo</span>
              <select value={teamId} onChange={(e)=>setTeamId(e.target.value)}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none">
                {teams.map(t => (
                  <option key={t.id} value={t.id}>
                    {(t.classrooms?.[0]?.name ?? "")} • {t.team_name} (u:{t.username})
                  </option>
                ))}
              </select>
              <span className="text-xs text-zinc-500">
                Seleccionado: {selectedTeam ? `${selectedTeam.team_name} (u:${selectedTeam.username})` : "—"}
              </span>
            </label>

            <label className="grid gap-1">
              <span className="text-sm text-zinc-300">Categoría</span>
              <select value={category} onChange={(e)=>setCategory(e.target.value)}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none">
                {CATEGORIES.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
              <div className="text-xs text-zinc-500">
                Tip: Si no hay actividad de liga esta semana, usa <b>Fallback (rúbrica semanal)</b> y describe el criterio
                (asistencia/puntualidad/comportamiento/mini-quiz/evidencia).
              </div>
            </label>

            <label className="grid gap-1">
              <span className="text-sm text-zinc-300">Puntos (puede ser negativo)</span>
              <input type="number" value={points} onChange={(e)=>setPoints(parseInt(e.target.value || "0",10))}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none" />
            </label>

            <label className="grid gap-1">
              <span className="text-sm text-zinc-300">Descripción</span>
              <input value={desc} onChange={(e)=>setDesc(e.target.value)}
                placeholder="Ej: Semana 3 - asistencia perfecta (rúbrica)"
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none" />
            </label>

            {err && <div className="rounded-xl border border-red-900/40 bg-red-950/40 px-3 py-2 text-sm text-red-200">{err}</div>}
            {msg && <div className="rounded-xl border border-emerald-900/40 bg-emerald-950/40 px-3 py-2 text-sm text-emerald-200">{msg}</div>}

            <button onClick={addPoints} disabled={loading}
              className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-zinc-900 hover:bg-zinc-200 disabled:opacity-60">
              {loading ? "Guardando..." : "Guardar puntos"}
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm text-zinc-400">Últimos movimientos</div>
              <div className="text-xs text-zinc-500">Trimestre seleccionado</div>
            </div>
            <button onClick={loadLedger} className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm hover:bg-zinc-900">
              Recargar
            </button>
          </div>

          <div className="mt-4 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
            <table className="w-full text-sm">
              <thead className="bg-zinc-900 text-zinc-300">
                <tr>
                  <th className="px-4 py-3 text-left">Fecha</th>
                  <th className="px-4 py-3 text-left">Equipo</th>
                  <th className="px-4 py-3 text-left">Cat.</th>
                  <th className="px-4 py-3 text-right">Pts</th>
                </tr>
              </thead>
              <tbody>
                {ledger.map((r) => (
                  <tr key={r.id} className="border-t border-zinc-800">
                    <td className="px-4 py-3">{fmt(r.created_at)}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{r.teams?.[0]?.team_name ?? "—"}</div>
                      <div className="text-xs text-zinc-500">{r.description}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">{r.category}</td>
                    <td className="px-4 py-3 text-right font-semibold">{r.points}</td>
                  </tr>
                ))}
                {ledger.length === 0 && (
                  <tr>
                    <td className="px-4 py-10 text-center text-zinc-500" colSpan={4}>
                      Sin movimientos.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-3 text-xs text-zinc-500">
            Estrategia cuando no hay “fecha de liga”: usa la categoría <b>fallback_rubric</b> con una descripción que indique
            el criterio aplicado. Así el ranking sigue vivo sin inventar actividades.
          </div>
        </div>
      </section>
    </main>
  );
}
