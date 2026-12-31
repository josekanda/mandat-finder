import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Mentions légales" };

export default function MentionsLegalesPage() {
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
            Retour à l&apos;accueil
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-semibold tracking-tight text-[#F0F0F0]">
          Mentions légales
        </h1>
        <p className="mt-2 text-sm text-[#666]">Dernière mise à jour : décembre 2026</p>

        <div className="mt-10 space-y-8 text-sm leading-7 text-[#AAA]">
          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">Éditeur du site</h2>
            <p className="mt-2">
              Immosignaux est exploité par <strong className="text-[#F0F0F0]">9528-0459 Québec inc.</strong>, et édité
              à titre professionnel à l&apos;intention des courtiers et agences de courtage membres de l&apos;OACIQ.
              Pour toute question, contactez-nous à :{" "}
              <a href="mailto:contact@ghaflow.com" className="underline hover:text-[#C9A84C]">
                contact@ghaflow.com
              </a>
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">Hébergement</h2>
            <p className="mt-2">
              Le site est hébergé par <strong className="text-[#F0F0F0]">Vercel Inc.</strong>, 340 Pine Street, Suite 701,
              San Francisco, CA 94104, États-Unis.
            </p>
            <p className="mt-1">
              La base de données est hébergée par <strong className="text-[#F0F0F0]">Supabase</strong> sur infrastructure
              AWS, dans la région us-east-1 (Virginie, États-Unis).
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">Propriété intellectuelle</h2>
            <p className="mt-2">
              L&apos;ensemble du contenu de ce site (textes, interfaces, code) est la propriété exclusive
              de l&apos;éditeur. Toute reproduction, même partielle, est interdite sans autorisation écrite
              préalable.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">Données personnelles</h2>
            <p className="mt-2">
              Le traitement des renseignements personnels est décrit dans notre{" "}
              <a href="/legal/loi25" className="underline hover:text-[#C9A84C]">
                politique de confidentialité (Loi 25)
              </a>
              .
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">Conditions d&apos;utilisation</h2>
            <p className="mt-2">
              L&apos;abonnement, la facturation et la résiliation du service sont décrits dans nos{" "}
              <a href="/legal/conditions" className="underline hover:text-[#C9A84C]">
                conditions d&apos;utilisation
              </a>
              .
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">Témoins (cookies)</h2>
            <p className="mt-2">
              Ce site utilise uniquement des témoins techniques nécessaires à l&apos;authentification.
              Aucun témoin publicitaire ou de traçage tiers n&apos;est déposé.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">Sources des données immobilières</h2>
            <p className="mt-2">
              Les données affichées proviennent de registres publics (rôle d&apos;évaluation foncière
              municipale — MAMH, Registre des entreprises du Québec — REQ) et sont fournies à titre
              indicatif pour les courtiers membres de l&apos;OACIQ. L&apos;éditeur ne garantit pas leur
              exhaustivité ni leur exactitude absolue.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">Limitation de responsabilité</h2>
            <p className="mt-2">
              L&apos;utilisation des informations présentées relève de la responsabilité exclusive du
              courtier. Immosignaux est un outil d&apos;aide à la décision, non un service de conseil
              juridique ou financier.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
