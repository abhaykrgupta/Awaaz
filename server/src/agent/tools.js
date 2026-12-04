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

export const tools = [{ functionDeclarations: [searchKnowledgeDeclaration] }];
