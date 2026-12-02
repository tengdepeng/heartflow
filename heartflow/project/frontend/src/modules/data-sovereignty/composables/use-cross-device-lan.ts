import { ref, type ComputedRef } from 'vue'
import {
  isLocalBoundaryUrl, setTransportAdapter, createLanTransportAdapter,
  exportSnapshot, createLocalSnapshotAdapter,
} from '../../sync'
import {
  startLanSnapshotServer, stopLanSnapshotServer, importIncomingSnapshot,
  publishSharedSnapshot,
} from '../../../engine/lan-bridge'

export interface TCrossDeviceLanDeps {
  // cd 由宿主单例注入；此处只消费 buildLanQrPayload/parseLanQrPayload/receiveFromLanUrl 三个方法
  cd: {
    buildLanQrPayload: (url: string) => string
    parseLanQrPayload: (text: string) => { url: string; token: string } | null
    receiveFromLanUrl: (url: string, token: string) => Promise<{ success: boolean; error?: string }>
  }
  activeSession: ComputedRef<{ token: string; sessionId: string } | null>
  ensureSessionToken: () => string
}

/** 局域网接续：接收端 / 推送端 / 二维码发码与扫码接续 */
export function useCrossDeviceLan(deps: TCrossDeviceLanDeps) {
  const { cd, activeSession, ensureSessionToken } = deps
  const lanEnabled = ref(false)
  const peerUrl = ref('')
  const localBindHost = ref('127.0.0.1')
  const lanStatus = ref('')
  const lanServing = ref(false)
  const LAN_PORT = 54321
  const lanQrData = ref('')
  const lanQrStatus = ref('')
  const showScanner = ref(false)

  function isLanSourceReady(): boolean {
    return localBindHost.value.trim() !== '' && isLocalBoundaryUrl(localBindHost.value.trim())
  }
  function isLanPeerReady(): boolean {
    return lanEnabled.value && peerUrl.value.trim() !== '' && isLocalBoundaryUrl(peerUrl.value.trim())
  }
  function isLanBindReady(): boolean {
    return lanEnabled.value && localBindHost.value.trim() !== '' && isLocalBoundaryUrl(localBindHost.value.trim())
  }

  async function startLanReceive() {
    lanStatus.value = ''
    if (!isLanBindReady()) {
      lanStatus.value = '请先启用并填写合法的本机接收地址（LAN IP，如 192.168.1.30）'
      return
    }
    const token = ensureSessionToken()
    const res = await startLanSnapshotServer(LAN_PORT, localBindHost.value.trim(), token)
    if (res.success) {
      lanServing.value = true
      lanStatus.value = `本机已在 ${localBindHost.value.trim()}:${LAN_PORT} 开启接收，等待对端推送`
    } else {
      lanStatus.value = '开启接收失败：' + (res.error ?? '未知错误')
    }
  }
  async function exportLan() {
    lanStatus.value = ''
    if (!isLanPeerReady()) {
      lanStatus.value = '请先启用并填写合法的本地对端地址'
      return
    }
    try {
      setTransportAdapter(createLanTransportAdapter({
        peerUrl: peerUrl.value.trim(), token: activeSession.value?.token ?? '',
      }))
      const blob = await exportSnapshot()
      if (!blob) { lanStatus.value = '推送失败：未配置传输通道'; return }
      lanStatus.value = '已推送到对端'
    } catch (e) {
      lanStatus.value = '推送失败：' + (e instanceof Error ? e.message : String(e))
    }
  }
  async function importLan() {
    lanStatus.value = ''
    if (!lanEnabled.value || !lanServing.value) {
      lanStatus.value = '请先开启本机接收，并等待对端推送'
      return
    }
    try {
      const res = await importIncomingSnapshot()
      lanStatus.value = res.success ? '已从对端拉取并接续本机' : '拉取失败：' + (res.error ?? '未知错误')
    } catch (e) {
      lanStatus.value = '拉取失败：' + (e instanceof Error ? e.message : String(e))
    }
  }
  async function generateLanQr() {
    lanQrStatus.value = ''
    if (!isLanSourceReady()) {
      lanQrStatus.value = '请先填写合法的本机 LAN 地址（如 192.168.1.30）'
      return
    }
    try {
      const token = ensureSessionToken()
      const serve = await startLanSnapshotServer(LAN_PORT, localBindHost.value.trim(), token)
      if (!serve.success) {
        lanQrStatus.value = '开启局域网服务失败：' + (serve.error ?? '未知错误')
        return
      }
      lanServing.value = true
      const blob = await createLocalSnapshotAdapter().export()
      const pub = await publishSharedSnapshot(JSON.stringify(blob))
      if (!pub.success) {
        lanQrStatus.value = '发布快照失败：' + (pub.error ?? '未知错误')
        return
      }
      lanQrData.value = cd.buildLanQrPayload(`http://${localBindHost.value.trim()}:${LAN_PORT}`)
      lanQrStatus.value = '已生成二维码并发布快照，等待目标端扫码'
    } catch (e) {
      lanQrStatus.value = '生成失败：' + (e instanceof Error ? e.message : String(e))
    }
  }
  async function onScanDetected(text: string) {
    showScanner.value = false
    lanQrStatus.value = ''
    const parsed = cd.parseLanQrPayload(text)
    if (!parsed) { lanQrStatus.value = '二维码无效，或非本应用局域网接续码'; return }
    try {
      const res = await cd.receiveFromLanUrl(parsed.url, parsed.token)
      lanQrStatus.value = res.success ? '已从对端拉取并接续本机' : '拉取失败：' + (res.error ?? '未知错误')
    } catch (e) {
      lanQrStatus.value = '拉取失败：' + (e instanceof Error ? e.message : String(e))
    }
  }

  return {
    lanEnabled, peerUrl, localBindHost, lanStatus, lanServing, lanQrData, lanQrStatus, showScanner,
    isLanSourceReady, isLanPeerReady, isLanBindReady,
    startLanReceive, exportLan, importLan, generateLanQr, onScanDetected,
    stopServer: () => { if (lanServing.value) void stopLanSnapshotServer() },
  }
}
