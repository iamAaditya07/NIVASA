import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Download,
  LogIn,
  LogOut,
  Printer,
  ScanFace,
  Search,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { Badge, Button, Card, LoadingScreen, PageHeader, statusTone } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { GateLog } from '../types';

interface AttendanceRow {
  studentId: string;
  fullName: string;
  rollNumber: string;
  roomNumber: string;
  faceEnrolled: boolean;
  faceSnapshot: string | null;
  presence: 'INSIDE' | 'OUTSIDE' | 'NOT_MARKED';
  lastEntryAt: string | null;
  lastExitAt: string | null;
  lastGate: string | null;
  lastConfidence: number | null;
  totalEntries: number;
  totalExits: number;
}

interface AttendanceData {
  stats: {
    insideCount: number;
    outsideCount: number;
    todayEntries: number;
    todayExits: number;
    blockedCount: number;
  };
  summary: AttendanceRow[];
  logs: GateLog[];
}

export default function AttendancePage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [data, setData] = useState<AttendanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [filterAction, setFilterAction] = useState('ALL');
  const [query, setQuery] = useState('');

  const isStaff = user && ['SECURITY_GUARD', 'WARDEN', 'SUPER_ADMIN'].includes(user.role);

  useEffect(() => {
    apiRequest<AttendanceData>('/api/face/attendance')
      .then(setData)
      .catch((err) => showToast(err instanceof Error ? err.message : 'Unable to load attendance', 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  const exportCsv = () => {
    if (!data) return;
    const rows = [
      ['Resident', 'Roll Number', 'Room', 'Action', 'Gate', 'Match %', 'Details', 'Timestamp'],
      ...data.logs.map((l) => [
        l.studentName,
        l.rollNumber,
        l.roomNumber,
        l.action === 'FLAGGED' ? 'BLOCKED' : l.action,
        l.gateName,
        typeof l.matchScore === 'number' ? `${l.matchScore}%` : '',
        `"${l.reason.replace(/"/g, '""')}"`,
        new Date(l.createdAt).toISOString(),
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nivasa-attendance-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Attendance CSV downloaded.', 'success');
  };

  if (loading || !data) return <LoadingScreen />;

  const filteredLogs = data.logs.filter((log) => {
    const matchesAction = filterAction === 'ALL' || log.action === filterAction;
    const matchesQuery =
      !query.trim() ||
      log.studentName.toLowerCase().includes(query.toLowerCase()) ||
      log.rollNumber.toLowerCase().includes(query.toLowerCase());
    return matchesAction && matchesQuery;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Entry & Exit Attendance"
        description={
          isStaff
            ? 'Live hostel presence status and timestamped Face ID entry/exit register.'
            : 'Your personal Face ID gate entry and exit attendance record.'
        }
        actions={
          <div className="no-print flex flex-wrap gap-2">
            <Link to="/app/face-entry">
              <Button variant="outline" size="sm">
                <ScanFace className="h-4 w-4" /> Face Scanner
              </Button>
            </Link>
            <Button variant="outline" size="sm" onClick={exportCsv}>
              <Download className="h-4 w-4" /> Export CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print
            </Button>
          </div>
        }
      />

      {/* KPI Row */}
      <div className={`grid gap-4 sm:grid-cols-2 ${isStaff ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
        {isStaff && (
          <Card interactive className="p-5">
            <div className="flex items-center justify-between text-xs font-medium text-[#706253]">
              <span>Inside Hostel</span>
              <UserCheck className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-2 text-2xl font-semibold text-emerald-800">{data.stats.insideCount}</p>
            <p className="mt-1 text-xs text-[#706253]">{data.stats.outsideCount} currently outside</p>
          </Card>
        )}
        <Card interactive className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#706253]">
            <span>Entries Today</span>
            <LogIn className="h-4 w-4 text-[#234b5a]" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[#1f1b16]">{data.stats.todayEntries}</p>
          <p className="mt-1 text-xs text-[#706253]">Face-verified check-ins</p>
        </Card>
        <Card interactive className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#706253]">
            <span>Exits Today</span>
            <LogOut className="h-4 w-4 text-[#234b5a]" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[#1f1b16]">{data.stats.todayExits}</p>
          <p className="mt-1 text-xs text-[#706253]">Face-verified check-outs</p>
        </Card>
        <Card interactive className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#706253]">
            <span>Blocked Attempts</span>
            <ShieldAlert className="h-4 w-4 text-rose-700" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-rose-800">{data.stats.blockedCount}</p>
          <p className="mt-1 text-xs text-[#706253]">Unrecognized face entries denied</p>
        </Card>
      </div>

      {/* Live Resident Presence Table */}
      <Card className="overflow-hidden">
        <div className="border-b border-[#efe9df] px-6 py-4">
          <h2 className="text-sm font-semibold text-[#1f1b16]">
            {isStaff ? 'Live Student Attendance Status' : 'Your Current Status'}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#f5efe6]/80 text-[#706253]">
              <tr>
                <th className="px-6 py-3 font-medium">Student</th>
                <th className="px-4 py-3 font-medium">Room</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Last Entry</th>
                <th className="px-4 py-3 font-medium">Last Exit</th>
                <th className="px-6 py-3 text-right font-medium">Total (In / Out)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efe9df]">
              {data.summary.map((row) => (
                <tr key={row.studentId} className="hover:bg-[#ebe1d2]/65 transition-colors duration-200">
                  <td className="px-6 py-3.5">
                    <div className="flex items-center gap-2.5">
                      {row.faceSnapshot ? (
                        <img src={row.faceSnapshot} alt={row.fullName} className="h-8 w-8 rounded-full border border-[#ded0bb] object-cover" />
                      ) : (
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-cream-200 text-[11px] font-bold text-[#234b5a]">
                          {row.fullName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <p className="font-semibold text-[#1f1b16]">{row.fullName}</p>
                        <p className="text-[11px] text-[#938574]">{row.rollNumber}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-[#564a3e]">{row.roomNumber}</td>
                  <td className="px-4 py-3.5">
                    <Badge tone={row.presence === 'INSIDE' ? 'emerald' : row.presence === 'OUTSIDE' ? 'amber' : 'slate'}>
                      {row.presence === 'INSIDE' ? 'Inside Hostel' : row.presence === 'OUTSIDE' ? 'Outside' : 'No Scan Yet'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5 text-[#564a3e]">{row.lastEntryAt ? formatDateTime(row.lastEntryAt) : '—'}</td>
                  <td className="px-4 py-3.5 text-[#564a3e]">{row.lastExitAt ? formatDateTime(row.lastExitAt) : '—'}</td>
                  <td className="px-6 py-3.5 text-right font-semibold text-[#2e2720]">
                    {row.totalEntries} / {row.totalExits}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Complete Timestamped Entry/Exit Register */}
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[#efe9df] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold text-[#1f1b16]">Complete Entry / Exit History</h2>
          <div className="no-print flex flex-wrap items-center gap-2">
            <div className="flex gap-1.5">
              {[
                { key: 'ALL', label: 'All' },
                { key: 'ENTRY', label: 'Entry' },
                { key: 'EXIT', label: 'Exit' },
                { key: 'FLAGGED', label: 'Blocked' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setFilterAction(tab.key)}
                  className={`rounded-full px-3 py-1 text-[11px] font-medium transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer ${
                    filterAction === tab.key
                      ? 'bg-[#234b5a] text-[#fcfaf6] ring-1 ring-inset ring-[#234b5a]/25 shadow-xs'
                      : 'border border-[#ded0bb] bg-[#fffdf9] text-[#564a3e] hover:bg-[#ebe1d2]/65'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {isStaff && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#938574]" />
                <input
                  type="text"
                  placeholder="Search student…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="rounded-lg border border-[#ded0bb] bg-[#fffdf9] py-1.5 pl-8 pr-3 text-xs focus:border-[#234b5a] focus:outline-none focus:ring-2 focus:ring-[#234b5a]/14"
                />
              </div>
            )}
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <p className="px-6 py-10 text-center text-xs text-[#938574]">No attendance logs match this filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f5efe6]/80 text-[#706253]">
                <tr>
                  <th className="px-6 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">Gate</th>
                  <th className="px-4 py-3 font-medium">Match</th>
                  <th className="px-4 py-3 font-medium">Details</th>
                  <th className="px-6 py-3 font-medium">Date & Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efe9df]">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#ebe1d2]/65 transition-colors duration-200">
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-[#1f1b16]">{log.studentName}</p>
                      <p className="text-[11px] text-[#938574]">{log.rollNumber} · Room {log.roomNumber}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={statusTone(log.action)}>
                        {log.action === 'FLAGGED' ? 'BLOCKED' : log.action}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-[#564a3e]">{log.gateName}</td>
                    <td className="px-4 py-3.5 font-medium text-[#42382f]">
                      {typeof log.matchScore === 'number' ? `${log.matchScore}%` : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-[#564a3e]">{log.reason}</td>
                    <td className="px-6 py-3.5 whitespace-nowrap text-[#706253]">{formatDateTime(log.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
