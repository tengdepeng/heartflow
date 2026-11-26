// ============================================================
// SSRF 出口防护 · 单一真源
// ============================================================
// 抓取器（fetcher.rs）与订阅源（feeds.rs）都需要同一套防护：
//   1. URL 字面量层：拒绝 http(s) 之外协议、拒绝私网 IP 字面量
//   2. DNS 解析层：域名解析出的**每一个** IP 都必须是公网
//
// 第 2 层是封死 DNS rebinding / "evil.com → 127.0.0.1" 的关键。
// reqwest 的自定义 resolver 返回值会被直接用于建立连接（不再二次解析），
// 因此"解析校验过的 IP"与"实际连接的 IP"是同一批，攻击者无法在两次
// 解析之间翻转答案。任何解析失败 / 空结果 / 含私网 IP 一律 fail-closed。
// ============================================================

use reqwest::dns::{Addrs, Name, Resolve, Resolving};
use std::error::Error;
use std::net::{IpAddr, SocketAddr};

/// 与 reqwest 内部 BoxError 同型（其 error 模块未公开导出，此处自行定义）
type BoxError = Box<dyn Error + Send + Sync>;

/// 判断 IP 是否属于私网 / 回环 / 链路本地 / 组播 / 保留段。
///
/// 这是全后端唯一的私网判定实现，fetcher / feeds 的 URL 校验与
/// DNS 解析校验都调用它，避免两份实现漂移导致一侧被绕过。
pub fn is_private_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => {
            let o = v4.octets();
            o[0] == 0 // 0.0.0.0/8
                || o[0] == 10 // 10/8
                || o[0] == 127 // 127/8
                || (o[0] == 169 && o[1] == 254) // 169.254/16
                || (o[0] == 172 && (16..=31).contains(&o[1])) // 172.16/12
                || (o[0] == 192 && o[1] == 168) // 192.168/16
                || (o[0] == 100 && (64..=127).contains(&o[1])) // 100.64/10 CGNAT
                || o[0] >= 224 // 组播 / 保留
        }
        IpAddr::V6(v6) => {
            let seg = v6.segments();
            let is_zero = seg == [0, 0, 0, 0, 0, 0, 0, 0];
            let is_loopback = seg == [0, 0, 0, 0, 0, 0, 0, 1];
            let is_unicast_local = (seg[0] & 0xfe00) == 0xfc00; // fc00::/7
            let is_link_local = (seg[0] & 0xffc0) == 0xfe80; // fe80::/10
            let is_multicast = (seg[0] & 0xff00) == 0xff00; // ff00::/8
            is_zero || is_loopback || is_unicast_local || is_link_local || is_multicast
        }
    }
}

/// 校验一组解析结果：必须非空，且每一个 IP 都是公网。
///
/// 抽成纯函数是为了能离线单测（不依赖真实 DNS）。任一私网即整体拒绝，
/// 而不是"过滤掉私网只连公网"——后者会让攻击者通过混入一个公网 IP
/// 绕过校验，再让连接落到被控制的私网地址上。
pub fn validate_resolved(addrs: &[SocketAddr]) -> Result<(), String> {
    if addrs.is_empty() {
        return Err("域名解析无结果，已拒绝".to_string());
    }
    if let Some(bad) = addrs.iter().find(|a| is_private_ip(a.ip())) {
        return Err(format!(
            "域名解析到内网 / 回环 / 链路本地地址（{}），已拒绝",
            bad.ip()
        ));
    }
    Ok(())
}

/// reqwest 自定义 resolver：解析后逐个 IP 校验，fail-closed。
///
/// 用法：`Client::builder().dns_resolver(SsrfSafeResolver)`
#[derive(Debug, Clone, Copy)]
pub struct SsrfSafeResolver;

