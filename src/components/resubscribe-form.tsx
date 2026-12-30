"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { resubscribe } from "@/app/resubscribe/actions";

const ERROR_MESSAGES: Record<string, string> = {
  invalid_form: "Merci de choisir un palier.",
  checkout_failed: "Impossible d'initier le paiement. Réessayez.",
  checkout_cancelled: "Paiement annulé — votre abonnement reste inactif.",
};

export default function ResubscribeForm({ currentPlan }: { currentPlan: "starter" | "pro" | null }) {
  const searchParams = useSearchParams();
  const errorCode = searchParams.get("error");
  const [plan, setPlan] = useState<"starter" | "pro">(currentPlan ?? "starter");
  const [submitting, setSubmitting] = useState(false);

  return (
    <form
      action={resubscribe}
      onSubmit={() => setSubmitting(true)}
      className="space-y-4"
    >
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
        Facturation immédiate, sans nouvel essai gratuit.
      </p>

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-xl bg-[#C9A84C] px-4 py-3 text-sm font-semibold text-black transition hover:bg-[#E5C97A] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Redirection vers le paiement…" : "Réabonner mon agence de courtage"}
      </button>

      {errorCode && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          {ERROR_MESSAGES[errorCode] ?? "Une erreur est survenue. Réessayez."}
        </div>
      )}
    </form>
  );
}
