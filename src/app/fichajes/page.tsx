"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Term = { id: string; year: number; name: string; start_date: string };
type WindowRow = { id: string; is_open: boolean; start_at: string | null; end_at: string | null; max_moves: number; max_points_comp: number };

type OfferRow = {
  id: string;
  from_team_username: string;
  to_team_username: string;
  points_comp: number;
  offer_json: any;
  status: string;
  created_at: string;
  note: string | null;
};

function fmt(s?: string | null) {
  if (!s) return "";
  try { return new Date(s).toLocaleString(); } catch { return String(s); }
}

function extractUsernameFromTeamEmail(email?: string | null) {
  const m = (email ?? "").match(/^team_(\d{1,10})@/);
  return m?.[1] ?? null;
}

export default function FichajesPage() {
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [teamUsername, setTeamUsername] = useState<string | null>(null);

  const [term, setTerm] = useState<Term | null>(null);
  const [windowRow, setWindowRow] = useState<WindowRow | null>(null);

  // Crear oferta (equipo)
  const [toTeamUsername, setToTeamUsername] = useState("");
  const [fromCedula, setFromCedula] = useState("");
  const [toCedula, setToCedula] = useState("");
  const [pointsComp, setPointsComp] = useState(0);
  const [note, setNote] = useState("");

  // Admin list
  const [offers, setOffers] = useState<OfferRow[]>([]);

  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const isTeam = useMemo(() => !!teamUsername, [teamUsername]);

  async function loadAll() {
    setErr(null); setMsg(null);

    const { data: userData } = await supabase.auth.getUser();
    const email = userData.user?.email ?? null;
    setAuthEmail(email);
    setTeamUsername(extractUsernameFromTeamEmail(email));

    // term actual
    const { data: terms, error: tErr } = await supabase
      .from("terms")
      .select("id,year,name,start_date")
      .order("start_date", { ascending: false })
      .limit(1);
    if (tErr) { setErr(tErr.message); return; }
    const current = (terms as any)?.[0] ?? null;
    setTerm(current);

    if (!current?.id) { setErr("No hay term en tabla terms."); return; }

    // window
    const { data: tw, error: wErr } = await supabase
      .from("trade_windows")
      .select("id,is_open,start_at,end_at,max_moves,max_points_comp")
      .eq("term_id", current.id)
      .limit(1);
    if (wErr) { setErr(wErr.message); return; }
    const w = (tw as any)?.[0] ?? null;
    setWindowRow(w);

    // offers (solo admin puede leer por RLS)
    const { data: off, error: oErr } = await supabase
      .from("trade_offers")
      .select("id,from_team_username,to_team_username,points_comp,offer_json,status,created_at,note")
      .eq("term_id", current.id)
      .order("created_at", { ascending: false })
      .limit(80);

    if (!oErr) setOffers((off as any) ?? []);
  }

  useEffect(() => { loadAll(); }, []);

  async function createOffer() {
    setErr(null); setMsg(null);

    if (!term?.id) return setErr("No hay trimestre activo.");
    if (!windowRow?.id) return setErr("No existe trade_window para este trimestre (admin debe crearla).");
    if (!windowRow.is_open) return setErr("La ventana de fichajes está cerrada.");
    if (!teamUsername) return setErr("Debes entrar como equipo (/login) para proponer un canje.");

    if (!toTeamUsername.trim()) return setErr("Escribe el username del equipo destino.");
    if (!fromCedula.trim()) return setErr("Escribe la cédula del estudiante que das.");
    if (!toCedula.trim()) return setErr("Escribe la cédula del estudiante que pides.");
    if (pointsComp < 0 || pointsComp > (windowRow.max_points_comp ?? 45)) return setErr("Puntos compensación fuera de rango.");
    if (toTeamUsername.trim() === teamUsername) return setErr("No puedes canjear contigo mismo.");

    setLoading(true);
    try {
      const payload = {
        term_id: term.id,
        window_id: windowRow.id,
        from_team_username: teamUsername,
        to_team_username: toTeamUsername.trim(),
        points_comp: pointsComp,
        offer_json: {
          from_cedula: fromCedula.trim(),
          to_cedula: toCedula.trim(),
          notes: note.trim() || null,
        },
        status: "pending",
        note: null,
      };

      const { error } = await supabase.from("trade_offers").insert(payload as any);
      if (error) throw error;

      setMsg("✅ Oferta enviada (pendiente de revisión).");
      setToTeamUsername("");
      setFromCedula("");
      setToCedula("");
      setPointsComp(0);
      setNote("");
      await loadAll();
    } catch (e: any) {
      setErr(e?.message ?? "Error creando oferta.");
    } finally {
      setLoading(false);
    }
  }

  async function adminUpdateStatus(id: string, status: "approved" | "rejected") {
    setErr(null); setMsg(null);
    setLoading(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id ?? null;

      const { error } = await supabase
        .from("trade_offers")
        .update({ status, decided_at: new Date().toISOString(), decided_by: uid } as any)
        .eq("id", id);

      if (error) throw error;
      setMsg(`✅ Oferta ${status === "approved" ? "aprobada" : "rechazada"}.`);
      await loadAll();
    } catch (e: any) {
      setErr(e?.message ?? "Error actualizando oferta.");
    } finally {
      setLoading(false);
    }
  }

  async function executeOffer(o: OfferRow) {
    setErr(null); setMsg(null);

    if (!term?.id) return setErr("No hay trimestre activo.");
    if (!windowRow?.id) return setErr("No existe trade_window para este trimestre.");
    if (!windowRow.is_open) return setErr("Ventana cerrada. (Para ejecutar, abre la ventana cuando estés listo).");
    if (o.status !== "approved") return setErr("Solo se ejecutan ofertas con status=approved.");

    const fromCed = String(o.offer_json?.from_cedula ?? "").trim();
    const toCed = String(o.offer_json?.to_cedula ?? "").trim();
    if (!fromCed || !toCed) return setErr("Oferta inválida: faltan cédulas.");

    setLoading(true);
    try {
      // 1) Obtener team_id por username
      const { data: teamA, error: taErr } = await supabase
        .from("teams")
        .select("id,username")
        .eq("username", o.from_team_username)
        .limit(1);
      if (taErr) throw taErr;
      const fromTeamId = (teamA as any)?.[0]?.id;
      if (!fromTeamId) throw new Error("No existe equipo FROM con ese username.");

      const { data: teamB, error: tbErr } = await supabase
        .from("teams")
        .select("id,username")
        .eq("username", o.to_team_username)
        .limit(1);
      if (tbErr) throw tbErr;
      const toTeamId = (teamB as any)?.[0]?.id;
      if (!toTeamId) throw new Error("No existe equipo TO con ese username.");

      // 2) Resolver student_id desde cedula (admin-only)
      const { data: p1, error: p1Err } = await supabase
        .from("students_private")
        .select("student_id")
        .eq("cedula", fromCed)
        .limit(1);
      if (p1Err) throw p1Err;
      const fromStudentId = (p1 as any)?.[0]?.student_id;
      if (!fromStudentId) throw new Error("Cédula FROM no encontrada en students_private.");

      const { data: p2, error: p2Err } = await supabase
        .from("students_private")
        .select("student_id")
        .eq("cedula", toCed)
        .limit(1);
      if (p2Err) throw p2Err;
      const toStudentId = (p2 as any)?.[0]?.student_id;
      if (!toStudentId) throw new Error("Cédula TO no encontrada en students_private.");

      // 3) Validar memberships activas en el term actual
      const { data: mA, error: mAErr } = await supabase
        .from("team_memberships")
        .select("id,role")
        .eq("term_id", term.id)
        .eq("team_id", fromTeamId)
        .eq("student_id", fromStudentId)
        .eq("is_active", true)
        .limit(1);
      if (mAErr) throw mAErr;
      const memA = (mA as any)?.[0];
      if (!memA?.id) throw new Error("El estudiante FROM no está activo en el equipo FROM en este trimestre.");

      const { data: mB, error: mBErr } = await supabase
        .from("team_memberships")
        .select("id,role")
        .eq("term_id", term.id)
        .eq("team_id", toTeamId)
        .eq("student_id", toStudentId)
        .eq("is_active", true)
        .limit(1);
      if (mBErr) throw mBErr;
      const memB = (mB as any)?.[0];
      if (!memB?.id) throw new Error("El estudiante TO no está activo en el equipo TO en este trimestre.");

      // 4) Límite de movimientos por equipo (trade_moves)
      const { data: cA, error: cAErr } = await supabase
        .from("trade_moves")
        .select("id")
        .eq("term_id", term.id)
        .eq("team_username", o.from_team_username);
      if (cAErr) throw cAErr;
      const countA = (cA as any)?.length ?? 0;

      const { data: cB, error: cBErr } = await supabase
        .from("trade_moves")
        .select("id")
        .eq("term_id", term.id)
        .eq("team_username", o.to_team_username);
      if (cBErr) throw cBErr;
      const countB = (cB as any)?.length ?? 0;

      if (countA >= windowRow.max_moves) throw new Error(`Equipo ${o.from_team_username} ya alcanzó el máximo de movimientos (${windowRow.max_moves}).`);
      if (countB >= windowRow.max_moves) throw new Error(`Equipo ${o.to_team_username} ya alcanzó el máximo de movimientos (${windowRow.max_moves}).`);

      // 5) Cerrar memberships actuales
      const now = new Date().toISOString();
      const { error: closeErr } = await supabase
        .from("team_memberships")
        .update({ is_active: false, end_at: now } as any)
        .in("id", [memA.id, memB.id]);
      if (closeErr) throw closeErr;

      // 6) Crear nuevas memberships (swap) usando roles cruzados (mantiene estructura de roles)
      const { error: insErr } = await supabase
        .from("team_memberships")
        .insert([
          {
            term_id: term.id,
            team_id: toTeamId,
            student_id: fromStudentId,
            role: memB.role,
            is_active: true,
            start_at: now,
          },
          {
            term_id: term.id,
            team_id: fromTeamId,
            student_id: toStudentId,
            role: memA.role,
            is_active: true,
            start_at: now,
          },
        ] as any);
      if (insErr) throw insErr;

      // 7) Registrar movimientos (1 por equipo)
      const { error: mvErr } = await supabase
        .from("trade_moves")
        .insert([
          { term_id: term.id, offer_id: o.id, team_username: o.from_team_username },
          { term_id: term.id, offer_id: o.id, team_username: o.to_team_username },
        ] as any);
      if (mvErr) throw mvErr;

      // 8) Compensación en puntos (ledger)
      const comp = Math.abs(Number(o.points_comp ?? 0));
      if (comp > 0) {
        const descA = `Fichaje: compensación a equipo ${o.to_team_username} (oferta ${o.id.slice(0, 8)})`;
        const descB = `Fichaje: compensación recibida de ${o.from_team_username} (oferta ${o.id.slice(0, 8)})`;

        const { error: ledErr } = await supabase.from("points_ledger").insert([
          { term_id: term.id, team_id: fromTeamId, points: -comp, category: "fichaje_comp", description: descA },
          { term_id: term.id, team_id: toTeamId, points: +comp, category: "fichaje_comp", description: descB },
        ] as any);
        if (ledErr) throw ledErr;
      }

      // 9) Marcar oferta como executed
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id ?? null;
      const { error: exErr } = await supabase
        .from("trade_offers")
        .update({ status: "executed", decided_at: now, decided_by: uid } as any)
        .eq("id", o.id);
      if (exErr) throw exErr;

      setMsg("✅ Fichaje ejecutado: estudiantes canjeados + compensación aplicada + movimiento contado.");
      await loadAll();
    } catch (e: any) {
      setErr(e?.message ?? "Error ejecutando fichaje.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div>
            <div className="text-sm text-zinc-400">IPN • Fichajes</div>
            <h1 className="text-lg font-semibold">{term ? `${term.year} ${term.name}` : "—"}</h1>
            <div className="text-xs text-zinc-500">
              Sesión: {authEmail ?? "—"} {isTeam ? `• Equipo: ${teamUsername}` : ""}
            </div>
          </div>
          <div className="flex gap-2">
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/publico">Público</a>
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/equipo">Equipo</a>
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/admin">Admin</a>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-6 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <div className="text-sm text-zinc-400">Estado de la ventana</div>
          <div className="mt-2 text-lg font-semibold">
            {windowRow ? (windowRow.is_open ? "🟢 Abierta" : "🔴 Cerrada") : "No configurada"}
          </div>
          {windowRow && (
            <div className="mt-2 text-xs text-zinc-500">
              Inicio: {fmt(windowRow.start_at)} • Fin: {fmt(windowRow.end_at)} • Movimientos máx: {windowRow.max_moves} • Compensación máx: {windowRow.max_points_comp}
            </div>
          )}
          {!windowRow && (
            <div className="mt-2 text-xs text-zinc-500">
              Admin debe crear la fila en <b>trade_windows</b> para el term actual.
            </div>
          )}

          {err && <div className="mt-4 rounded-xl border border-red-900/40 bg-red-950/40 px-3 py-2 text-sm text-red-200">{err}</div>}
          {msg && <div className="mt-4 rounded-xl border border-emerald-900/40 bg-emerald-950/40 px-3 py-2 text-sm text-emerald-200">{msg}</div>}
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <div className="text-sm text-zinc-400">Proponer canje (equipo)</div>
          <div className="mt-2 text-xs text-zinc-500">
            Solo equipos logueados pueden enviar ofertas. El admin las revisa.
          </div>

          <div className="mt-4 grid gap-3">
            <label className="grid gap-1">
              <span className="text-sm text-zinc-300">Username equipo destino</span>
              <input value={toTeamUsername} onChange={(e)=>setToTeamUsername(e.target.value.replace(/\D/g,'').slice(0,10))}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none" placeholder="Ej: 67890" />
            </label>

            <label className="grid gap-1">
              <span className="text-sm text-zinc-300">Cédula que doy (de mi equipo)</span>
              <input value={fromCedula} onChange={(e)=>setFromCedula(e.target.value)}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none" placeholder="Ej: 8-123-456" />
            </label>

            <label className="grid gap-1">
              <span className="text-sm text-zinc-300">Cédula que pido (del otro equipo)</span>
              <input value={toCedula} onChange={(e)=>setToCedula(e.target.value)}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none" placeholder="Ej: 8-987-654" />
            </label>

            <label className="grid gap-1">
              <span className="text-sm text-zinc-300">Puntos compensación (0..{windowRow?.max_points_comp ?? 45})</span>
              <input type="number" value={pointsComp} onChange={(e)=>setPointsComp(parseInt(e.target.value||"0",10))}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none" />
            </label>

            <label className="grid gap-1">
              <span className="text-sm text-zinc-300">Nota (opcional)</span>
              <input value={note} onChange={(e)=>setNote(e.target.value)}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none" placeholder="Ej: cambio por necesidad de rol" />
            </label>

            <button onClick={createOffer} disabled={loading}
              className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-zinc-900 hover:bg-zinc-200 disabled:opacity-60">
              {loading ? "Enviando..." : "Enviar oferta"}
            </button>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-10">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm text-zinc-400">Ofertas (solo admin puede ver)</div>
              <div className="text-xs text-zinc-500">Aprobar → Ejecutar (swap real). Ventana debe estar abierta para ejecutar.</div>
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
                  <th className="px-4 py-3 text-left">De → A</th>
                  <th className="px-4 py-3 text-left">Detalle</th>
                  <th className="px-4 py-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody>
                {offers.map((o) => (
                  <tr key={o.id} className="border-t border-zinc-800">
                    <td className="px-4 py-3">{fmt(o.created_at)}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{o.from_team_username} → {o.to_team_username}</div>
                      <div className="text-xs text-zinc-500">status: {o.status} • comp: {o.points_comp}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-300">
                      doy: {o.offer_json?.from_cedula ?? "—"} • pido: {o.offer_json?.to_cedula ?? "—"}
                      {o.offer_json?.notes ? <div className="text-zinc-500">nota: {o.offer_json.notes}</div> : null}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end flex-wrap gap-2">
                        <button disabled={loading || o.status !== "pending"} onClick={()=>adminUpdateStatus(o.id,"approved")}
                          className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-200 disabled:opacity-50">
                          Aprobar
                        </button>
                        <button disabled={loading || o.status !== "pending"} onClick={()=>adminUpdateStatus(o.id,"rejected")}
                          className="rounded-xl border border-red-900/40 bg-red-950/40 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-950/60 disabled:opacity-50">
                          Rechazar
                        </button>
                        <button disabled={loading || o.status !== "approved"} onClick={()=>executeOffer(o)}
                          className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs hover:bg-zinc-800 disabled:opacity-50">
                          Ejecutar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {offers.length === 0 && (
                  <tr>
                    <td className="px-4 py-10 text-center text-zinc-500" colSpan={4}>
                      Sin ofertas (o sin permisos admin para verlas).
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-3 text-xs text-zinc-500">
            Regla aplicada al ejecutar: el rol se “intercambia” (cada estudiante entra al rol del que sale) para mantener consistencia de roles.
          </div>
        </div>
      </section>
    </main>
  );
}
