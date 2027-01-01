import { ChatPromptTemplate, MessagesPlaceholder } from "@langchain/core/prompts"
import { SystemMessage, HumanMessage, AIMessage } from "langchain"
import test from "node:test"
import assert from 'node:assert/strict'


test('模板复用测试', async () => {

    const prompt = ChatPromptTemplate.fromMessages([
        ['system', "你是一名电商售后助手"],
        ['human', "请查询订单 {orderId}"]
    ])


    const first = await prompt.formatMessages({
        orderId: "10086"
    })
    const second = await prompt.formatMessages({
        orderId: "10087"
    })

    const [system, human] = first
    const [system2, human2] = second

    const firstSystemContent = "你是一名电商售后助手"
    const secondSystemContent = "你是一名电商售后助手"

    const firstHumanContent = "请查询订单 10086"
    const secondHumanContent = "请查询订单 10087"

    assert.equal(first.length, 2)
    assert.equal(second.length, 2)


    assert.ok(system instanceof SystemMessage)
    assert.equal(system.content, firstSystemContent)
    assert.ok(human instanceof HumanMessage)
    assert.equal(human.content, firstHumanContent)

    assert.ok(system2 instanceof SystemMessage)
    assert.equal(system2.content, secondSystemContent)
    assert.ok(human2 instanceof HumanMessage)
    assert.equal(human2.content, secondHumanContent)

})

test('验证历史消息占位符的插入顺序', async () => {
    const prompt = ChatPromptTemplate.fromMessages([
        ['system', "你是一名电商售后助手"],
        new MessagesPlaceholder('history'),
        ['human', '{question}']
    ])

    const history = [
        new HumanMessage("我的订单号是10086"),
        new AIMessage("好的，已记录"),
    ]
    const first = await prompt.formatMessages({
        history,
        question: "我的订单号是多少？"
    })

    assert.equal(first.length, 4)

    const [system, human, ai, human2] = first

    const systemContent = "你是一名电商售后助手"
    const humanContent = "我的订单号是10086"
    const aiContent = "好的，已记录"
    const humanContent2 = "我的订单号是多少？"

    assert.ok(system instanceof SystemMessage)
    assert.ok(human instanceof HumanMessage)
    assert.ok(ai instanceof AIMessage)
    assert.ok(human2 instanceof HumanMessage)


    assert.equal(system.content, systemContent)
    assert.equal(human.content, humanContent)
    assert.equal(ai.content, aiContent)
    assert.equal(human2.content, humanContent2)
})

test('空历史的模板测试', async () => {
    const prompt = ChatPromptTemplate.fromMessages([
        ['system', "你是一名电商售后助手"],
        new MessagesPlaceholder('history'),
        ['human', '{question}']
    ])

    const first = await prompt.formatMessages({
        history: [],
        question: "我的订单号是多少？"
    })

    assert.equal(first.length, 2)

    const [system, human] = first

    const systemContent = "你是一名电商售后助手"
    const humanContent = "我的订单号是多少？"

    assert.ok(system instanceof SystemMessage)
    assert.ok(human instanceof HumanMessage)
    assert.equal(system.content, systemContent)
    assert.equal(human.content, humanContent)
})
