import { GoogleGenAI } from "@google/genai";
import { SYSTEM_PROMPT } from "../constants/systemPrompt.js";
import {
  createTodo,
  deleteAllTodo,
  deleteTodoById,
  getAllTodos,
  searchAndDelete,
  searchTodo,
} from "../services/todoService.js";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const client = GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: GEMINI_API_KEY })
  : null;

const tools = {
  getAllTodos,
  createTodo,
  deleteTodoById,
  searchTodo,
  deleteAllTodo,
  searchAndDelete
};

const MAX_AGENT_TURNS = 20;

/**
 * Handles interaction with the Gemini agent for a single user prompt.
 * @param {{message: string, history?: Array<{role: string, content: string}>}} params
 * @returns {Promise<{reply: string, plan?: string, toolCall?: {function: string, input: any}, observation?: any}>}
 */
export async function runAiChat({ message, history = [] }) {
  if (!message || !message.trim()) {
    throw new Error("Message is required to chat with the assistant.");
  }

  if (!client) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const convo = buildMessageHistory(history, message);
  let latestPlan;
  let latestToolCall;
  let latestObservation;

  for (let turn = 0; turn < MAX_AGENT_TURNS; turn++) {
    console.log(turn)
    const prompt = convo.map((m) => m.context ?? m.content ?? "").join("\n");
    const chat = await client.models.generateContent({
      model: "gemini-2.5-flash-lite",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "object",
          properties: {
            type: {
              type: "string",
              description: "One of 'plan', 'action', 'output', or 'observation'.",
            },
            plan: { type: "string" },
            output: { type: "string" },
            function: { type: "string" },
            input: {},
            observation: {},
          },
          required: ["type"],
        },
      },
    });

    const raw = (chat.text ?? "").trim();
    const action = parseAction(raw);

    console.log(action)
    convo.push({ role: "assistant", content: JSON.stringify(action) });

    if (action.type === "plan") {
      latestPlan = action.plan ?? latestPlan;
      continue;
    }

    if (action.type === "action") {
      const fn = tools[action.function];
      if (!fn) {
        throw new Error(`Invalid tool requested: ${action.function}`);
      }

      // const normalizedInput = normalizeToolInput(action.function, action.input);
      latestToolCall = { function: action.function, input: action.input };
      latestObservation = await fn(action.input);

      const observationMessage = {
        type: "observation",
        observation: latestObservation,
      };
      convo.push({
        role: "developer",
        content: JSON.stringify(observationMessage),
      });
      continue;
    }

    if (action.type === "output") {
      return {
        reply: action.output ?? "",
        plan: latestPlan,
        toolCall: latestToolCall,
        observation: latestObservation,
      };
    }
  }

  throw new Error("The assistant could not complete the request. Please try again.");
}

/**
 * Express-style controller wrapper to make integration with HTTP routers easier.
 */
export async function chatWithAiController(req, res) {
  try {
    const { message, history } = req?.body ?? {};
    const response = await runAiChat({ message, history });

    if (res?.json) {
      res.status?.(200);
      res.json(response);
      return;
    }

    return response;
  } catch (error) {
    console.log(error)
    const message =
      error instanceof Error
        ? error.message
        : "Failed to chat with the AI assistant.";

    if (res?.json) {
      const statusCode = error?.status ?? 500;
      res.status?.(statusCode);
      res.json({ error: message });
      return;
    }

    throw error;
  }
}

function buildMessageHistory(history, latestUserMessage) {
  const conversation = [{ role: "system", context: SYSTEM_PROMPT }];

  for (const item of history ?? []) {
    if (!item || typeof item.content !== "string") continue;
    if (item.role === "user") {
      conversation.push({
        role: "user",
        content: JSON.stringify({ type: "user", user: item.content }),
      });
    } else if (item.role === "assistant") {
      conversation.push({
        role: "assistant",
        content: JSON.stringify({ type: "output", output: item.content }),
      });
    }
  }

  conversation.push({
    role: "user",
    content: JSON.stringify({ type: "user", user: latestUserMessage }),
  });

  return conversation;
}

function parseAction(raw) {
  if (!raw) {
    throw new Error("Received empty response from Gemini.");
  }

  const firstJsonLine = raw
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.startsWith("{"));

  if (!firstJsonLine) {
    throw new Error(`No JSON object found in Gemini response: ${raw}`);
  }

  return JSON.parse(firstJsonLine);
}

function normalizeToolInput(functionName, input) {
  if (functionName === "createTodo") {
    if (typeof input === "string") return input;
    if (typeof input === "object" && input !== null) {
      return input.todo ?? input.text ?? JSON.stringify(input);
    }
    return String(input ?? "");
  }

  if (functionName === "searchTodo") {
    if (typeof input === "string") return input;
    if (typeof input === "object" && input !== null) {
      return input.query ?? input.search ?? JSON.stringify(input);
    }
    return String(input ?? "");
  }

  if (functionName === "deleteTodoById") {
    if (typeof input === "object" && input !== null) {
      const value = input.id ?? input.todoId ?? input.taskId;
      if (value !== undefined) {
        const numericValue = Number(value);
        if (Number.isNaN(numericValue)) {
          throw new Error("Todo id must be a valid number");
        }
        return numericValue;
      }
    }
    const numericInput = Number(input);
    if (Number.isNaN(numericInput)) {
      throw new Error("Todo id must be a valid number");
    }
    return numericInput;
  }

  return input;
}
