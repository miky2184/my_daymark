/** Area messages: see messages/index.ts for which top-level keys this file owns. */
export const en = {
  shell: {
    mainNav: "Main",
    nav: {
      today: "Today",
      dashboard: "Dashboard",
      habits: "Habits",
      goals: "Goals",
      analytics: "Analytics",
      summary: "Summary",
      quick: "Quick log",
      myLibrary: "My Library",
      library: "Library",
      settings: "Settings",
      profile: "Profile",
    },
    theme: {
      label: "Theme",
      light: "Light",
      system: "System",
      dark: "Dark",
    },
    demoTitle: "Demo account",
    demoBody: "Seeded sample data, kept apart from real accounts.",
    syncOffline: (n: number) => `Offline · ${n} to sync`,
    syncRetrying: "Retrying sync…",
    dismiss: "Dismiss",
    signOut: "Sign out",
    signOutConfirm: (n: number) =>
      n === 1
        ? "1 change hasn't synced yet. Signing out now discards it. Sign out anyway?"
        : `${n} changes haven't synced yet. Signing out now discards them. Sign out anyway?`,
    comingSoon: {
      arriving: (phase: string) => `Arriving in ${phase}. The Today and Dashboard screens are ready to review.`,
      backToToday: "Back to Today",
    },
  },
  auth: {
    title: "Sign in",
    headline: ["Make every", "day count."],
    privacy: "Your data stays on your own server.",
    welcome: "Welcome back",
    intro: "Sign in to pick up where you left off.",
    email: "Email",
    password: "Password",
    submit: "Sign in",
    submitting: "Signing in…",
    errors: {
      missing: "Enter your email and password.",
      tooMany: (minutes: number) => `Too many attempts. Try again in ${minutes} min.`,
      mismatch: "That email and password don't match.",
    },
  },
  settings: {
    title: "Settings",
    heading: "Profile & settings",
    intro: "Your account, preferences and devices.",
    profile: {
      title: "Profile",
      displayName: "Display name",
      timezone: "Time zone",
      timezoneHint: "Days are counted in this time zone.",
      save: "Save profile",
    },
    appearance: {
      title: "Appearance",
      subtitle: "Light, dark, or follow your system",
      theme: "Theme",
      languageHint: "Applies on all your devices.",
    },
    password: {
      title: "Password",
      currentPlaceholder: "Current",
      nextPlaceholder: "New (10+ chars)",
      confirmPlaceholder: "Repeat new",
      currentLabel: "Current password",
      nextLabel: "New password",
      confirmLabel: "Repeat new password",
      submit: "Change password",
      changed: "Password changed",
    },
    devices: {
      title: "Signed-in devices",
      subtitle: "Sign out anywhere you no longer use",
      thisDevice: "This device",
      lastActive: (when: string) => `Last active ${when}`,
      unknown: "Unknown device",
      browser: "Browser",
      agent: (browser: string, os: string) => `${browser} on ${os}`,
      signOut: "Sign out",
    },
    errors: {
      displayName: "Enter a display name of up to 40 characters.",
      timezone: "Unknown time zone.",
      currentRequired: "Enter your current password.",
      tooShort: "Use at least 10 characters.",
      tooLong: "Use at most 200 characters.",
      mismatch: "The new passwords don't match.",
      currentWrong: "Current password is incorrect.",
    },
  },
  pwa: {
    install: {
      installedTitle: "Installed on this device",
      title: "Install the app",
      installedBody: "Daymark opens full-screen and keeps working offline.",
      iosTap: "In Safari, tap",
      iosShare: "Share",
      iosThen: ", then “Add to Home Screen”.",
      promptBody: "Add Daymark to your home screen or dock. It works offline.",
      menuBody: "Use your browser's menu and choose “Install” or “Add to Home Screen”.",
      unsupported: "This browser can't install web apps.",
      button: "Install",
    },
    update: {
      ready: "A new version of Daymark is ready.",
      reload: "Reload",
    },
    offline: {
      bannerTitle: "You're offline.",
      bannerBody: (pending: number) =>
        pending === 0
          ? "Keep logging: changes are saved on this device and sync when you're back."
          : pending === 1
            ? "Keep logging: 1 change is saved on this device and will sync when you're back."
            : `Keep logging: ${pending} changes are saved on this device and will sync when you're back.`,
      pageTitle: "You're offline",
      pageBody:
        "This page hasn't been opened on this device yet, so there's no copy to show. Today and Dashboard keep working offline once you've opened them, and anything you log syncs when you're back.",
      goToToday: "Go to Today",
    },
  },
};

