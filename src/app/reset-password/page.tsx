import type { Metadata } from "next";
import ResetPasswordForm from "@/components/reset-password-form";

export const metadata: Metadata = { title: "Nouveau mot de passe" };

export default function ResetPasswordPage() {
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
            Nouveau mot de passe
          </h1>
          <p className="mt-2 text-sm text-[#777]">
            Choisissez un nouveau mot de passe pour votre compte.
          </p>

          <div className="mt-8">
            <ResetPasswordForm />
          </div>
        </div>
      </div>
    </main>
  );
}
