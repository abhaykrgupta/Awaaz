import { formatAge } from '../lib/format';

export default function TicketRow({ ticket, storeName, isNew, onAssign, onResolve }) {
  return (
    <tr className={isNew ? 'ticket-row new-arrival' : 'ticket-row'}>
      <td className="ticket-id">{ticket.ticketId}</td>
      <td>{storeName ?? ticket.storeId}</td>
      <td className="ticket-category">{ticket.category}</td>
      <td className="ticket-summary">{ticket.summary}</td>
      <td>
        <span className={`priority-badge priority-${ticket.priority}`}>{ticket.priority}</span>
      </td>
      <td>
        <span className={`status-badge status-${ticket.status}`}>{ticket.status}</span>
      </td>
      <td className="ticket-age">{formatAge(ticket.createdAt)}</td>
      <td>{ticket.handoff && <span className="callback-badge">Callback</span>}</td>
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
