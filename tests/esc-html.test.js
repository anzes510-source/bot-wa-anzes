// Uji pelolos HTML untuk teks dinamis di kotak dialog (balasan LLM tidak boleh menyuntik HTML).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

test('escHtml meloloskan karakter berbahaya', async () => {
  const code = await readFile(new URL('../game/esc.js', import.meta.url), 'utf8')
  const sandbox = { window: {} }
  vm.runInNewContext(code, sandbox)
  const esc = sandbox.window.escHtml
  assert.equal(esc('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;')
  assert.equal(esc('A & "B" \'C\''), 'A &amp; &quot;B&quot; &#39;C&#39;')
  assert.equal(esc('<b>tebal</b>'), '&lt;b&gt;tebal&lt;/b&gt;')
  assert.equal(esc(123), '123')
  assert.equal(esc(undefined), '')
})
