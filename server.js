import "dotenv/config";
import express from "express";
import cors from "cors";
import { sql } from "drizzle-orm";
import { db } from "./db/index.js";
import {
  getAllTodos,
  createTodo,
  searchTodo,
  deleteTodoById,
} from "./services/todoService.js";
import { chatWithAiController } from "./controllers/aiChatController.js";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

const formatTodo = (todo) => ({
  id: todo.id,
  todo: todo.todo,
  createdAt: todo.createdAt
    ? new Date(todo.createdAt).toISOString()
    : new Date().toISOString(),
});

app.get("/api/health", async (_req, res, next) => {
  try {
    console.log("here")
    let postgres = false;
    try {
      await db.execute(sql`select 1`);
      postgres = true;
    } catch (error) {
      console.error("Postgres health check failed:", error);
    }

    const gemini = Boolean(process.env.GEMINI_API_KEY);
    res.json({ postgres, gemini });
  } catch (error) {
    next(error);
  }
});

app.get("/api/todos", async (req, res, next) => {
  try {
    const { search } = req.query;
    const todos = search
      ? await searchTodo(String(search))
      : await getAllTodos();
    res.json(todos.map(formatTodo));
    console.log(todos)
  } catch (error) {
    next(error);
  }
});

app.post("/api/todos", async (req, res, next) => {
  try {
    const { todo } = req.body ?? {};
    const id = await createTodo(todo);
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/todos/:id", async (req, res, next) => {
  try {
    await deleteTodoById(req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

app.post("/api/ai-chat", chatWithAiController);

app.use((err, _req, res, _next) => {
  console.error(err);
  const status = err.status ?? 500;
  const message =
    err instanceof Error ? err.message : "Unexpected server error";
  res.status(status).json({ error: message });
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
