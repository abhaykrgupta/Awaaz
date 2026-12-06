import { useEffect, useRef, useState } from 'react';
import { usePolledFetch } from '../lib/usePolledFetch';
import Panel from './Panel';
import TicketRow from './TicketRow';

const TEAMS = [
  { key: 'all', label: 'All' },
  { key: 'tech', label: 'Tech' },
  { key: 'supply', label: 'Supply' },
  { key: 'design', label: 'Design' },
  { key: 'training', label: 'Training' },
  { key: 'software', label: 'Software' },
];

const HIGHLIGHT_MS = 4000;

export default function TicketsPanel({ stores }) {
  const { data: tickets, error, loading, refetch } = usePolledFetch('/api/tickets');
  const [activeTeam, setActiveTeam] = useState('all');
  const [highlighted, setHighlighted] = useState(() => new Set());
  const seenIdsRef = useRef(null);

  // Briefly highlight tickets that weren't there on the previous poll. Skipped on the very
  // first load so the whole list doesn't flash as "new" the moment the page opens.
  useEffect(() => {
    if (!tickets) return;
    const currentIds = new Set(tickets.map((t) => t.ticketId));
    if (seenIdsRef.current) {
      const newIds = [...currentIds].filter((id) => !seenIdsRef.current.has(id));
      if (newIds.length > 0) {
        setHighlighted((prev) => new Set([...prev, ...newIds]));
        newIds.forEach((id) => {
          setTimeout(() => {
            setHighlighted((prev) => {
              const next = new Set(prev);
              next.delete(id);
              return next;
            });
          }, HIGHLIGHT_MS);
        });
      }
    }
    seenIdsRef.current = currentIds;
  }, [tickets]);

  const storeName = (storeId) => stores.find((s) => s.storeId === storeId)?.name;

  async function patchTicket(ticketId, patch) {
    await fetch(`/api/tickets/${ticketId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    refetch();
  }

  const allTickets = tickets ?? [];
  const filtered = allTickets.filter((t) => activeTeam === 'all' || t.team === activeTeam);
  const countFor = (key) => (key === 'all' ? allTickets.length : allTickets.filter((t) => t.team === key).length);

  return (
    <Panel
      title="Tickets"
      loading={loading}
      error={error}
      isEmpty={!loading && !error && allTickets.length === 0}
      emptyText="No tickets yet."
    >
      <div className="team-tabs">
        {TEAMS.map(({ key, label }) => (
          <button
            key={key}
            className={activeTeam === key ? 'team-tab active' : 'team-tab'}
            onClick={() => setActiveTeam(key)}
          >
            {label} <span className="team-tab-count">({countFor(key)})</span>
          </button>
        ))}
      </div>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Store</th>
              <th>Issue</th>
              <th>Team</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Age</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="panel-state">
                  No tickets for this team.
                </td>
              </tr>
            ) : (
              filtered.map((t) => (
                <TicketRow
                  key={t.ticketId}
                  ticket={t}
                  storeName={storeName(t.storeId)}
                  isNew={highlighted.has(t.ticketId)}
                  onAssign={(id) => patchTicket(id, { status: 'assigned' })}
                  onResolve={(id) => patchTicket(id, { status: 'resolved' })}
                />
              ))
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
