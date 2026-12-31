import Link from "next/link";
import type { Metadata } from "next";
import { getPlanConfig } from "@/lib/plans";

export const metadata: Metadata = { title: "Conditions d'utilisation" };

export default function ConditionsPage() {
  const starter = getPlanConfig("starter");
  const pro = getPlanConfig("pro");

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
          Conditions d&apos;utilisation
        </h1>
        <p className="mt-2 text-sm text-[#666]">Dernière mise à jour : décembre 2026</p>
        <p className="mt-6 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-400">
          Ce document est en cours de révision juridique. Il décrit les conditions d&apos;abonnement
          telles qu&apos;appliquées actuellement par le service.
        </p>

        <div className="mt-10 space-y-8 text-sm leading-7 text-[#AAA]">
          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">1. Objet</h2>
            <p className="mt-2">
              Immosignaux est exploité par <strong className="text-[#F0F0F0]">9528-0459 Québec inc.</strong> et
              s&apos;adresse aux courtiers et agences de courtage immobilier membres de l&apos;OACIQ. Le service
              est un outil d&apos;aide à la décision pour la prospection immobilière : il ne constitue ni un
              conseil juridique, ni un conseil financier, ni une garantie de résultat. L&apos;utilisation des
              données fournies, et le respect des obligations déontologiques applicables (notamment
              OACIQ et la Loi sur le courtage immobilier), relèvent de la responsabilité exclusive du
              courtier.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">2. Abonnement et essai gratuit</h2>
            <p className="mt-2">
              L&apos;inscription donne droit à un essai gratuit de 10 jours. Une carte de crédit valide est
              exigée à l&apos;inscription, mais aucun débit n&apos;est effectué avant la fin de la période
              d&apos;essai. Deux paliers d&apos;abonnement sont offerts :
            </p>
            <ul className="mt-2 list-disc pl-5 space-y-1">
              <li>
                <strong className="text-[#F0F0F0]">{starter.label}</strong> — {starter.priceCad} $ CA par mois, jusqu&apos;à {starter.zoneLimit} zones actives
              </li>
              <li>
                <strong className="text-[#F0F0F0]">{pro.label}</strong> — {pro.priceCad} $ CA par mois, zones illimitées
              </li>
            </ul>
            <p className="mt-2">
              Le palier choisi peut être changé en tout temps depuis le portail de facturation.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">3. Facturation et paiement</h2>
            <p className="mt-2">
              Les paiements sont traités par notre sous-traitant <strong className="text-[#F0F0F0]">Stripe</strong>.
              L&apos;abonnement est facturé automatiquement de façon récurrente, chaque mois, à la carte de
              crédit enregistrée, jusqu&apos;à résiliation. La mise à jour du moyen de paiement et la
              consultation des factures se font depuis le portail de facturation Stripe, accessible
              depuis la page Mon compte.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">4. Résiliation</h2>
            <p className="mt-2">
              L&apos;abonnement peut être résilié en tout temps, sans préavis ni pénalité, depuis le portail
              de facturation ou la page Mon compte. L&apos;accès en écriture au service (ajout de zones,
              mise à jour du statut des prospects) est maintenu jusqu&apos;à la fin de la période déjà
              payée, après quoi le compte devient en lecture restreinte jusqu&apos;à réabonnement.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">5. Politique de remboursement</h2>
            <p className="mt-2">
              Aucun remboursement n&apos;est effectué pour une période d&apos;abonnement déjà entamée.
              La résiliation prend effet à la fin de la période déjà payée, pendant laquelle l&apos;accès
              demeure actif.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">6. Données et propriété intellectuelle</h2>
            <p className="mt-2">
              Le traitement des renseignements personnels est décrit dans notre{" "}
              <a href="/legal/loi25" className="underline hover:text-[#C9A84C]">
                politique de confidentialité (Loi 25)
              </a>
              , et les mentions relatives à l&apos;éditeur et à l&apos;hébergement dans nos{" "}
              <a href="/mentions-legales" className="underline hover:text-[#C9A84C]">
                mentions légales
              </a>
              .
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">7. Limitation de responsabilité</h2>
            <p className="mt-2">
              Les données immobilières proviennent de registres publics (rôle d&apos;évaluation foncière
              municipale — MAMH, Registre des entreprises du Québec — REQ) et sont fournies à titre
              indicatif, sans garantie d&apos;exhaustivité ni d&apos;exactitude absolue. Immosignaux ne peut être
              tenu responsable des décisions prises à partir de ces données.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">8. Modification des conditions</h2>
            <p className="mt-2">
              Ces conditions peuvent être modifiées. Tout changement significatif est annoncé par
              courriel et la date de mise à jour ci-dessus est actualisée en conséquence.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">9. Droit applicable</h2>
            <p className="mt-2">
              Les présentes conditions sont régies par les lois applicables dans la province de Québec.
            </p>
          </section>

          <section>
            <h2 className="text-base font-semibold text-[#F0F0F0]">10. Contact</h2>
            <p className="mt-2">
              Pour toute question relative à ces conditions, contactez-nous à{" "}
              <a href="mailto:contact@ghaflow.com" className="underline hover:text-[#C9A84C]">
                contact@ghaflow.com
              </a>
              .
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
