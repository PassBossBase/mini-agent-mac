import { test } from 'node:test'
import { tmpdir } from 'node:os';
import assert from "node:assert/strict";
import { mkdtemp, rename, readFile, rm, writeFile, readdir, unlink } from "node:fs/promises";
import path from 'node:path';
import type { TestContext } from "node:test";
import { clearHistory, loadHistory, saveHistory } from './storage.ts';
import type { Message } from "./llm.ts";
import { spawn } from 'node:child_process';
import { once } from "node:events"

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
    // 一轮虚构对话包含一条用户消息和一条助手回复。
    const data = createMessages()
    assert.equal(data.length, 2)
})

test('第一条消息的角色应该是user', () => {
    // 重新创建消息，避免其他测试对数组的修改影响这里的判断。
    const data = createMessages()
    // 检查第一条消息的角色，确认这轮对话由用户发起。
    assert.equal(data[0].role, 'user')
})

test('应该能够创建独立的临时目录1', async (t) => {
    // 1. 用指定前缀创建临时目录，createTestDir 会注册测试结束后的清理操作。
    const prefix = 'mini-path-'
    const dir = await createTestDir(t, prefix)
    // 2. 只检查最后一级目录名，避免父目录路径干扰前缀判断。
    assert.ok(path.basename(dir).startsWith(prefix))
})

test('应该能够创建独立的临时目录2', async (t) => {
    // 1. 换一个前缀，为本用例单独创建临时目录。
    const prefix = 'max-path'
    const dir = await createTestDir(t, prefix)
    // 2. 验证目录名使用了本次传入的前缀，防止创建函数写死前缀。
    assert.ok(path.basename(dir).startsWith(prefix))
})

test("saveHistory 应该自动创建目录并正确保存消息", async (t) => {
    // 1. 只创建临时根目录，留出尚不存在的 data 子目录来验证自动建目录的逻辑。
    const prefix = 'min-test-msg-'
    const dir = await createTestDir(t, prefix)
    const childDir = path.join(dir, "data");
    const filePath = path.join(childDir, "history.json");
    const messages = createMessages()

    // 2. 等待保存完成，再检查磁盘上的文件。
    await saveHistory(messages, childDir)

    // 3. 直接读取约定的 history.json，避免保存和加载共用错误文件名时测试仍通过。
    const content = await readFile(filePath, "utf-8");

    const msg = JSON.parse(content);

    // 4. 比较解析后的消息，检查顺序和内容，忽略 JSON 的缩进差异。
    assert.deepStrictEqual(msg, messages)
})


test("loadHistory 应该正确加载已有的历史消息", async (t) => {

    // 1. 在独立临时目录中准备一轮虚构对话。
    const dir = await createTestDir(t, 'test-project-')
    const messages = createMessages()
    // 2. 直接写入已知内容，让加载测试独立于 saveHistory。
    const content = JSON.stringify(messages, null, 2)
    const filePath = path.join(dir, 'history.json')
    await writeFile(filePath, content, "utf8")
    // 3. 从同一目录加载，逐条核对消息是否与写入前一致。
    const historyMessage = await loadHistory(dir)
    assert.deepStrictEqual(historyMessage, messages)
})

test("模拟 Agent 重启后应该能够恢复历史消息", async (t) => {
    // 临时目录
    const dir = await createTestDir(t, 'test-project-')
    // 原始消息
    const messages = createMessages()
    // 临时消息
    const expected = createMessages()

    await saveHistory(messages, dir)
    messages.length = 0
    assert.equal(messages.length, 0)

    const historyMessage = await loadHistory(dir)
    assert.deepStrictEqual(historyMessage, expected)
})

test("子进程应该拥有独立的 PID", async () => {
    // 1. 记录父进程的 PID 和当前 Node.js 可执行文件的路径。
    const pid = process.pid
    const execPath = process.execPath

    // 2. 把表达式作为字符串传入，让子进程自己求出并打印 PID。
    const child = spawn(execPath, ['-p', 'process.pid'])

    // 3. 等待子进程结束且标准流关闭，再检查退出码是否为 0。
    const [code] = await once(child, "close")
    assert.equal(code, 0)
    // 4. 通过父进程拿到的 child.pid 检查子进程号是正整数，且与父进程号不同。
    if (child && child.pid) {
        assert.equal(Number.isInteger(child.pid) && child.pid > 0, true)
        assert.notEqual(pid, child.pid)
    } else {
        assert.fail("子进程没有获得有效的 PID")
    }

})


