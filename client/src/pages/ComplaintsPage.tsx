import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Wrench } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Input, LoadingScreen, Modal, PageHeader, Select, Textarea, statusTone } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { labelize, relativeTime } from '../lib/format';
import type { Complaint } from '../types';

export default function ComplaintsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [staff, setStaff] = useState<Array<{ id: string; fullName: string; department?: string }>>([]);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [loading, setLoading] = useState(true);

  // New complaint modal (student)
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    category: 'ELECTRICAL',
    priority: 'MEDIUM',
    title: '',
    description: '',
  });

  // Manage modal (warden / maintenance / admin)
  const [selected, setSelected] = useState<Complaint | null>(null);
  const [updateStatus, setUpdateStatus] = useState('IN_PROGRESS');
  const [assignedTo, setAssignedTo] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');

  const canManage = user && ['WARDEN', 'MAINTENANCE_STAFF', 'SUPER_ADMIN'].includes(user.role);

  const loadData = async () => {
    try {
      const res = await apiRequest<{
        complaints: Complaint[];
        maintenanceStaff: Array<{ id: string; fullName: string; department?: string }>;
      }>('/api/complaints');
      setComplaints(res.complaints);
      setStaff(res.maintenanceStaff);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load complaints', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submitComplaint = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/complaints', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      showToast('Complaint submitted. The warden has been notified.', 'success');
      setCreateOpen(false);
      setForm({ category: 'ELECTRICAL', priority: 'MEDIUM', title: '', description: '' });
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not submit complaint', 'error');
    }
  };

  const openManage = (c: Complaint) => {
    setSelected(c);
    setUpdateStatus(c.status);
    setAssignedTo(c.assignedTo ?? '');
    setResolutionNote(c.resolutionNote ?? '');
  };

  const saveUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    try {
      await apiRequest(`/api/complaints/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: updateStatus,
          assignedTo: assignedTo || null,
          resolutionNote: resolutionNote || null,
        }),
      });
      showToast('Ticket updated and student notified.', 'success');
      setSelected(null);
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  if (loading) return <LoadingScreen />;

  const filtered = complaints.filter((c) => filterStatus === 'ALL' || c.status === filterStatus);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Complaints & Maintenance"
        description={
          user?.role === 'STUDENT'
            ? 'Raise room issues and track live technician updates.'
            : 'Triage resident tickets, assign maintenance staff, and post resolution notes.'
        }
        actions={
          user?.role === 'STUDENT' && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Raise Complaint
            </Button>
          )
        }
      />

      {/* Filter pills */}
      <div className="flex flex-wrap gap-2">
        {['ALL', 'OPEN', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED'].map((status) => (
          <button
            key={status}
            onClick={() => setFilterStatus(status)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer ${
              filterStatus === status
                ? 'bg-[#234b5a] text-[#fcfaf6] ring-1 ring-inset ring-[#234b5a]/25 shadow-sm shadow-bronze-700/20'
                : 'border border-[#ded0bb] bg-[#fffdf9] text-[#564a3e] hover:bg-[#ebe1d2]/65'
            }`}
          >
            {status === 'ALL' ? `All (${complaints.length})` : labelize(status)}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Wrench className="h-5 w-5" />}
          title="No complaints found"
          description="There are no tickets matching the selected filter."
        />
      ) : (
        <div className="grid gap-4">
          {filtered.map((c) => (
            <Card key={c.id} interactive className="p-5">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-[#1f1b16]">{c.title}</h3>
                    <Badge tone={statusTone(c.status)}>{labelize(c.status)}</Badge>
                    <Badge tone={statusTone(c.priority)}>{labelize(c.priority)}</Badge>
                    <Badge tone="slate">{labelize(c.category)}</Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-[#564a3e]">{c.description}</p>
                  <p className="text-[11px] text-[#938574]">
                    Room {c.roomNumber} · {c.studentName} ({c.rollNumber}) · {relativeTime(c.createdAt)}
                    {c.assignedToName ? ` · Assigned to ${c.assignedToName}` : ''}
                  </p>
                  {c.resolutionNote && (
                    <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                      <span className="font-semibold">Resolution note:</span> {c.resolutionNote}
                    </div>
                  )}
                </div>
                {canManage && (
                  <Button variant="outline" size="sm" onClick={() => openManage(c)} className="shrink-0">
                    Update Ticket
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Raise Complaint Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Raise a Hostel Complaint"
        subtitle={`Room ${user?.roomNumber ?? 'Unassigned'} · ${user?.fullName}`}
      >
        <form onSubmit={submitComplaint} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              <option value="ELECTRICAL">Electrical</option>
              <option value="PLUMBING">Plumbing</option>
              <option value="WIFI">Wi-Fi / Network</option>
              <option value="FURNITURE">Furniture</option>
              <option value="CLEANING">Cleaning</option>
              <option value="MESS">Mess</option>
              <option value="SECURITY">Security</option>
              <option value="OTHER">Other</option>
            </Select>
            <Select
              label="Priority"
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </Select>
          </div>
          <Input
            label="Short Title"
            placeholder="e.g. Ceiling fan regulator not working"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            required
          />
          <Textarea
            label="Description"
            placeholder="Add helpful details so maintenance can fix it faster…"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            required
          />
          <Button type="submit" className="w-full">Submit Complaint</Button>
        </form>
      </Modal>

      {/* Update Complaint Modal */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Update: ${selected.title}` : ''}
        subtitle={selected ? `Room ${selected.roomNumber} · ${selected.studentName}` : ''}
      >
        <form onSubmit={saveUpdate} className="space-y-4">
          <Select label="Status" value={updateStatus} onChange={(e) => setUpdateStatus(e.target.value)}>
            <option value="OPEN">Open</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </Select>
          {['WARDEN', 'SUPER_ADMIN'].includes(user?.role ?? '') && (
            <Select label="Assign Maintenance Staff" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
              <option value="">Unassigned</option>
              {staff.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.fullName} {st.department ? `(${st.department})` : ''}
                </option>
              ))}
            </Select>
          )}
          <Textarea
            label="Resolution Note"
            placeholder="Explain inspection findings or repair completed…"
            value={resolutionNote}
            onChange={(e) => setResolutionNote(e.target.value)}
          />
          <Button type="submit" className="w-full">Save Changes</Button>
        </form>
      </Modal>
    </div>
  );
}
