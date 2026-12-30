import { test } from 'node:test'
import { tmpdir } from 'node:os';
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import path from 'node:path';
import type { TestContext } from "node:test";
import { saveHistory } from './storage.ts';
import type { Message } from "./llm.ts";

function createMessages(): Message[] {
    return [
        {
            role: 'user',
            content: "你好，我叫小明"
        },
        {
            role: 'assistant',
            content: "你好小明，我有什么可以帮助你的？"
        }
    ]
}

async function createTestDir(t: TestContext, prefix: string): Promise<string> {
    const dir = await mkdtemp(path.join(tmpdir(), prefix))
    t.after(async () => {
        await rm(dir, {
            recursive: true,
            force: true
        });
    })
    return dir
}

test('消息数组应该包含两条消息', () => {
    const data = createMessages()
    assert.equal(data.length, 2)
})

test('第一条消息的角色应该是user', () => {
    const data = createMessages()
    assert.equal(data[0].role, 'user')
})

test('应该能够创建独立的临时目录1', async (t) => {
    const prefix = 'mini-path-'
    const dir = await createTestDir(t, prefix)
    assert.ok(path.basename(dir).startsWith(prefix))
})

test('应该能够创建独立的临时目录2', async (t) => {
    const prefix = 'max-path'
    const dir = await createTestDir(t, prefix)
    assert.ok(path.basename(dir).startsWith(prefix))
})

test("saveHistory 应该自动创建目录并正确保存消息", async (t) => {


    const prefix = 'min-test-msg-'
    const dir = await createTestDir(t, prefix)

    const childDir = path.join(dir, "data");
    const filePath =  path.join(childDir, "history.json");
    const messages = createMessages()

    await saveHistory(messages, childDir)

    const content = await readFile(filePath, "utf-8");

    const msg = JSON.parse(content);

    assert.deepStrictEqual(msg, messages)
})
