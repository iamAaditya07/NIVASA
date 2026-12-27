import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Check, ClipboardList, Plus, ScanFace, X } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Input, LoadingScreen, Modal, PageHeader, Select, Textarea, statusTone } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatDateTime, labelize } from '../lib/format';
import type { Outpass } from '../types';

export default function OutpassPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [outpasses, setOutpasses] = useState<Outpass[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  const [form, setForm] = useState({
    passType: 'DAY_OUT',
    destination: '',
    reason: '',
    leaveFrom: new Date(Date.now() + 2 * 3600000).toISOString().slice(0, 16),
    returnBy: new Date(Date.now() + 10 * 3600000).toISOString().slice(0, 16),
  });

  const [reviewItem, setReviewItem] = useState<{ item: Outpass; decision: 'APPROVED' | 'REJECTED' } | null>(null);
  const [remark, setRemark] = useState('');

  const canReview = user && ['WARDEN', 'SUPER_ADMIN'].includes(user.role);

  const loadData = async () => {
    try {
      const res = await apiRequest<{ outpasses: Outpass[] }>('/api/outpasses');
      setOutpasses(res.outpasses);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load outpasses', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submitRequest = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/outpasses', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          leaveFrom: new Date(form.leaveFrom).toISOString(),
          returnBy: new Date(form.returnBy).toISOString(),
        }),
      });
      showToast('Outpass request submitted for warden approval.', 'success');
      setCreateOpen(false);
      setForm((prev) => ({ ...prev, destination: '', reason: '' }));
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Request failed', 'error');
    }
  };

  const submitDecision = async (e: FormEvent) => {
    e.preventDefault();
    if (!reviewItem) return;
    try {
      await apiRequest(`/api/outpasses/${reviewItem.item.id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ status: reviewItem.decision, wardenRemark: remark }),
      });
      showToast(`Outpass ${reviewItem.decision.toLowerCase()}.`, 'success');
      setReviewItem(null);
      setRemark('');
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update outpass', 'error');
    }
  };

  if (loading) return <LoadingScreen />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Outpass Requests"
        description={
          user?.role === 'STUDENT'
            ? 'Apply for day out, weekend, home leave, or emergency passes online.'
            : 'Review and approve student departure requests with warden remarks.'
        }
        actions={
          user?.role === 'STUDENT' && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Apply for Outpass
            </Button>
          )
        }
      />

      {outpasses.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-5 w-5" />}
          title="No outpass requests yet"
          description="Submitted requests and warden approvals will appear here."
        />
      ) : (
        <div className="grid gap-4">
          {outpasses.map((o) => (
            <Card key={o.id} interactive className="p-5">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-[#1f1b16]">
                      {o.destination}
                    </h3>
                    <Badge tone={statusTone(o.status)}>{labelize(o.status)}</Badge>
                    <Badge tone="slate">{labelize(o.passType)}</Badge>
                  </div>
                  <p className="text-xs text-[#564a3e]">{o.reason}</p>
                  <p className="text-[11px] text-[#938574]">
                    {o.studentName} ({o.rollNumber}) · Room {o.roomNumber} · From {formatDateTime(o.leaveFrom)} to{' '}
                    {formatDateTime(o.returnBy)}
                  </p>
                  {o.wardenRemark && (
                    <p className="mt-1 rounded-xl bg-[#ebe1d2]/60 px-3 py-2 text-xs text-[#42382f] border border-[#efe9df]">
                      <span className="font-semibold">Warden note:</span> {o.wardenRemark}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {user?.role === 'STUDENT' && o.status === 'APPROVED' && (
                    <Link to="/app/face-entry">
                      <Button size="sm">
                        <ScanFace className="h-3.5 w-3.5" /> Face Entry Status
                      </Button>
                    </Link>
                  )}
                  {canReview && o.status === 'PENDING' && (
                    <>
                      <Button
                        size="sm"
                        onClick={() => {
                          setReviewItem({ item: o, decision: 'APPROVED' });
                          setRemark('Approved. Return before curfew.');
                        }}
                      >
                        <Check className="h-3.5 w-3.5" /> Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setReviewItem({ item: o, decision: 'REJECTED' });
                          setRemark('');
                        }}
                      >
                        <X className="h-3.5 w-3.5" /> Reject
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Apply Outpass Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Apply for Outpass"
        subtitle="Your warden is notified immediately after submission."
      >
        <form onSubmit={submitRequest} className="space-y-4">
          <Select
            label="Pass Type"
            value={form.passType}
            onChange={(e) => setForm({ ...form, passType: e.target.value })}
          >
            <option value="DAY_OUT">Day Out</option>
            <option value="WEEKEND">Weekend Leave</option>
            <option value="HOME_LEAVE">Home Leave</option>
            <option value="MEDICAL">Medical Visit</option>
            <option value="EMERGENCY">Emergency</option>
          </Select>
          <Input
            label="Destination"
            placeholder="e.g. Pune — Home / City Library"
            value={form.destination}
            onChange={(e) => setForm({ ...form, destination: e.target.value })}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Leave From"
              type="datetime-local"
              value={form.leaveFrom}
              onChange={(e) => setForm({ ...form, leaveFrom: e.target.value })}
              required
            />
            <Input
              label="Expected Return"
              type="datetime-local"
              value={form.returnBy}
              onChange={(e) => setForm({ ...form, returnBy: e.target.value })}
              required
            />
          </div>
          <Textarea
            label="Reason"
            placeholder="Briefly describe the purpose of your visit…"
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
            required
          />
          <Button type="submit" className="w-full">Submit Request</Button>
        </form>
      </Modal>

      {/* Review Decision Modal */}
      <Modal
        open={Boolean(reviewItem)}
        onClose={() => setReviewItem(null)}
        title={reviewItem?.decision === 'APPROVED' ? 'Approve Outpass' : 'Reject Outpass'}
        subtitle={reviewItem ? `${reviewItem.item.studentName} → ${reviewItem.item.destination}` : ''}
      >
        <form onSubmit={submitDecision} className="space-y-4">
          <Textarea
            label="Warden Remark"
            placeholder="Optional note visible to the student…"
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
          />
          <Button
            type="submit"
            variant={reviewItem?.decision === 'REJECTED' ? 'danger' : 'primary'}
            className="w-full"
          >
            Confirm {reviewItem?.decision === 'APPROVED' ? 'Approval' : 'Rejection'}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
