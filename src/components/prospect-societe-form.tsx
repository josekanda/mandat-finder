"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import CopyButton from "@/components/copy-button";
import {
  SOURCES_PROPRIETAIRE,
  formatEnveloppe,
  isValidNeq,
  sanitizeNeq,
  todayInToronto,
} from "@/lib/proprietaire-societe";

export type ProprietaireSociete = {
  nom_societe: string;
  adresse_postale: string | null;
  neq: string | null;
  source: string;
  date_consultation: string;
  ne_pas_contacter: boolean;
};

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-lg bg-[#C9A84C] px-4 py-2 text-sm font-semibold text-black transition hover:bg-[#E5C97A] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? "Enregistrement..." : label}
    </button>
  );
}

export default function ProspectSocieteForm({
  prospectId,
  proprietaire,
  saveAction,
  deleteAction,
}: {
  prospectId: string;
  proprietaire: ProprietaireSociete | null;
  saveAction: (formData: FormData) => void | Promise<void>;
  deleteAction: (formData: FormData) => void | Promise<void>;
}) {
  const [editing, setEditing] = useState(!proprietaire);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [neqInput, setNeqInput] = useState(proprietaire?.neq ?? "");
  const neqTouched = neqInput.trim().length > 0;
  const neqValid = !neqTouched || isValidNeq(neqInput);

  if (!editing && proprietaire) {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[#272727] bg-[#1C1C1C] p-4 sm:col-span-2">
            <p className="text-sm text-[#777]">Nom de la société</p>
            <p className="mt-1 font-semibold text-[#F0F0F0]">{proprietaire.nom_societe}</p>
          </div>
          {proprietaire.adresse_postale && (
            <div className="rounded-xl border border-[#272727] bg-[#1C1C1C] p-4 sm:col-span-2">
              <p className="text-sm text-[#777]">Adresse postale</p>
              <p className="mt-1 whitespace-pre-line text-sm text-[#F0F0F0]">{proprietaire.adresse_postale}</p>
            </div>
          )}
          {proprietaire.neq && (
            <div className="rounded-xl border border-[#272727] bg-[#1C1C1C] p-4">
              <p className="text-sm text-[#777]">NEQ</p>
              <p className="mt-1 font-mono text-sm text-[#F0F0F0]">{proprietaire.neq}</p>
            </div>
          )}
          <div className="rounded-xl border border-[#272727] bg-[#1C1C1C] p-4">
            <p className="text-sm text-[#777]">Source</p>
            <p className="mt-1 text-sm text-[#F0F0F0]">{proprietaire.source}</p>
          </div>
          <div className="rounded-xl border border-[#272727] bg-[#1C1C1C] p-4">
            <p className="text-sm text-[#777]">Date de consultation</p>
            <p className="mt-1 text-sm text-[#F0F0F0]">{proprietaire.date_consultation}</p>
          </div>
        </div>

        {proprietaire.ne_pas_contacter && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-400">
            Ne pas contacter — le passage aux statuts Contacté et RDV est bloqué.
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded-lg border border-[#272727] px-3 py-1.5 text-xs font-medium text-[#777] transition hover:border-[#C9A84C] hover:text-[#C9A84C]"
          >
            Modifier
          </button>
          <CopyButton
            text={formatEnveloppe(proprietaire.nom_societe, proprietaire.adresse_postale)}
            label="Copier l'adresse"
          />
          {!confirmingDelete ? (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-medium text-red-400 transition hover:border-red-500/60"
            >
              Supprimer
            </button>
          ) : (
            <form action={deleteAction} className="flex items-center gap-2">
              <input type="hidden" name="prospectId" value={prospectId} />
              <span className="text-xs text-[#999]">Confirmer la suppression ?</span>
              <button
                type="submit"
                className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-medium text-red-400 transition hover:border-red-500/60"
              >
                Oui, supprimer
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="rounded-lg border border-[#272727] px-3 py-1.5 text-xs font-medium text-[#777] transition hover:border-[#C9A84C] hover:text-[#C9A84C]"
              >
                Annuler
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <form action={saveAction} className="space-y-3">
      <input type="hidden" name="prospectId" value={prospectId} />

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-[#999]">Nom de la société</span>
        <input
          type="text"
          name="nomSociete"
          required
          maxLength={200}
          defaultValue={proprietaire?.nom_societe ?? ""}
          className="w-full rounded-lg border border-[#272727] bg-[#1C1C1C] px-3 py-2 text-sm text-[#F0F0F0] outline-none transition placeholder:text-[#555] focus:border-[#C9A84C]"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-[#999]">Adresse postale</span>
        <textarea
          name="adressePostale"
          rows={3}
          maxLength={500}
          defaultValue={proprietaire?.adresse_postale ?? ""}
          placeholder="Numéro, rue, ville, code postal…"
          className="w-full resize-none rounded-lg border border-[#272727] bg-[#1C1C1C] px-3 py-2 text-sm text-[#F0F0F0] outline-none transition placeholder:text-[#555] focus:border-[#C9A84C]"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-[#999]">NEQ</span>
        <input
          type="text"
          name="neq"
          value={neqInput}
          onChange={(e) => setNeqInput(sanitizeNeq(e.target.value))}
          placeholder="10 chiffres, commence par 11 ou 33"
          className={`w-full rounded-lg border bg-[#1C1C1C] px-3 py-2 text-sm text-[#F0F0F0] outline-none transition placeholder:text-[#555] focus:border-[#C9A84C] ${
            neqValid ? "border-[#272727]" : "border-red-500/60"
          }`}
        />
        {!neqValid && <span className="mt-1 block text-xs text-red-400">NEQ invalide — 10 chiffres commençant par 11 ou 33.</span>}
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-[#999]">Source</span>
        <select
          name="source"
          defaultValue={proprietaire?.source ?? SOURCES_PROPRIETAIRE[0]}
          className="w-full rounded-lg border border-[#272727] bg-[#1C1C1C] px-3 py-2 text-sm text-[#F0F0F0] outline-none transition focus:border-[#C9A84C]"
        >
          {SOURCES_PROPRIETAIRE.map((source) => (
            <option key={source} value={source}>
              {source}
            </option>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-[#999]">Date de consultation</span>
        <input
          type="date"
          name="dateConsultation"
          required
          defaultValue={proprietaire?.date_consultation ?? todayInToronto()}
          className="w-full rounded-lg border border-[#272727] bg-[#1C1C1C] px-3 py-2 text-sm text-[#F0F0F0] outline-none transition focus:border-[#C9A84C]"
        />
      </label>

      <label className="flex items-center gap-2 text-sm text-[#999]">
        <input type="checkbox" name="nePasContacter" defaultChecked={proprietaire?.ne_pas_contacter ?? false} />
        Ne pas contacter
      </label>

      <div className="flex gap-2">
        <SubmitButton label={proprietaire ? "Enregistrer" : "Enregistrer"} />
        {proprietaire && (
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded-lg border border-[#272727] px-4 py-2 text-sm font-medium text-[#777] transition hover:border-[#C9A84C] hover:text-[#C9A84C]"
          >
            Annuler
          </button>
        )}
      </div>
    </form>
  );
}
