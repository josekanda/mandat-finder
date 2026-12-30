import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0C0C0C] px-6 text-center text-[#F0F0F0]">
      <p className="text-sm font-semibold uppercase tracking-widest text-[#C9A84C]">Erreur 404</p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight">Page introuvable</h1>
      <p className="mt-3 max-w-md text-sm text-[#777]">
        La page que vous cherchez n&apos;existe pas ou a été déplacée.
      </p>
      <Link
        href="/"
        className="mt-6 rounded-lg bg-[#C9A84C] px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-[#E5C97A]"
      >
        Retour à l&apos;accueil
      </Link>
    </div>
  );
}
