import Link from "next/link";
import type { Metadata } from "next";
import ForgotPasswordForm from "@/components/forgot-password-form";

export const metadata: Metadata = { title: "Mot de passe oublié" };

export default function ForgotPasswordPage() {
  return (
    <main
      className="min-h-screen text-[#F0F0F0]"
      style={{ background: "radial-gradient(ellipse 80% 60% at 50% 40%, rgba(201,168,76,0.07) 0%, transparent 70%), #0C0C0C" }}
    >
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 py-10">
        <div className="w-full rounded-3xl border border-[#272727] bg-[#141414] p-8 shadow-2xl">
          <div className="mb-6 flex items-center gap-3">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold text-black"
              style={{ background: "linear-gradient(135deg, #C9A84C, #A07830)" }}
            >
              IS
            </div>
            <span className="text-base font-semibold text-[#F0F0F0]">Immosignaux</span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-[#F0F0F0]">
            Mot de passe oublié
          </h1>
          <p className="mt-2 text-sm text-[#777]">
            Entrez votre adresse courriel pour recevoir un lien de réinitialisation.
          </p>

          <div className="mt-8">
            <ForgotPasswordForm />
          </div>

          <div className="mt-6 border-t border-[#272727] pt-5">
            <Link href="/login" className="text-xs text-[#999] underline-offset-2 hover:text-[#C9A84C] hover:underline">
              Retour à la connexion
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
