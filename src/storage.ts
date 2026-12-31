import type { Message } from "./llm.ts";
import { mkdir, readFile, writeFile, unlink, rename } from "node:fs/promises";
import path from "node:path";

type TextMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

const projectRoot = path.resolve(import.meta.dirname, "..");
const DEFAULT_HISTORY_DIR = path.join(projectRoot, "data");

function createHistoryPaths(dir: string) {
  const historyPath = path.join(dir, "history.json");
  const tempHistoryPath = historyPath + ".tmp";
  return {
    historyPath,
    tempHistoryPath
  }
}
export async function saveHistory(messages: Message[], dir: string = DEFAULT_HISTORY_DIR, write = writeFile, renameFile = rename, removeTemp = unlink): Promise<void> {
  const { historyPath, tempHistoryPath } = createHistoryPaths(dir)
  await mkdir(dir, { recursive: true });
  const content = JSON.stringify(messages, null, 2);
  try {
    // 临时文件路径
    await write(tempHistoryPath, content, "utf8");
    await renameFile(tempHistoryPath, historyPath);
  } catch (error) {
    try {
      await removeTemp(tempHistoryPath);
    } catch { }
    // 重新抛出原始异常
    throw error;
  }
}

export async function loadHistory(dir: string = DEFAULT_HISTORY_DIR): Promise<Message[]> {
  const { historyPath } = createHistoryPaths(dir)
  try {
    const content = await readFile(historyPath, "utf-8");
    const msg: unknown = JSON.parse(content);
    if (!Array.isArray(msg)) {
      throw new Error("历史记录数据格式错误，预期为数组");
    }

    const msgInfo: unknown[] = msg;

    const isOk = msgInfo.every((m) => isTextMessage(m));

    if (!isOk) {
      const index = msgInfo.findIndex((v) => !isTextMessage(v));
      throw new Error(
        `历史记录第 ${index + 1} 条消息格式错误（索引 ${index}）`,
      );
    }

    return msgInfo;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

export async function clearHistory(dir: string = DEFAULT_HISTORY_DIR): Promise<void> {
  const { historyPath } = createHistoryPaths(dir)
  try {
    await unlink(historyPath);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return;
    }

    throw error;
  }
}

function isTextMessage(value: unknown): value is TextMessage {
  if (typeof value !== "object" || value == null || Array.isArray(value)) {
    return false;
  }

  if (!("role" in value) || !("content" in value)) {
    return false;
  }

  if (typeof value["content"] !== "string") {
    return false;
  }
  const role = value["role"];
  return role === "system" || role === "user" || role === "assistant";
}
