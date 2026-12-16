import { Routes, Route } from 'react-router';
import { Shell } from '../layout/Shell';

// Placeholder pages; real ones arrive in later tasks.
const Page = ({ title }: { title: string }) => (
  <main className="mx-auto max-w-6xl px-5 pt-10">
    <h1 className="text-display">{title}</h1>
  </main>
);

export default function App() {
  return (
    <Shell>
    <Routes>
      <Route path="/" element={<Page title="Turn any file into the one you need." />} />
      <Route path="/convert/:pair" element={<Page title="Convert" />} />
      <Route path="/formats" element={<Page title="Formats" />} />
      <Route path="/pdf" element={<Page title="PDF tools" />} />
      <Route path="/privacy" element={<Page title="Privacy" />} />
      <Route path="*" element={<Page title="Page not found" />} />
    </Routes>
    </Shell>
  );
}