export const it: typeof en = {
  shell: {
    mainNav: "Principale",
    nav: {
      today: "Oggi",
      dashboard: "Dashboard",
      habits: "Abitudini",
      goals: "Obiettivi",
      analytics: "Statistiche",
      summary: "Riepilogo",
      quick: "Inserimento rapido",
      myLibrary: "La mia libreria",
      library: "Libreria",
      settings: "Impostazioni",
      profile: "Profilo",
    },
    theme: {
      label: "Tema",
      light: "Chiaro",
      system: "Sistema",
      dark: "Scuro",
    },
    demoTitle: "Account demo",
    demoBody: "Dati di esempio, tenuti separati dagli account reali.",
    syncOffline: (n: number) => `Offline · ${n} da sincronizzare`,
    syncRetrying: "Nuovo tentativo di sincronizzazione…",
    dismiss: "Chiudi",
    signOut: "Esci",
    signOutConfirm: (n: number) =>
      n === 1
        ? "1 modifica non è ancora sincronizzata. Se esci ora andrà persa. Vuoi uscire comunque?"
        : `${n} modifiche non sono ancora sincronizzate. Se esci ora andranno perse. Vuoi uscire comunque?`,
    comingSoon: {
      arriving: (phase: string) => `In arrivo: ${phase}. Intanto puoi provare le schermate Oggi e Dashboard.`,
      backToToday: "Torna a Oggi",
    },
  },
  auth: {
    title: "Accedi",
    headline: ["Fai contare", "ogni giorno."],
    privacy: "I tuoi dati restano sul tuo server.",
    welcome: "Bentornato",
    intro: "Accedi per riprendere da dove avevi lasciato.",
    email: "Email",
    password: "Password",
    submit: "Accedi",
    submitting: "Accesso in corso…",
    errors: {
      missing: "Inserisci email e password.",
      tooMany: (minutes: number) => `Troppi tentativi. Riprova tra ${minutes} min.`,
      mismatch: "Email e password non corrispondono.",
    },
  },
  settings: {
    title: "Impostazioni",
    heading: "Profilo e impostazioni",
    intro: "Il tuo account, le preferenze e i dispositivi.",
    profile: {
      title: "Profilo",
      displayName: "Nome visualizzato",
      timezone: "Fuso orario",
      timezoneHint: "I giorni si contano in questo fuso orario.",
      save: "Salva profilo",
    },
    appearance: {
      title: "Aspetto",
      subtitle: "Chiaro, scuro o come il sistema",
      theme: "Tema",
      languageHint: "Vale su tutti i tuoi dispositivi.",
    },
    password: {
      title: "Password",
      currentPlaceholder: "Attuale",
      nextPlaceholder: "Nuova (min. 10 caratteri)",
      confirmPlaceholder: "Ripeti la nuova",
      currentLabel: "Password attuale",
      nextLabel: "Nuova password",
      confirmLabel: "Ripeti la nuova password",
      submit: "Cambia password",
      changed: "Password cambiata",
    },
    devices: {
      title: "Dispositivi connessi",
      subtitle: "Esci dai dispositivi che non usi più",
      thisDevice: "Questo dispositivo",
      lastActive: (when: string) => `Ultima attività: ${when}`,
      unknown: "Dispositivo sconosciuto",
      browser: "Browser",
      agent: (browser: string, os: string) => `${browser} su ${os}`,
      signOut: "Esci",
    },
    errors: {
      displayName: "Inserisci un nome di massimo 40 caratteri.",
      timezone: "Fuso orario sconosciuto.",
      currentRequired: "Inserisci la password attuale.",
      tooShort: "Usa almeno 10 caratteri.",
      tooLong: "Usa al massimo 200 caratteri.",
      mismatch: "Le nuove password non corrispondono.",
      currentWrong: "La password attuale non è corretta.",
    },
  },
  pwa: {
    install: {
      installedTitle: "Installata su questo dispositivo",
      title: "Installa l'app",
      installedBody: "Daymark si apre a schermo intero e funziona anche offline.",
      iosTap: "In Safari, tocca",
      iosShare: "Condividi",
      iosThen: ", poi “Aggiungi alla schermata Home”.",
      promptBody: "Aggiungi Daymark alla schermata Home o al dock. Funziona anche offline.",
      menuBody: "Dal menu del browser scegli “Installa” o “Aggiungi alla schermata Home”.",
      unsupported: "Questo browser non può installare web app.",
      button: "Installa",
    },
    update: {
      ready: "È pronta una nuova versione di Daymark.",
      reload: "Ricarica",
    },
    offline: {
      bannerTitle: "Sei offline.",
      bannerBody: (pending: number) =>
        pending === 0
          ? "Continua pure: le modifiche restano su questo dispositivo e si sincronizzano quando torni online."
          : pending === 1
            ? "Continua pure: 1 modifica è salvata su questo dispositivo e verrà sincronizzata quando torni online."
            : `Continua pure: ${pending} modifiche sono salvate su questo dispositivo e verranno sincronizzate quando torni online.`,
      pageTitle: "Sei offline",
      pageBody:
        "Questa pagina non è ancora stata aperta su questo dispositivo, quindi non c'è una copia da mostrare. Oggi e Dashboard funzionano offline dopo averli aperti una volta, e quello che registri si sincronizza quando torni online.",
      goToToday: "Vai a Oggi",
    },
  },
};
