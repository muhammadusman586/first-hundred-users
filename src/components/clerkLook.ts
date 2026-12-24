export const clerkVariables = {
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
};

const touch = "max-md:min-h-11!";
const field = "border! border-field! bg-tint! not-[[type=checkbox]]:min-h-11! shadow-none!";

export const profileLook = {
  variables: clerkVariables,
  elements: {
    rootBox: "w-full!",
    cardBox: "w-full! max-w-none! h-auto! border! border-line! shadow-card! rounded-xl!",
    navbar: "hidden!",
    navbarMobileMenuRow: "hidden!",
    scrollBox: "bg-card! rounded-xl!",
    formButtonPrimary: "bg-press! bg-none! after:bg-none! shadow-none! text-press-ink! min-h-11!",
    formButtonReset: "text-ink! min-h-11!",
    formFieldInput: field,
    header: "sr-only!",
    pageScrollBox: "pt-0!",
    profileSectionItemList__connectedAccounts: "max-md:[&_button]:min-h-11!",
    profileSection__connectedAccounts: "max-md:[&_button]:min-h-11!",
    profileSectionPrimaryButton: touch,
    avatarImageActionsUpload: touch,
    menuButtonEllipsis: "max-md:size-11!",
    profileSection__danger:
      "[&_.cl-formButtonPrimary]:bg-card! [&_.cl-formButtonPrimary]:text-bad! [&_.cl-formButtonPrimary]:border! [&_.cl-formButtonPrimary]:border-line!",
    badge: "bg-tint-strong! text-ink-2! shadow-none!",
  },
};

export const profileWords = {
  userProfile: {
    start: {
      dangerSection: { title: "Delete account", deleteAccountButton: "Delete account" },
    },
    deletePage: {
      title: "Delete account",
      messageLine1:
        "This erases your account, visits, screenshots, release checks, OpenAI key and limits. Visits still running are stopped.",
      messageLine2: "You can’t undo this.",
    },
  },
};
