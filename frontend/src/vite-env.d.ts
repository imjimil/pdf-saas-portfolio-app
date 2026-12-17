/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

interface LaunchParams {
  readonly files: readonly FileSystemFileHandle[];
}
interface Window {
  /** Chromium's File Handling API: files the OS opened this installed app with. */
  launchQueue?: { setConsumer(consumer: (params: LaunchParams) => void): void };
}

declare module 'pdfjs-dist/legacy/build/pdf.worker.min.mjs';
