<template>
  <section class="cgp" aria-label="加密守护">
    <div class="hf-panel-head cgp-head">
      <span class="hf-panel-title cgp-title">🔐 加密守护</span>
      <span class="hf-panel-sub cgp-sub">AES-GCM 对称加密 · RSA-OAEP 非对称 · 密钥生命周期</span>
    </div>

    <!-- 状态总览 -->
    <div class="cgp-stats">
      <div class="cgp-stat" :class="{ ok: isReady }"><b>{{ isReady ? '就绪' : '未就绪' }}</b><span>加密状态</span></div>
      <div class="cgp-stat"><b>{{ activeKeys.length }}</b><span>活跃密钥</span></div>
      <div class="cgp-stat"><b>{{ revokedKeys.length }}</b><span>已撤销</span></div>
      <div class="cgp-stat"><b>{{ status.encryptionCount }}</b><span>加密次数</span></div>
    </div>

    <!-- 环境不支持提示 -->
    <div v-if="!status.isSupported" class="cgp-unsupported" role="status">
      当前环境未提供 Web Crypto（需在 Tauri 安全上下文或 HTTPS 下使用），加密功能暂不可用。
    </div>

    <!-- 密钥生成 -->
    <div class="cgp-block">
      <span class="cgp-block-label">密钥生成</span>
      <div class="cgp-create">
        <input v-model="keyLabel" class="cgp-input" placeholder="密钥标签，如：日记加密" />
        <button class="hf-btn hf-btn--primary cgp-aes-btn" :disabled="!isReady" @click="genAES">＋ AES 密钥</button>
        <button class="hf-btn cgp-rsa-btn" :disabled="!isReady" @click="genRSA">＋ RSA 密钥对</button>
      </div>
    </div>

    <!-- 活跃密钥 -->
    <div class="cgp-block">
      <span class="cgp-block-label">活跃密钥 · {{ activeKeys.length }}</span>
      <div v-if="activeKeys.length" class="cgp-key-list">
        <div v-for="k in activeKeys" :key="k.id" class="cgp-key">
          <span class="cgp-key-icon">{{ k.algorithm === 'AES-GCM' ? '🔑' : '🗝️' }}</span>
          <div class="cgp-key-body">
            <strong class="cgp-key-label">{{ k.label }}</strong>
            <span class="cgp-key-meta">
              {{ k.algorithm }} · {{ k.keyLength }} 位 · {{ fmtTime(k.createdAt) }}
            </span>
          </div>
          <span class="cgp-key-fp">{{ shortFp(k.fingerprint) }}</span>
          <button class="hf-btn hf-btn--sm cgp-rotate-btn" @click="rotate(k.id)">轮换</button>
          <button class="hf-btn hf-btn--sm cgp-revoke-btn" @click="revoke(k.id)">撤销</button>
        </div>
      </div>
      <div v-else class="cgp-empty">还没有活跃密钥。生成一个 AES 或 RSA 密钥。</div>
    </div>

    <!-- 已撤销密钥 -->
    <div v-if="revokedKeys.length" class="cgp-block">
      <span class="cgp-block-label">已撤销密钥 · {{ revokedKeys.length }}</span>
      <div class="cgp-key-list">
        <div v-for="k in revokedKeys" :key="k.id" class="cgp-key cgp-key--revoked">
          <span class="cgp-key-icon">🚫</span>
          <div class="cgp-key-body">
            <strong class="cgp-key-label">{{ k.label }}</strong>
            <span class="cgp-key-meta">{{ k.algorithm }} · {{ fmtTime(k.createdAt) }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 加密测试 -->
    <div class="cgp-block">
      <span class="cgp-block-label">加密测试</span>
      <div class="cgp-test">
        <textarea v-model="plaintext" class="cgp-textarea" placeholder="输入要加密的文本…"></textarea>
        <div class="cgp-test-actions">
          <button class="hf-btn hf-btn--primary cgp-encrypt-btn" :disabled="!isReady || !plaintext.trim()" @click="doEncrypt">🔒 加密</button>
          <button class="hf-btn cgp-decrypt-btn" :disabled="!ciphertext" @click="doDecrypt">🔓 解密</button>
        </div>
        <div v-if="ciphertext" class="cgp-cipher">
          <span class="cgp-cipher-label">密文</span>
          <code class="cgp-cipher-text">{{ ciphertext }}</code>
        </div>
        <div v-if="decrypted" class="cgp-plain">
          <span class="cgp-cipher-label">解密结果</span>
          <code class="cgp-cipher-text">{{ decrypted }}</code>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useCryptoGuard } from '../../modules/safety'
import type { EncryptionResult } from '../../modules/safety'

const cryptoApi = useCryptoGuard()

const keyLabel = ref('')
const plaintext = ref('')
const ciphertext = ref('')
const decrypted = ref('')
const lastEncryption = ref<EncryptionResult | null>(null)

const isReady = cryptoApi.isReady
const status = cryptoApi.status
const activeKeys = cryptoApi.activeKeys
const revokedKeys = cryptoApi.revokedKeys

onMounted(async () => {
  // 必须兜底：cryptoApi.initialize() 内 await generateAESKey() 走 Web Crypto，
  // 密钥生成可 reject；无 catch 会变成 unhandled rejection ⇒ 安全面板静默显示「无密钥」且零提示
  try {
    await cryptoApi.initialize()
  } catch (e) {
    console.error('[CryptoGuardPanel] 加密系统初始化失败：', e)
  }
})

async function genAES() {
  await cryptoApi.generateAESKey(keyLabel.value.trim() || '自定义密钥')
  keyLabel.value = ''
}

async function genRSA() {
  await cryptoApi.generateRSAKeyPair(keyLabel.value.trim() || '自定义密钥对')
  keyLabel.value = ''
}

