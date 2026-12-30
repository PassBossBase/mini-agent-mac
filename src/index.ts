import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { callLLM, type Message } from "./llm.ts";
import OpenAI from "openai";
import { clearHistory, loadHistory, saveHistory } from "./storage.ts";

const terminal = createInterface({ input: stdin, output: stdout });

async function loops() {
  let loadingHistory = true;
  try {
    let messages = await loadHistory();
    loadingHistory = false;
    if (messages.length === 0) {
      messages = [
        {
          role: "system",
          content: "你是一名ai agent开发工程师助理，说话温柔简短",
        },
      ];
    }

    while (true) {
      const input = await terminal.question("You > ");
      const trimmedInput = input.trim();
      if (trimmedInput == "/history") {
        console.log(messages);
        continue;
      }

      if (trimmedInput == "/clear") {
        try {
          await clearHistory();
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : "未知错误";
          console.error("历史记录清空失败。", errorMessage);
          continue;
        }
        messages = messages.filter((v) => v.role == "system");
        console.log("历史记录清空成功");
        continue;
      }

      if (trimmedInput == "/exit") {
        break;
      }
      if (!trimmedInput) {
        continue;
      }

      const userMessage: Message = {
        role: "user",
        content: trimmedInput,
      };

      const requestMessage = [...messages, userMessage];
      try {
        // 调用模型
        const response = await callLLM(requestMessage);

        // 提取模型响应
        const choice = response.choices[0];

        if (!choice) {
          throw new Error("模型未返回有效结果");
        }

        const nextMessage = [...requestMessage, choice.message];
        const usage = response.usage;

        try {
          await saveHistory(nextMessage);
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : "未知错误";
          console.error("历史记录保存失败，本轮对话未提交。", errorMessage);
          continue;
        }

        messages = nextMessage;

        // 输出回复
        console.log(`Assistant > ${choice.message.content}`);

        console.log(`--------输入token： ${usage?.prompt_tokens}`);
        console.log(`--------输出token： ${usage?.completion_tokens}`);
        console.log(`--------全部token： ${usage?.total_tokens}`);
      } catch (error) {
        if (error instanceof OpenAI.APIConnectionTimeoutError) {
          console.error("请求超时，请稍后重试");
        } else if (error instanceof OpenAI.APIConnectionError) {
          console.error("网络连接失败，请检查网络");
        } else if (error instanceof OpenAI.AuthenticationError) {
          console.error("API Key 无效，请检查配置");
        } else if (error instanceof OpenAI.RateLimitError) {
          console.error("请求过于频繁或额度受限");
        } else if (error instanceof OpenAI.APIError) {
          console.error("API 请求失败", error.status, error.message);
        } else if (error instanceof Error) {
          console.error(error.message);
        } else {
          console.error("未知错误");
        }
        continue;
      }
    }
  } catch (error) {
    if (loadingHistory && error instanceof SyntaxError) {
      console.error("历史文件 JSON 格式错误，请检查 data/history.json。");
    } else {
      const context = loadingHistory ? "读取历史文件失败" : "程序运行失败";
      console.error(
        context,
        error instanceof Error ? error.message : "未知错误",
      );
    }
    process.exitCode = 1;
  } finally {
    terminal.close();
  }
}

loops();
