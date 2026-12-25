/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL of the playable prototype. When unset, the site says the prototype is not published yet. */
  readonly VITE_APP_URL?: string;
  /** URL of the public source repository. When unset, the link is omitted. */
  readonly VITE_REPO_URL?: string;
}
