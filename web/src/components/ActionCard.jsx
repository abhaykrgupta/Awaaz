function ActionIcon() {
  return (
    <svg className="chip-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3 8.5 6.5 12 13 4.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function ActionCard({ action }) {
  const text = formatAction(action);
  return (
    <div className="action-card" title={text}>
      <ActionIcon />
      {text}
    </div>
  );
}

function formatAction({ kind, data }) {
  if (kind === 'ticket') {
    return `Ticket ${data.ticketId} · ${capitalize(data.team)} · ${data.priority} · ${data.status}`;
  }
  if (kind === 'order') {
    return `Order ${data.orderId} · ${data.items.length} item${data.items.length === 1 ? '' : 's'}`;
  }
  if (kind === 'orderDraft') {
    const parts = [
      data.draft?.length ? `Draft: ${data.draft.map((i) => `${i.qty}x ${i.name}`).join(', ')}` : 'Draft is empty',
    ];
    if (data.issues?.length) {
      parts.push(`Issues: ${data.issues.map(formatDraftIssue).join('; ')}`);
    }
    return parts.join(' · ');
  }
  if (kind === 'callback') {
    const reason = data.category?.replace('callback_', '');
    return `Callback requested · ${data.ticketId} · ${capitalize(data.team)}${reason ? ` · ${reason}` : ''}`;
  }
  if (kind === 'status') {
    if (!data.length) return 'No open tickets';
    return `${data.length} open ticket${data.length === 1 ? '' : 's'}: ${data.map((t) => t.ticketId).join(', ')}`;
  }
  if (kind === 'onboarding') {
    if (data.status === 'not_found') {
      const known = data.knownStoreIds?.length ? ` Known store IDs: ${data.knownStoreIds.join(', ')}.` : '';
      return `Store ${data.storeId} not found in onboarding tracker.${known}`;
    }
    if (data.status === 'error') return `Onboarding status unavailable: ${data.reason}`;
    if (data.stores) {
      if (!data.stores.length) return 'No stores with a pending onboarding step';
      return data.stores.map(formatOnboardingSummary).join(' · ');
    }
    if (!data.blockingStep) return `${data.storeName || data.storeId}: onboarding complete`;

    const headline = formatOnboardingSummary(data);
    const pendingList = [...(data.inProgress ?? []), ...(data.pending ?? [])];
    if (!pendingList.length) return headline;
    return `${headline} · Pending: ${pendingList.map(formatStepEntry).join(', ')}`;
  }
  if (kind === 'nudge') {
    return `Nudge sent to ${data.ownerTeam ? capitalize(data.ownerTeam) : 'team'}`;
  }
  if (kind === 'ticketList') {
    if (data.status !== 'ok') return `Ticket list unavailable: ${data.reason}`;
    if (!data.tickets.length) return 'No matching tickets';
    return `${data.tickets.length} ticket${data.tickets.length === 1 ? '' : 's'}: ${data.tickets.map((t) => t.ticketId).join(', ')}`;
  }
  if (kind === 'metricsSummary') {
    if (data.status !== 'ok') return `Metrics unavailable: ${data.reason}`;
    return `Self-serve ${Math.round((data.selfServeRate ?? 0) * 100)}% · Open tickets ${data.openTickets} · Orders today ${data.ordersToday}`;
  }
  return kind;
}

// Only includes parts that actually have a value, so a partially-filled record never
// renders "undefined" or "null" text.
function formatOnboardingSummary(s) {
  const parts = [s.storeName || s.storeId];
  if (s.blockingStep) parts.push(`blocking: '${s.blockingStep}'`);
  if (s.ownerTeam) parts.push(capitalize(s.ownerTeam));
  if (s.daysPending != null) parts.push(`${s.daysPending}d pending`);
  return parts.join(' · ');
}

function formatStepEntry(e) {
  const bits = [e.ownerTeam ? capitalize(e.ownerTeam) : null, e.daysPending != null ? `${e.daysPending}d` : null].filter(
    Boolean,
  );
  return bits.length ? `${e.step} (${bits.join(', ')})` : e.step;
}

function formatDraftIssue(issue) {
  if (issue.reason === 'unknown_item') {
    const suggestions = issue.suggestions?.length ? ` (try: ${issue.suggestions.join(', ')})` : '';
    return `"${issue.item}" not found${suggestions}`;
  }
  return issue.message ?? `${issue.item}: issue`;
}

function capitalize(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}
