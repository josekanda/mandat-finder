// @vitest-environment happy-dom
// src/components/__tests__/prospect-societe-form.test.tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ProspectSocieteForm, { type ProprietaireSociete } from "../prospect-societe-form";
import type { ProprietaireFormState } from "@/lib/proprietaire-societe";

const PROPRIETAIRE: ProprietaireSociete = {
  nom_societe: "Gestion Immo Inc.",
  adresse_postale: "123 rue Principale\nMirabel, QC J7N 1A1",
  neq: "1122334455",
  source: "Rôle d'évaluation",
  date_consultation: "2027-01-02",
  ne_pas_contacter: false,
};

describe("ProspectSocieteForm — enregistrement reussi (point 3)", () => {
  it("ferme le mode edition et affiche \"Enregistré\" apres un enregistrement reussi", async () => {
    const saveAction = vi.fn(
      async (): Promise<ProprietaireFormState> => ({
        status: "success",
        message: "Enregistré",
      })
    );
    const deleteAction = vi.fn();

    render(
      <ProspectSocieteForm
        prospectId="535316"
        proprietaire={PROPRIETAIRE}
        saveAction={saveAction}
        deleteAction={deleteAction}
      />
    );

    // Vue initiale : mode lecture, pas de formulaire ouvert.
    expect(screen.queryByLabelText(/Nom de la société/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Modifier" }));
    expect(screen.getByLabelText(/Nom de la société/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(saveAction).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByText("Enregistré")).toBeTruthy());

    // Le mode edition s'est referme : le champ de saisie a disparu.
    expect(screen.queryByLabelText(/Nom de la société/)).toBeNull();
  });

  it("garde le formulaire ouvert avec le message du serveur en cas d'erreur", async () => {
    const saveAction = vi.fn(
      async (): Promise<ProprietaireFormState> => ({
        status: "error",
        neqError: "Le NEQ doit compter 10 chiffres et commencer par 11 ou 33.",
        values: {
          nomSociete: "Gestion Immo Inc.",
          adressePostale: "",
          neq: "9999999999",
          source: "Rôle d'évaluation",
          dateConsultation: "2027-01-02",
          nePasContacter: false,
        },
      })
    );
    const deleteAction = vi.fn();

    render(
      <ProspectSocieteForm prospectId="535316" proprietaire={null} saveAction={saveAction} deleteAction={deleteAction} />
    );

    // Le nom de la société est requis par le navigateur : sans valeur, la
    // soumission native est bloquée avant d'atteindre l'action React.
    fireEvent.change(screen.getByLabelText(/Nom de la société/), { target: { value: "Gestion Immo Inc." } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(saveAction).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByText("Le NEQ doit compter 10 chiffres et commencer par 11 ou 33.")).toBeTruthy()
    );

    // Le formulaire reste ouvert (pas de bascule en mode lecture).
    expect(screen.getByLabelText(/Nom de la société/)).toBeTruthy();
  });
});
