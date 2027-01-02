// @vitest-environment happy-dom
// src/components/__tests__/prospect-societe-form.test.tsx
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import ProspectSocieteForm, { type ProprietaireSociete } from "../prospect-societe-form";
import type { ProprietaireFormState } from "@/lib/proprietaire-societe";

afterEach(cleanup);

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

  it("garde Source et Ne pas contacter apres une erreur NEQ, sans interaction supplementaire", async () => {
    const saveAction = vi.fn(
      async (): Promise<ProprietaireFormState> => ({
        status: "error",
        neqError: "Le NEQ doit compter 10 chiffres et commencer par 11 ou 33.",
        values: {
          nomSociete: "Gestion Immo Inc.",
          adressePostale: "",
          neq: "9999999999",
          source: "REQ",
          dateConsultation: "2027-01-02",
          nePasContacter: true,
        },
      })
    );
    const deleteAction = vi.fn();

    render(
      <ProspectSocieteForm prospectId="535316" proprietaire={null} saveAction={saveAction} deleteAction={deleteAction} />
    );

    fireEvent.change(screen.getByLabelText(/Nom de la société/), { target: { value: "Gestion Immo Inc." } });
    fireEvent.change(screen.getByLabelText("Source"), { target: { value: "REQ" } });
    fireEvent.click(screen.getByLabelText("Ne pas contacter"));
    fireEvent.change(screen.getByLabelText(/NEQ/), { target: { value: "9999999999" } });

    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(saveAction).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByText("Le NEQ doit compter 10 chiffres et commencer par 11 ou 33.")).toBeTruthy()
    );

    // Sans taper quoi que ce soit d'autre : Source et la case doivent refleter
    // ce qui a ete envoye, pas les valeurs de depart (regression du reset
    // natif du formulaire apres une action React).
    expect((screen.getByLabelText("Source") as HTMLSelectElement).value).toBe("REQ");
    expect((screen.getByLabelText("Ne pas contacter") as HTMLInputElement).checked).toBe(true);
  });

  it("permet un renvoi immediat apres une erreur d'enregistrement", async () => {
    const saveAction = vi
      .fn<() => Promise<ProprietaireFormState>>()
      .mockResolvedValueOnce({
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
      .mockResolvedValueOnce({ status: "success", message: "Enregistré" });
    const deleteAction = vi.fn();

    // proprietaire existe deja : apres le succes, la vue lecture (qui affiche
    // "Enregistré") peut s'afficher — contrairement a une creation, ou un vrai
    // parent fournirait une nouvelle prop proprietaire apres revalidation.
    render(
      <ProspectSocieteForm
        prospectId="535316"
        proprietaire={PROPRIETAIRE}
        saveAction={saveAction}
        deleteAction={deleteAction}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Modifier" }));
    fireEvent.change(screen.getByLabelText(/NEQ/), { target: { value: "9999999999" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(saveAction).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByText("Le NEQ doit compter 10 chiffres et commencer par 11 ou 33.")).toBeTruthy()
    );

    fireEvent.change(screen.getByLabelText(/NEQ/), { target: { value: "1122334455" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(saveAction).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByText("Enregistré")).toBeTruthy());
    expect(screen.queryByLabelText(/Nom de la société/)).toBeNull();
  });
});
