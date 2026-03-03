"use client";

import { useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Member = { first_name: string; last_name: string; cedula: string; role: string };

const CLASSROOMS = ["11A","11B","11C","11D","11E"] as const;
const ROLES = ["Líder","Analista","Experimentos","Cálculos","Presentador"] as const;

function onlyDigits(s: string) { return (s || "").replace(/\D/g, ""); }

export default function RegistroClient() {
  const [classroom, setClassroom] = useState<(typeof CLASSROOMS)[number]>("11A");
  const [teamName, setTeamName] = useState("");
  const [username, setUsername] = useState("");
  const [count, setCount] = useState<3|4|5>(4);

  const [members, setMembers] = useState<Member[]>([
    { first_name:"", last_name:"", cedula:"", role:"Líder" },
    { first_name:"", last_name:"", cedula:"", role:"Analista" },
    { first_name:"", last_name:"", cedula:"", role:"Experimentos" },
    { first_name:"", last_name:"", cedula:"", role:"Cálculos" },
    { first_name:"", last_name:"", cedula:"", role:"Presentador" },
  ]);

  const visible = useMemo(() => members.slice(0, count), [members, count]);

  const [loading, setLoading] = useState(false);
  const [ok, setOk] = useState<string|null>(null);
  const [err, setErr] = useState<string|null>(null);

  function patch(i: number, p: Partial<Member>) {
    setMembers(prev => {
      const next = [...prev];
      next[i] = { ...next[i], ...p };
      return next;
    });
  }

  function validate(): string | null {
    if (!teamName.trim()) return "Falta nombre del equipo.";
    const u = onlyDigits(username);
    if (!u) return "Username debe ser numérico.";
    if (u.length > 10) return "Username: máximo 10 dígitos.";
    if (u !== username) return "Username: solo números.";

    for (let i=0;i<visible.length;i++){
      const m = visible[i];
      if (!m.first_name.trim() || !m.last_name.trim()) return `Faltan nombres en integrante #${i+1}.`;
      if (!m.cedula.trim()) return `Falta cédula en integrante #${i+1}.`;
      if (!m.role.trim()) return `Falta rol en integrante #${i+1}.`;
    }
    const ced = visible.map(m => m.cedula.trim());
    if (new Set(ced).size !== ced.length) return "No repitas cédulas dentro del equipo.";
    const roles = visible.map(m => m.role.trim());
    if (new Set(roles).size !== roles.length) return "No repitas roles dentro del equipo.";
    return null;
  }

  async function submit() {
    setOk(null); setErr(null);
    const v = validate();
    if (v) { setErr(v); return; }

    setLoading(true);
    try {
      const payload = {
        classroom_name: classroom,
        team_name: teamName.trim(),
        username: username.trim(),
        members: visible.map(m => ({
          first_name: m.first_name.trim(),
          last_name: m.last_name.trim(),
          cedula: m.cedula.trim(),
          role: m.role.trim(),
        })),
        status: "pending",
      };

      const { error } = await supabase.from("team_registration_requests").insert(payload as any);
      if (error) throw error;

      setOk("✅ Solicitud enviada. El profesor la aprobará y activará el equipo.");
      setTeamName("");
      setUsername("");
      setMembers(prev => prev.map((m, idx) =>
        idx < count ? { ...m, first_name:"", last_name:"", cedula:"", role: ROLES[idx] ?? m.role } : m
      ));
    } catch (e: any) {
      setErr(e?.message ?? "Error enviando solicitud.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-4xl px-4 py-8">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm text-zinc-400">IPN</div>
            <h1 className="text-xl font-semibold">Registro de equipos</h1>
            <div className="text-sm text-zinc-400">Equipos de 3, 4 o 5 integrantes</div>
          </div>
          <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/publico">
            Ver público
          </a>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
            <label className="block text-sm text-zinc-300">Salón</label>
            <select className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
              value={classroom} onChange={(e)=>setClassroom(e.target.value as any)}>
              {CLASSROOMS.map(c => <option key={c} value={c}>{c}</option>)}
            </select>

            <label className="mt-4 block text-sm text-zinc-300">Nombre del equipo</label>
            <input className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
              value={teamName} onChange={(e)=>setTeamName(e.target.value)} placeholder="Ej: Vector Force" />

            <label className="mt-4 block text-sm text-zinc-300">Username (solo números, máx 10)</label>
            <input className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
              value={username} onChange={(e)=>setUsername(onlyDigits(e.target.value).slice(0,10))}
              placeholder="Ej: 12345" inputMode="numeric" />

            <label className="mt-4 block text-sm text-zinc-300">Cantidad de integrantes</label>
            <select className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
              value={count} onChange={(e)=>setCount(Number(e.target.value) as any)}>
              <option value={3}>3</option>
              <option value={4}>4</option>
              <option value={5}>5</option>
            </select>

            {err && <div className="mt-4 rounded-xl border border-red-900/40 bg-red-950/40 px-3 py-2 text-sm text-red-200">{err}</div>}
            {ok  && <div className="mt-4 rounded-xl border border-emerald-900/40 bg-emerald-950/40 px-3 py-2 text-sm text-emerald-200">{ok}</div>}

            <button onClick={submit} disabled={loading}
              className="mt-4 w-full rounded-xl bg-white px-4 py-2 text-sm font-semibold text-zinc-900 hover:bg-zinc-200 disabled:opacity-60">
              {loading ? "Enviando..." : "Enviar solicitud"}
            </button>

            <div className="mt-3 text-xs text-zinc-400">
              Roles sugeridos (no se repiten): {ROLES.join(", ")}.
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
            <div className="text-sm text-zinc-300">Integrantes</div>
            <div className="mt-3 space-y-3">
              {visible.map((m, i) => (
                <div key={i} className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
                  <div className="text-sm font-semibold">Integrante #{i+1}</div>
                  <div className="mt-3 grid gap-2 md:grid-cols-2">
                    <input className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm"
                      value={m.first_name} onChange={(e)=>patch(i,{first_name:e.target.value})} placeholder="Nombre" />
                    <input className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm"
                      value={m.last_name} onChange={(e)=>patch(i,{last_name:e.target.value})} placeholder="Apellido" />
                    <input className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm md:col-span-2"
                      value={m.cedula} onChange={(e)=>patch(i,{cedula:e.target.value})} placeholder="Cédula" />
                    <select className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm md:col-span-2"
                      value={m.role} onChange={(e)=>patch(i,{role:e.target.value})}>
                      {ROLES.slice(0, count).map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
