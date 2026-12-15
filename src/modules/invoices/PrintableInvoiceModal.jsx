import { useState } from 'react';
import { Download, Printer } from 'lucide-react';
import Modal from '../../components/Modal.jsx';
import {
  formatCurrency,
  formatDateTime,
  formatQuantity,
  getBillStatusMeta,
} from '../../utils/formatters.js';
import {
  downloadBillInvoice,
  printBillInvoice,
} from '../../utils/printInvoice.js';
import './PrintableInvoiceModal.css';

function PrintableInvoiceModal({ bill, isOpen, onClose }) {
  const [printNotice, setPrintNotice] = useState('');

  if (!bill) return null;

  const statusMeta = getBillStatusMeta(bill.status);
  const hasReturns = (bill.items || []).some(
    (item) => Number(item.returnedQuantity || 0) > 0
  );
  const netSummary = bill.netSummary;

  function handlePrint() {
    printBillInvoice(bill);
    setPrintNotice(
      'Print dialog requested. If your preview pane blocks printing, use Download Receipt to open and print directly.'
    );
  }

  function handleDownload() {
    downloadBillInvoice(bill);
    setPrintNotice(`Downloaded ${bill.billNumber}.html — open it in any browser to print or save as PDF.`);
  }

  function handleClose() {
    setPrintNotice('');
    onClose();
  }

  return (
    <Modal
      isOpen={isOpen}
      wide
      title={`Customer Invoice · ${bill.billNumber}`}
      subtitle="Saved historical snapshot — prices are locked at time of purchase"
      onClose={handleClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={handleClose}>
            Close
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleDownload}>
            <Download size={15} />
            <span>Download Receipt</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={handlePrint}>
            <Printer size={15} />
            <span>Print Invoice</span>
          </button>
        </>
      }
    >
      <div className="invoice-sheet">
        {printNotice && (
          <div className="notice notice-success no-print" role="status">
            <span>{printNotice}</span>
          </div>
        )}

        <div className="invoice-top">
          <div>
            <div className="invoice-shop-name">Hardware Shop — Tax Invoice</div>
            <div className="invoice-shop-meta">
              GST Compliant Retail Counter Bill · {bill.gstRate}% GST
            </div>
            <div className="invoice-shop-meta">
              Status:{' '}
              <span className={`status-text ${statusMeta.className}`}>
                {statusMeta.label}
              </span>
            </div>
          </div>

          <div className="invoice-meta-block">
            <span className="invoice-bill-number mono-num">{bill.billNumber}</span>
            <span>Date: {formatDateTime(bill.createdAt)}</span>
            <span>Counter: {bill.createdBy || 'Counter 1'}</span>
          </div>
        </div>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Unit</th>
                <th className="text-right">Qty</th>
                {hasReturns && <th className="text-right">Returned</th>}
                <th className="text-right">Sold Price</th>
                <th className="text-right">Line Total</th>
              </tr>
            </thead>
            <tbody>
              {bill.items.map((item) => (
                <tr key={item.productId}>
                  <td className="product-name-cell">{item.productName}</td>
                  <td>{item.unit}</td>
                  <td className="text-right mono-num">
                    {formatQuantity(item.quantity)}
                  </td>
                  {hasReturns && (
                    <td className="text-right mono-num">
                      {formatQuantity(item.returnedQuantity || 0)}
                    </td>
                  )}
                  <td className="text-right mono-num">
                    {formatCurrency(item.soldPrice)}
                  </td>
                  <td className="text-right mono-num">
                    {formatCurrency(item.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="invoice-totals-box">
          <div className="invoice-total-line">
            <span>Subtotal</span>
            <span className="mono-num">{formatCurrency(bill.subtotal)}</span>
          </div>
          <div className="invoice-total-line">
            <span>GST ({bill.gstRate}%)</span>
            <span className="mono-num">{formatCurrency(bill.gstAmount)}</span>
          </div>
          <div className="invoice-total-line invoice-total-grand">
            <span>Grand Total</span>
            <span className="mono-num">{formatCurrency(bill.grandTotal)}</span>
          </div>

          {hasReturns && netSummary && (
            <>
              <div className="invoice-total-line invoice-return-line">
                <span>Returned (incl. GST)</span>
                <span className="mono-num">
                  −{formatCurrency(netSummary.returnedTotal)}
                </span>
              </div>
              <div className="invoice-total-line invoice-total-grand">
                <span>Net Billed Amount</span>
                <span className="mono-num">
                  {formatCurrency(netSummary.netGrandTotal)}
                </span>
              </div>
            </>
          )}
        </div>

        {Array.isArray(bill.returns) && bill.returns.length > 0 && (
          <div className="invoice-return-history">
            <div className="invoice-return-title">Return History</div>
            {bill.returns.map((entry, idx) => (
              <div key={`${entry.returnedAt}-${idx}`} className="invoice-return-entry">
                <strong className="mono-num">
                  {formatCurrency(entry.totalRefundAmount)}
                </strong>{' '}
                refunded on {formatDateTime(entry.returnedAt)} ({entry.processedBy || 'Counter'})
                {entry.reason ? ` — ${entry.reason}` : ''}
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

export default PrintableInvoiceModal;
