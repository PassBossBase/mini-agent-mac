import { FakeListChatModel } from "@langchain/core/utils/testing"
import { HumanMessage, AIMessage, SystemMessage } from "langchain"
import test from "node:test"
import assert from 'node:assert/strict'
import { ChatPromptTemplate, MessagesPlaceholder } from "@langchain/core/prompts"

test('模拟模型调用测试', async () => {

    const model = new FakeListChatModel({
        responses: ["第一次回复。", "第二次回复。"]
    })

    const messages = [
        new HumanMessage('你好')
    ]

    const first = await model.invoke(messages)
    const second = await model.invoke(messages)

    assert.ok(first instanceof AIMessage)
    assert.ok(second instanceof AIMessage)

    assert.equal(first.content, "第一次回复。")
    assert.equal(second.content, "第二次回复。")
})


test('两轮模拟对话', async () => {
    const prompt = ChatPromptTemplate.fromMessages([
        [
            'system', "你是一名电商售后助手"
        ],
        new MessagesPlaceholder('history'),
        ['human', '{question}']
    ])

    const messages = await prompt.formatMessages({
        history: [],
        question: "我的订单号是10086"
    })
    const model = new FakeListChatModel({
        responses: [
            "好的，已记录",
            "你的订单号是10086"
        ]
    })

    const aiMessage = await model.invoke(messages)

    const messages2 = await prompt.formatMessages({
        history: [
            messages[1].content,
            aiMessage
        ],
        question: "我的订单号是多少？"
    })


    assert.equal(messages2.length, 4)
    assert.ok(messages2[0] instanceof SystemMessage)
    assert.equal(messages2[0].content, "你是一名电商售后助手")

    assert.ok(messages2[1] instanceof HumanMessage)
    assert.equal(messages2[1].content, "我的订单号是10086")

    assert.ok(messages2[2] instanceof AIMessage)
    assert.equal(messages2[2].content, "好的，已记录")

    assert.ok(messages2[3] instanceof HumanMessage)
    assert.equal(messages2[3].content, "我的订单号是多少？")

    const endMessage = await model.invoke(messages2)
    assert.equal(endMessage.content, '你的订单号是10086')
})