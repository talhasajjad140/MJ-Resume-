const { createLogger } = require('../../utils/logger');
const {
  buildPrompt,
  mergeResume,
  countStyleFlags,
  OUTPUT_SCHEMA,
} = require('./core');

const logger = createLogger('ResumeGenNvidia');

const MODEL = process.env.RESUME_AI_MODEL || 'nvidia/nemotron-3.5-super-vl-120b-a12b';
const MAX_TOKENS = 16000;

/** Errors carry statusCode + a message the routes' existing branches map to
 *  ("AI service ..." → extension.js 503 branch; statusCode → clientResume). */
function serviceError(message, statusCode) {
  return Object.assign(new Error(message), { statusCode });
}

/**
 * Generate a resume through NVIDIA NIM's OpenAI-compatible API. Same contract:
 * resolves to { resumeData } (plus generation metadata), throws errors with
 * .statusCode that the routes already know how to map.
 */
async function generateResume(profileData, jobDescription, originalJobTitle = null, context = {}) {
  const log = logger.child({ requestId: context.requestId, userId: context.userId });
  const startedAt = Date.now();

  if (!process.env.NVIDIA_API_KEY) {
    throw serviceError(
      'NVIDIA_API_KEY is missing. Add it to resumate-backend/.env and restart the API.',
      503
    );
  }

  // Prompt comes from code (core.js DEFAULT_SYSTEM_PROMPT). The AiSettings DB
  // override is deliberately disabled: the DB holds the OpenAI-era prompt under
  // the old keys, and this pipeline's prompt should change via code review.
  // buildPrompt still accepts a systemPrompt argument if an override mechanism
  // is ever wanted again.
  const prompt = buildPrompt({ profileData, jobDescription, originalJobTitle });

  let response;
  try {
    const systemText = prompt.system.map((part) => part.text).join('\n\n');
    const userText = prompt.messages
      .map((message) => message.content.map((part) => part.text).join('\n\n'))
      .join('\n\n');
    const apiResponse = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.NVIDIA_API_KEY}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: 'system', content: systemText },
          { role: 'user', content: userText },
        ],
        max_tokens: MAX_TOKENS,
        temperature: 0.2,
        response_format: {
          type: 'json_schema',
          json_schema: { name: 'resume_tailoring', strict: true, schema: OUTPUT_SCHEMA },
        },
      }),
    });
    const apiBody = await apiResponse.json().catch(() => ({}));
    if (!apiResponse.ok) {
      const detail = apiBody?.error?.message || apiBody?.detail || `HTTP ${apiResponse.status}`;
      log.error('NVIDIA API error', { status: apiResponse.status, message: detail });
      throw serviceError(`AI service error (${apiResponse.status}): ${detail}`, apiResponse.status >= 500 ? 503 : 500);
    }
    response = apiBody;
  } catch (error) {
    if (error.statusCode) throw error;
    log.error('NVIDIA API connection error', { message: error.message });
    throw serviceError('AI service is unreachable, please retry', 503);
  }

  const text = response.choices?.[0]?.message?.content;
  if (!text) {
    log.error('NVIDIA API returned no content', { finishReason: response.choices?.[0]?.finish_reason });
    throw serviceError('AI service returned no content', 500);
  }

  let modelOutput;
  try {
    modelOutput = JSON.parse(text);
  } catch (error) {
    log.error('NVIDIA API returned invalid JSON', { message: error.message });
    throw serviceError('AI service returned invalid resume data', 500);
  }

  if (response.choices?.[0]?.finish_reason === 'length') {
    throw serviceError('AI service response was truncated, please retry', 500);
  }

  if (!modelOutput || typeof modelOutput !== 'object') {
    throw serviceError('AI service returned invalid resume data', 500);
  }

  const resumeData = mergeResume(profileData, modelOutput);
  const styleFlags = countStyleFlags(resumeData);

  log.info('Resume generated', {
    durationMs: Date.now() - startedAt,
    model: MODEL,
    inputTokens: response.usage?.prompt_tokens,
    outputTokens: response.usage?.completion_tokens,
    jdPriorities: modelOutput.jdPriorities,
    // Non-empty = the prompt's voice rules are drifting; watch this metric.
    styleFlags,
    profileName: profileData?.personalInfo?.fullName,
  });

  return {
    resumeData,
    jdPriorities: modelOutput.jdPriorities,
    styleFlags,
    meta: { model: MODEL, durationMs: Date.now() - startedAt, usage: response.usage },
  };
}

module.exports = { generateResume };