async function rotate(id: string) {
  await cryptoApi.rotateKey(id)
}

async function revoke(id: string) {
  await cryptoApi.revokeKey(id)
}

async function doEncrypt() {
  let keys = cryptoApi.getActiveKeysByAlgorithm('AES-GCM')
  if (!keys.length) {
    await cryptoApi.generateAESKey('加密测试')
    keys = cryptoApi.getActiveKeysByAlgorithm('AES-GCM')
  }
  const keyId = keys[0]?.id
  if (!keyId) return
  const result = await cryptoApi.encryptAES(plaintext.value, keyId)
  if (result) {
    ciphertext.value = result.ciphertext
    lastEncryption.value = result
  }
  decrypted.value = ''
}

async function doDecrypt() {
  if (!lastEncryption.value) return
  const result = await cryptoApi.decryptAES(lastEncryption.value)
  if (result.success) {
    decrypted.value = result.plaintext
  } else {
    decrypted.value = `解密失败：${result.error ?? '未知错误'}`
  }
}

function shortFp(fp: string) {
  return fp.length > 12 ? `${fp.slice(0, 6)}…${fp.slice(-4)}` : fp
}

function fmtTime(iso: string) {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
</script>

<style scoped>
.cgp {
  background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6));
  border: 1px solid var(--border, rgba(var(--accent-rgb), 0.12));
  border-radius: var(--radius-lg, 16px);
  padding: var(--hf-s-xl);
}
.cgp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
  padding-bottom: var(--hf-s-md);
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.06);
}
.cgp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--text-primary-rgb), 0.75);
}
.cgp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}
.cgp-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.cgp-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-md) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.35);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}
.cgp-stat b {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--text-primary-rgb), 0.8);
}
.cgp-stat span {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}
.cgp-stat.ok b { color: #2ecc71; }
.cgp-unsupported {
  margin-bottom: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: rgba(var(--accent-rgb), 0.06);
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: var(--text-low);
}
.cgp-block {
  margin-bottom: var(--hf-s-md);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.25);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
}
.cgp-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: rgba(var(--text-primary-rgb), 0.55);
  margin-bottom: var(--hf-s-sm);
}
.cgp-create {
  display: flex;
  gap: var(--hf-s-sm);
}
.cgp-input {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.14);
  background: rgba(var(--bg-card-rgb), 0.4);
  color: rgba(var(--text-primary-rgb), 0.8);
  font-size: var(--hf-f-xs);
}
.cgp-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.08);
  color: rgba(var(--text-primary-rgb), 0.75);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.cgp-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.cgp-btn--primary {
  background: rgba(var(--accent-rgb), 0.18);
  border-color: rgba(var(--accent-rgb), 0.35);
}
.cgp-btn--sm {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.cgp-rsa-btn {
  border-color: rgba(var(--accent-rgb), .3);
  color: var(--accent-text);
}
.cgp-key-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.cgp-key {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--bg-card-rgb), 0.3);
}
.cgp-key--revoked { opacity: 0.55; }
.cgp-key-icon { font-size: var(--hf-icon-sm); }
.cgp-key-body { flex: 1; min-width: 0; }
.cgp-key-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.8);
}
.cgp-key-meta {
  display: block;
  font-size: var(--hf-f-micro);
  color: var(--text-low);
  margin-top: var(--hf-s-xxs);
}
.cgp-key-fp {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
  font-family: monospace;
}
.cgp-rotate-btn {
  border-color: rgba(var(--accent-rgb), .3);
  color: var(--accent-text);
}
.cgp-revoke-btn {
  border-color: rgba(var(--danger-rgb), .3);
  color: var(--w2-cgp-revoke-fg, rgba(255, 120, 90, 0.95));
}
.cgp-test {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.cgp-textarea {
  width: 100%;
  min-height: 60px;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.14);
  background: rgba(var(--bg-card-rgb), 0.4);
  color: rgba(var(--text-primary-rgb), 0.8);
  font-size: var(--hf-f-xs);
  resize: vertical;
}
.cgp-test-actions {
  display: flex;
  gap: var(--hf-s-sm);
}
.cgp-cipher,
.cgp-plain {
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--bg-card-rgb), 0.35);
}
.cgp-cipher-label {
  display: block;
  font-size: var(--hf-f-micro);
  color: var(--text-low);
  margin-bottom: var(--hf-s-xs);
}
.cgp-cipher-text {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.7);
  word-break: break-all;
  font-family: monospace;
}
.cgp-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}
/* 第69批 A4 浅底中灰卡：浅底下 --bg-card-rgb 仍是深色派生通道，
   .cgp-block/.cgp-key 低 α 叠成 rgb(145~200) 中灰；彩色原色按钮（#3498db/#e74c3c）
   压浅底物理无解。仅浅底翻浅面 + 前景走令牌深墨通道，深底 base 一字不动。 */
[data-bg="light"] .cgp-block,
[data-bg="light"] .cgp-key { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }

[data-bg="light"] .cgp-rsa-btn,
[data-bg="light"] .cgp-rotate-btn { color: rgb(var(--hf-ink-azure-122-138-184-rgb)); }
[data-bg="light"] .cgp-revoke-btn { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }

[data-bg="light"] .cgp-key-label { color: rgba(var(--text-primary-rgb), 0.95); }
/* 同卡弱文字：翻浅面后原 0.55 α 仍不足 AA，随浅底提 α */
[data-bg="light"] .cgp-block-label { color: rgba(var(--text-primary-rgb), 0.88); }
/* <b> 不在标准探针标签集：就绪态绿原色 #2ecc71 压中灰卡 1.01，走苔绿深墨通道 */
[data-bg="light"] .cgp-stat.ok b { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
</style>
