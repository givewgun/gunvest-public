import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Layout from '@/components/layout/Layout';
import Overview from '@/pages/Overview';
import Portfolio from '@/pages/Portfolio';
import Macro from '@/pages/Macro';
import News from '@/pages/News';
import Sentiment from '@/pages/Sentiment';
import Watchlist from '@/pages/Watchlist';
import Earnings from '@/pages/Earnings';
import Lessons from '@/pages/Lessons';
import Checklist from '@/pages/Checklist';
import Holdings from '@/pages/Holdings';
import InverseCramer from '@/pages/InverseCramer';
import WarRoom from '@/pages/WarRoom';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Overview />} />
          <Route path="holdings" element={<Holdings />} />
          <Route path="portfolio" element={<Portfolio />} />
          <Route path="macro" element={<Macro />} />
          <Route path="war-room" element={<WarRoom />} />
          <Route path="news" element={<News />} />
          <Route path="sentiment" element={<Sentiment />} />
          <Route path="watchlist" element={<Watchlist />} />
          <Route path="earnings" element={<Earnings />} />
          <Route path="lessons" element={<Lessons />} />
          <Route path="checklist" element={<Checklist />} />
          <Route path="inverse-cramer" element={<InverseCramer />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
