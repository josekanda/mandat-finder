"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { signup } from "@/app/signup/actions";

const ERROR_MESSAGES: Record<string, string> = {
  invalid_form: "Merci de remplir tous les champs, de choisir un palier et d'accepter les conditions.",
  signup_failed: "Impossible de créer le compte. Vérifiez votre courriel.",
  agence_creation_failed: "Erreur lors de la création de l'agence de courtage. Réessayez.",
  user_creation_failed: "Erreur lors de la création du profil. Réessayez.",
  checkout_failed: "Impossible d'initier le paiement. Réessayez.",
};

export default function SignupForm() {
  const searchParams = useSearchParams();
  const errorCode = searchParams.get("error");
  const [plan, setPlan] = useState<"starter" | "pro">("starter");
  const [submitting, setSubmitting] = useState(false);

  return (
    <form
      action={signup}
      onSubmit={() => setSubmitting(true)}
      className="space-y-4"
    >
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-[#CCC]">Nom de l&apos;agence de courtage</span>
        <input
          type="text"
          name="nom_agence"
          required
          placeholder="Immosignaux Courtage"
          className="w-full rounded-xl border border-[#272727] bg-[#1C1C1C] px-4 py-3 text-sm text-[#F0F0F0] outline-none transition placeholder:text-[#555] focus:border-[#C9A84C]"
        />
      </label>

      <label className="block">
        <span className="mb-2 block text-sm font-medium text-[#CCC]">Adresse courriel</span>
        <input
          type="email"
          name="email"
          required
          placeholder="vous@agence.ca"
          className="w-full rounded-xl border border-[#272727] bg-[#1C1C1C] px-4 py-3 text-sm text-[#F0F0F0] outline-none transition placeholder:text-[#555] focus:border-[#C9A84C]"
        />
      </label>

      <label className="block">
        <span className="mb-2 block text-sm font-medium text-[#CCC]">Mot de passe</span>
        <input
          type="password"
          name="password"
          required
          minLength={8}
          placeholder="••••••••"
          className="w-full rounded-xl border border-[#272727] bg-[#1C1C1C] px-4 py-3 text-sm text-[#F0F0F0] outline-none transition placeholder:text-[#555] focus:border-[#C9A84C]"
        />
      </label>

      <div>
        <span className="mb-2 block text-sm font-medium text-[#CCC]">Palier d&apos;abonnement</span>
        <div className="grid grid-cols-2 gap-3">
          {(["starter", "pro"] as const).map((p) => (
            <label
              key={p}
              className={`cursor-pointer rounded-xl border px-4 py-3 text-sm transition ${
                plan === p ? "border-[#C9A84C] bg-[#C9A84C]/10 text-[#F0F0F0]" : "border-[#272727] bg-[#1C1C1C] text-[#777]"
              }`}
            >
              <input
                type="radio"
                name="plan"
                value={p}
                checked={plan === p}
                onChange={() => setPlan(p)}
                className="sr-only"
              />
              <p className="font-semibold">{p === "starter" ? "Starter" : "Pro"}</p>
              <p className="mt-1 text-xs opacity-80">
                {p === "starter" ? "49 $/mois · 3 zones" : "99 $/mois · zones illimitées"}
              </p>
            </label>
          ))}
        </div>
      </div>

      <p className="text-xs text-[#777]">
        Essai gratuit de 10 jours. Carte de crédit requise, aucun débit avant la fin de l&apos;essai.
      </p>

      <label className="flex items-start gap-2 text-xs text-[#999]">
        <input type="checkbox" name="cgu_accepted" required className="mt-0.5" />
        <span>
          J&apos;ai lu et j&apos;accepte les{" "}
          <a href="/legal/conditions" target="_blank" rel="noopener noreferrer" className="underline hover:text-[#C9A84C]">
            conditions d&apos;utilisation
          </a>{" "}
          et la{" "}
          <a href="/legal/loi25" target="_blank" rel="noopener noreferrer" className="underline hover:text-[#C9A84C]">
            politique de confidentialité
          </a>
          .
        </span>
      </label>

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-xl bg-[#C9A84C] px-4 py-3 text-sm font-semibold text-black transition hover:bg-[#E5C97A] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Création du compte…" : "Commencer l'essai gratuit"}
      </button>

      {errorCode && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          {ERROR_MESSAGES[errorCode] ?? "Une erreur est survenue. Réessayez."}
        </div>
      )}
    </form>
  );
}
