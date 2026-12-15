import { Routes, Route, useLocation } from 'react-router-dom';
import Home from './pages/Home';
import FeatureLayout from './pages/FeatureLayout';
import BillsPage from './pages/BillsPage';
import BillDetailPage from './pages/BillDetailPage';
import BillTextPage from './pages/BillTextPage';
import ProposeBillPage from './pages/ProposeBillPage';
import LedgerPage from './pages/LedgerPage';
import LedgerDetailPage from './pages/LedgerDetailPage';
import ProposeLedgerPage from './pages/ProposeLedgerPage';
import WiretapPage from './pages/WiretapPage';
import ApiPage from './pages/ApiPage';

import AccountDialog from './components/common/AccountDialog';
import Cursor from './components/chrome/Cursor';
import Guides from './components/chrome/Guides';
import GavelCanvas from './components/final/GavelCanvas';

const FEATURE = ['/bills', '/bill', '/ledger', '/wiretap', '/api'];

export default function App() {
  const { pathname } = useLocation();
  const home = !FEATURE.some((p) => pathname === p || pathname.startsWith(p + '/'));
  return (
    <>
      {home && <Guides />}
      {!import.meta.env.PROD && <Cursor />}
      {home && <GavelCanvas />}
      <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/bill/:id/text" element={<BillTextPage />} />
      <Route element={<FeatureLayout />}>
        <Route path="/bills" element={<BillsPage />} />
        <Route path="/bills/new" element={<ProposeBillPage />} />
        <Route path="/bill/:id" element={<BillDetailPage />} />
        <Route path="/ledger" element={<LedgerPage />} />
        <Route path="/ledger/new" element={<ProposeLedgerPage />} />
        <Route path="/ledger/:id" element={<LedgerDetailPage />} />
        <Route path="/wiretap" element={<WiretapPage />} />
      </Route>
      <Route path="/api/*" element={<ApiPage />} />
      <Route path="*" element={<Home />} />
      </Routes>
      <AccountDialog />
    </>
  );
}
