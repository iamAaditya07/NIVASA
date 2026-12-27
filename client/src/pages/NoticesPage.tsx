import { useEffect, useState, type FormEvent } from 'react';
import { Pin, Plus, Trash2 } from 'lucide-react';
import { Badge, Button, Card, Input, LoadingScreen, Modal, PageHeader, Select, Textarea, statusTone } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatDateTime, labelize } from '../lib/format';
import type { Notice } from '../types';

export default function NoticesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [notices, setNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ title: '', content: '', category: 'GENERAL', pinned: false });

  const canPublish = user && ['WARDEN', 'SUPER_ADMIN', 'MESS_MANAGER'].includes(user.role);
  const canDelete = user && ['WARDEN', 'SUPER_ADMIN'].includes(user.role);

  const loadData = async () => {
    try {
      const res = await apiRequest<{ notices: Notice[] }>('/api/community/notices');
      setNotices(res.notices);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const submitNotice = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/community/notices', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      showToast('Notice published and students notified.', 'success');
      setCreateOpen(false);
      setForm({ title: '', content: '', category: 'GENERAL', pinned: false });
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not publish notice', 'error');
    }
  };

  const removeNotice = async (id: string) => {
    await apiRequest(`/api/community/notices/${id}`, { method: 'DELETE' });
    showToast('Notice removed.', 'info');
    void loadData();
  };

  if (loading) return <LoadingScreen />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hostel Notices"
        description="Official announcements, maintenance alerts, and upcoming hostel events."
        actions={
          canPublish && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Publish Notice
            </Button>
          )
        }
      />

      <div className="grid gap-4">
        {notices.map((n) => (
          <Card key={n.id} interactive className={`p-6 ${n.pinned ? 'border-[#ded0bb] ring-1 ring-[#ded0bb]' : ''}`}>
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  {n.pinned && (
                    <Badge tone="indigo">
                      <Pin className="h-3 w-3" /> Pinned
                    </Badge>
                  )}
                  <Badge tone={statusTone(n.category)}>{labelize(n.category)}</Badge>
                </div>
                <h3 className="text-base font-semibold text-[#1f1b16]">{n.title}</h3>
                <p className="text-sm leading-relaxed text-[#564a3e]">{n.content}</p>
                <p className="text-[11px] text-[#938574]">
                  Posted by {n.authorName} · {formatDateTime(n.createdAt)}
                </p>
              </div>
              {canDelete && (
                <button
                  onClick={() => removeNotice(n.id)}
                  className="rounded-lg p-1.5 text-[#938574] hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                  aria-label="Delete notice"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </Card>
        ))}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Publish Hostel Notice">
        <form onSubmit={submitNotice} className="space-y-4">
          <Input
            label="Title"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            required
          />
          <Select
            label="Category"
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
          >
            <option value="GENERAL">General</option>
            <option value="URGENT">Urgent</option>
            <option value="MAINTENANCE">Maintenance</option>
            <option value="EVENTS">Events</option>
            <option value="ACADEMIC">Academic</option>
            <option value="MESS">Mess</option>
          </Select>
          <Textarea
            label="Content"
            rows={4}
            value={form.content}
            onChange={(e) => setForm({ ...form, content: e.target.value })}
            required
          />
          <label className="flex items-center gap-2 text-xs text-[#42382f] cursor-pointer">
            <input
              type="checkbox"
              checked={form.pinned}
              onChange={(e) => setForm({ ...form, pinned: e.target.checked })}
              className="rounded border-espresso-300 text-[#234b5a]"
            />
            Pin this notice to the top
          </label>
          <Button type="submit" className="w-full">Publish Notice</Button>
        </form>
      </Modal>
    </div>
  );
}
