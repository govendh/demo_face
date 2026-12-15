import {
  formatCurrency,
  formatDateTime,
  formatQuantity,
  getBillStatusMeta,
} from './formatters.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildInvoiceHtmlDocument(bill) {
  const statusMeta = getBillStatusMeta(bill.status);
  const hasReturns = (bill.items || []).some(
    (item) => Number(item.returnedQuantity || 0) > 0
  );
  const netSummary = bill.netSummary;

  const itemRowsHtml = (bill.items || [])
    .map(
      (item) => `
      <tr>
        <td class="item-name">${escapeHtml(item.productName)}</td>
        <td>${escapeHtml(item.unit)}</td>
        <td class="num">${escapeHtml(formatQuantity(item.quantity))}</td>
        ${hasReturns ? `<td class="num">${escapeHtml(formatQuantity(item.returnedQuantity || 0))}</td>` : ''}
        <td class="num">${escapeHtml(formatCurrency(item.soldPrice))}</td>
        <td class="num strong">${escapeHtml(formatCurrency(item.lineTotal))}</td>
      </tr>`
    )
    .join('');

  const returnSummaryHtml =
    hasReturns && netSummary
      ? `
      <div class="total-row danger">
        <span>Returned (incl. GST)</span>
        <span class="num">-${escapeHtml(formatCurrency(netSummary.returnedTotal))}</span>
      </div>
      <div class="total-row grand">
        <span>Net Billed Amount</span>
        <span class="num">${escapeHtml(formatCurrency(netSummary.netGrandTotal))}</span>
      </div>`
      : '';

  const returnHistoryHtml =
    Array.isArray(bill.returns) && bill.returns.length > 0
      ? `
      <div class="returns-section">
        <div class="returns-title">Return History</div>
        ${bill.returns
          .map(
            (entry) => `
            <div class="return-entry">
              <strong class="num">${escapeHtml(formatCurrency(entry.totalRefundAmount))}</strong>
              refunded on ${escapeHtml(formatDateTime(entry.returnedAt))}
              (${escapeHtml(entry.processedBy || 'Counter')})
              ${entry.reason ? ` — ${escapeHtml(entry.reason)}` : ''}
            </div>`
          )
          .join('')}
      </div>`
      : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Invoice ${escapeHtml(bill.billNumber)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 32px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 14px;
      line-height: 1.5;
    }
    .sheet { max-width: 760px; margin: 0 auto; }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 20px;
      padding-bottom: 18px;
      border-bottom: 2px solid #0f172a;
      margin-bottom: 22px;
    }
    .shop-title { font-size: 20px; font-weight: 700; margin: 0; }
    .shop-sub { font-size: 13px; color: #475569; margin-top: 4px; }
    .meta { text-align: right; font-size: 13px; color: #334155; }
    .bill-no { font-size: 18px; font-weight: 700; color: #0f172a; font-family: ui-monospace, Menlo, monospace; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 22px; }
    th {
      text-align: left;
      font-size: 12px;
      color: #475569;
      padding: 10px 12px;
      border-bottom: 1px solid #cbd5e1;
      background: #f8fafc;
    }
    td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; }
    .item-name { font-weight: 600; }
    .num { text-align: right; font-family: ui-monospace, Menlo, monospace; font-variant-numeric: tabular-nums; }
    .strong { font-weight: 600; }
    .totals { width: 320px; margin-left: auto; border-top: 1px solid #cbd5e1; padding-top: 12px; }
    .total-row { display: flex; justify-content: space-between; padding: 4px 0; color: #334155; }
    .total-row.grand {
      margin-top: 8px;
      padding-top: 10px;
      border-top: 2px solid #0f172a;
      font-size: 16px;
      font-weight: 700;
      color: #0f172a;
    }
    .total-row.danger { color: #b91c1c; }
    .returns-section { margin-top: 22px; padding-top: 14px; border-top: 1px solid #e2e8f0; }
    .returns-title { font-weight: 700; margin-bottom: 6px; }
    .return-entry { font-size: 13px; color: #475569; padding: 4px 0; }
    .footer-note { margin-top: 32px; font-size: 12px; color: #64748b; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 14px; }
    @media print {
      body { padding: 0; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <h1 class="shop-title">Hardware Shop — Tax Invoice</h1>
        <div class="shop-sub">GST Compliant Retail Counter Bill · ${escapeHtml(bill.gstRate)}% GST</div>
        <div class="shop-sub">Status: <strong>${escapeHtml(statusMeta.label)}</strong></div>
      </div>
      <div class="meta">
        <div class="bill-no">${escapeHtml(bill.billNumber)}</div>
        <div>Date: ${escapeHtml(formatDateTime(bill.createdAt))}</div>
        <div>Counter: ${escapeHtml(bill.createdBy || 'Counter 1')}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Item</th>
          <th>Unit</th>
          <th class="num">Qty</th>
          ${hasReturns ? '<th class="num">Returned</th>' : ''}
          <th class="num">Sold Price</th>
          <th class="num">Line Total</th>
        </tr>
      </thead>
      <tbody>${itemRowsHtml}</tbody>
    </table>

    <div class="totals">
      <div class="total-row">
        <span>Subtotal</span>
        <span class="num">${escapeHtml(formatCurrency(bill.subtotal))}</span>
      </div>
      <div class="total-row">
        <span>GST (${escapeHtml(bill.gstRate)}%)</span>
        <span class="num">${escapeHtml(formatCurrency(bill.gstAmount))}</span>
      </div>
      <div class="total-row grand">
        <span>Grand Total</span>
        <span class="num">${escapeHtml(formatCurrency(bill.grandTotal))}</span>
      </div>
      ${returnSummaryHtml}
    </div>

    ${returnHistoryHtml}

    <div class="footer-note">
      Thank you for your business · Prices recorded at time of purchase
    </div>
  </div>
</body>
</html>`;
}

/**
 * Prints strictly the standalone invoice document using a hidden same-origin iframe
 * (avoiding background page clutter and popup blockers).
 */
export function printBillInvoice(bill) {
  const html = buildInvoiceHtmlDocument(bill);
  const iframe = document.createElement('iframe');
  iframe.setAttribute('title', `Print ${bill.billNumber}`);
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';

  document.body.appendChild(iframe);

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 1000);
  };

  try {
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      cleanup();
      window.print();
      return { ok: true, method: 'window' };
    }

    doc.open();
    doc.write(html);
    doc.close();

    iframe.contentWindow.onafterprint = cleanup;
    setTimeout(() => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch {
        window.print();
      }
      // Safety cleanup if browser does not fire onafterprint
      setTimeout(cleanup, 15000);
    }, 120);

    return { ok: true, method: 'iframe' };
  } catch {
    cleanup();
    window.print();
    return { ok: true, method: 'window' };
  }
}

/**
 * Downloads the self-contained printable invoice file (works even inside restricted preview iframes).
 */
export function downloadBillInvoice(bill) {
  const html = buildInvoiceHtmlDocument(bill);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${bill.billNumber || 'invoice'}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
