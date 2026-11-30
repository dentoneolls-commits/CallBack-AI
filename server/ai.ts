import { GoogleGenAI, Type } from '@google/genai';
import type { BusinessSettingsRecord, MessageRecord } from './db.ts';

let cachedClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export interface AiReplyResult {
  reply: string;
  shouldMarkBooked: boolean;
  appointmentTime: string | null;
}

export async function generateMissedCallAiReply(params: {
  settings: BusinessSettingsRecord;
  history: MessageRecord[];
  customerMessage: string;
}): Promise<AiReplyResult> {
  const { settings, history, customerMessage } = params;
  const ai = getAiClient();

  const transcript = history
    .map((m) => `${m.sender === 'customer' ? 'Caller' : m.sender === 'ai' ? 'Assistant' : 'Owner'}: ${m.body}`)
    .join('\n');

  const systemInstruction = [
    `You are the 24/7 SMS receptionist for "${settings.business_name}" (${settings.industry}).`,
    `Your goal is to help missed callers warmly via concise SMS (under 300 characters), answer pricing/service questions accurately using only the provided details, and guide them to book an appointment.`,
    `Business Hours: ${settings.business_hours}`,
    `Services & Pricing FAQ: ${settings.services_faq}`,
    `Booking Calendar Link: ${settings.booking_link}`,
    `Rules:`,
    `1. Keep replies friendly, direct, and SMS-length (1-3 short sentences).`,
    `2. Do not invent prices or services outside the FAQ; offer to have a specialist confirm if unsure.`,
    `3. Share the booking calendar link when the customer asks to schedule or agrees to book.`,
    `4. Set shouldMarkBooked to true ONLY when the caller clearly confirms a specific day/time or completes booking intent.`,
  ].join('\n');

  const prompt = [
    transcript ? `Conversation so far:\n${transcript}\n` : '',
    `Latest message from missed caller: "${customerMessage}"`,
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: {
            type: Type.STRING,
            description: 'Concise, friendly SMS reply to send to the customer.',
          },
          shouldMarkBooked: {
            type: Type.BOOLEAN,
            description: 'True if the caller confirmed an appointment slot or booking.',
          },
          appointmentTime: {
            type: Type.STRING,
            description: 'Confirmed day/time string if booked, or empty string otherwise.',
          },
        },
        required: ['reply', 'shouldMarkBooked'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('AI assistant returned an empty response.');
  }

  const parsed = JSON.parse(rawText) as {
    reply?: string;
    shouldMarkBooked?: boolean;
    appointmentTime?: string;
  };

  return {
    reply: (parsed.reply ?? '').trim() || `Thanks for texting ${settings.business_name}! You can book a slot here: ${settings.booking_link}`,
    shouldMarkBooked: Boolean(parsed.shouldMarkBooked),
    appointmentTime: parsed.appointmentTime?.trim() ? parsed.appointmentTime.trim() : null,
  };
}
