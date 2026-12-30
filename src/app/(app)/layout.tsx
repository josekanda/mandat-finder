import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentAgenceId, getAgenceBillingInfo } from "@/lib/agence";
import { isWriteAllowed } from "@/lib/subscription";
import { logout, openBillingPortal } from "./compte/actions";

const navItems = [
  { href: "/dashboard", label: "Tableau de bord",  icon: "▦" },
  { href: "/prospects",  label: "Prospects",  icon: "◈" },
  { href: "/zones",      label: "Zones",      icon: "◎" },
  { href: "/compte",     label: "Mon compte", icon: "⚙" },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const agenceId = await getCurrentAgenceId(supabase);
  const billing = agenceId ? await getAgenceBillingInfo(agenceId) : null;
  const showBillingBanner = billing !== null && !isWriteAllowed(billing.subscriptionStatus);

  return (
    <div className="min-h-screen bg-[#0C0C0C] text-[#F0F0F0]">
      {showBillingBanner && (
        <div className="flex items-center justify-center gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-400">
          <span>Votre abonnement n&apos;est plus actif — accès en lecture seule.</span>
          {billing?.subscriptionStatus === "canceled" ? (
            <Link href="/resubscribe" className="underline underline-offset-2 hover:text-amber-300">
              Réabonner mon agence de courtage
            </Link>
          ) : (
            <form action={openBillingPortal}>
              <button type="submit" className="underline underline-offset-2 hover:text-amber-300">
                Mettre à jour mon paiement
              </button>
            </form>
          )}
        </div>
      )}
      <div className="mx-auto flex min-h-screen max-w-[1600px]">

        {/* ── Sidebar ── */}
        <aside className="hidden w-60 shrink-0 border-r border-[#272727] bg-[#0E0E0E] lg:flex lg:flex-col">

          {/* Logo */}
          <div className="border-b border-[#272727] px-5 py-5">
            <Link href="/dashboard" className="flex items-center gap-3">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-black"
                style={{ background: "linear-gradient(135deg, #C9A84C, #A07830)" }}
              >
                IS
              </div>
              <div>
                <p className="text-sm font-semibold text-[#F0F0F0]">Immosignaux</p>
                <p className="text-[11px] text-[#555]">Prospection ciblée</p>
              </div>
            </Link>
          </div>

          {/* Nav */}
          <nav className="flex-1 space-y-1 px-3 py-4">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-[#777] transition hover:bg-[#1C1C1C] hover:text-[#C9A84C]"
              >
                <span className="text-base leading-none">{item.icon}</span>
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Profil + logout */}
          <div className="border-t border-[#272727] px-4 py-4">
            <p className="text-[11px] text-[#777]">Connecté</p>
            <p className="mt-0.5 truncate text-xs font-medium text-[#AAA]">{user.email}</p>
            <form action={logout} className="mt-3">
              <button
                type="submit"
                className="w-full rounded-lg border border-[#272727] px-3 py-1.5 text-xs font-medium text-[#777] transition hover:border-[#C9A84C] hover:text-[#C9A84C]"
              >
                Déconnexion
              </button>
            </form>
          </div>
        </aside>

        {/* ── Contenu principal ── */}
        {/* min-w-0 : sans ça, un enfant large (tableau, bannière) empêche ce
            conteneur flex de rétrécir et fait défiler toute la page horizontalement
            sur mobile (P1-5 de l'audit). */}
        <div className="flex min-h-screen min-w-0 flex-1 flex-col">

          {/* Header mobile */}
          <header className="sticky top-0 z-20 border-b border-[#272727] bg-[#0C0C0C]/90 backdrop-blur lg:hidden">
            <div className="flex h-14 items-center justify-between px-4">
              <Link href="/dashboard" className="flex items-center gap-2">
                <div
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold text-black"
                  style={{ background: "linear-gradient(135deg, #C9A84C, #A07830)" }}
                >
                  IS
                </div>
                <span className="text-sm font-semibold text-[#F0F0F0]">Immosignaux</span>
              </Link>
              <div className="flex items-center gap-1">
                {navItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-label={item.label}
                    title={item.label}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-base text-[#777] hover:bg-[#1C1C1C] hover:text-[#C9A84C]"
                  >
                    {item.icon}
                  </Link>
                ))}
              </div>
            </div>
          </header>

          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
            {children}
          </main>
        </div>

      </div>
    </div>
  );
}