test("子进程退出后应该能够读取已保存的历史消息", async (t) => {
    // 1. 准备父子进程共用的临时目录，并定位写入脚本。
    const dir = await createTestDir(t, 'min-test-')
    const scriptPath = path.join(
        import.meta.dirname,
        'fixtures',
        'save-history.ts'
    )
    // 2. 显式传入临时目录，让子进程把虚构订单写到这里。
    const child = spawn(process.execPath, [scriptPath, dir])

    // 3. 等待子进程成功退出，避免父进程在写入完成前读取。
    const [code] = await once(child, 'close')

    assert.equal(code, 0)

    // 4. 父进程从同一目录加载消息。
    const loadMessages = await loadHistory(dir)

    // 5. 用预先约定的订单消息核对结果，防止子进程正常退出却没有保存数据。
    const expected: Message[] = [
        {
            role: "user",
            content: "订单 A001"
        }
    ];

    assert.deepStrictEqual(loadMessages, expected)

})

test("新的子进程应该能够恢复上一个进程保存的历史消息", async (t) => {

    const dir = await createTestDir(t, 'test-project-')
    const saveHistoryPath = path.join(
        import.meta.dirname,
        'fixtures',
        'save-history.ts'
    )
    const loadHistoryPath = path.join(import.meta.dirname,
        'fixtures',
        'load-history.ts'
    )

    // 启动save-history
    const child = spawn(process.execPath, [saveHistoryPath, dir])

    // 等待进程A
    const [code] = await once(child, 'close')
    // 校验推出码
    assert.equal(code, 0)

    // 启动load-history
    const child2 = spawn(process.execPath, [loadHistoryPath, dir])


    let totalChunk = ""
    child2.stdout.setEncoding("utf8")

    child2.stdout.on("data", (chunk) => {
        console.log(chunk)
        totalChunk += chunk
    })

    const [code2] = await once(child2, 'close')

    assert.equal(code2, 0)

    const parseChunk = JSON.parse(totalChunk)

    const expected: Message[] = [
        {
            role: "user",
            content: "订单 A001"
        }
    ]

    assert.deepStrictEqual(parseChunk, expected)

})

test("历史文件不存在时应该返回空数组且不创建文件", async (t) => {
    // 1. 从空目录加载，模拟用户首次使用时还没有历史文件的情况。
    const prefix = 'test-project-'
    const dir = await createTestDir(t, prefix)
    const messages = await loadHistory(dir)

    // 2. 检查调用方得到的是空数组。
    assert.deepStrictEqual(messages, [])

    // 3. 单独检查目录仍为空，防止加载时意外创建文件。
    const files = await readdir(dir)

    assert.deepStrictEqual(files, [])

})

test("clearHistory 应该只删除历史文件并保留其他文件", async (t) => {
    // 1. 创建独立临时目录。
    const prefix = 'test-project-'
    const dir = await createTestDir(t, prefix)
    // 2. 使用 createMessages() 创建虚构消息。
    const messages = createMessages()
    // 3. 使用 writeFile() 写入 history.json。
    const jsonFilePath = path.join(dir, 'history.json')
    const content = JSON.stringify(messages, null, 2)
    await writeFile(jsonFilePath, content, "utf8")
    // 4. 再创建一个 notes.txt，写入字符串 "保留"。
    const txtFile = '保留'
    const txtFilePath = path.join(dir, 'notes.txt')
    await writeFile(txtFilePath, txtFile, 'utf8')
    // 5. 调用并等待 clearHistory(dir)。
    await clearHistory(dir)
    // 6. 使用 readdir(dir) 获取剩余文件列表。
    const files = await readdir(dir)
    // 7. 断言目录中只剩下 notes.txt。
    assert.deepStrictEqual(files, ['notes.txt'])
    // 8. 读取 notes.txt，断言其内容仍然是 "保留"。
    const loadTxt = await readFile(txtFilePath, 'utf8')
    assert.equal(loadTxt, '保留')
})


