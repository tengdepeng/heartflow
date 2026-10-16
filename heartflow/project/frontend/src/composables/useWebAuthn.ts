// ============================================================
// useWebAuthn · 纯本地生物识别（Windows Hello / FaceID / TouchID）
//
// 借鉴来源：OneNote USE_BIOMETRIC + 轻羽写作 USE_FINGERPRINT
// Tauri 桌面端绕过官方 tauri-plugin-biometric（仅 Android/iOS）：
//   直接用 WebView2 内置 WebAuthn Level 2+ API（navigator.credentials），
//   调用 Windows Hello / macOS FaceID / Linux 指纹硬件做用户验证。
//   全程零联网——challenge 由本地生成，不向任何远程服务器发请求。
//
// 两个核心方法：
//   register() → 在本机生成新密钥对（硬件安全域存储，不可导出）
//   authenticate() → 用 Windows Hello 弹窗验证用户身份
//
// 适用场景：
//   - 守护室退出前的"你确定要离开吗"二次确认
//   - 宝库/密码条目解锁（替代纯密码）
//   - 镜我敏感对话的身份验证
//
// 降级：WebAuthn API 不可用时（纯浏览器无安全域）返回 false，不硬错。
// ============================================================

/** WebAuthn 可用平台检测结果 */
export interface WebAuthnSupport {
  /** navigator.credentials?.webauthn 存在 */
  available: boolean
  /** platform authenticator 支持（Windows Hello / FaceID / TouchID） */
  platformAvailable: boolean
  /** 用户是否已至少注册过一次生物识别 */
  registered: boolean
}

/** 注册结果 */
export interface WebAuthnResult {
  success: boolean
  /** 平台标识（webauthn / hello / none） */
  platform?: string
  /** base64 编码的 credential id（持久化后供 authenticate 使用） */
  credentialId?: string
  /** 错误信息（失败时） */
  error?: string
}

const HF_WEBAUTHN_KEY = 'hf:webauthn_credential'

/** 检测 WebAuthn 可用性（返回 Promise，需 await） */
export async function checkWebAuthnSupport(): Promise<WebAuthnSupport> {
  const hasCredentials = typeof navigator !== 'undefined' && !!navigator.credentials
  const platformAuthn = hasCredentials && !!window.PublicKeyCredential

  let platformAvailable = platformAuthn
  if (platformAuthn && typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
    try {
      // 真正调用 API 检测 Windows Hello / FaceID / TouchID
      platformAvailable = await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
    } catch {
      platformAvailable = false
    }
  }

  return {
    available: platformAuthn,
    platformAvailable,
    registered: !!loadCredentialId(),
  }
}

/** 从 localStorage 读已注册的 credential id */
function loadCredentialId(): string | null {
  try {
    return localStorage.getItem(HF_WEBAUTHN_KEY)
  } catch {
    return null
  }
}

/** 把 ArrayBuffer 转 base64url */
function toBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let str = ''
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i])
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** 把 base64url 转回 ArrayBuffer */
function fromBase64Url(b64url: string): ArrayBuffer {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')
  const bin = atob(b64)
  const arr = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
  return arr.buffer
}

/**
 * 注册新的 Windows Hello 凭证。
 * Windows Hello 弹窗会弹出让用户确认（PIN / 指纹 / 人脸），通过后在硬件安全域生成密钥对。
 * 全程纯本地——challenge 随机生成，rp.id 用本机 hostname，零联网。
 */
export async function registerWebAuthn(username: string): Promise<WebAuthnResult> {
  if (!window.PublicKeyCredential) {
    return { success: false, error: 'WebAuthn API 不可用（此浏览器/运行时不支持）' }
  }

  try {
    // 本地生成 challenge（32 字节随机，纯本地，零联网）
    const challenge = crypto.getRandomValues(new Uint8Array(32))
    // rp.id 用本机 hostname（local，避免联网校验）
    const rpId = 'heartflow.local'

    const publicKey: PublicKeyCredentialCreationOptions = {
      challenge,
      rp: { name: 'Heartflow', id: rpId },
      user: {
        id: new TextEncoder().encode(username || 'heartflow-user'),
        name: username || 'heartflow-user',
        displayName: username || 'Heartflow 用户',
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },   // ES256 (COSE)
        { type: 'public-key', alg: -257 }, // RS256 (COSE)
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform', // 只选平台自带（Windows Hello）
        userVerification: 'required',        // 必须验证用户本人
        residentKey: 'preferred',
        requireResidentKey: false,
      },
      timeout: 60000,
      attestation: 'none', // 不请求可信根 attestation（省掉联网验证）
    }

    const cred = (await navigator.credentials.create({ publicKey } as CredentialCreationOptions)) as PublicKeyCredential

    if (!cred) {
      return { success: false, error: 'Windows Hello 弹窗被用户取消' }
    }

    const rawId = cred.rawId
    const b64Id = toBase64Url(rawId)

    // 持久化 credential id（供后续 authenticate 使用）
    localStorage.setItem(HF_WEBAUTHN_KEY, b64Id)

    return {
      success: true,
      platform: 'windows-hello',
      credentialId: b64Id,
    }
  } catch (err: any) {
    const msg = err?.message || String(err)
    if (msg.includes('not supported') || msg.includes('UnknownError')) {
      return { success: false, error: '此设备不支持 Windows Hello 生物识别' }
    }
    return { success: false, error: msg }
  }
}

/**
 * 用已注册的 Windows Hello 凭证做身份验证。
 * 会弹出 Windows Hello 让用户做 PIN / 指纹 / 人脸确认。
 * 成功返回 success=true，失败（取消/不匹配）返回 success=false。
 */
export async function authenticateWebAuthn(): Promise<WebAuthnResult> {
  if (!window.PublicKeyCredential) {
    return { success: false, error: 'WebAuthn API 不可用' }
  }

  const credentialId = loadCredentialId()
  if (!credentialId) {
    return { success: false, error: '尚未注册生物识别，先调 registerWebAuthn()' }
  }

  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32))
    const allowCredential = {
      id: fromBase64Url(credentialId),
      type: 'public-key' as const,
      transports: ['internal'] as AuthenticatorTransport[], // 只匹配硬件内置（Windows Hello）
    }

    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        rpId: 'heartflow.local',
        allowCredentials: [allowCredential],
        userVerification: 'required',
        timeout: 60000,
      } as PublicKeyCredentialRequestOptions,
    })

    if (!assertion) {
      return { success: false, error: 'Windows Hello 弹窗被用户取消' }
    }

    return { success: true, platform: 'windows-hello' }
  } catch (err: any) {
    const msg = err?.message || String(err)
    return { success: false, error: msg }
  }
}

/** 清除已注册的凭证（注销 Windows Hello） */
export function clearWebAuthn(): void {
  try {
    localStorage.removeItem(HF_WEBAUTHN_KEY)
  } catch { /* noop */ }
}
