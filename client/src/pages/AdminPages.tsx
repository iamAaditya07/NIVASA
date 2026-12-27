import { useEffect, useState, type FormEvent } from 'react';
import { BedDouble, Plus, UserPlus } from 'lucide-react';
import { Badge, Button, Card, Input, LoadingScreen, Modal, PageHeader, Select, statusTone } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { ROLE_LABELS, formatDateTime, labelize } from '../lib/format';
import type { AuditLog, Room, User, UserRole } from '../types';

export function RoomsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [students, setStudents] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [allocateRoom, setAllocateRoom] = useState<Room | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [newRoom, setNewRoom] = useState({ roomNumber: '', floor: '1', roomType: 'DOUBLE', capacity: '2' });

  const loadData = async () => {
    try {
      const [r, s] = await Promise.all([
        apiRequest<{ rooms: Room[] }>('/api/admin/rooms'),
        apiRequest<{ students: User[] }>('/api/admin/students'),
      ]);
      setRooms(r.rooms);
      setStudents(s.students);
      if (s.students[0] && !selectedStudentId) setSelectedStudentId(s.students[0].id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load rooms', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreateRoom = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/rooms', {
        method: 'POST',
        body: JSON.stringify({
          roomNumber: newRoom.roomNumber,
          floor: Number(newRoom.floor),
          roomType: newRoom.roomType,
          capacity: Number(newRoom.capacity),
        }),
      });
      showToast('Room created.', 'success');
      setCreateOpen(false);
      setNewRoom({ roomNumber: '', floor: '1', roomType: 'DOUBLE', capacity: '2' });
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create room', 'error');
    }
  };

  const handleAllocate = async (e: FormEvent) => {
    e.preventDefault();
    if (!allocateRoom) return;
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/rooms/${allocateRoom.id}/allocate`, {
        method: 'PATCH',
        body: JSON.stringify({ studentId: selectedStudentId }),
      });
      showToast(res.message, 'success');
      setAllocateRoom(null);
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Allocation failed', 'error');
    }
  };

  if (loading) return <LoadingScreen />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rooms & Student Records"
        description="Manage room inventory, bed capacity, and resident allocations."
        actions={
          user?.role === 'SUPER_ADMIN' && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Add Room
            </Button>
          )
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {rooms.map((room) => (
          <Card key={room.id} interactive className="flex flex-col justify-between p-4">
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1f1b16]">
                  <BedDouble className="h-4 w-4 text-[#234b5a]" /> {room.roomNumber}
                </span>
                <Badge tone={statusTone(room.status)}>{labelize(room.status)}</Badge>
              </div>
              <p className="mt-1 text-[11px] text-[#706253]">
                Floor {room.floor} · {labelize(room.roomType)} · {room.occupancyCount ?? 0}/{room.capacity} beds
              </p>
              <div className="mt-3 space-y-1">
                {room.occupants && room.occupants.length > 0 ? (
                  room.occupants.map((o) => (
                    <p key={o.id} className="rounded-lg bg-[#ebe1d2]/60 px-2.5 py-1 text-[11px] text-[#42382f]">
                      {o.fullName} <span className="text-[#938574]">({o.rollNumber})</span>
                    </p>
                  ))
                ) : (
                  <p className="text-[11px] text-[#938574]">Vacant</p>
                )}
              </div>
            </div>
            {(room.occupancyCount ?? 0) < room.capacity && room.status !== 'MAINTENANCE' && (
              <Button size="sm" variant="outline" className="mt-4 w-full" onClick={() => setAllocateRoom(room)}>
                Assign Student
              </Button>
            )}
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-[#efe9df] px-6 py-4">
          <h2 className="text-sm font-semibold text-[#1f1b16]">Resident Directory ({students.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#f5efe6]/90 text-[#706253]">
              <tr>
                <th className="px-6 py-3 font-medium">Student</th>
                <th className="px-4 py-3 font-medium">Roll Number</th>
                <th className="px-4 py-3 font-medium">Room</th>
                <th className="px-4 py-3 font-medium">Department</th>
                <th className="px-6 py-3 font-medium">Contact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efe9df]">
              {students.map((s) => (
                <tr key={s.id}>
                  <td className="px-6 py-3.5 font-semibold text-[#1f1b16]">{s.fullName}</td>
                  <td className="px-4 py-3.5 font-mono text-[#564a3e]">{s.rollNumber}</td>
                  <td className="px-4 py-3.5"><Badge tone="indigo">{s.roomNumber ?? 'Unassigned'}</Badge></td>
                  <td className="px-4 py-3.5 text-[#564a3e]">{s.department ?? '—'}</td>
                  <td className="px-6 py-3.5 text-[#706253]">{s.phone}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Hostel Room">
        <form onSubmit={handleCreateRoom} className="space-y-4">
          <Input label="Room Number" placeholder="e.g. A-406" value={newRoom.roomNumber} onChange={(e) => setNewRoom({ ...newRoom, roomNumber: e.target.value })} required />
          <div className="grid grid-cols-3 gap-3">
            <Input label="Floor" type="number" value={newRoom.floor} onChange={(e) => setNewRoom({ ...newRoom, floor: e.target.value })} required />
            <Select label="Type" value={newRoom.roomType} onChange={(e) => setNewRoom({ ...newRoom, roomType: e.target.value })}>
              <option value="SINGLE">Single</option>
              <option value="DOUBLE">Double</option>
              <option value="TRIPLE">Triple</option>
            </Select>
            <Input label="Capacity" type="number" min="1" max="6" value={newRoom.capacity} onChange={(e) => setNewRoom({ ...newRoom, capacity: e.target.value })} required />
          </div>
          <Button type="submit" className="w-full">Save Room</Button>
        </form>
      </Modal>

      <Modal open={Boolean(allocateRoom)} onClose={() => setAllocateRoom(null)} title={`Allocate Room ${allocateRoom?.roomNumber ?? ''}`}>
        <form onSubmit={handleAllocate} className="space-y-4">
          <Select label="Select Student" value={selectedStudentId} onChange={(e) => setSelectedStudentId(e.target.value)}>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} ({s.rollNumber}) — currently {s.roomNumber ?? 'Unassigned'}
              </option>
            ))}
          </Select>
          <Button type="submit" className="w-full">Assign to Room</Button>
        </form>
      </Modal>
    </div>
  );
}

export function UsersPage() {
  const { showToast } = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    rollNumber: '',
    fullName: '',
    email: '',
    phone: '',
    role: 'STUDENT' as UserRole,
    department: 'Computer Science',
  });

  const loadData = async () => {
    try {
      const res = await apiRequest<{ users: User[] }>('/api/admin/users');
      setUsers(res.users);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load users', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createUser = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/users', { method: 'POST', body: JSON.stringify(form) });
      showToast('Account created (default password: password123).', 'success');
      setCreateOpen(false);
      setForm({ rollNumber: '', fullName: '', email: '', phone: '', role: 'STUDENT', department: 'Computer Science' });
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create user', 'error');
    }
  };

  const changeRole = async (id: string, role: UserRole) => {
    await apiRequest(`/api/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify({ role }) });
    showToast('Role updated & audit logged.', 'success');
    void loadData();
  };

  const toggleActive = async (u: User) => {
    await apiRequest(`/api/admin/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ isActive: !u.isActive }) });
    showToast(`${u.fullName} ${u.isActive ? 'deactivated' : 'reactivated'}.`, 'info');
    void loadData();
  };

  if (loading) return <LoadingScreen />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users & Role Management"
        description="Control platform access across all six hostel roles."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <UserPlus className="h-4 w-4" /> Add User
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#f5efe6]/90 text-[#706253]">
              <tr>
                <th className="px-6 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">ID / Roll #</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-6 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efe9df]">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-6 py-3.5">
                    <p className="font-semibold text-[#1f1b16]">{u.fullName}</p>
                    <p className="text-[11px] text-[#938574]">{u.email}</p>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-[#564a3e]">{u.rollNumber}</td>
                  <td className="px-4 py-3.5">
                    <select
                      value={u.role}
                      onChange={(e) => void changeRole(u.id, e.target.value as UserRole)}
                      className="rounded-lg border border-[#ded0bb] bg-[#fffdf9] px-2.5 py-1 text-xs font-medium text-[#42382f]"
                    >
                      {Object.entries(ROLE_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>{label}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge tone={u.isActive ? 'emerald' : 'rose'}>{u.isActive ? 'Active' : 'Inactive'}</Badge>
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <Button size="sm" variant="ghost" onClick={() => void toggleActive(u)}>
                      {u.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create New Account" subtitle="Default password is password123 (users can reset anytime).">
        <form onSubmit={createUser} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Roll / Employee ID" value={form.rollNumber} onChange={(e) => setForm({ ...form, rollNumber: e.target.value })} required />
            <Select label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}>
              {Object.entries(ROLE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>{label}</option>
              ))}
            </Select>
          </div>
          <Input label="Full Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
          <Input label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
            <Input label="Department" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
          </div>
          <Button type="submit" className="w-full">Create User</Button>
        </form>
      </Modal>
    </div>
  );
}

export function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ logs: AuditLog[] }>('/api/admin/audit-logs')
      .then((res) => setLogs(res.logs))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingScreen />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Logs"
        description="Immutable security and operational activity history for your hostel."
      />
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#f5efe6]/90 text-[#706253]">
              <tr>
                <th className="px-6 py-3 font-medium">Time</th>
                <th className="px-4 py-3 font-medium">Actor</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-6 py-3 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efe9df]">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="px-6 py-3.5 whitespace-nowrap text-[#938574]">{formatDateTime(log.createdAt)}</td>
                  <td className="px-4 py-3.5">
                    <p className="font-semibold text-[#1f1b16]">{log.actorName}</p>
                    <p className="text-[11px] text-[#938574]">{labelize(log.actorRole)}</p>
                  </td>
                  <td className="px-4 py-3.5"><Badge tone="slate">{labelize(log.action)}</Badge></td>
                  <td className="px-6 py-3.5 text-[#564a3e]">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
