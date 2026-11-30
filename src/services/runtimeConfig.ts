export interface RuntimeConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  source: "config.json" | "env" | "demo";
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
    const res = await fetch("./config.json", { cache: "no-store" });
    if (res.ok) {
      const json = (await res.json()) as Partial<{
        supabaseUrl: string;
        supabaseAnonKey: string;
      }>;
      const url = (json.supabaseUrl ?? "").trim();
      const key = (json.supabaseAnonKey ?? "").trim();
      if (isValidSupabaseUrl(url) && isValidAnonKey(key)) {
        return { supabaseUrl: url, supabaseAnonKey: key, source: "config.json" };
      }
    }
  } catch {
    // fallback to Vite env or demo mode
  }

  const envUrl = String(import.meta.env.VITE_SUPABASE_URL ?? "").trim();
  const envKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();
  if (isValidSupabaseUrl(envUrl) && isValidAnonKey(envKey)) {
    return { supabaseUrl: envUrl, supabaseAnonKey: envKey, source: "env" };
  }

  return { supabaseUrl: "", supabaseAnonKey: "", source: "demo" };
}
