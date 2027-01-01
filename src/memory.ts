import type OpenAI from "openai";

export type Message = OpenAI.Chat.Completions.ChatCompletionMessageParam;
/**
 * 
 * @param history 	完整历史消息数组
 * @param maxRounds 	最大保留轮次数
 */
export function selectRecentRounds(history: Message[], maxRounds: number) {
    if (maxRounds < 0) {
        throw new Error('最大保留轮次数要求为非负整数')
    }
    if (maxRounds === 0) {
        return []
    }
    return history.slice(-maxRounds * 2)
}
/**
 * 
 * @param systemMessage 系统指令消息对象
 * @param history 完整历史消息数组
 * @param currentUserMessage 当前用户消息对象
 * @param maxRounds 最大保留轮次数
 */
export function buildModelInput(systemMessage: Message, history: Message[], currentUserMessage: Message, maxRounds: number) {
    const historyMessages = selectRecentRounds(history, maxRounds)
    return [systemMessage, ...historyMessages, currentUserMessage]
}