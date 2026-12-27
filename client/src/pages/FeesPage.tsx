import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, CreditCard, Plus, Printer, Receipt, ShieldCheck } from 'lucide-react';
import { Badge, Button, Card, Input, LoadingScreen, Modal, PageHeader, Select, statusTone } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatCurrency, formatDate, formatDateTime, labelize } from '../lib/format';
import type { FeeRecord, Payment, User } from '../types';

export default function FeesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [feeRecords, setFeeRecords] = useState<FeeRecord[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [students, setStudents] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [paymentMode, setPaymentMode] = useState('DEMO_CHECKOUT');

  // Checkout modal
  const [checkoutOrder, setCheckoutOrder] = useState<{
    fee: FeeRecord;
    orderId: string;
    method: 'UPI' | 'CARD' | 'NETBANKING';
  } | null>(null);
  const [paying, setPaying] = useState(false);

  // Create fee modal (staff)
  const [createOpen, setCreateOpen] = useState(false);
  const [newFee, setNewFee] = useState({
    studentId: '',
    title: '',
    category: user?.role === 'MESS_MANAGER' ? 'MESS_FEE' : 'HOSTEL_RENT',
    semester: 'Spring 2027',
    amount: '18500',
    dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
  });

  const canCreateFee = user && ['WARDEN', 'SUPER_ADMIN', 'MESS_MANAGER'].includes(user.role);

  const loadData = async () => {
    try {
      const res = await apiRequest<{
        feeRecords: FeeRecord[];
        payments: Payment[];
        paymentMode: string;
      }>('/api/fees');
      setFeeRecords(res.feeRecords);
      setPayments(res.payments);
      setPaymentMode(res.paymentMode);
      if (canCreateFee) {
        const st = await apiRequest<{ students: User[] }>('/api/admin/students');
        setStudents(st.students);
        if (st.students[0] && !newFee.studentId) {
          setNewFee((prev) => ({ ...prev, studentId: st.students[0].id }));
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load fees', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startPayment = async (fee: FeeRecord) => {
    try {
      const order = await apiRequest<{ orderId: string }>('/api/fees/create-order', {
        method: 'POST',
        body: JSON.stringify({ feeRecordId: fee.id }),
      });
      setCheckoutOrder({ fee, orderId: order.orderId, method: 'UPI' });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not initiate payment', 'error');
    }
  };

  const completePayment = async () => {
    if (!checkoutOrder) return;
    setPaying(true);
    try {
      const res = await apiRequest<{ payment: Payment }>('/api/fees/verify-payment', {
        method: 'POST',
        body: JSON.stringify({
          feeRecordId: checkoutOrder.fee.id,
          orderId: checkoutOrder.orderId,
          method: checkoutOrder.method,
        }),
      });
      showToast(`Payment successful! Receipt: ${res.payment.receiptNumber}`, 'success');
      setCheckoutOrder(null);
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Payment failed', 'error');
    } finally {
      setPaying(false);
    }
  };

  const handleCreateFee = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/fees', {
        method: 'POST',
        body: JSON.stringify({
          ...newFee,
          amount: Number(newFee.amount),
        }),
      });
      showToast('Fee invoice created and student notified.', 'success');
      setCreateOpen(false);
      setNewFee((prev) => ({ ...prev, title: '' }));
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create fee', 'error');
    }
  };

  if (loading) return <LoadingScreen />;

  const totalPending = feeRecords.filter((f) => f.status !== 'PAID').reduce((s, f) => s + f.amount, 0);
  const totalPaid = feeRecords.filter((f) => f.status === 'PAID').reduce((s, f) => s + f.amount, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fees & Payments"
        description={
          user?.role === 'STUDENT'
            ? 'Review your semester hostel dues, pay securely, and keep digital receipts.'
            : 'Monitor fee collection status and issue new student invoices.'
        }
        actions={
          canCreateFee && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Issue Invoice
            </Button>
          )
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card interactive className="p-5">
          <p className="text-xs font-medium text-[#706253]">Total Pending / Overdue</p>
          <p className="mt-2 text-2xl font-semibold text-[#1f1b16]">{formatCurrency(totalPending)}</p>
        </Card>
        <Card interactive className="p-5">
          <p className="text-xs font-medium text-[#706253]">Total Collected / Paid</p>
          <p className="mt-2 text-2xl font-semibold text-emerald-800">{formatCurrency(totalPaid)}</p>
        </Card>
        <Card interactive className="p-5">
          <p className="text-xs font-medium text-[#706253]">Payment Gateway Mode</p>
          <div className="mt-2 flex items-center gap-2">
            <Badge tone="indigo">{paymentMode === 'RAZORPAY_TEST' ? 'Razorpay Test' : 'Test Checkout'}</Badge>
          </div>
          <p className="mt-1 text-[11px] text-[#938574]">Plug Razorpay keys in server/.env anytime</p>
        </Card>
      </div>

      {/* Invoices Table */}
      <Card className="overflow-hidden">
        <div className="border-b border-[#efe9df] px-6 py-4">
          <h2 className="text-sm font-semibold text-[#1f1b16]">Fee Invoices</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#f5efe6]/90 text-[#706253]">
              <tr>
                <th className="px-6 py-3 font-medium">Invoice</th>
                {user?.role !== 'STUDENT' && <th className="px-4 py-3 font-medium">Student</th>}
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Due Date</th>
                <th className="px-4 py-3 font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">Status</th>
                {user?.role === 'STUDENT' && <th className="px-6 py-3 text-right font-medium">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efe9df]">
              {feeRecords.map((fee) => (
                <tr key={fee.id} className="hover:bg-[#ebe1d2]/55 transition-colors duration-200">
                  <td className="px-6 py-4">
                    <p className="font-semibold text-[#1f1b16]">{fee.title}</p>
                    <p className="text-[11px] text-[#938574]">{fee.semester}</p>
                  </td>
                  {user?.role !== 'STUDENT' && (
                    <td className="px-4 py-4">
                      <p className="font-medium text-[#2e2720]">{fee.studentName}</p>
                      <p className="text-[11px] text-[#938574]">{fee.rollNumber} · Room {fee.roomNumber}</p>
                    </td>
                  )}
                  <td className="px-4 py-4 text-[#564a3e]">{labelize(fee.category)}</td>
                  <td className="px-4 py-4 text-[#564a3e]">{formatDate(fee.dueDate)}</td>
                  <td className="px-4 py-4 font-semibold text-[#1f1b16]">{formatCurrency(fee.amount)}</td>
                  <td className="px-4 py-4">
                    <Badge tone={statusTone(fee.status)}>{labelize(fee.status)}</Badge>
                  </td>
                  {user?.role === 'STUDENT' && (
                    <td className="px-6 py-4 text-right">
                      {fee.status !== 'PAID' ? (
                        <Button size="sm" onClick={() => startPayment(fee)}>
                          <CreditCard className="h-3.5 w-3.5" /> Pay Now
                        </Button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Cleared
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Payment Receipts */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#efe9df] px-6 py-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1f1b16]">
            <Receipt className="h-4 w-4 text-[#234b5a]" /> Payment History & Receipts
          </h2>
          <Button variant="outline" size="sm" className="no-print" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" /> Print
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#f5efe6]/90 text-[#706253]">
              <tr>
                <th className="px-6 py-3 font-medium">Receipt #</th>
                <th className="px-4 py-3 font-medium">Fee Item</th>
                {user?.role !== 'STUDENT' && <th className="px-4 py-3 font-medium">Student</th>}
                <th className="px-4 py-3 font-medium">Payment ID</th>
                <th className="px-4 py-3 font-medium">Paid On</th>
                <th className="px-6 py-3 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efe9df]">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="px-6 py-3.5 font-mono font-semibold text-[#234b5a]">{p.receiptNumber}</td>
                  <td className="px-4 py-3.5 text-[#2e2720]">{p.feeTitle}</td>
                  {user?.role !== 'STUDENT' && (
                    <td className="px-4 py-3.5 text-[#564a3e]">{p.studentName} ({p.rollNumber})</td>
                  )}
                  <td className="px-4 py-3.5 font-mono text-[11px] text-[#706253]">{p.providerPaymentId}</td>
                  <td className="px-4 py-3.5 text-[#706253]">{formatDateTime(p.paidAt)}</td>
                  <td className="px-6 py-3.5 text-right font-semibold text-[#1f1b16]">{formatCurrency(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Razorpay-style Test Checkout Modal */}
      <Modal
        open={Boolean(checkoutOrder)}
        onClose={() => setCheckoutOrder(null)}
        title="Complete Payment (Test Mode)"
        subtitle={checkoutOrder ? `Order ID: ${checkoutOrder.orderId}` : ''}
      >
        {checkoutOrder && (
          <div className="space-y-4">
            <div className="rounded-xl bg-gradient-to-r from-[#152f39] to-[#234b5a] p-4 text-[#f5efe6] shadow-md shadow-bronze-900/15">
              <p className="text-xs text-espresso-300">NIVASA Hostel Payments</p>
              <p className="mt-1 text-lg font-semibold">{checkoutOrder.fee.title}</p>
              <p className="mt-2 text-2xl font-bold">{formatCurrency(checkoutOrder.fee.amount)}</p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[#42382f]">Select Payment Method</p>
              <div className="grid grid-cols-3 gap-2">
                {(['UPI', 'CARD', 'NETBANKING'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setCheckoutOrder({ ...checkoutOrder, method: m })}
                    className={`rounded-xl border py-2.5 text-xs font-semibold transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer ${
                      checkoutOrder.method === m
                        ? 'border-bronze-500 bg-[#ebe1d2]/60 text-[#234b5a]'
                        : 'border-[#ded0bb] bg-[#fffdf9] text-[#564a3e] hover:bg-[#ebe1d2]/65'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[11px] text-emerald-800">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Simulated test payment — no real money will be charged.
            </div>

            <Button loading={paying} onClick={completePayment} size="lg" className="w-full">
              Confirm Test Payment · {formatCurrency(checkoutOrder.fee.amount)}
            </Button>
          </div>
        )}
      </Modal>

      {/* Issue Fee Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Issue New Fee Invoice"
        subtitle="The student will receive an instant in-app notification."
      >
        <form onSubmit={handleCreateFee} className="space-y-4">
          <Select
            label="Student"
            value={newFee.studentId}
            onChange={(e) => setNewFee({ ...newFee, studentId: e.target.value })}
            required
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} ({s.rollNumber})
              </option>
            ))}
          </Select>
          <Input
            label="Invoice Title"
            placeholder="e.g. Semester VII Mess Advance"
            value={newFee.title}
            onChange={(e) => setNewFee({ ...newFee, title: e.target.value })}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Category"
              value={newFee.category}
              onChange={(e) => setNewFee({ ...newFee, category: e.target.value })}
            >
              {user?.role !== 'MESS_MANAGER' && (
                <>
                  <option value="HOSTEL_RENT">Hostel Rent</option>
                  <option value="ELECTRICITY">Electricity</option>
                  <option value="CAUTION_DEPOSIT">Caution Deposit</option>
                  <option value="OTHER">Other</option>
                </>
              )}
              <option value="MESS_FEE">Mess Fee</option>
            </Select>
            <Input
              label="Amount (INR)"
              type="number"
              min="1"
              value={newFee.amount}
              onChange={(e) => setNewFee({ ...newFee, amount: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Semester"
              value={newFee.semester}
              onChange={(e) => setNewFee({ ...newFee, semester: e.target.value })}
              required
            />
            <Input
              label="Due Date"
              type="date"
              value={newFee.dueDate}
              onChange={(e) => setNewFee({ ...newFee, dueDate: e.target.value })}
              required
            />
          </div>
          <Button type="submit" className="w-full">
            Create Invoice
          </Button>
        </form>
      </Modal>
    </div>
  );
}
