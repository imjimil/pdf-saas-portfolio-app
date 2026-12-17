import { Routes, Route } from 'react-router';
import { Shell } from '../layout/Shell';
import Home from '../pages/Home';
import ConvertPair from '../pages/ConvertPair';
import Formats from '../pages/Formats';
import Compare from '../pages/Compare';
import Compress from '../pages/Compress';
import ActionPage from '../pages/ActionPage';
import Tools from '../pages/Tools';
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
        <Route path="/pdf" element={<ActionPage page="pdf" />} />
        <Route path="/compare" element={<Compare />} />
        <Route path="/compress" element={<Compress />} />
        <Route path="/image" element={<ActionPage page="image" />} />
        <Route path="/tools" element={<Tools />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <UpdatePrompt />
    </Shell>
  );
}
