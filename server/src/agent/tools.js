import { Type } from '@google/genai';

export const searchKnowledgeDeclaration = {
  name: 'search_knowledge',
  description:
    'Searches the store SOPs and manuals (dryer, washer, ironing boiler, chemical usage, POS software, training policy, and past WhatsApp fixes) for information relevant to the user\'s question. Always pass the query in English, even if the user spoke Hindi or Hinglish. Call this before answering any machine, chemical, software, or training question.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description: 'The question or issue to search for, in English.',
      },
    },
    required: ['query'],
  },
};

export const createTicketDeclaration = {
  name: 'create_ticket',
  description:
    'Creates a support ticket for this store, routed to the right HQ team. Call first with confirmed left unset (or false) to get a readback to speak to the user; only call again with confirmed=true after the user has clearly confirmed it out loud. If an open ticket already exists for the same issue, no new ticket is created — the existing one is returned instead.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      team: {
        type: Type.STRING,
        description: 'The HQ team that should handle this.',
        enum: ['tech', 'supply', 'design', 'training', 'software'],
      },
      category: {
        type: Type.STRING,
        description:
          'Short machine-readable category in English, e.g. dryer_fault, washer_fault, chemical_reorder, pos_issue, staff_onboarding, new_store_signage.',
      },
      summary: {
        type: Type.STRING,
        description: 'One or two sentence summary of the issue, in English.',
      },
      priority: {
        type: Type.STRING,
        description: 'Urgency of the issue.',
        enum: ['low', 'medium', 'high'],
      },
      confirmed: {
        type: Type.BOOLEAN,
        description: 'Set to true only after the user has verbally confirmed the readback.',
      },
    },
    required: ['team', 'category', 'summary', 'priority'],
  },
};

export const placeSupplyOrderDeclaration = {
  name: 'place_supply_order',
  description:
    'Places a supply order for chemicals/products for this store. Call first with confirmed left unset (or false) to get a readback to speak to the user; only call again with confirmed=true after the user has clearly confirmed it out loud.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      items: {
        type: Type.ARRAY,
        description: 'Items to order.',
        items: {
          type: Type.OBJECT,
          properties: {
            sku: { type: Type.STRING, description: 'Product SKU from the supply catalog.' },
            qty: { type: Type.NUMBER, description: 'Quantity to order.' },
          },
          required: ['sku', 'qty'],
        },
      },
      confirmed: {
        type: Type.BOOLEAN,
        description: 'Set to true only after the user has verbally confirmed the readback.',
      },
    },
    required: ['items'],
  },
};

export const getTicketStatusDeclaration = {
  name: 'get_ticket_status',
  description:
    'Returns this store\'s open and assigned tickets, to answer questions like "what is pending" or "any update on my ticket". Takes no arguments.',
  parameters: {
    type: Type.OBJECT,
    properties: {},
  },
};

export const logOutcomeDeclaration = {
  name: 'log_outcome',
  description:
    'Logs whether the knowledge-base answer actually solved the user\'s issue. Call this right after asking "Isse theek hua?" (did that fix it?) and getting a yes/no answer — self_served if it worked, unresolved if it did not.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      outcome: {
        type: Type.STRING,
        description: 'self_served if the fix worked, unresolved if it did not.',
        enum: ['self_served', 'unresolved'],
      },
      query_summary: {
        type: Type.STRING,
        description: 'Short English summary of what the user asked about.',
      },
      language: {
        type: Type.STRING,
        description: 'Language the user spoke, e.g. hindi, hinglish, or english.',
      },
    },
    required: ['outcome', 'query_summary'],
  },
};

export const requestHumanCallbackDeclaration = {
  name: 'request_human_callback',
  description:
    'Escalates to a human: creates a high-priority ticket with handoff=true and immediately notifies HQ. Use for a safety hazard, an angry/frustrated user, a policy question you must not answer yourself (refunds, compensation, discounts, franchise agreement), or when search_knowledge found nothing relevant twice for the same issue. For reason="safety" you must call this immediately with confirmed=true and no confirmation step — for every other reason, call it first with confirmed left unset (or false) to get a readback, and only call again with confirmed=true after the user clearly confirms out loud.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      reason: {
        type: Type.STRING,
        description: 'Why this needs a human.',
        enum: ['angry', 'policy', 'safety', 'unsure'],
      },
      team: {
        type: Type.STRING,
        description: 'The team this topic relates to.',
        enum: ['tech', 'supply', 'design', 'training', 'software'],
      },
      summary: {
        type: Type.STRING,
        description: 'One or two sentence summary of the situation, in English.',
      },
      confirmed: {
        type: Type.BOOLEAN,
        description: 'Set to true after the user confirms (or immediately for reason="safety").',
      },
    },
    required: ['reason', 'team', 'summary'],
  },
};

export const storeTools = [
  {
    functionDeclarations: [
      searchKnowledgeDeclaration,
      createTicketDeclaration,
      placeSupplyOrderDeclaration,
      getTicketStatusDeclaration,
      logOutcomeDeclaration,
      requestHumanCallbackDeclaration,
    ],
  },
];

export const getOnboardingStatusDeclaration = {
  name: 'get_onboarding_status',
  description:
    'Returns new-store onboarding progress. Pass storeId to check one store (completed steps, current blocking step, owner team, days pending). Omit storeId to list every store that has a blocking step, sorted most-overdue first.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      storeId: {
        type: Type.STRING,
        description: 'Store ID to check. Omit to list all stores that have a pending step.',
      },
    },
  },
};

export const nudgeTeamDeclaration = {
  name: 'nudge_team',
  description:
    'Sends a reminder to the team that owns a stuck onboarding step. Call first with confirmed left unset (or false) to get a readback; only call again with confirmed=true after the COO has clearly confirmed out loud.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      storeId: { type: Type.STRING, description: 'Store ID the stuck step belongs to.' },
      step: {
        type: Type.STRING,
        description: 'The exact onboarding step name that is stuck, e.g. "board design".',
      },
      confirmed: {
        type: Type.BOOLEAN,
        description: 'Set to true only after the COO has verbally confirmed the readback.',
      },
    },
    required: ['storeId', 'step'],
  },
};

export const cooTools = [
  { functionDeclarations: [getOnboardingStatusDeclaration, nudgeTeamDeclaration] },
];
