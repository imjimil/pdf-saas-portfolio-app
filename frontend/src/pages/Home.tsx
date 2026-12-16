import { Converter } from '../converter/Converter';

export default function Home() {
  return (
    <main className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 md:pt-14">
      <div className="mb-8 max-w-3xl md:mb-12">
        <h1 className="text-display">Turn any file into the one you need.</h1>
        <p className="mt-4 max-w-xl text-lg text-ink-soft md:text-xl">
          Everything happens on your device. Your files are never uploaded. It even works in airplane mode.
        </p>
      </div>
      <Converter />
    </main>
  );
}
