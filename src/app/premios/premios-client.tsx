"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type PrizeRow = {
  id: string;
  name: string;
  description: string | null;
  criteria_json: any;
  is_active: boolean;
  created_at: string;
};

function fmt(s?: string) {
  if (!s) return "";
  try { return new Date(s).toLocaleString(); } catch { return s; }
}

const SQL_CREATE_PRIZES = `-- Crear tabla premios (prizes) + RLS
create table if not exists public.prizes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  criteria_json jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.prizes enable row level security;

drop policy if exists "prizes read" on public.prizes;
drop policy if exists "prizes admin write" on public.prizes;

create policy "prizes read"
on public.prizes for select
to anon, authenticated
using (is_active = true);

create policy "prizes admin write"
on public.prizes for all
to authenticated
using (public.is_admin())
with check (public.is_admin());`;

export default function PremiosClient() {
  const [authEmail, setAuthEmail] = useState<string | null>(null);

  const [items, setItems] = useState<PrizeRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // form
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  // criteria
  const [criteriaType, setCriteriaType] = useState<"points" | "rank" | "custom">("points");
  const [minPoints, setMinPoints] = useState<number>(20);
  const [maxRank, setMaxRank] = useState<number>(3);
  const [customCriteria, setCustomCriteria] = useState<string>("");

  const [editId, setEditId] = useState<string | null>(null);

  const canSubmit = useMemo(() => name.trim().length >= 3, [name]);

  async function refreshUser() {
    const { data } = await supabase.auth.getUser();
    setAuthEmail(data.user?.email ?? null);
  }

  async function load() {
    setErr(null); setMsg(null);
    setLoading(true);
    try {
      // Admin debería poder ver todos; si RLS solo deja activos, igual se ve.
      const { data, error } = await supabase
        .from("prizes")
        .select("id,name,description,criteria_json,is_active,created_at")
        .order("created_at", { ascending: false });

      if (error) throw error;
      setItems((data as any) ?? []);
    } catch (e: any) {
      setErr(e?.message ?? "Error cargando premios.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshUser().then(load);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function buildCriteriaJson() {
    if (criteriaType === "points") return { type: "points", min_points: minPoints };
    if (criteriaType === "rank") return { type: "rank", max_rank: maxRank };
    return { type: "custom", text: customCriteria.trim() };
  }

  function resetForm() {
    setEditId(null);
    setName("");
    setDescription("");
    setCriteriaType("points");
    setMinPoints(20);
    setMaxRank(3);
    setCustomCriteria("");
  }

  async function save() {
    setErr(null); setMsg(null);
    if (!authEmail) return setErr("Inicia sesión como admin (/admin) antes de editar premios.");
    if (!canSubmit) return setErr("Nombre muy corto (mínimo 3).");

    setLoading(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim() ? description.trim() : null,
        criteria_json: buildCriteriaJson(),
      };

      if (editId) {
        const { error } = await supabase.from("prizes").update(payload as any).eq("id", editId);
        if (error) throw error;
        setMsg("✅ Premio actualizado.");
      } else {
        const { error } = await supabase.from("prizes").insert(payload as any);
        if (error) throw error;
        setMsg("✅ Premio creado.");
      }

      resetForm();
      await load();
    } catch (e: any) {
      setErr(e?.message ?? "Error guardando premio.");
    } finally {
      setLoading(false);
    }
  }

  async function toggleActive(row: PrizeRow) {
    setErr(null); setMsg(null);
    setLoading(true);
    try {
      const { error } = await supabase.from("prizes").update({ is_active: !row.is_active } as any).eq("id", row.id);
      if (error) throw error;
      setMsg("✅ Estado actualizado.");
      await load();
    } catch (e: any) {
      setErr(e?.message ?? "Error actualizando estado.");
    } finally {
      setLoading(false);
    }
  }

  async function remove(row: PrizeRow) {
    setErr(null); setMsg(null);
    setLoading(true);
    try {
      const { error } = await supabase.from("prizes").delete().eq("id", row.id);
      if (error) throw error;
      setMsg("✅ Premio eliminado.");
      await load();
    } catch (e: any) {
      setErr(e?.message ?? "Error eliminando premio.");
    } finally {
      setLoading(false);
    }
  }

  function edit(row: PrizeRow) {
    setEditId(row.id);
    setName(row.name ?? "");
    setDescription(row.description ?? "");

    const c = row.criteria_json ?? {};
    if (c.type === "rank") {
      setCriteriaType("rank");
      setMaxRank(Number(c.max_rank ?? 3));
    } else if (c.type === "custom") {
      setCriteriaType("custom");
      setCustomCriteria(String(c.text ?? ""));
    } else {
      setCriteriaType("points");
      setMinPoints(Number(c.min_points ?? 20));
    }
  }

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div>
            <div className="text-sm text-zinc-400">IPN • Admin</div>
            <h1 className="text-lg font-semibold">Premios</h1>
            <div className="text-xs text-zinc-500">Sesión: {authEmail ?? "—"}</div>
          </div>
          <div className="flex gap-2">
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/admin">Admin</a>
            <a className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800" href="/publico">Público</a>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-6 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <div className="text-sm text-zinc-400">{editId ? "Editar premio" : "Crear premio"}</div>

          <div className="mt-4 grid gap-3">
            <label className="grid gap-1">
              <span className="text-sm text-zinc-300">Nombre</span>
              <input value={name} onChange={(e)=>setName(e.target.value)}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none" placeholder="Ej: Medalla Oro" />
            </label>

            <label className="grid gap-1">
              <span className="text-sm text-zinc-300">Descripción</span>
              <input value={description} onChange={(e)=>setDescription(e.target.value)}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none" placeholder="Ej: Para el equipo líder del trimestre" />
            </label>

            <label className="grid gap-1">
              <span className="text-sm text-zinc-300">Criterio</span>
              <select value={criteriaType} onChange={(e)=>setCriteriaType(e.target.value as any)}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none">
                <option value="points">Por puntos mínimos</option>
                <option value="rank">Por rank (top N)</option>
                <option value="custom">Texto libre</option>
              </select>
            </label>

            {criteriaType === "points" && (
              <label className="grid gap-1">
                <span className="text-sm text-zinc-300">Puntos mínimos</span>
                <input type="number" value={minPoints} onChange={(e)=>setMinPoints(parseInt(e.target.value||"0",10))}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none" />
              </label>
            )}

            {criteriaType === "rank" && (
              <label className="grid gap-1">
                <span className="text-sm text-zinc-300">Top N (rank)</span>
                <input type="number" value={maxRank} onChange={(e)=>setMaxRank(parseInt(e.target.value||"1",10))}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none" />
              </label>
            )}

            {criteriaType === "custom" && (
              <label className="grid gap-1">
                <span className="text-sm text-zinc-300">Texto del criterio</span>
                <input value={customCriteria} onChange={(e)=>setCustomCriteria(e.target.value)}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none" placeholder="Ej: Premio al mejor espíritu deportivo" />
              </label>
            )}

            {err && (
              <div className="rounded-xl border border-red-900/40 bg-red-950/40 px-3 py-2 text-sm text-red-200">
                {err}
                {String(err).includes('relation "public.prizes" does not exist') && (
                  <pre className="mt-3 whitespace-pre-wrap rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-200">
{SQL_CREATE_PRIZES}
                  </pre>
                )}
              </div>
            )}
            {msg && (
              <div className="rounded-xl border border-emerald-900/40 bg-emerald-950/40 px-3 py-2 text-sm text-emerald-200">
                {msg}
              </div>
            )}

            <div className="flex gap-2">
              <button onClick={save} disabled={loading || !canSubmit}
                className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-zinc-900 hover:bg-zinc-200 disabled:opacity-60">
                {loading ? "Guardando..." : (editId ? "Actualizar" : "Crear")}
              </button>
              <button onClick={resetForm} disabled={loading}
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2 text-sm hover:bg-zinc-900 disabled:opacity-60">
                Limpiar
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm text-zinc-400">Listado</div>
              <div className="text-xs text-zinc-500">Admin puede activar/desactivar y editar.</div>
            </div>
            <button onClick={load} className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm hover:bg-zinc-900">
              Recargar
            </button>
          </div>

          <div className="mt-4 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
            <table className="w-full text-sm">
              <thead className="bg-zinc-900 text-zinc-300">
                <tr>
                  <th className="px-4 py-3 text-left">Premio</th>
                  <th className="px-4 py-3 text-left">Criterio</th>
                  <th className="px-4 py-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.id} className="border-t border-zinc-800">
                    <td className="px-4 py-3">
                      <div className="font-semibold">{r.name}</div>
                      <div className="text-xs text-zinc-500">{r.description ?? ""}</div>
                      <div className="text-xs text-zinc-600">{fmt(r.created_at)}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-300">
                      {JSON.stringify(r.criteria_json ?? {})}
                      <div className="mt-1 text-zinc-500">activo: {String(r.is_active)}</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <button onClick={()=>edit(r)} className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs hover:bg-zinc-800">
                          Editar
                        </button>
                        <button onClick={()=>toggleActive(r)} className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs hover:bg-zinc-800">
                          {r.is_active ? "Desactivar" : "Activar"}
                        </button>
                        <button onClick={()=>remove(r)} className="rounded-xl border border-red-900/40 bg-red-950/40 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-950/60">
                          Borrar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {items.length === 0 && !err && (
                  <tr>
                    <td className="px-4 py-10 text-center text-zinc-500" colSpan={3}>
                      Sin premios todavía.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-3 text-xs text-zinc-500">
            Para mostrar premios en público luego, haremos una sección en /publico que liste solo los premios activos.
          </div>
        </div>
      </section>
    </main>
  );
}
