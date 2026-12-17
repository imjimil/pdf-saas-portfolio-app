import { Routes, Route } from 'react-router';
import { Shell } from '../layout/Shell';
import Home from '../pages/Home';
import ConvertPair from '../pages/ConvertPair';
import Formats from '../pages/Formats';
import PdfTools from '../pages/PdfTools';
import Privacy from '../pages/Privacy';
import NotFound from '../pages/NotFound';
import { UpdatePrompt } from './UpdatePrompt';

export default function App() {
  return (
    <Shell>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/convert/:pair" element={<ConvertPair />} />
        <Route path="/formats" element={<Formats />} />
        <Route path="/pdf" element={<PdfTools />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <UpdatePrompt />
    </Shell>
  );
}
