/** Which code is running, filled in by vite.config.ts. */
declare module 'virtual:build' {
  export const branch: string;
  export const commit: string;
}
