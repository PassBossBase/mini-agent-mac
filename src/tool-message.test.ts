import { ToolMessage } from "@langchain/core/messages"
import test from "node:test"
import assert from 'node:assert/strict'

test("工具结果乱序测试", () => {
    const requests = [
        {
            id: "call_1",
            name: "getOrder",
            args: {
                orderId: "10086"
            }
        },
        {
            id: "call_2",
            name: "getOrder",
            args: {
                orderId: "10087"
            }
        }
    ]

    const results = [
        new ToolMessage({
            content: "已发货",
            tool_call_id: requests[1].id
        }),
        new ToolMessage({
            content: "待发货",
            tool_call_id: requests[0].id
        })
    ]


    assert.equal(results.length, 2)
    assert.ok(results[0] instanceof ToolMessage)
    assert.ok(results[1] instanceof ToolMessage)

    assert.equal(results[0].content, "已发货")
    assert.equal(results[1].content, "待发货")

    assert.equal(results[0].tool_call_id, 'call_2')
    assert.equal(results[1].tool_call_id, 'call_1')
})