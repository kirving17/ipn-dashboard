"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";

function onlyDigits(s: string) {
  return (s || "").replace(/\D/g, "");
}

export default function LoginClient() {
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    const u = onlyDigits(username).slice(0, 10);
    if (!u) return setErr("Escribe tu username (solo números).");
    if (!pin.trim()) return setErr("Escribe tu PIN.");
    if (pin.trim().length < 4) return setErr("PIN muy corto (mínimo 4).");

    setLoading(true);
    try {
      // Convención: 1 usuario Supabase por equipo
      const email = `team_${u}@ipn.local`;
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password: pin.trim(),
      });

      if (error) throw error;

      // Redirige al dashboard del equipo
      window.location.href = "/equipo";
    } catch (e: any) {
      setErr(e?.message ?? "No se pudo iniciar sesión.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
          <div className="text-sm text-zinc-400">IPN</div>
          <h1 className="mt-1 text-xl font-semibold">Ingreso de equipo</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Entra con tu <b>username</b> (numérico) y tu <b>PIN</b>.
          </p>

          <div className="mt-6 grid gap-3">
            <label className="grid gap-1">
              <span className="text-sm text-zinc-300">Username (máx 10 dígitos)</span>
              <input
                value={username}
                onChange={(e) => setUsername(onlyDigits(e.target.value).slice(0, 10))}
                placeholder="Ej: 12345"
                inputMode="numeric"
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none"
              />
            </label>

            <label className="grid gap-1">
              <span className="text-sm text-zinc-300">PIN</span>
              <input
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="••••"
                type="password"
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none"
              />
            </label>

            {err && (
              <div className="rounded-xl border border-red-900/40 bg-red-950/40 px-3 py-2 text-sm text-red-200">
                {err}
              </div>
            )}

            <button
              onClick={submit}
              disabled={loading}
              className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-zinc-900 hover:bg-zinc-200 disabled:opacity-60"
            >
              {loading ? "Ingresando..." : "Ingresar"}
            </button>

            <div className="flex items-center justify-between pt-2 text-xs text-zinc-400">
              <a className="hover:underline" href="/publico">Ver público</a>
              <a className="hover:underline" href="/registro">Registrar equipo</a>
            </div>

            <div className="pt-2 text-xs text-zinc-500">
              Nota: el PIN lo asigna el profesor (admin).
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
