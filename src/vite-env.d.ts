// Types for the VITE_* variables. They are baked into the public bundle: never put a secret here.
interface ImportMetaEnv {
  /** Worker base URL, e.g. https://pdf-insight-api.<subdomain>.workers.dev */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
