import { ilike, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { toDosTable } from "../db/schema.js";

export async function getAllTodos() {
  return db.select().from(toDosTable);
}

export async function createTodo(todo) {
  const text = typeof todo === "string" ? todo : String(todo ?? "");
  if (!text.trim()) {
    throw new Error("Todo text is required");
  }

  const [result] = await db
    .insert(toDosTable)
    .values({ todo: text.trim() })
    .returning({ id: toDosTable.id });

  return result.id;
}


export async function searchAndDelete(search) {
  const query = (typeof search === "string" ? search : String(search ?? "")).trim();
  if (!query) {
    throw new Error("Search query is required");
  }

  // use ilike; we add % so partial matches work
  const todos = await searchTodo(`%${query}%`);

  if (!todos.length) {
    return {
      deletedCount: 0,
      deletedIds: [],
      message: `No todos found matching "${query}"`,
    };
  }

  const deletedIds = [];

  for (const todo of todos) {
    await deleteTodoById(todo.id);
    deletedIds.push(todo.id);
  }

  return {
    deletedCount: deletedIds.length,
    deletedIds,
    message: `Deleted ${deletedIds.length} todo(s) matching "${query}"`,
  };
}

export async function searchTodo(search) {
  const query = (typeof search === "string" ? search : String(search ?? "")).trim();
  if (!query) {
    throw new Error("Search query is required");
    
  }

  return db
    .select()
    .from(toDosTable)
    .where(ilike(toDosTable.todo, `%${query}%`));
}

export async function deleteTodoById(id) {
  if (id === undefined || id === null) {
    throw new Error("Todo id is required");
  }

  const numericId = Number(id);
  if (Number.isNaN(numericId)) {
    throw new Error("Todo id must be a valid number");
  }

  await db.delete(toDosTable).where(eq(toDosTable.id, numericId));

  return "Deleted Successfully"
}

export async function deleteAllTodo() {
  await db.delete(toDosTable);
  return "deleted Successfully"
}
