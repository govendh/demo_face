import { Navigate, Route, Routes } from 'react-router-dom';
import AppShell from './components/AppShell.jsx';
import ProductsPage from './modules/products/ProductsPage.jsx';
import BillingPage from './modules/billing/BillingPage.jsx';
import BillHistoryPage from './modules/invoices/BillHistoryPage.jsx';

function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<Navigate to="/products" replace />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/billing" element={<BillingPage />} />
        <Route path="/bills" element={<BillHistoryPage />} />
        <Route path="*" element={<Navigate to="/products" replace />} />
      </Routes>
    </AppShell>
  );
}

export default App;
