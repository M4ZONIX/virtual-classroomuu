interface ImportMetaEnv {
  readonly VITE_REALTIME_TRANSPORT?: string;
  readonly VITE_BACKEND_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.css' {}
