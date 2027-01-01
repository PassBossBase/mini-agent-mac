import { test } from 'node:test'
import assert from "node:assert/strict";
import type OpenAI from 'openai';
import { buildModelInput, selectRecentRounds } from './memory.ts';

export type Message = OpenAI.Chat.Completions.ChatCompletionMessageParam;

test('测试最大保留轮次次数是否符合要求', () => {
    const history: Message[] = [
        {
            role: 'user',
            content: "你好，我叫小明"
        },
        {
            role: 'assistant',
            content: "你好，小明,我有什么可以帮助你的？"
        },
        {
            role: 'user',
            content: "我的学生号是10086，帮我记录一下"
        },
        {
            role: 'assistant',
            content: "好的，学生号已记录完毕"
        },
    ]
    const historyTmp = structuredClone(history)
    assert.deepStrictEqual(selectRecentRounds(historyTmp, 0), [])
    assert.deepStrictEqual(historyTmp, history)
})

test('测试保留最近一轮次', () => {
    const history: Message[] = [
        {
            role: 'user',
            content: "你好，我叫小明"
        },
        {
            role: 'assistant',
            content: "你好，小明,我有什么可以帮助你的？"
        },
        {
            role: 'user',
            content: "我的学生号是10086，帮我记录一下"
        },
        {
            role: 'assistant',
            content: "好的，学生号已记录完毕"
        },
    ]
    const historyTmp = structuredClone(history)
    assert.deepStrictEqual(selectRecentRounds(historyTmp, 1), history.slice(-2))
    assert.deepStrictEqual(historyTmp, history)
})

test('测试历史消息不足时，函数能返回全部历史', () => {
    const history: Message[] = [
        {
            role: 'user',
            content: "你好，我叫小明"
        },
        {
            role: 'assistant',
            content: "你好，小明,我有什么可以帮助你的？"
        },
        {
            role: 'user',
            content: "我的学生号是10086，帮我记录一下"
        },
        {
            role: 'assistant',
            content: "好的，学生号已记录完毕"
        },
    ]
    const historyTmp = structuredClone(history)
    const result = selectRecentRounds(historyTmp, 5)
    assert.deepStrictEqual(result, history)
    assert.deepStrictEqual(historyTmp, history)
    assert.notStrictEqual(result, historyTmp)
})

test('测试历史消息为空，函数的处理逻辑', () => {
    const history: Message[] = []
    const historyTmp = structuredClone(history)
    const result = selectRecentRounds(historyTmp, 3)
    assert.deepStrictEqual(result, [])
    assert.deepStrictEqual(historyTmp, [])
    assert.notStrictEqual(result, historyTmp)
})

test('历史刚好填满窗口', () => {
    const history: Message[] = [
        {
            role: 'user',
            content: "你好，我叫小明"
        },
        {
            role: 'assistant',
            content: "你好，小明,我有什么可以帮助你的？"
        },
        {
            role: 'user',
            content: "我的学生号是10086，帮我记录一下"
        },
        {
            role: 'assistant',
            content: "好的，学生号已记录完毕"
        },
        {
            role: 'user',
            content: "我的学生号是？"
        },
        {
            role: 'assistant',
            content: "你的学生号是10086"
        },
    ]
    const historyTmp = structuredClone(history)
    const result = selectRecentRounds(historyTmp, 3)
    assert.deepStrictEqual(historyTmp, history)
    assert.deepStrictEqual(result, historyTmp)
    assert.notStrictEqual(result, historyTmp)

})

test('模型输入组装测试', () => {
    const systemMessage: Message = {
        role: "system",
        content: '你是一名售后助手'
    }
    const currentUserMessage: Message = {
        role: "user",
        content: '我的订单号是多少？'
    }
    const history: Message[] = [
        {
            role: 'user',
            content: "你好"
        },
        {
            role: 'assistant',
            content: "你好，有什么可以帮助你的？"
        },
        {
            role: 'user',
            content: "我的订单号是10086"
        },
        {
            role: 'assistant',
            content: "好的，已记录"
        }
    ]

    // 预期数据
    const message = [
        {
            role: "system",
            content: '你是一名售后助手'
        },
        {
            role: 'user',
            content: "我的订单号是10086"
        },
        {
            role: 'assistant',
            content: "好的，已记录"
        },
        {
            role: "user",
            content: '我的订单号是多少？'
        }
    ]
    const historyTmp = structuredClone(history)
    const result = buildModelInput(systemMessage, historyTmp, currentUserMessage, 1)

    // 验证完整的 4 条消息，内容和顺序正确
    assert.deepStrictEqual(result, message)
    // 完整历史数组保持不变
    assert.deepStrictEqual(historyTmp, history)
})

test('验证关闭历史记忆时，Agent 仍然能够获得系统指令和当前用户问题', () => {
    const systemMessage: Message = {
        role: "system",
        content: '你是一名售后助手'
    }
    const currentUserMessage: Message = {
        role: "user",
        content: '我的订单号是多少？'
    }
    const history: Message[] = [
        {
            role: 'user',
            content: "你好"
        },
        {
            role: 'assistant',
            content: "你好，有什么可以帮助你的？"
        },
        {
            role: 'user',
            content: "我的订单号是10086"
        },
        {
            role: 'assistant',
            content: "好的，已记录"
        }
    ]

    // 预期数据
    const message = [
        {
            role: "system",
            content: '你是一名售后助手'
        },
        {
            role: "user",
            content: '我的订单号是多少？'
        }
    ]
    const historyTmp = structuredClone(history)
    const result = buildModelInput(systemMessage, historyTmp, currentUserMessage, 0)

    // 验证完整条消息，内容和顺序正确
    assert.deepStrictEqual(result, message)
    // 完整历史数组保持不变
    assert.deepStrictEqual(historyTmp, history)
})