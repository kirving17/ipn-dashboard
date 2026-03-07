"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type ReqRow = {
  id: string;
  classroom_name: string;
  team_name: string;
  username: string;
  members: any; // jsonb
  status: string;
  note: string | null;
  created_at: string;
};

function fmtDate(s?: string) {
  if (!s) return "";
  try { return new Date(s).toLocaleString(); } catch { return s; }
}

export default function AdminClient() {
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [authEmail, setAuthEmail] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [reqs, setReqs] = useState<ReqRow[]>([]);
  const [selected, setSelected] = useState<ReqRow | null>(null);
  const [note, setNote] = useState("");

  async function refreshUser() {
    const { data } = await supabase.auth.getUser();
    setAuthEmail(data.user?.email ?? null);
  }

  async function signIn() {
    setErr(null); setMsg(null);
    if (!email.trim() || !pass.trim()) return setErr("Escribe tu email y contraseña (admin).");
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pass.trim() });
      if (error) throw error;
      await refreshUser();
      setMsg("✅ Sesión admin iniciada.");
    } catch (e: any) {
      setErr(e?.message ?? "No se pudo iniciar sesión.");
    } finally {
      setLoading(false);
    }
  }

  async function signOut() {
    await supabase.auth.signOut();
    setAuthEmail(null);
    setMsg("Sesión cerrada.");
  }

  async function loadRequests() {
    setErr(null);
    const { data, error } = await supabase
      .from("team_registration_requests")
      .select("id,classroom_name,team_name,username,members,status,note,created_at")
      .order("created_at", { ascending: false });

    if (error) {
      setErr(error.message);
      return;
    }
    setReqs((data as any) ?? []);
  }

  useEffect(() => {
    refreshUser().then(loadRequests);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pending = useMemo(() => reqs.filter(r => r.status === "pending"), [reqs]);

  async function rejectRequest(r: ReqRow) {
    setErr(null); setMsg(null);
    setLoading(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id ?? null;
      const { error } = await supabase
        .from("team_registration_requests")
        .update({ status: "rejected", note: note || null, decided_at: new Date().toISOString(), decided_by: uid })
        .eq("id", r.id);
      if (error) throw error;
      setMsg("✅ Solicitud rechazada.");
      setSelected(null);
      setNote("");
      await loadRequests();
    } catch (e: any) {
      setErr(e?.message ?? "Error rechazando solicitud.");
    } finally {
      setLoading(false);
    }
  }

  // APPROVE = crea Team + Students + Memberships (sin crear Auth de equipo todavía)
  async function approveRequest(r: ReqRow) {
    setErr(null); setMsg(null);
    setLoading(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id ?? null;

      // 1) term actual (último por start_date)
      const { data: terms, error: tErr } = await supabase
        .from("terms")
        .select("id,start_date")
        .order("start_date", { ascending: false })
        .limit(1);
      if (tErr) throw tErr;
      const termId = terms?.[0]?.id;
      if (!termId) throw new Error("No hay term creado en tabla terms.");

      // 2) classroom id
      const { data: cls, error: cErr } = await supabase
        .from("classrooms")
        .select("id")
        .eq("name", r.classroom_name)
        .limit(1);
      if (cErr) throw cErr;
      const classroomId = cls?.[0]?.id;
      if (!classroomId) throw new Error("Classroom inválido: " + r.classroom_name);

      // 3) crear equipo
      const { data: teamIns, error: teamErr } = await supabase
        .from("teams")
        .insert({
          classroom_id: classroomId,
          team_name: r.team_name,
          username: r.username,
          is_active: true,
        } as any)
        .select("id")
        .single();
      if (teamErr) throw teamErr;
      const teamId = (teamIns as any)?.id;
      if (!teamId) throw new Error("No se pudo crear el equipo.");

      // 4) miembros -> crear/reusar student + private + membership
      const members = Array.isArray(r.members) ? r.members : (r.members?.members ?? r.members ?? []);
      if (!Array.isArray(members) || members.length < 3) throw new Error("Members inválidos en la solicitud.");

      for (const m of members) {
        const cedula = String(m.cedula ?? "").trim();
        const first_name = String(m.first_name ?? "").trim();
        const last_name = String(m.last_name ?? "").trim();
        const role = String(m.role ?? "").trim();

        if (!cedula || !first_name || !last_name || !role) continue;

        // buscar si cédula ya existe
        const { data: priv, error: pErr } = await supabase
          .from("students_private")
          .select("student_id")
          .eq("cedula", cedula)
          .limit(1);
        if (pErr) throw pErr;

        let studentId = priv?.[0]?.student_id;

        if (!studentId) {
          // crear student
          const { data: st, error: sErr } = await supabase
            .from("students")
            .insert({ first_name, last_name } as any)
            .select("id")
            .single();
          if (sErr) throw sErr;
          studentId = (st as any)?.id;
          if (!studentId) throw new Error("No se pudo crear student.");

          // crear private
          const { error: spErr } = await supabase
            .from("students_private")
            .insert({ student_id: studentId, cedula } as any);
          if (spErr) throw spErr;
        }

        // cerrar membresía activa del estudiante en este term (si existía)
        await supabase
          .from("team_memberships")
          .update({ is_active: false, end_at: new Date().toISOString() } as any)
          .eq("term_id", termId)
          .eq("student_id", studentId)
          .eq("is_active", true);

        // crear membership nuevo
        const { error: mErr } = await supabase.from("team_memberships").insert({
          term_id: termId,
          team_id: teamId,
          student_id: studentId,
          role,
          is_active: true,
        } as any);
        if (mErr) throw mErr;
      }

      // 5) marcar solicitud aprobada
      const { error: uErr } = await supabase
        .from("team_registration_requests")
        .update({ status: "approved", note: note || null, decided_at: new Date().toISOString(), decided_by: uid } as any)
        .eq("id", r.id);
      if (uErr) throw uErr;

      setMsg("✅ Aprobado. Equipo activado (aparecerá en /publico).");
      setSelected(null);
      setNote("");
      await loadRequests();
    } catch (e: any) {
      setErr(e?.message ?? "Error aprobando solicitud.");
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
            <h1 className="text-lg font-semibold">Admin</h1>
          </div>
          <div className="flex gap-2">
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/publico">Público</a>
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/registro">Registro</a>
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/puntos">Puntos</a>
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/fichajes">Fichajes</a>
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/premios">Premios</a>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-6">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="md:col-span-1 rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
            <div className="text-sm text-zinc-400">Sesión</div>

            {authEmail ? (
              <div className="mt-3">
                <div className="text-sm">Conectado como:</div>
                <div className="mt-1 text-sm font-semibold text-zinc-200">{authEmail}</div>
                <button onClick={signOut} className="mt-4 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-zinc-900 hover:bg-zinc-200">
                  Cerrar sesión
                </button>
              </div>
            ) : (
              <div className="mt-3 grid gap-2">
                <input value={email} onChange={(e)=>setEmail(e.target.value)} placeholder="Email admin"
                  className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none" />
                <input value={pass} onChange={(e)=>setPass(e.target.value)} placeholder="Contraseña" type="password"
                  className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none" />
                <button disabled={loading} onClick={signIn}
                  className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-zinc-900 hover:bg-zinc-200 disabled:opacity-60">
                  {loading ? "..." : "Entrar"}
                </button>
                <div className="text-xs text-zinc-500">Debes ser admin en Supabase (tabla app_admins).</div>
              </div>
            )}

            {err && <div className="mt-4 rounded-xl border border-red-900/40 bg-red-950/40 px-3 py-2 text-sm text-red-200">{err}</div>}
            {msg && <div className="mt-4 rounded-xl border border-emerald-900/40 bg-emerald-950/40 px-3 py-2 text-sm text-emerald-200">{msg}</div>}

            <button onClick={loadRequests} className="mt-4 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm hover:bg-zinc-900">
              Recargar solicitudes
            </button>
          </div>

          <div className="md:col-span-2 rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm text-zinc-400">Solicitudes</div>
                <div className="text-lg font-semibold">Pendientes: {pending.length}</div>
              </div>
            </div>

            <div className="mt-4 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
              <table className="w-full text-sm">
                <thead className="bg-zinc-900 text-zinc-300">
                  <tr>
                    <th className="px-4 py-3 text-left">Salón</th>
                    <th className="px-4 py-3 text-left">Equipo</th>
                    <th className="px-4 py-3 text-left">Username</th>
                    <th className="px-4 py-3 text-left">Fecha</th>
                    <th className="px-4 py-3 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {pending.map((r) => (
                    <tr key={r.id} className="border-t border-zinc-800 hover:bg-zinc-900/40">
                      <td className="px-4 py-3">{r.classroom_name}</td>
                      <td className="px-4 py-3 font-semibold">{r.team_name}</td>
                      <td className="px-4 py-3">{r.username}</td>
                      <td className="px-4 py-3">{fmtDate(r.created_at)}</td>
                      <td className="px-4 py-3 text-right">
                        <button onClick={()=>{setSelected(r); setNote(r.note ?? "");}}
                          className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs hover:bg-zinc-800">
                          Ver
                        </button>
                      </td>
                    </tr>
                  ))}
                  {pending.length === 0 && (
                    <tr>
                      <td className="px-4 py-10 text-center text-zinc-500" colSpan={5}>
                        No hay solicitudes pendientes.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-3 text-xs text-zinc-500">
              “Aprobar” activa el equipo y crea miembros/membresías. (PIN/Auth de equipo lo hacemos en el siguiente paso.)
            </div>
          </div>
        </div>
      </section>

      {selected && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-zinc-800 bg-zinc-950 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-zinc-800 p-4">
              <div>
                <div className="text-sm text-zinc-400">{selected.classroom_name}</div>
                <div className="text-lg font-semibold">{selected.team_name}</div>
                <div className="text-xs text-zinc-500">Username: {selected.username}</div>
              </div>
              <button onClick={()=>setSelected(null)} className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800">
                Cerrar
              </button>
            </div>

            <div className="p-4">
              <div className="text-sm font-semibold">Integrantes</div>
              <pre className="mt-2 max-h-64 overflow-auto rounded-xl border border-zinc-800 bg-zinc-900 p-3 text-xs text-zinc-200">
{JSON.stringify(selected.members, null, 2)}
              </pre>

              <label className="mt-4 block text-sm text-zinc-300">Nota (opcional)</label>
              <input value={note} onChange={(e)=>setNote(e.target.value)}
                className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm outline-none" />

              <div className="mt-4 flex gap-2">
                <button disabled={loading} onClick={()=>approveRequest(selected)}
                  className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-zinc-900 hover:bg-zinc-200 disabled:opacity-60">
                  Aprobar
                </button>
                <button disabled={loading} onClick={()=>rejectRequest(selected)}
                  className="rounded-xl border border-red-900/40 bg-red-950/40 px-4 py-2 text-sm font-semibold text-red-200 hover:bg-red-950/60 disabled:opacity-60">
                  Rechazar
                </button>
              </div>

              <div className="mt-3 text-xs text-zinc-500">
                Si “Aprobar” falla por permisos, inicia sesión como admin y asegúrate de estar en la tabla app_admins.
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
