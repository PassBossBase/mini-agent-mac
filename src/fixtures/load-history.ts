
import { loadHistory } from "../storage.ts";

const dir = process.argv[2]

if (!dir || !dir.trim()) {
    throw new Error("缺少历史记录存储目录");
}

const messages = await loadHistory(dir)

const content = JSON.stringify(messages, null, 2)

console.log(content)