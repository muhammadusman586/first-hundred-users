import { ClerkProvider } from "@clerk/nextjs";
import { Logo } from "@/components/landing/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";

export const dynamic = "force-dynamic";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/app"
      signUpFallbackRedirectUrl="/app"
      localization={{
        signIn: {
          start: {
            title: "Sign in",
            titleCombined: "Sign in",
            subtitle: "Continue to First Hundred Users",
            subtitleCombined: "Continue to First Hundred Users",
          },
        },
        signUp: {
          start: {
            title: "Create your account",
            titleCombined: "Create your account",
            subtitle: "Get started with First Hundred Users",
            subtitleCombined: "Get started with First Hundred Users",
          },
        },
      }}
      appearance={{
        variables: {
          colorBackground: "var(--card)",
          colorForeground: "var(--ink)",
          colorMutedForeground: "var(--muted)",
          colorInput: "var(--bg)",
          colorInputForeground: "var(--ink)",
          colorPrimary: "var(--press)",
          colorPrimaryForeground: "var(--press-ink)",
          colorDanger: "var(--bad)",
          colorRing: "var(--brand)",
          colorBorder: "var(--line)",
          fontFamily: "var(--font-geist),sans-serif",
          borderRadius: "0.5rem",
        },
        elements: {
          rootBox: "w-full!",
          cardBox: "w-full! border! border-line! shadow-sm!",
          card: "bg-card! px-6!",
          footer: "bg-card! bg-none!",
          footerActionLink: "text-brand!",
          formButtonPrimary:
            "bg-press! bg-none! after:bg-none! shadow-none! text-press-ink! min-h-11!",
          socialButtonsBlockButton: "border! border-line! text-ink! min-h-11!",
          formFieldInput: "border! border-line! min-h-11!",
          formFieldAction: "text-brand!",
        },
      }}
    >
      <div className="flex min-h-dvh flex-col">
        <header className="flex items-center justify-between gap-2 px-4 py-4 sm:px-8">
          <Logo />
          <ThemeToggle />
        </header>
        <main id="content" className="grid flex-1 place-items-center px-4 pt-6 pb-24">
          <div className="w-full min-w-0 max-w-sm">{children}</div>
        </main>
      </div>
    </ClerkProvider>
  );
}
