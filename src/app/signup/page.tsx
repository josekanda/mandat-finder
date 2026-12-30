import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import SignupForm from "@/components/signup-form";

export const metadata: Metadata = { title: "Inscription" };

export default function SignupPage() {
  return (
    <main
      className="min-h-screen text-[#F0F0F0]"
      style={{ background: "radial-gradient(ellipse 80% 60% at 50% 40%, rgba(201,168,76,0.07) 0%, transparent 70%), #0C0C0C" }}
    >
      <div className="mx-auto grid min-h-screen max-w-7xl lg:grid-cols-2">
        <section className="hidden border-r border-[#272727] lg:flex lg:flex-col lg:justify-between lg:p-12">
          <div>
            <div className="flex items-center gap-3 mb-8">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-xl text-base font-bold text-black"
                style={{ background: "linear-gradient(135deg, #C9A84C, #A07830)" }}
              >
                IS
              </div>
              <span className="text-lg font-semibold tracking-tight text-[#F0F0F0]">Immosignaux</span>
            </div>

            <h2 className="text-3xl font-bold leading-tight text-[#F0F0F0]">
              Trouvez vos mandats.<br />
              <span style={{ color: "#C9A84C" }}>Avant tout le monde.</span>
            </h2>
            <p className="mt-4 max-w-sm text-sm leading-6 text-[#777]">
              Identifiez les propriétés à potentiel grâce aux données officielles du gouvernement du Québec. Type de propriétaire, ancienneté, évaluation — à vous de qualifier et de contacter.
            </p>
          </div>
        </section>

        <section className="flex items-center justify-center px-4 py-10 sm:px-6 lg:px-12">
          <div className="w-full max-w-md rounded-3xl border border-[#272727] bg-[#141414] p-8 shadow-2xl">
            <h1 className="text-2xl font-bold tracking-tight text-[#F0F0F0]">Créer un compte</h1>
            <p className="mt-2 text-sm text-[#777]">Essai gratuit de 10 jours. Résiliable à tout moment.</p>

            <div className="mt-8">
              <Suspense fallback={<div className="text-sm text-[#777]">Chargement…</div>}>
                <SignupForm />
              </Suspense>
            </div>

            <div className="mt-6 border-t border-[#272727] pt-5">
              <p className="text-xs text-[#555]">
                Déjà un compte ?{" "}
                <Link href="/login" className="text-[#C9A84C] underline underline-offset-2">
                  Se connecter
                </Link>
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
