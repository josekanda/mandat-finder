"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<"checking" | "ready" | "loading" | "error" | "done" | "no_session">("checking");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => {
      // getSession() renvoie n'importe quelle session active, pas seulement une
      // session de récupération fraîche : un utilisateur déjà connecté qui visite
      // /reset-password directement (sans lien reçu par courriel) aurait sinon accès
      // au formulaire sans jamais avoir eu de jeton valide (P2-13 de l'audit). La
      // vérification du jeton de récupération se fait côté serveur dans
      // /auth/callback juste avant la redirection ici : une connexion très récente
      // en est le signal fiable, une session plus ancienne ne l'est pas.
      const lastSignInAt = data.session?.user.last_sign_in_at;
      const isFreshRecoverySession =
        !!lastSignInAt && Date.now() - new Date(lastSignInAt).getTime() < 5 * 60 * 1000;
      setStatus(isFreshRecoverySession ? "ready" : "no_session");
    });
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("loading");
    setMessage("");

    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });

    if (error) {
      setStatus("error");
      setMessage("Impossible de mettre à jour le mot de passe. Réessayez.");
      return;
    }

    setStatus("done");
    setTimeout(() => router.push("/dashboard"), 1500);
  }

  if (status === "checking") {
    return <p className="text-sm text-[#777]">Vérification du lien…</p>;
  }

  if (status === "no_session") {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
        Le lien de réinitialisation a expiré ou est invalide. Demandez-en un nouveau depuis la page de connexion.
      </div>
    );
  }

  if (status === "done") {
    return (
      <div className="rounded-xl border border-[#C9A84C]/30 bg-[#C9A84C]/10 px-4 py-3 text-sm text-[#E5C97A]">
        Mot de passe mis à jour. Redirection…
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-[#CCC]">
          Nouveau mot de passe
        </span>
        <input
          type="password"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          className="w-full rounded-xl border border-[#272727] bg-[#1C1C1C] px-4 py-3 text-sm text-[#F0F0F0] outline-none transition placeholder:text-[#555] focus:border-[#C9A84C]"
        />
      </label>

      <button
        type="submit"
        disabled={status === "loading"}
        className="w-full rounded-xl bg-[#C9A84C] px-4 py-3 text-sm font-semibold text-black transition hover:bg-[#E5C97A] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {status === "loading" ? "Mise à jour…" : "Mettre à jour le mot de passe"}
      </button>

      {message && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          {message}
        </div>
      )}
    </form>
  );
}
