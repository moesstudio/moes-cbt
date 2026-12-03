export interface RuntimeConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  apiBaseUrl: string;
  source: "config.json" | "env" | "local-server" | "demo";
}

function isValidSupabaseUrl(url: string): boolean {
  const clean = url.trim();
  return (
    clean.startsWith("https://") &&
    !clean.includes("your-project-id") &&
    !clean.includes("xxxxxxxxxxxx") &&
    !clean.includes("PASTE-")
  );
}

function isValidAnonKey(key: string): boolean {
  const clean = key.trim();
  return (
    clean.length >= 20 &&
    !clean.includes("your-supabase") &&
    !clean.includes("PASTE-")
  );
}

export async function loadRuntimeConfig(): Promise<RuntimeConfig> {
  try {
    const res = await fetch("/config.json", { cache: "no-store" });
    if (res.ok) {
      const json = (await res.json()) as Partial<{
        mode: string;
        apiBaseUrl: string;
        supabaseUrl: string;
        supabaseAnonKey: string;
      }>;
      if (json.mode === "local-server") {
        const apiBaseUrl = (json.apiBaseUrl ?? "/api").trim() || "/api";
        return {
          supabaseUrl: "",
          supabaseAnonKey: "",
          apiBaseUrl,
          source: "local-server",
        };
      }
      const url = (json.supabaseUrl ?? "").trim();
      const key = (json.supabaseAnonKey ?? "").trim();
      if (isValidSupabaseUrl(url) && isValidAnonKey(key)) {
        return {
          supabaseUrl: url,
          supabaseAnonKey: key,
          apiBaseUrl: "",
          source: "config.json",
        };
      }
    }
  } catch {
    // fallback to Vite env or demo mode
  }

  const envUrl = String(import.meta.env.VITE_SUPABASE_URL ?? "").trim();
  const envKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();
  if (isValidSupabaseUrl(envUrl) && isValidAnonKey(envKey)) {
    return {
      supabaseUrl: envUrl,
      supabaseAnonKey: envKey,
      apiBaseUrl: "",
      source: "env",
    };
  }

  return { supabaseUrl: "", supabaseAnonKey: "", apiBaseUrl: "", source: "demo" };
}
