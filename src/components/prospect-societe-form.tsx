"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import CopyButton from "@/components/copy-button";
import {
  SOURCES_PROPRIETAIRE,
  formatEnveloppe,
  isValidNeq,
  sanitizeNeq,
  todayInToronto,
  type ProprietaireFormState,
  type ProprietaireInput,
} from "@/lib/proprietaire-societe";

export type ProprietaireSociete = {
  nom_societe: string;
  adresse_postale: string | null;
  neq: string | null;
  source: string;
  date_consultation: string;
  ne_pas_contacter: boolean;
};

const INITIAL_STATE: ProprietaireFormState = { status: "idle" };

function blankFields(): ProprietaireInput {
  return {
    nomSociete: "",
    adressePostale: "",
    neq: "",
    source: SOURCES_PROPRIETAIRE[0],
    dateConsultation: todayInToronto(),
    nePasContacter: false,
  };
}

function fieldsFromProprietaire(p: ProprietaireSociete | null): ProprietaireInput {
  if (!p) return blankFields();
  return {
    nomSociete: p.nom_societe,
    adressePostale: p.adresse_postale ?? "",
    neq: p.neq ?? "",
    source: p.source,
    dateConsultation: p.date_consultation,
    nePasContacter: p.ne_pas_contacter,
  };
}

function SubmitButton({ label, pending }: { label: string; pending: boolean }) {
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
  saveAction: (prevState: ProprietaireFormState, formData: FormData) => Promise<ProprietaireFormState>;
  deleteAction: (formData: FormData) => void | Promise<void>;
}) {
  const [state, formAction, isPending] = useActionState(saveAction, INITIAL_STATE);
  const [editing, setEditing] = useState(!proprietaire);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  // Tous les champs du formulaire sont controles. Un <form action={fn}> natif
  // declenche un form.reset() du DOM apres resolution de l'action ; pour un
  // <select>/<checkbox>, ce reset revient a la valeur de MONTAGE (pas a un
  // defaultValue/defaultChecked mis a jour), ce qui desynchronisait Source et
  // Ne pas contacter de l'etat React. On pilote desormais la soumission
  // nous-memes (onSubmit + startTransition) pour eviter ce reset natif, donc
  // tous les champs doivent etre controles pour continuer a refleter l'etat
  // apres une erreur.
  const [fields, setFields] = useState<ProprietaireInput>(() => fieldsFromProprietaire(proprietaire));
  const [neqServerError, setNeqServerError] = useState<string | null>(null);

  const [handledState, setHandledState] = useState(state);
  if (state !== handledState) {
    setHandledState(state);
    setNeqServerError(state.neqError ?? null);
    if (state.status === "success") {
      setEditing(false);
    } else if (state.status === "error" && state.values) {
      setFields(state.values);
    }
  }

  // Une suppression fait passer proprietaire a null (revalidation serveur) :
  // on vide alors les champs (point 4).
  const [trackedProprietaire, setTrackedProprietaire] = useState(proprietaire);
  if (proprietaire !== trackedProprietaire) {
    setTrackedProprietaire(proprietaire);
    if (!proprietaire) {
      setFields(blankFields());
      setNeqServerError(null);
    }
  }

  function syncFieldsFromProprietaire(p: ProprietaireSociete | null) {
    setFields(fieldsFromProprietaire(p));
    setNeqServerError(null);
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(() => {
      formAction(formData);
    });
  }

  const neqTouched = fields.neq.trim().length > 0;
  const neqValid = !neqTouched || isValidNeq(fields.neq);
  const neqMessage = neqServerError ?? (!neqValid ? "Le NEQ doit compter 10 chiffres et commencer par 11 ou 33." : null);

  if (!editing && proprietaire) {
    return (
      <div className="space-y-4">
        {state.status === "success" && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400">
            Enregistré
          </div>
        )}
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
            onClick={() => {
              syncFieldsFromProprietaire(proprietaire);
              setEditing(true);
            }}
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
    <form onSubmit={handleSubmit} className="space-y-3">
      <input type="hidden" name="prospectId" value={prospectId} />

      {state.status === "error" && state.message && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          {state.message}
        </div>
      )}

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-[#999]">Nom de la société</span>
        <input
          type="text"
          name="nomSociete"
          required
          maxLength={200}
          value={fields.nomSociete}
          onChange={(e) => setFields({ ...fields, nomSociete: e.target.value })}
          className="w-full rounded-lg border border-[#272727] bg-[#1C1C1C] px-3 py-2 text-sm text-[#F0F0F0] outline-none transition placeholder:text-[#555] focus:border-[#C9A84C]"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-[#999]">Adresse postale</span>
        <textarea
          name="adressePostale"
          rows={3}
          maxLength={500}
          value={fields.adressePostale}
          onChange={(e) => setFields({ ...fields, adressePostale: e.target.value })}
          placeholder="Numéro, rue, ville, code postal…"
          className="w-full resize-none rounded-lg border border-[#272727] bg-[#1C1C1C] px-3 py-2 text-sm text-[#F0F0F0] outline-none transition placeholder:text-[#555] focus:border-[#C9A84C]"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-[#999]">NEQ</span>
        <input
          type="text"
          name="neq"
          value={fields.neq}
          onChange={(e) => {
            setFields({ ...fields, neq: sanitizeNeq(e.target.value) });
            setNeqServerError(null);
          }}
          placeholder="10 chiffres, commence par 11 ou 33"
          className={`w-full rounded-lg border bg-[#1C1C1C] px-3 py-2 text-sm text-[#F0F0F0] outline-none transition placeholder:text-[#555] focus:border-[#C9A84C] ${
            neqMessage ? "border-red-500/60" : "border-[#272727]"
          }`}
        />
        {neqMessage && <span className="mt-1 block text-xs text-red-400">{neqMessage}</span>}
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-[#999]">Source</span>
        <select
          name="source"
          value={fields.source}
          onChange={(e) => setFields({ ...fields, source: e.target.value })}
          className="w-full rounded-lg border border-[#272727] bg-[#1C1C1C] px-3 py-2 text-sm text-[#F0F0F0] outline-none transition focus:border-[#C9A84C]"
        >
          {SOURCES_PROPRIETAIRE.map((sourceOption) => (
            <option key={sourceOption} value={sourceOption}>
              {sourceOption}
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
          value={fields.dateConsultation}
          onChange={(e) => setFields({ ...fields, dateConsultation: e.target.value })}
          className="w-full rounded-lg border border-[#272727] bg-[#1C1C1C] px-3 py-2 text-sm text-[#F0F0F0] outline-none transition focus:border-[#C9A84C]"
        />
      </label>

      <label className="flex items-center gap-2 text-sm text-[#999]">
        <input
          type="checkbox"
          name="nePasContacter"
          checked={fields.nePasContacter}
          onChange={(e) => setFields({ ...fields, nePasContacter: e.target.checked })}
        />
        Ne pas contacter
      </label>

      <div className="flex gap-2">
        <SubmitButton label="Enregistrer" pending={isPending} />
        {proprietaire && (
          <button
            type="button"
            onClick={() => {
              syncFieldsFromProprietaire(proprietaire);
              setEditing(false);
            }}
            className="rounded-lg border border-[#272727] px-4 py-2 text-sm font-medium text-[#777] transition hover:border-[#C9A84C] hover:text-[#C9A84C]"
          >
            Annuler
          </button>
        )}
      </div>
    </form>
  );
}
