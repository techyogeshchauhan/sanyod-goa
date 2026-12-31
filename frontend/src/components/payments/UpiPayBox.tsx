import { useEffect, useState } from 'react';
import { canPay, upiLink, type PayTo } from '@shared/utils/upi';
import { rupees } from '@/utils/format';

/** QR code for a UPI payment, drawn in the browser so it always matches the UPI ID and amount shown. */
function useQrCode(text: string | null): string | null {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    setSrc(null);
    if (!text) return;
    let current = true;
    void import('qrcode')
      .then((qr) => qr.toDataURL(text, { width: 400, margin: 1, errorCorrectionLevel: 'M' }))
      .then((url) => current && setSrc(url))
      .catch(() => undefined); // the UPI ID is still shown
    return () => {
      current = false;
    };
  }, [text]);
  return src;
}

/** Where and how much to pay: QR code, UPI ID and, on phones, a button that opens a UPI app. */
export function UpiPayBox({ payTo, amount, note }: { payTo: PayTo | null | undefined; amount: number | null; note: string }) {
  const [copied, setCopied] = useState(false);
  const upiId = payTo?.upiId ?? '';
  const link = upiId && amount != null ? upiLink(upiId, amount, note) : null;
  const drawn = useQrCode(payTo?.qrImage ? null : link);
  const qr = payTo?.qrImage ?? drawn;

  if (!canPay(payTo)) {
    return <div className="alert alert-warning">Payment details are not configured yet. Please contact the site administrator.</div>;
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(upiId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.alert(`Failed to copy UPI ID. Please copy manually: ${upiId}`);
    }
  }

  return (
    <div className="d-flex gap-3 flex-wrap align-items-center mb-3">
      {qr && (
        <div className="qr-box">
          <img src={qr} alt="UPI QR code" />
        </div>
      )}
      <div className="flex-grow-1" style={{ minWidth: 200 }}>
        <p className="small text-muted mb-2">{upiId ? 'Scan with any UPI app, or pay to:' : 'Scan with a UPI app:'}</p>
        {upiId && (
          <div className="upi-row">
            <code id="upi-id" className="text-break">
              {upiId}
            </code>
            <button type="button" className={`btn btn-sm ${copied ? 'btn-success' : 'btn-light'}`} onClick={copy}>
              <i className={copied ? 'fas fa-check' : 'fas fa-copy'}></i> {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
        )}
        <p className="mt-3 mb-0">
          Amount:{' '}
          <strong className="price" style={{ fontSize: '1.3rem' }} id="payment-amount">
            {rupees(amount, false)}
          </strong>
        </p>
        {link && (
          <a href={link} className="btn btn-outline-primary btn-sm mt-3 d-md-none">
            <i className="fas fa-mobile-alt"></i> Open UPI app
          </a>
        )}
      </div>
    </div>
  );
}
