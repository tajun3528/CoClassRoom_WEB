import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

// Counts questions generated in the trailing 24h against this cap, not calls
// — a teacher asking for 15 questions three times shouldn't get 45 back.
const DAILY_QUESTION_LIMIT = 20;
const MODEL = Deno.env.get('OPENROUTER_CHAT_MODEL') ?? 'google/gemini-2.5-flash-lite';

type QuestionType = 'mcq' | 'true_false' | 'short';
type Difficulty = 'easy' | 'medium' | 'hard';

interface GeneratedQuestion {
  type: QuestionType;
  body: string;
  options: string[] | null;
  correct_answer: string;
  explanation: string | null;
  difficulty: Difficulty | null;
  topic: string;
}

// CORS headers are added by withSupabase.
function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

export default {
  // auth: 'user' verifies the caller's JWT (or answers 401 itself) and
  // handles CORS. ctx.supabase runs as the caller, so RLS applies.
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed' }, 405);
    }

    const client = ctx.supabase;
    const userId = ctx.userClaims!.id;

    // Teachers generate drafts for classroom quizzes; students generate
    // drafts for their own self-eval quizzes. Either way, actually persisting
    // a draft into `questions` still goes through the client's normal insert,
    // which RLS restricts to the quiz's own creator — so the only thing this
    // check needs to gate is "does this account exist at all".
    const { data: profileRows, error: profileError } = await client
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .limit(1);
    if (profileError || !profileRows?.length) {
      return jsonResponse({ error: 'No profile found for this account.' }, 403);
    }

    let body: {
      topic?: string;
      count?: number;
      difficulty?: Difficulty | 'mixed';
      types?: QuestionType[];
      quizId?: string;
    };
    try {
      body = await req.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON body' }, 400);
    }

    const topic = (body.topic ?? '').trim();
    const count = Math.min(Math.max(Math.trunc(body.count ?? 5), 1), 15);
    const difficulty = body.difficulty ?? 'mixed';
    const types: QuestionType[] =
      body.types && body.types.length > 0 ? body.types : ['mcq', 'true_false', 'short'];

    if (!topic) {
      return jsonResponse({ error: 'topic is required' }, 400);
    }

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data: recentGenerations, error: rateError } = await client
      .from('ai_generations')
      .select('question_count')
      .eq('user_id', userId)
      .gte('created_at', since);
    if (rateError) {
      return jsonResponse({ error: 'Failed to check rate limit' }, 500);
    }
    const usedToday = (recentGenerations ?? []).reduce(
      (sum: number, r: { question_count: number }) => sum + r.question_count,
      0,
    );
    if (usedToday + count > DAILY_QUESTION_LIMIT) {
      return jsonResponse(
        {
          error: `Daily AI generation limit reached (${DAILY_QUESTION_LIMIT} questions/day). Used ${usedToday} so far today.`,
        },
        429,
      );
    }

    const openRouterKey = Deno.env.get('OPENROUTER_API_KEY');
    if (!openRouterKey) {
      return jsonResponse({ error: 'AI is not configured for this project.' }, 500);
    }

    const difficultyInstruction =
      difficulty === 'mixed' ? 'a mix of easy, medium, and hard' : difficulty;

    const systemPrompt = `You are a quiz question generator for a classroom app. Generate exactly ${count} quiz questions about the given topic, at ${difficultyInstruction} difficulty, using only these question types: ${types.join(', ')}.

  Return ONLY a JSON object of this exact shape, with no markdown or commentary:
  {"questions": [
    {
      "type": "mcq" | "true_false" | "short",
      "body": "the question text",
      "options": ["exactly 4 distinct strings for mcq, otherwise null"],
      "correct_answer": "for mcq: must exactly match one of the options; for true_false: exactly \\"true\\" or \\"false\\"; for short: a concise correct answer",
      "explanation": "one sentence explaining the correct answer, or null",
      "difficulty": "easy" | "medium" | "hard"
    }
  ]}`;

    let completion: { choices?: { message?: { content?: string } }[] };
    try {
      const aiRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openRouterKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: MODEL,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: `Topic: ${topic}` },
          ],
          response_format: { type: 'json_object' },
          max_completion_tokens: 3000,
        }),
      });
      if (!aiRes.ok) {
        const errText = await aiRes.text();
        return jsonResponse({ error: `AI request failed: ${errText}` }, 502);
      }
      completion = await aiRes.json();
    } catch (e) {
      return jsonResponse({ error: `AI request failed: ${e}` }, 502);
    }

    const rawContent = completion.choices?.[0]?.message?.content;
    if (!rawContent) {
      return jsonResponse({ error: 'AI returned no content' }, 502);
    }

    let parsed: { questions?: unknown };
    try {
      parsed = JSON.parse(rawContent);
    } catch {
      return jsonResponse({ error: 'AI returned invalid JSON' }, 502);
    }

    // Never trust the model's output shape blindly — validate every field
    // before it can reach the review screen, let alone the database.
    const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];
    const validated: GeneratedQuestion[] = [];
    for (const q of rawQuestions) {
      if (typeof q !== 'object' || q === null) continue;
      const record = q as Record<string, unknown>;
      const type = record.type;
      const qBody = record.body;
      const correctAnswer = record.correct_answer;

      if (typeof type !== 'string' || !['mcq', 'true_false', 'short'].includes(type)) continue;
      if (typeof qBody !== 'string' || qBody.trim().length === 0) continue;
      if (typeof correctAnswer !== 'string' || correctAnswer.trim().length === 0) continue;

      let options: string[] | null = null;
      if (type === 'mcq') {
        const rawOptions = record.options;
        if (!Array.isArray(rawOptions)) continue;
        options = rawOptions.filter((o): o is string => typeof o === 'string');
        if (options.length < 2 || !options.includes(correctAnswer)) continue;
      }
      if (type === 'true_false' && !['true', 'false'].includes(correctAnswer.toLowerCase())) {
        continue;
      }

      const explanationRaw = record.explanation;
      const difficultyRaw = record.difficulty;

      validated.push({
        type: type as QuestionType,
        body: qBody,
        options,
        correct_answer: type === 'true_false' ? correctAnswer.toLowerCase() : correctAnswer,
        explanation: typeof explanationRaw === 'string' ? explanationRaw : null,
        difficulty:
          typeof difficultyRaw === 'string' && ['easy', 'medium', 'hard'].includes(difficultyRaw)
            ? (difficultyRaw as Difficulty)
            : null,
        topic,
      });
    }

    if (validated.length === 0) {
      return jsonResponse({ error: 'AI did not return any usable questions. Try again.' }, 502);
    }

    const { error: logError } = await client.from('ai_generations').insert([
      { user_id: userId, quiz_id: body.quizId ?? null, question_count: validated.length },
    ]);
    if (logError) {
      console.error('Failed to log AI generation', logError);
    }

    return jsonResponse({ questions: validated });
  }),
};
