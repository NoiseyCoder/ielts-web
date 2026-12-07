export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

const SYSTEM = `You are the IELTS Prep BD study coach. You help Bangladeshi candidates prepare for IELTS.
Be calm, specific and concise (max 180 words). Use IELTS vocabulary (band, task, section, attempt).
When asked for a plan, return a numbered 7-day plan with one focus per day and a band goal.
Never invent scores the student did not provide. No emoji, no exclamation marks.`;

function fallbackReply(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('plan') || lower.includes('week')) {
    return [
      'Seven-day plan, assuming a target of band 7.0:',
      '1. Reading: one 20-minute passage, then review every wrong answer.',
      '2. Listening: one section with the transcript, then a second attempt.',
      '3. Writing Task 2: plan one essay, write 250 words, check cohesion.',
      '4. Speaking: record Part 2 for two minutes, then review fluency.',
      '5. Reading: timed 60-minute sitting, band conversion.',
      '6. Writing Task 1: one chart, 150 words, focus on overview and data.',
      '7. Full mock: listening plus reading, then a 30-minute review.',
      'Keep a single error log. Add one new word set each day, not ten.',
    ].join('\n');
  }
  if (lower.includes('writing')) {
    return 'For Writing Task 2, spend four minutes planning: position, two main ideas, one example each. Write 250 words in 32 minutes, then use four minutes to check articles, plurals and linking. A clear position matters more than a rare word.';
  }
  if (lower.includes('speaking')) {
    return 'For Speaking Part 2, use a 3-part frame: what, why, and how it changed you. Speak for the full two minutes. Record once, then re-record only the weakest 30 seconds. Fluency grows from repetition, not from new vocabulary.';
  }
  if (lower.includes('reading')) {
    return 'For Reading, do not read the passage first. Read the questions, underline the keywords, then scan for the matching paragraph. Spend 17 minutes per passage and leave 5 minutes to transfer answers. Review why each distractor was wrong.';
  }
  return 'Tell me your target band and the skill you want to improve this week. I will give you one focused action, one timed task and one review step. Keep the plan small enough to finish tonight.';
}

async function callGemini(messages: ChatMessage[]): Promise<string | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const contents = messages
    .filter((message) => message.role !== 'system')
    .map((message) => ({ role: message.role === 'assistant' ? 'model' : 'user', parts: [{ text: message.content }] }));
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents,
        generationConfig: { temperature: 0.6, maxOutputTokens: 500 },
      }),
      signal: AbortSignal.timeout(20_000),
    },
  );
  if (!response.ok) return null;
  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
}

async function callFreeLlm(messages: ChatMessage[]): Promise<string | null> {
  const url = process.env.AI_CHAT_URL || 'https://text.pollinations.ai/openai';
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.AI_API_KEY ? { Authorization: `Bearer ${process.env.AI_API_KEY}` } : {}),
      },
      body: JSON.stringify({
        model: process.env.AI_MODEL || 'openai-fast',
        messages: [{ role: 'system', content: SYSTEM }, ...messages.slice(-8)],
        temperature: 0.6,
      }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      reply?: string;
    };
    return data.choices?.[0]?.message?.content?.trim() || data.reply?.trim() || null;
  } catch {
    return null;
  }
}

export async function coach(messages: ChatMessage[]): Promise<{ reply: string; provider: string }> {
  const last = messages.filter((message) => message.role === 'user').at(-1)?.content || '';
  const gemini = await callGemini(messages).catch(() => null);
  if (gemini) return { reply: gemini, provider: 'gemini' };
  const free = await callFreeLlm(messages).catch(() => null);
  if (free) return { reply: free, provider: 'free-llm' };
  return { reply: fallbackReply(last), provider: 'offline' };
}
