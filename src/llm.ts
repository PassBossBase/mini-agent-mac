import OpenAI from "openai";

export type Message = OpenAI.Chat.Completions.ChatCompletionMessageParam;

const apiKey = process.env.DEEPSEEK_API_KEY;

if (!apiKey) {
  throw new Error("请配置 DEEPSEEK_API_KEY");
}

const client = new OpenAI({
  apiKey: apiKey,
  baseURL: "https://api.deepseek.com",
});
export async function callLLM(messages: Message[]) {
  const response = await client.chat.completions.create({
    model: "deepseek-flash",
    messages,
    stream: false,
  });
  return response;
}
