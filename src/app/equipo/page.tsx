"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type TeamRow = {
  id: string;
  team_name: string;
  username: string;
  is_active: boolean;
  classrooms?: { name: string }[];
};

type MemberRow = {
  role: string;
  students?: { first_name: string; last_name: string }[];
};

type LedgerRow = {
  id: string;
  points: number;
  category: string;
  description: string;
  created_at: string;
};

type TermRow = { id: string; year: number; name: string; start_date: string };

function fmt(s?: string) {
  if (!s) return "";
  try { return new Date(s).toLocaleString(); } catch { return s; }
}

function extractUsernameFromTeamEmail(email?: string | null) {
  // email format: team_<username>@ipn.local
  if (!email) return null;
  const m = email.match(/^team_(\d{1,10})@/);
  return m?.[1] ?? null;
}

export default function EquipoPage() {
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [username, setUsername] = useState<string | null>(null);

  const [term, setTerm] = useState<TermRow | null>(null);
  const [team, setTeam] = useState<TeamRow | null>(null);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const totalPoints = useMemo(() => ledger.reduce((a, r) => a + (r.points ?? 0), 0), [ledger]);

  async function logout() {
    await supabase.auth.signOut();
    window.location.href = "/login";
  }

  async function loadAll() {
    setErr(null);
    setLoading(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const email = userData.user?.email ?? null;
      setAuthEmail(email);

      const u = extractUsernameFromTeamEmail(email);
      setUsername(u);
      if (!u) throw new Error("Sesión no corresponde a un equipo (email team_<username>@ipn.local).");

      // term actual (último por start_date)
      const { data: terms, error: tErr } = await supabase
        .from("terms")
        .select("id,year,name,start_date")
        .order("start_date", { ascending: false })
        .limit(1);
      if (tErr) throw tErr;
      const currentTerm = (terms as any)?.[0] ?? null;
      if (!currentTerm) throw new Error("No hay trimestre (terms) creado.");
      setTerm(currentTerm);

      // team por username
      const { data: t, error: teamErr } = await supabase
        .from("teams")
        .select("id,team_name,username,is_active, classrooms(name)")
        .eq("username", u)
        .limit(1);
      if (teamErr) throw teamErr;
      const teamRow = (t as any)?.[0] ?? null;
      if (!teamRow) throw new Error("No existe equipo con ese username (aún no aprobado por admin).");
      setTeam(teamRow);

      // members activos
      const { data: mem, error: mErr } = await supabase
        .from("team_memberships")
        .select("role, students(first_name,last_name)")
        .eq("term_id", currentTerm.id)
        .eq("team_id", teamRow.id)
        .eq("is_active", true);
      if (mErr) throw mErr;
      setMembers((mem as any) ?? []);

      // ledger últimos 20
      const { data: led, error: lErr } = await supabase
        .from("points_ledger")
        .select("id,points,category,description,created_at")
        .eq("term_id", currentTerm.id)
        .eq("team_id", teamRow.id)
        .order("created_at", { ascending: false })
        .limit(20);
      if (lErr) throw lErr;
      setLedger((led as any) ?? []);
    } catch (e: any) {
      setErr(e?.message ?? "Error cargando dashboard.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) {
    return (
      <main className="min-h-screen bg-zinc-950 text-zinc-100">
        <div className="mx-auto max-w-4xl px-4 py-10 text-zinc-300">Cargando...</div>
      </main>
    );
  }

  if (err) {
    return (
      <main className="min-h-screen bg-zinc-950 text-zinc-100">
        <div className="mx-auto max-w-4xl px-4 py-10">
          <h1 className="text-2xl font-semibold">Dashboard del equipo</h1>
          <div className="mt-4 rounded-xl border border-red-900/40 bg-red-950/40 px-4 py-3 text-sm text-red-200">
            {err}
          </div>
          <div className="mt-6 flex gap-2">
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/login">
              Ir a Login
            </a>
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/publico">
              Ver Público
            </a>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div>
            <div className="text-sm text-zinc-400">IPN • {term ? `${term.year} ${term.name}` : ""}</div>
            <h1 className="text-lg font-semibold">{team?.team_name}</h1>
            <div className="text-xs text-zinc-500">Usuario: {team?.username} • Salón: {team?.classrooms?.[0]?.name ?? "—"}</div>
          </div>
          <div className="flex gap-2">
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/publico">Público</a>
            <button onClick={logout} className="rounded-xl bg-white px-3 py-2 text-sm font-semibold text-zinc-900 hover:bg-zinc-200">
              Salir
            </button>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-6 grid gap-4 md:grid-cols-3">
        <div className="md:col-span-1 rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <div className="text-sm text-zinc-400">Puntos</div>
          <div className="mt-2 text-4xl font-extrabold">{totalPoints}</div>
          <div className="mt-2 text-xs text-zinc-500">Total del trimestre (según ledger)</div>

          <div className="mt-6 text-xs text-zinc-500">
            Sesión: <span className="text-zinc-300">{authEmail}</span>
          </div>
          <div className="text-xs text-zinc-500">
            Username detectado: <span className="text-zinc-300">{username}</span>
          </div>
        </div>

        <div className="md:col-span-1 rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <div className="text-sm text-zinc-400">Integrantes</div>
          <div className="mt-3 space-y-2">
            {members.map((m, idx) => {
              const s = m.students?.[0];
              const name = s ? `${s.first_name} ${s.last_name}` : "—";
              return (
                <div key={idx} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2">
                  <div className="text-sm text-zinc-200">{name}</div>
                  <div className="text-xs font-semibold text-zinc-400">{m.role}</div>
                </div>
              );
            })}
            {members.length === 0 && (
              <div className="text-sm text-zinc-500">Sin integrantes activos.</div>
            )}
          </div>
        </div>

        <div className="md:col-span-1 rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <div className="text-sm text-zinc-400">Accesos rápidos</div>
          <div className="mt-3 grid gap-2">
            <a className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm hover:bg-zinc-900" href="/registro">
              Registrar otro equipo
            </a>
            <a className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm hover:bg-zinc-900" href="/admin">
              Admin
            </a>
            <a className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm hover:bg-zinc-900" href="/puntos">
              Puntos (admin)
            </a>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-10">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm text-zinc-400">Historial de puntos</div>
              <div className="text-xs text-zinc-500">Últimos 20 movimientos</div>
            </div>
            <button onClick={loadAll} className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm hover:bg-zinc-900">
              Recargar
            </button>
          </div>

          <div className="mt-4 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
            <table className="w-full text-sm">
              <thead className="bg-zinc-900 text-zinc-300">
                <tr>
                  <th className="px-4 py-3 text-left">Fecha</th>
                  <th className="px-4 py-3 text-left">Categoría</th>
                  <th className="px-4 py-3 text-left">Descripción</th>
                  <th className="px-4 py-3 text-right">Pts</th>
                </tr>
              </thead>
              <tbody>
                {ledger.map((r) => (
                  <tr key={r.id} className="border-t border-zinc-800">
                    <td className="px-4 py-3">{fmt(r.created_at)}</td>
                    <td className="px-4 py-3 text-xs">{r.category}</td>
                    <td className="px-4 py-3">{r.description}</td>
                    <td className="px-4 py-3 text-right font-semibold">{r.points}</td>
                  </tr>
                ))}
                {ledger.length === 0 && (
                  <tr>
                    <td className="px-4 py-10 text-center text-zinc-500" colSpan={4}>
                      Sin movimientos todavía.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-3 text-xs text-zinc-500">
            Si no hubo actividad de liga esta semana, el profesor puede usar “fallback_rubric” para mantener el ranking con criterios (asistencia, puntualidad, comportamiento, mini-quiz, evidencia).
          </div>
        </div>
      </section>
    </main>
  );
}