test("clearHistory 重复清空历史记录不应该报错", async (t) => {

    // 1. 创建独立临时目录。
    const prefix = 'test-project-'
    const dir = await createTestDir(t, prefix)
    // 2. 写入虚构的 history.json。
    const filePath = path.join(dir, 'history.json')
    const messages = createMessages()
    const content = JSON.stringify(messages, null, 2)
    await writeFile(filePath, content, "utf8")
    // 3. 调用并等待第一次 clearHistory(dir)。
    await clearHistory(dir)
    // 4. 断言目录为空。
    const files = await readdir(dir)
    assert.deepStrictEqual(files, [])
    // 5. 调用并等待第二次 clearHistory(dir)。
    await clearHistory(dir)
    // 6. 再次断言目录为空。
    const files2 = await readdir(dir)
    assert.deepStrictEqual(files2, [])
})


test("历史文件包含损坏的 JSON 时应该抛出异常", async (t) => {
    // 1. 创建独立临时目录。
    const prefix = 'test-project-'
    const dir = await createTestDir(t, prefix)
    // 2. 拼接 history.json 路径。
    const filePath = path.join(dir, 'history.json')
    // 3. 使用 writeFile() 写入字符串 "["。
    await writeFile(filePath, '[', 'utf8')
    // 4. 使用 assert.rejects() 验证 loadHistory(dir) 抛出 SyntaxError。
    await assert.rejects(loadHistory(dir), SyntaxError)
})

test("历史记录为对象而非数组时应该抛出异常", async (t) => {
    // 1. 创建独立临时目录。
    const prefix = 'test-project-'
    const dir = await createTestDir(t, prefix)
    // 2. 拼接 history.json 路径。
    const filePath = path.join(dir, 'history.json')
    // 3. 写入字符串 "{}"。
    await writeFile(filePath, '{}', 'utf8')
    // 4. 使用 assert.rejects() 和正则表达式，验证错误信息包含「预期为数组」。
    await assert.rejects(loadHistory(dir), /预期为数组/)
})


test("第二条消息内容类型错误时应该抛出异常", async (t) => {
    // 1. 创建独立临时目录。
    const prefix = 'test-project-'
    const dir = await createTestDir(t, prefix)
    // 2. 写入上述虚构数据。
    const filePath = path.join(dir, 'history.json')
    const messages = [
        { "role": "user", "content": "你好" },
        { "role": "assistant", "content": 123 }
    ]
    const content = JSON.stringify(messages, null, 2)
    await writeFile(filePath, content, 'utf8')
    // 3. 使用 assert.rejects() 和正则表达式验证错误信息包含「第 2 条消息格式错误」。
    await assert.rejects(loadHistory(dir), /第 2 条消息格式错误/)
})

test("不同目录的历史记录应该互不影响", async (t) => {

    // 1. 使用 createTestDir() 创建两个独立临时目录。
    const dir = await createTestDir(t, 'test-project-')
    const dir2 = await createTestDir(t, 'test-project-item-')
    // 2. 分别创建两组内容不同的虚构消息。
    const messages: Message[] = [
        { "role": "user", "content": "你好，我叫小明" },
        { "role": "assistant", "content": "你好小明" }
    ]
    const messages2: Message[] = [
        { "role": "user", "content": "你好，我叫张三" },
        { "role": "assistant", "content": "你好张三，有什么能帮你的？" }
    ]
    // 3. 分别调用 saveHistory() 保存消息。
    await saveHistory(messages, dir)
    await saveHistory(messages2, dir2)
    // 4. 两次保存完成后，分别加载并断言消息正确。
    const loadMessages = await loadHistory(dir)
    const loadMessages2 = await loadHistory(dir2)

    assert.deepStrictEqual(loadMessages, messages)
    assert.deepStrictEqual(loadMessages2, messages2)
    // 5. 调用 clearHistory(dirA)。
    await clearHistory(dir)
    // 6. 断言 A 目录为空。
    const files = await readdir(dir)
    assert.deepStrictEqual(files, [])
    // 7. 再次加载 B 的消息，断言内容保持不变。
    const content = await loadHistory(dir2)
    assert.deepStrictEqual(content, loadMessages2)
})

