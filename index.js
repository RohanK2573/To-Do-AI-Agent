import { GoogleGenAI } from "@google/genai";
import readLineSync from 'readline-sync';
import {
    getAllTodos,
    createTodo,
    searchTodo,
    deleteTodoById,
    deleteAllTodo,
    searchAndDelete,
} from "./services/todoService.js";
import { SYSTEM_PROMPT } from "./constants/systemPrompt.js";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

const client = new GoogleGenAI({apiKey: GEMINI_API_KEY});

const tools={
    getAllTodos: getAllTodos,
    createTodo: createTodo,
    deleteTodoById: deleteTodoById,
    searchTodo: searchTodo,
    deleteAllTodo: deleteAllTodo,
    searchAndDelete: searchAndDelete
}

const messages=[{role: 'system',context: SYSTEM_PROMPT}];

while(true){
    const query= readLineSync.question('>> ');
    const userMessage={
        type: 'user',
        user:query,
    };

    messages.push({role: 'user',content: JSON.stringify(userMessage)});

    while(true){
        const prompt = messages
      .map(m => m.context ?? m.content ?? "")
     .join("\n");
        const chat= await client.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
            config:{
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
        })
     const raw = chat.text.trim();
     console.log(raw)

     // Take the first line that looks like JSON
const firstJsonLine = raw
  .split('\n')
  .find(line => line.trim().startsWith('{'));

if (!firstJsonLine) {
  throw new Error("No JSON object found in Gemini response: " + raw);
}
console.log(firstJsonLine)
     const action = JSON.parse(firstJsonLine);

    //   console.log("RAW GEMINI:", JSON.stringify(result));
messages.push({ role: 'assistant', content: JSON.stringify(action) });

    //  const action = JSON.parse(firstJsonLine);
        console.log(action)
        if(action.type === 'output'){
            console.log(`BOT: ${action.output}`);
            break;
        }else if(action.type=='action'){
            const fn= tools[action.function];
            if(!fn) throw new Error['Invalid Tool'];
            const oberservation= await fn(action.input);
            const oberservationMessage ={
                type: 'observation',
                observation: oberservation,
            };
            messages.push({role:'developer',content: JSON.stringify(oberservationMessage)});


        }

    }


}
