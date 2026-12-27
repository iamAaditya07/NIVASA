import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, MapPin, Plus, Search } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Input, LoadingScreen, Modal, PageHeader, Select, Textarea, statusTone } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { relativeTime } from '../lib/format';
import type { LostFoundItem } from '../types';

export default function LostFoundPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<LostFoundItem[]>([]);
  const [filterType, setFilterType] = useState('ALL');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  const [form, setForm] = useState({
    itemType: 'LOST',
    title: '',
    category: 'Electronics',
    location: '',
    description: '',
    contactInfo: user?.roomNumber ? `Room ${user.roomNumber} · ${user.rollNumber}` : '',
  });

  const loadData = async () => {
    try {
      const res = await apiRequest<{ items: LostFoundItem[] }>('/api/community/lost-found');
      setItems(res.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const submitItem = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/community/lost-found', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      showToast('Listing posted to Lost & Found board.', 'success');
      setCreateOpen(false);
      setForm((prev) => ({ ...prev, title: '', location: '', description: '' }));
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not post item', 'error');
    }
  };

  const markClaimed = async (item: LostFoundItem) => {
    try {
      await apiRequest(`/api/community/lost-found/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'CLAIMED' }),
      });
      showToast('Marked as claimed!', 'success');
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update item', 'error');
    }
  };

  if (loading) return <LoadingScreen />;

  const filtered = items.filter((item) => {
    const matchesType = filterType === 'ALL' || item.itemType === filterType;
    const matchesQuery =
      !query.trim() ||
      item.title.toLowerCase().includes(query.toLowerCase()) ||
      item.location.toLowerCase().includes(query.toLowerCase());
    return matchesType && matchesQuery;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lost & Found"
        description="Report misplaced essentials or help return items found around the hostel."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Report Item
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          {['ALL', 'LOST', 'FOUND'].map((t) => (
            <button
              key={t}
              onClick={() => setFilterType(t)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer ${
                filterType === t
                  ? 'bg-[#234b5a] text-[#fcfaf6] ring-1 ring-inset ring-[#234b5a]/25 shadow-sm shadow-bronze-700/20'
                  : 'border border-[#ded0bb] bg-[#fffdf9] text-[#564a3e] hover:bg-[#ebe1d2]/65'
              }`}
            >
              {t === 'ALL' ? 'All Items' : t === 'LOST' ? 'Lost' : 'Found'}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#938574]" />
          <input
            type="text"
            placeholder="Search items or location…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-xl border border-[#ded0bb] bg-[#fffdf9] py-2 pl-9 pr-3 text-xs focus:border-[#234b5a] focus:outline-none focus:ring-2 focus:ring-[#234b5a]/14"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="No matching items"
          description="Post a new lost or found report if you don’t see your item listed."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const canUpdate =
              user &&
              (item.reportedBy === user.id || ['WARDEN', 'SUPER_ADMIN', 'SECURITY_GUARD'].includes(user.role));
            return (
              <Card key={item.id} interactive className="flex flex-col justify-between p-5">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone={statusTone(item.itemType)}>{item.itemType}</Badge>
                    <Badge tone={item.status === 'CLAIMED' ? 'emerald' : 'slate'}>{item.status}</Badge>
                  </div>
                  <h3 className="text-sm font-semibold text-[#1f1b16]">{item.title}</h3>
                  <p className="text-xs leading-relaxed text-[#564a3e]">{item.description}</p>
                  <p className="flex items-center gap-1.5 text-[11px] text-[#706253]">
                    <MapPin className="h-3.5 w-3.5 text-[#938574]" /> {item.location}
                  </p>
                </div>

                <div className="mt-4 space-y-2 border-t border-[#efe9df] pt-3">
                  <div className="flex items-center justify-between text-[11px] text-[#938574]">
                    <span>{item.reporterName}</span>
                    <span>{relativeTime(item.createdAt)}</span>
                  </div>
                  <p className="text-[11px] font-medium text-[#234b5a]">{item.contactInfo}</p>
                  {canUpdate && item.status === 'OPEN' && (
                    <Button size="sm" variant="outline" className="w-full" onClick={() => markClaimed(item)}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mark as Claimed
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Report Lost or Found Item">
        <form onSubmit={submitItem} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Type"
              value={form.itemType}
              onChange={(e) => setForm({ ...form, itemType: e.target.value })}
            >
              <option value="LOST">Lost</option>
              <option value="FOUND">Found</option>
            </Select>
            <Input
              label="Category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              required
            />
          </div>
          <Input
            label="Item Title"
            placeholder="e.g. Blue Hoodie / Hostel ID Card"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            required
          />
          <Input
            label="Location"
            placeholder="e.g. Reading Room / Mess Hall"
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
            required
          />
          <Textarea
            label="Description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            required
          />
          <Input
            label="Contact Info"
            value={form.contactInfo}
            onChange={(e) => setForm({ ...form, contactInfo: e.target.value })}
            required
          />
          <Button type="submit" className="w-full">Post Listing</Button>
        </form>
      </Modal>
    </div>
  );
}
