import type { Message } from "../llm.ts";
import { saveHistory } from "../storage.ts";

const dir = process.argv[2]
if (!dir || !dir.trim()) {
    throw new Error("缺少历史记录存储目录");
}
const messages: Message[] = [{ role: "user", content: "订单 A001" }]
await saveHistory(messages, dir)
