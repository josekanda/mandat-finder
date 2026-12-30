import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Loi 25 et protection des renseignements personnels" };

export default function Loi25Page() {
  return (
    <main className="min-h-screen text-[#F0F0F0]" style={{ background: "#0C0C0C" }}>
      <header className="border-b border-[#272727]">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-3">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold text-black"
              style={{ background: "linear-gradient(135deg, #C9A84C, #A07830)" }}
            >
              IS
            </div>
            <span className="text-base font-semibold text-[#F0F0F0]">Immosignaux</span>
          </Link>
          <Link href="/" className="text-xs text-[#999] underline-offset-2 hover:text-[#C9A84C] hover:underline">
            Retour à l'accueil
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-semibold tracking-tight text-[#F0F0F0]">
          Politique de confidentialité — Loi 25
        </h1>
        <p className="mt-2 text-sm text-[#666]">Dernière mise à jour : mai 2026</p>

        <div className="mt-10 space-y-8 text-sm leading-7 text-[#AAA]">
          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">1. Responsable du traitement</h2>
            <p className="mt-2">
              Immosignaux est exploité par <strong className="text-[#F0F0F0]">9528-0459 Québec inc.</strong>, conformément à la
              Loi modernisant des dispositions législatives en matière de protection des renseignements
              personnels (Loi 25). Pour toute question relative à vos renseignements personnels,
              contactez-nous à{" "}
              <a href="mailto:contact@ghaflow.com" className="underline hover:text-[#C9A84C]">
                contact@ghaflow.com
              </a>
              .
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">2. Renseignements collectés</h2>
            <p className="mt-2">
              Nous collectons uniquement les renseignements nécessaires au fonctionnement du service :
            </p>
            <ul className="mt-2 list-disc pl-5 space-y-1">
              <li>Adresse courriel et informations de connexion (authentification)</li>
              <li>Données d'usage de l'application (pages visitées, actions effectuées)</li>
              <li>
                Données immobilières issues de registres publics (rôle d'évaluation foncière
                municipale — MAMH, Registre des entreprises du Québec — REQ) utilisées à des fins
                de prospection professionnelle
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">3. Fondement juridique</h2>
            <p className="mt-2">
              Le traitement des données de compte repose sur l'exécution du contrat de service conclu
              avec vous. Les données de prospection proviennent de registres publics (rôle d'évaluation
              foncière municipale — MAMH, Registre des entreprises du Québec — REQ) et sont utilisées
              dans le cadre d'activités professionnelles de courtage immobilier encadrées par l'OACIQ,
              conformément à la Loi 25.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">4. Conservation des renseignements</h2>
            <p className="mt-2">
              Les données de compte sont conservées pendant la durée d'activité du compte, puis
              supprimées dans un délai de 30 jours suivant la résiliation. Les données de prospection
              issues des registres publics sont mises à jour régulièrement et traitées conformément à
              la Loi 25 lorsqu'elles permettent d'identifier une personne physique.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">5. Vos droits</h2>
            <p className="mt-2">
              Conformément à la Loi 25, vous disposez d'un droit d'accès, de rectification et de
              suppression de vos renseignements personnels. Pour exercer ces droits, contactez-nous
              par courriel. Vous pouvez également adresser une plainte à la Commission d'accès à
              l'information du Québec (CAI) :{" "}
              <a href="https://www.cai.gouv.qc.ca" className="underline hover:text-[#C9A84C]">
                www.cai.gouv.qc.ca
              </a>
              .
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">6. Sous-traitants</h2>
            <p className="mt-2">
              Nous utilisons Supabase pour le stockage des données et Vercel pour l'hébergement de
              l'application. Ces prestataires sont assujettis à des ententes de confidentialité
              compatibles avec nos obligations sous la Loi 25.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
