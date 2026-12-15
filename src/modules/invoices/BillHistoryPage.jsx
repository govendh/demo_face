import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Printer, RefreshCw, RotateCcw } from 'lucide-react';
import StatCard from '../../components/StatCard.jsx';
import PrintableInvoiceModal from './PrintableInvoiceModal.jsx';
import ReturnBillModal from '../returns/ReturnBillModal.jsx';
import {
  fetchBillById,
  fetchBills,
  submitBillReturn,
} from '../../services/billService.js';
import { fetchTodaySales } from '../../services/analyticsService.js';
import {
  formatCurrency,
  formatDateTime,
  formatQuantity,
  getBillStatusMeta,
} from '../../utils/formatters.js';
import './BillHistoryPage.css';

const STATUS_FILTERS = [
  { value: '', label: 'All Bills' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'PARTIALLY_RETURNED', label: 'Partially Returned' },
  { value: 'RETURNED', label: 'Returned' },
];

function BillHistoryPage() {
  const [bills, setBills] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 12,
    total: 0,
    totalPages: 1,
  });
  const [statusFilter, setStatusFilter] = useState('');
  const [todaySales, setTodaySales] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [returnTarget, setReturnTarget] = useState(null);

  const loadData = useCallback(async (pageToLoad = 1, activeStatus = '') => {
    setLoading(true);
    setError('');
    try {
      const [billsResult, salesData] = await Promise.all([
        fetchBills({ page: pageToLoad, limit: 12, status: activeStatus }),
        fetchTodaySales(),
      ]);
      setBills(billsResult.bills);
      setPagination(billsResult.pagination);
      setTodaySales(salesData);
    } catch (err) {
      setError(err.message || 'Failed to load bill history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(1, statusFilter);
  }, [loadData, statusFilter]);

  async function handleOpenInvoice(billId) {
    try {
      const freshBill = await fetchBillById(billId);
      setSelectedInvoice(freshBill);
    } catch (err) {
      setError(err.message || 'Unable to load bill details.');
    }
  }

  async function handleOpenReturn(billId) {
    try {
      const freshBill = await fetchBillById(billId);
      setReturnTarget(freshBill);
    } catch (err) {
      setError(err.message || 'Unable to load bill for return.');
    }
  }

  async function handleProcessReturn(billId, payload) {
    const updatedBill = await submitBillReturn(billId, payload);
    setFeedback(
      `Return processed for ${updatedBill.billNumber}. Stock restored and bill status updated.`
    );
    await loadData(pagination.page, statusFilter);
  }

  return (
    <div className="page-stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">Bill History</h1>
          <p className="page-subtitle">
            Review newest-first customer invoices, print GST receipts from historical price snapshots, and process full or partial returns.
          </p>
        </div>

        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => loadData(pagination.page, statusFilter)}
            disabled={loading}
          >
            <RefreshCw size={15} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="notice notice-danger" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => loadData(pagination.page, statusFilter)}
          >
            Retry
          </button>
        </div>
      )}

      {feedback && (
        <div className="notice notice-success" role="status">
          <span>{feedback}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setFeedback('')}
          >
            Dismiss
          </button>
        </div>
      )}

      <section className="stat-cards-grid" aria-label="Today's sales aggregation">
        <StatCard
          label="Today's Net Sales"
          value={loading ? '—' : formatCurrency(todaySales?.netSales || 0)}
          subtext="After returns & incl. 18% GST"
          tone="accent"
        />
        <StatCard
          label="Gross Billed Today"
          value={loading ? '—' : formatCurrency(todaySales?.grossSales || 0)}
          subtext={`${todaySales?.billCount || 0} bills generated today`}
        />
        <StatCard
          label="Returned Today"
          value={loading ? '—' : formatCurrency(todaySales?.returnedAmount || 0)}
          subtext="Deducted from daily net sales"
          tone={(todaySales?.returnedAmount || 0) > 0 ? 'warning' : 'default'}
        />
        <StatCard
          label="Total Recorded Bills"
          value={loading ? '—' : String(pagination.total)}
          subtext="Newest first · sequential INV numbers"
        />
      </section>

      <section className="card" aria-label="Customer bill ledger">
        <div className="card-header">
          <div>
            <h2 className="card-title">Saved Invoices</h2>
            <p className="card-subtitle">
              Original line items and sold prices are preserved permanently
            </p>
          </div>

          <div className="segmented-control" role="tablist" aria-label="Filter bills by status">
            {STATUS_FILTERS.map((tab) => (
              <button
                key={tab.value || 'all'}
                type="button"
                role="tab"
                aria-selected={statusFilter === tab.value}
                className={`segmented-btn ${
                  statusFilter === tab.value ? 'segmented-btn-active' : ''
                }`}
                onClick={() => setStatusFilter(tab.value)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="card-body form-stack">
            <div className="skeleton-line" />
            <div className="skeleton-line" />
            <div className="skeleton-line" />
          </div>
        ) : bills.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state-title">No bills found</p>
            <p className="empty-state-text">
              {statusFilter
                ? 'No bills match the selected status filter.'
                : 'Create your first customer bill from the Create Bill screen.'}
            </p>
            {!statusFilter && (
              <Link to="/billing" className="btn btn-primary">
                Create First Bill
              </Link>
            )}
          </div>
        ) : (
          <>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Bill #</th>
                    <th>Date &amp; Time</th>
                    <th>Counter</th>
                    <th className="text-right">Items</th>
                    <th className="text-right">Net Total</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {bills.map((bill) => {
                    const statusMeta = getBillStatusMeta(bill.status);
                    const totalUnits = (bill.items || []).reduce(
                      (sum, item) => sum + Number(item.quantity || 0),
                      0
                    );
                    const netTotal =
                      bill.netSummary?.netGrandTotal ?? bill.grandTotal;
                    const hasReturnedAmount =
                      (bill.netSummary?.returnedTotal || 0) > 0;

                    return (
                      <tr key={bill._id}>
                        <td className="mono-num">
                          <strong>{bill.billNumber}</strong>
                        </td>
                        <td>{formatDateTime(bill.createdAt)}</td>
                        <td>{bill.createdBy || 'Counter 1'}</td>
                        <td className="text-right mono-num">
                          {bill.items.length} ({formatQuantity(totalUnits)} qty)
                        </td>
                        <td className="text-right mono-num">
                          <strong>{formatCurrency(netTotal)}</strong>
                          {hasReturnedAmount && (
                            <div className="bill-sub-meta">
                              Gross: {formatCurrency(bill.grandTotal)}
                            </div>
                          )}
                        </td>
                        <td>
                          <span className={`status-text ${statusMeta.className}`}>
                            {statusMeta.label}
                          </span>
                        </td>
                        <td className="text-right">
                          <div className="row-actions">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              aria-label={`View or print ${bill.billNumber}`}
                              onClick={() => handleOpenInvoice(bill._id)}
                            >
                              <Printer size={14} />
                              <span>View / Print</span>
                            </button>

                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              aria-label={`Return items from ${bill.billNumber}`}
                              disabled={bill.status === 'RETURNED'}
                              onClick={() => handleOpenReturn(bill._id)}
                            >
                              <RotateCcw size={14} />
                              <span>Return</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="pagination-bar">
              <span>
                Page {pagination.page} of {pagination.totalPages} · {pagination.total} bills
              </span>
              <div className="pagination-controls">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={pagination.page <= 1}
                  onClick={() => loadData(pagination.page - 1, statusFilter)}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => loadData(pagination.page + 1, statusFilter)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      <PrintableInvoiceModal
        bill={selectedInvoice}
        isOpen={Boolean(selectedInvoice)}
        onClose={() => setSelectedInvoice(null)}
      />

      <ReturnBillModal
        bill={returnTarget}
        isOpen={Boolean(returnTarget)}
        onClose={() => setReturnTarget(null)}
        onSubmit={handleProcessReturn}
      />
    </div>
  );
}

export default BillHistoryPage;
