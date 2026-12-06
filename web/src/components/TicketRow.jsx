import { formatAge, humanizeCategory, capitalize } from '../lib/format';

export default function TicketRow({ ticket, storeName, isNew, onAssign, onResolve }) {
  return (
    <tr className={isNew ? 'ticket-row new-arrival' : 'ticket-row'}>
      <td className="ticket-id">{ticket.ticketId}</td>
      <td className="ticket-store" title={storeName ?? ticket.storeId}>
        {storeName ?? ticket.storeId}
      </td>
      <td className="issue-cell">
        <div className="issue-summary">{ticket.summary}</div>
        <div className="issue-category">{humanizeCategory(ticket.category)}</div>
      </td>
      <td>{capitalize(ticket.team)}</td>
      <td>
        <span className="priority-cell">
          <span className={`priority-dot priority-dot--${ticket.priority}`} />
          {capitalize(ticket.priority)}
        </span>
      </td>
      <td>
        <span className={`status-badge status-${ticket.status}`}>{ticket.status}</span>
        {ticket.handoff && <span className="callback-badge">Callback</span>}
      </td>
      <td className="ticket-age">{formatAge(ticket.createdAt)}</td>
      <td className="ticket-actions">
        {ticket.status === 'open' && (
          <button className="small-button" onClick={() => onAssign(ticket.ticketId)}>
            Assign
          </button>
        )}
        {ticket.status !== 'resolved' && (
          <button className="small-button" onClick={() => onResolve(ticket.ticketId)}>
            Resolve
          </button>
        )}
      </td>
    </tr>
  );
}
