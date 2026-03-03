"use client";

import { useMemo, useState } from "react";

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
  students: { first_name: string; last_name: string }[]; // <- array
};

const CLASSROOMS = ["11A", "11B", "11C", "11D", "11E"] as const;

export default function PublicoClient({
  leaderboard,
  members,
}: {
  leaderboard: LeaderRow[];
  members: MemberRow[];
}) {
  const [tab, setTab] = useState<string>("GLOBAL");
  const [openTeamId, setOpenTeamId] = useState<string | null>(null);

  const byTeam = useMemo(() => {
    const map = new Map<string, { role: string; name: string }[]>();
    for (const m of members) {
      if (!m.team_id) continue;
      const s = m.students?.[0];
      const name = s ? `${s.first_name} ${s.last_name}` : "—";
      const arr = map.get(m.team_id) ?? [];
      arr.push({ role: m.role, name });
      map.set(m.team_id, arr);
    }
    return map;
  }, [members]);

  const rows = useMemo(() => {
    const base = [...leaderboard];
    if (tab === "GLOBAL") return base;
    return base.filter((r) => r.classroom === tab);
  }, [leaderboard, tab]);

  const openTeam = openTeamId ? leaderboard.find((t) => t.team_id === openTeamId) : null;
  const openMembers = openTeamId ? byTeam.get(openTeamId) ?? [] : [];

  return (
    <main className="min-h-screen bg-zinc-50">
      <header className="sticky top-0 border-b bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="leading-tight">
            <div className="text-sm text-zinc-500">Instituto Panamá Norte</div>
            <h1 className="text-lg font-semibold text-zinc-900">
              Liga de Física — Dashboard público
            </h1>
          </div>
          <div className="text-sm text-zinc-600">
            Equipos activos:{" "}
            <span className="font-semibold text-zinc-900">{leaderboard.length}</span>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-6">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setTab("GLOBAL")}
            className={`rounded-xl border px-3 py-2 text-sm ${
              tab === "GLOBAL"
                ? "bg-zinc-900 text-white border-zinc-900"
                : "bg-white hover:bg-zinc-50"
            }`}
          >
            Global
          </button>

          {CLASSROOMS.map((c) => (
            <button
              key={c}
              onClick={() => setTab(c)}
              className={`rounded-xl border px-3 py-2 text-sm ${
                tab === c
                  ? "bg-zinc-900 text-white border-zinc-900"
                  : "bg-white hover:bg-zinc-50"
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="mt-4 overflow-hidden rounded-2xl border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 text-zinc-600">
              <tr>
                <th className="px-4 py-3 text-left">#</th>
                <th className="px-4 py-3 text-left">Equipo</th>
                <th className="px-4 py-3 text-left">Salón</th>
                <th className="px-4 py-3 text-right">Puntos</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, idx) => (
                <tr key={r.team_id} className="border-t hover:bg-zinc-50">
                  <td className="px-4 py-3">{idx + 1}</td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => setOpenTeamId(r.team_id)}
                      className="font-semibold text-zinc-900 hover:underline"
                    >
                      {r.team_name}
                    </button>
                    <div className="text-xs text-zinc-500">Usuario: {r.username}</div>
                  </td>
                  <td className="px-4 py-3">{r.classroom}</td>
                  <td className="px-4 py-3 text-right font-semibold">{r.total_points}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td className="px-4 py-10 text-center text-zinc-500" colSpan={4}>
                    No hay equipos activos en esta vista.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {openTeamId && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border">
            <div className="flex items-start justify-between gap-4 p-4 border-b">
              <div>
                <div className="text-sm text-zinc-500">{openTeam?.classroom}</div>
                <div className="text-lg font-semibold text-zinc-900">{openTeam?.team_name}</div>
                <div className="text-xs text-zinc-500">Usuario equipo: {openTeam?.username}</div>
              </div>
              <button
                onClick={() => setOpenTeamId(null)}
                className="rounded-xl border px-3 py-2 text-sm hover:bg-zinc-50"
              >
                Cerrar
              </button>
            </div>

            <div className="p-4">
              <div className="text-sm font-semibold text-zinc-900">Integrantes y roles</div>
              <div className="mt-2 space-y-2">
                {openMembers.map((m, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded-xl border bg-zinc-50 px-3 py-2"
                  >
                    <div className="text-zinc-900">{m.name}</div>
                    <div className="text-xs font-semibold text-zinc-700">{m.role}</div>
                  </div>
                ))}
                {openMembers.length === 0 && (
                  <div className="text-sm text-zinc-500">Sin integrantes activos registrados.</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