impl Resolve for SsrfSafeResolver {
    fn resolve(&self, name: Name) -> Resolving {
        Box::pin(async move {
            // 防御性：若传入的已是 IP 字面量，直接判定，不走系统解析。
            if let Ok(ip) = name.as_str().parse::<IpAddr>() {
                if is_private_ip(ip) {
                    return Err(format!("目标地址指向内网 / 回环地址（{ip}），已拒绝").into());
                }
                let addrs: Addrs = Box::new(std::iter::once(SocketAddr::new(ip, 0)));
                return Ok(addrs);
            }

            // 域名 → 异步解析。tokio 的 lookup_host 用系统解析器，
            // 返回的每个 SocketAddr 都会被 reqwest 直接用于连接。
            let host = name.as_str().to_string();
            let resolved: Vec<SocketAddr> = match tokio::net::lookup_host((host.as_str(), 0)).await
            {
                Ok(iter) => iter.collect(),
                Err(e) => {
                    return Err(format!("域名解析失败（{host}）：{e}").into());
                }
            };
            if let Err(msg) = validate_resolved(&resolved) {
                return Err(BoxError::from(msg));
            }
            let addrs: Addrs = Box::new(resolved.into_iter());
            Ok(addrs)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::IpAddr;

    fn v4(s: &str) -> SocketAddr {
        SocketAddr::new(s.parse::<IpAddr>().unwrap(), 0)
    }

    #[test]
    fn private_ip_covers_key_ranges() {
        for s in [
            "127.0.0.1", "192.168.1.1", "10.0.0.1", "172.16.0.1", "169.254.1.1",
            "100.64.0.1", "224.0.0.1", "0.0.0.0",
        ] {
            let ip: IpAddr = s.parse().unwrap();
            assert!(is_private_ip(ip), "应判为私网: {s}");
        }
        for s in ["::1", "::", "fc00::1", "fe80::1", "ff00::1"] {
            let ip: IpAddr = s.parse().unwrap();
            assert!(is_private_ip(ip), "应判为私网: {s}");
        }
    }

    #[test]
    fn private_ip_allows_public_ranges() {
        for s in ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"] {
            let ip: IpAddr = s.parse().unwrap();
            assert!(!is_private_ip(ip), "应判为公网: {s}");
        }
    }

    #[test]
    fn validate_resolved_rejects_empty() {
        assert!(validate_resolved(&[]).is_err(), "空解析结果必须 fail-closed");
    }

    #[test]
    fn validate_resolved_rejects_any_private_addr() {
        // 关键：混入一个公网 IP 也不能放过（防 rebinding 绕过）
        assert!(validate_resolved(&[v4("8.8.8.8"), v4("127.0.0.1")]).is_err());
        assert!(validate_resolved(&[v4("127.0.0.1"), v4("8.8.8.8")]).is_err());
        assert!(validate_resolved(&[v4("169.254.169.254")]).is_err(), "云元数据端点");
    }

    #[test]
    fn validate_resolved_allows_all_public() {
        assert!(validate_resolved(&[v4("8.8.8.8"), v4("1.1.1.1")]).is_ok());
        let v6: SocketAddr = "[2606:4700:4700::1111]:443".parse().unwrap();
        assert!(validate_resolved(&[v6]).is_ok());
    }

    /// 端到端：走真实系统解析，localhost → 回环 IP 必须被 resolver 拒绝。
    /// 这是"防护真生效"的证据，而非仅验证纯函数逻辑。
    #[tokio::test]
    async fn resolver_rejects_hostname_resolving_to_loopback() {
        let name: Name = "localhost".parse().unwrap();
        let result = SsrfSafeResolver.resolve(name).await;
        assert!(result.is_err(), "localhost 解析到回环，必须 fail-closed");
        let msg = result.err().unwrap().to_string();
        assert!(
            msg.contains("内网") || msg.contains("回环") || msg.contains("链路本地"),
            "拒绝原因应指向私网，实际: {msg}"
        );
    }

    /// 端到端：IP 字面量的私网地址在 resolver 层也直接拒绝（不走系统解析）。
    #[tokio::test]
    async fn resolver_rejects_private_ip_literal() {
        for literal in ["127.0.0.1", "192.168.1.1", "[::1]"] {
            let name: Name = literal.parse().unwrap();
            assert!(
                SsrfSafeResolver.resolve(name).await.is_err(),
                "私网 IP 字面量必须拒绝: {literal}"
            );
        }
    }
}