test("写入临时文件失败时应该保留旧历史并清理临时文件", async (t) => {
    // 1. 创建独立临时目录。
    const dir = await createTestDir(t, 'min-test-')

    // 2. 准备内容不同的新旧两组消息。
    const messages: Message[] = createMessages()
    const messages2: Message[] = [
        {
            role: "user",
            content: '我叫小明，今天闹肚子了'
        }
    ]
    // 3. 将旧消息写入 history.json。
    await saveHistory(messages, dir)
    // 4. 创建一个 Error 对象，表示模拟写入失败。
    const writeError = new Error('模拟写入失败：无法将数据写入目标文件');
    // 5. 定义异步函数 failWrite，先向传入的路径写入[，再抛出第 4 步创建的异常。
    const failWrite: typeof writeFile = async (file) => {
        await writeFile(file, '[', 'utf8')
        throw writeError
    }
    // 6. 调用 saveHistory()，传入新消息、临时目录和 failWrite。
    // 7. 使用 assert.rejects() 验证抛出的是原始异常对象。
    await assert.rejects(saveHistory(messages2, dir, failWrite), (error) => error === writeError)
    // 8. 读取 history.json，断言旧内容没有改变。
    const msg = await loadHistory(dir)
    assert.deepStrictEqual(msg, messages)
    // 9. 使用 readdir() 断言目录中只剩下 history.json。
    const files = await readdir(dir)
    assert.deepStrictEqual(files, ['history.json'])
})


test("重命名失败时应该保留旧历史并清理临时文件", async (t) => {
    // 1. 创建独立临时目录。
    const dir = await createTestDir(t, 'min-test-')
    // 2. 准备两组不同的新旧消息。
    const messages: Message[] = createMessages()
    const messages2: Message[] = [
        {
            role: "user",
            content: '我叫小明，今天闹肚子了'
        }
    ]
    // 3. 保存旧消息。
    await saveHistory(messages, dir)
    // 4. 创建重命名异常对象 renameError。
    const renameError = new Error('重命名失败')
    // 5. 定义异步函数 failRename，直接抛出 renameError。
    const failRename: typeof rename = async () => {
        throw renameError
    }
    // 6. 使用默认写入函数和自定义重命名函数保存新消息。
    // 7. 验证抛出的是原始异常对象。
    await assert.rejects(saveHistory(messages2, dir, undefined, failRename), (error) => error === renameError)
    // 8. 验证旧历史消息没有改变。
    const loadMsg = await loadHistory(dir)
    assert.deepStrictEqual(loadMsg, messages)
    // 9. 验证目录中只剩下 history.json。
    const files = await readdir(dir)
    assert.deepStrictEqual(files, ['history.json'])
})

test("重命名和清理同时失败时应该保留原始异常", async (t) => {
    // 1. 创建独立临时目录。
    const dir = await createTestDir(t, 'min-test-')
    // 2. 准备新旧两组消息，保存旧消息。
    const messages: Message[] = createMessages()
    const messages2: Message[] = [
        {
            role: "user",
            content: '我叫小明，今天闹肚子了'
        }
    ]

    await saveHistory(messages, dir)
    // 3. 创建 renameError 和 cleanupError。
    const renameError = new Error('文件重命名失败')
    const cleanupError = new Error('文件清理失败')
    // 4. 定义 failRename，抛出 renameError。
    const failRename: typeof rename = async () => {
        throw renameError
    }
    // 5. 创建清理次数计数器，初始值为 0。
    let callCount = 0
    // 6. 定义 failCleanup，先将计数器加一，再抛出 cleanupError。
    const failCleanup: typeof unlink = async () => {
        callCount += 1
        throw cleanupError
    }
    // 7. 调用 saveHistory()，注入两个模拟函数，保留默认写入函数，通过assert.rejects验证

    await assert.rejects(saveHistory(messages2, dir, undefined, failRename, failCleanup), (error) => error === renameError)

    // 验证调用次数
    assert.equal(callCount, 1)

    // 验证 history.json 保留
    const msg = await loadHistory(dir)
    assert.deepStrictEqual(msg, messages)

    // 验证 history.json.tmp 保留
    const filePath = path.join(dir, 'history.json.tmp')
    const file = await readFile(filePath, 'utf8')
    const content = JSON.parse(file)

    assert.deepStrictEqual(content, messages2)

})