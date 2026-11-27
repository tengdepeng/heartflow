// ============================================================
// Heartflow Rust 侧图算法引擎（INCR-600）
// 对标 Obsidian 图遍历 / Apple 雷达计算（图算法部分）
//
// 设计原则：
//   1. **不引入 petgraph 重型 crate**——纯手写 Union-Find + 邻接表，零新 crate
//   2. **Rust 侧直接从 kv_store 读 notes**（INCR-596 的 SQLite），省 IPC 数据搬运
//   3. **纯计算，不含 UI**——GROUP_COLORS / calculateNoteSize / detectNoteGroup 留在前端
//   4. **单 command 覆盖全部图指标**——一次调用返回 density / clusters / clustering / topDegree 等
//   5. 合规红线：不引入网络 crate / 零文件操作 / 只读
// ============================================================

use std::collections::{HashMap, HashSet};

use rusqlite::{params, Connection};
use serde::Deserialize;
use tauri::AppHandle;

// ============================================================
// Note 数据模型（与前端 Note 对齐，取图计算必需字段）
// ============================================================

#[derive(Deserialize)]
pub struct NoteLite {
    pub id: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub created_at: Option<String>,
    #[serde(default, rename = "deletedAt")]
    pub deleted_at: Option<String>,
}

// ============================================================
// Union-Find / DSU（连通分量，比 BFS 更快更地道）
// ============================================================

struct DSU {
    parent: Vec<usize>,
    rank: Vec<usize>,
}

impl DSU {
    fn new(n: usize) -> Self {
        Self {
            parent: (0..n).collect(),
            rank: vec![0; n],
        }
    }
    fn find(&mut self, mut x: usize) -> usize {
        // 路径压缩
        while self.parent[x] != x {
            self.parent[x] = self.parent[self.parent[x]];
            x = self.parent[x];
        }
        x
    }
    fn union(&mut self, a: usize, b: usize) {
        let ra = self.find(a);
        let rb = self.find(b);
        if ra == rb { return }
        if self.rank[ra] < self.rank[rb] {
            self.parent[ra] = rb;
        } else if self.rank[ra] > self.rank[rb] {
            self.parent[rb] = ra;
        } else {
            self.parent[rb] = ra;
            self.rank[ra] += 1;
        }
    }
}

// ============================================================
// 图数据结构（adjacency list + edges）
// ============================================================

struct Graph {
    nodes: Vec<String>,                // node id → 原始 key
    node_idx: HashMap<String, usize>,  // 原始 key → index
    adj: Vec<HashSet<usize>>,          // adjacency list (邻居集合，去重)
    edge_count: usize,                 // 实际边数（= adj[i].sum() / 2）
}

impl Graph {
    fn new(nodes: Vec<String>) -> Self {
        let node_idx: HashMap<String, usize> = nodes.iter()
            .enumerate()
            .map(|(i, k)| (k.clone(), i))
            .collect();
        let adj: Vec<HashSet<usize>> = (0..nodes.len()).map(|_| HashSet::new()).collect();
        Self { nodes, node_idx, adj, edge_count: 0 }
    }

    fn add_edge(&mut self, a: &str, b: &str) {
        if a == b { return }  // 自环跳过
        let Some(&ia) = self.node_idx.get(a) else { return };
        let Some(&ib) = self.node_idx.get(b) else { return };
        if self.adj[ia].insert(ib) {
            self.adj[ib].insert(ia);
            self.edge_count += 1;
        }
    }

    fn degree(&self, i: usize) -> usize {
        self.adj[i].len()
    }

    fn total_nodes(&self) -> usize { self.nodes.len() }
    fn total_edges(&self) -> usize { self.edge_count }
}

// ============================================================
// 图算法核心
// ============================================================

/// Union-Find 求连通分量，返回 (分量数, 每个分量大小)
fn connected_components(g: &Graph) -> (usize, Vec<usize>) {
    let n = g.total_nodes();
    if n == 0 { return (0, vec![]) }
    let mut dsu = DSU::new(n);
    for a in 0..n {
        for &b in &g.adj[a] {
            if a < b { dsu.union(a, b); }  // 每条边只 union 一次
        }
    }
    // 收集每个根的大小
    let mut size_map: HashMap<usize, usize> = HashMap::new();
    for i in 0..n {
        let root = dsu.find(i);
        *size_map.entry(root).or_insert(0) += 1;
    }
    let sizes: Vec<usize> = size_map.values().copied().collect();
    (sizes.len(), sizes)
}

/// 全局平均局部聚类系数
/// C_local(v) = 邻居之间的边数 / C(degree(v), 2)
/// 返回所有非孤立节点的 C_local 算术平均
fn clustering_coefficient(g: &Graph) -> f64 {
    let n = g.total_nodes();
    if n < 3 { return 0.0 }
    let mut sum = 0.0;
    let mut count = 0usize;
    for v in 0..n {
        let deg = g.degree(v);
        if deg < 2 { continue }
        // 邻居之间实际存在的边数
        let neighbors: Vec<usize> = g.adj[v].iter().copied().collect();
        let mut links = 0usize;
        for i in 0..neighbors.len() {
            for j in (i+1)..neighbors.len() {
                if g.adj[neighbors[i]].contains(&neighbors[j]) {
                    links += 1;
                }
            }
        }
        let possible = deg * (deg - 1) / 2;
        sum += links as f64 / possible as f64;
        count += 1;
    }
    if count == 0 { 0.0 } else { sum / count as f64 }
}

/// 度最高的 top N 节点
fn top_degree_nodes(g: &Graph, top_n: usize) -> Vec<(usize, usize)> {
    let mut pairs: Vec<(usize, usize)> = (0..g.total_nodes())
        .map(|i| (i, g.degree(i)))
        .collect();
    pairs.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
    pairs.into_iter().take(top_n).collect()
}

/// 介数中心性（Brandes 算法，O(VE) 每条边最短路径 DFS）
/// 对中等规模图（<5000 节点）足够快
fn betweenness_centrality(g: &Graph) -> Vec<f64> {
    let n = g.total_nodes();
    if n < 3 { return vec![0.0; n] }
    let mut cb = vec![0.0f64; n];
    // 无向图：Brandes 对每个 s 做 DFS
    for s in 0..n {
        let mut stack: Vec<usize> = Vec::new();
        let mut pred: Vec<Vec<usize>> = vec![vec![]; n];
        let mut sigma: Vec<f64> = vec![0.0; n];
        sigma[s] = 1.0;
        let mut dist: Vec<i32> = vec![-1; n];
        dist[s] = 0;
        let mut queue: Vec<usize> = vec![s];
        let mut qi = 0usize;
        while qi < queue.len() {
            let v = queue[qi]; qi += 1;
            stack.push(v);
            for &w in &g.adj[v] {
                if dist[w] < 0 {
                    queue.push(w);
                    dist[w] = dist[v] + 1;
                }
                if dist[w] == dist[v] + 1 {
                    sigma[w] += sigma[v];
                    pred[w].push(v);
                }
            }
        }
        let mut delta = vec![0.0f64; n];
        while let Some(w) = stack.pop() {
            for &v in &pred[w] {
                delta[v] += (sigma[v] / sigma[w]) * (1.0 + delta[w]);
            }
            if w != s { cb[w] += delta[w]; }
        }
    }
    // 无向图归一化：除以 2
    for v in &mut cb { *v *= 0.5; }
    cb
}

/// 桥接节点 = 介数中心性 Z-score 超过阈值的节点
fn find_bridges(g: &Graph, threshold: f64) -> Vec<usize> {
    let cb = betweenness_centrality(g);
    let n = cb.len();
    if n < 3 { return vec![] }
    let mean: f64 = cb.iter().sum::<f64>() / n as f64;
    let variance: f64 = cb.iter()
        .map(|x| (x - mean).powi(2))
        .sum::<f64>() / n as f64;
    let std_dev = variance.sqrt().max(1e-9);
    cb.iter()
        .enumerate()
        .filter(|(_, b)| (*b - mean) / std_dev > threshold)
        .map(|(i, _)| i)
        .collect()
}

// ============================================================
// 从 kv_store 读指定域 → 建图
// ============================================================

fn load_notes_from_store(conn: &Connection, domain_key: &str) -> Result<Vec<NoteLite>, String> {
    let value: String = conn
        .query_row(
            "SELECT value FROM kv_store WHERE key = ?1",
            params![domain_key],
            |row| row.get(0),
        )
        .map_err(|e| format!("kv_store 读 {} 失败: {}", domain_key, e))?;

    // 解析 JSON——复用与加密路径相同的解析逻辑（数组直取 / schema 对象取 notes/anchors）
    parse_notes_json(&value).map_err(|e| format!("域 {} 解析失败: {}", domain_key, e))
}

fn build_graph_from_notes(notes: &[NoteLite]) -> Graph {
    let mut graph = Graph::new(notes.iter().map(|n| n.id.clone()).collect());

    // 建 tag → note ids 倒排
    let mut tag_to_notes: HashMap<String, Vec<usize>> = HashMap::new();
    for (idx, note) in notes.iter().enumerate() {
        for tag in &note.tags {
            tag_to_notes.entry(tag.clone()).or_default().push(idx);
        }
    }

    // 1. tag-shared 边：同一标签关联的笔记两两相连
    //    用 HashSet 去重（多个共同标签只连一次）
    for (_, note_indices) in &tag_to_notes {
        if note_indices.len() < 2 { continue }
        for i in 0..note_indices.len() {
            for j in (i+1)..note_indices.len() {
                let a = &notes[note_indices[i]].id;
                let b = &notes[note_indices[j]].id;
                graph.add_edge(a, b);
            }
        }
    }

    // 2. 时间序列边：30 分钟内连续创建的笔记
    let mut sorted: Vec<usize> = (0..notes.len()).collect();
    sorted.sort_by_key(|&i| {
        notes[i].created_at.as_ref().map(|s| s.as_str()).unwrap_or("0")
    });
    for i in 0..sorted.len().saturating_sub(1) {
        let a = sorted[i];
        let b = sorted[i + 1];
        let ta = parse_timestamp_ms(notes[a].created_at.as_deref());
        let tb = parse_timestamp_ms(notes[b].created_at.as_deref());
        if ta > 0 && tb > 0 && (tb - ta) <= 1_800_000 {
            graph.add_edge(&notes[a].id, &notes[b].id);
        }
    }

    graph
}

fn parse_timestamp_ms(s: Option<&str>) -> i64 {
    match s {
        Some(t) => {
            // 先尝试纯数字（毫秒时间戳）
            if let Ok(n) = t.parse::<i64>() {
                return if n > 1_000_000_000_000 { n } else { n * 1000 };
            }
            // 再尝试 ISO 格式
            parse_iso_ms(t)
        }
        None => 0,
    }
}

// 极简 ISO → ms 解析，不依赖 chrono crate
fn parse_iso_ms(s: &str) -> i64 {
    // 格式: 2025-10-19T12:34:56.789Z 或 2025-10-19T12:34:56Z 或 2025-10-19 12:34:56
    // 防御：字节下标切片要求每个分界点都是合法 char boundary。非 ASCII 字符串（如
    // "2025年10月19日"）会让 s[5..7] 落在汉字字节中间 → "byte index N is not a char boundary"
    // panic（且本函数常在持 DB 锁的命令里被调，panic 会毒化全局锁）。先用 is_ascii() 把关，
    // ASCII 下每一字节都是边界，原切片逻辑安全；非 ASCII 直接回退 0（无法解析即视为无时间戳）。
    if !s.is_ascii() { return 0 }
    let bytes = s.as_bytes();
    if bytes.len() < 16 { return 0 }
    let y: i64 = s[0..4].parse().unwrap_or(0);
    let mo: i64 = s[5..7].parse().unwrap_or(0);
    let d: i64 = s[8..10].parse().unwrap_or(0);
    let mut h = 0i64;
    let mut mi = 0i64;
    let mut se = 0i64;
    let mut ms = 0i64;
    if bytes[11] == b'T' || bytes[11] == b' ' {
        h = s[12..14].parse().unwrap_or(0);
        if bytes.len() >= 16 {
            mi = s[15..17].parse().unwrap_or(0);
        }
        if bytes.len() >= 19 {
            se = s[18..20].parse().unwrap_or(0);
        }
        if bytes.len() >= 23 && bytes[20] == b'.' {
            ms = s[21..24].parse().unwrap_or(0);
        }
    }
    // Julian day → Unix epoch
    let (y2, m2) = if mo <= 2 { (y - 1, mo + 12) } else { (y, mo) };
    let a = y2 / 100;
    let b = 2 - a + a / 4;
    let jd = (36525 * (y2 + 4716) / 100) + (306001 * (m2 + 1) / 1000) + d as i64 + b - 1524;
    // JD 2440588 = 1970-01-01 UTC
    let days = jd - 2_440_588;
    days * 86_400_000 + h * 3_600_000 + mi * 60_000 + se * 1000 + ms
}

// ============================================================
// Tauri Command
// ============================================================

/// 拒绝把存储信封键当图域解析（密文无图结构）。
fn reject_envelope_domain(domain: &str) -> Result<(), String> {
    if domain == crate::storage::STORAGE_ENVELOPE_KEY {
        return Err("存储信封键不能作为图域解析（密文无图结构）".to_string());
    }
    Ok(())
}

#[tauri::command]
pub fn cmd_compute_graph_metrics(app: AppHandle, domain: String) -> Result<String, String> {
    // 纵深防御：信封键是密文单键而非图域。若 domain 恰为它，
    // possible_keys 第一项就会命中并把密文当 notes 解析。入口直接拒绝。
    reject_envelope_domain(&domain)?;
    let guard = crate::storage::get_conn(&app)?;
    let conn = crate::storage::conn_of(&guard)?;

    // 确定要搜索的 key：domain 本身 or schema:domain（兼容前端两种命名）
    let possible_keys = [
        domain.clone(),
        format!("schema:{}", domain),
        format!("kv:{}", domain),
    ];
    let mut domain_key: Option<String> = None;
    for key in &possible_keys {
        let exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM kv_store WHERE key = ?1",
                params![key],
                |r| r.get(0),
            )
            .unwrap_or(0);
        if exists > 0 {
            domain_key = Some(key.clone());
            break;
        }
    }
    let domain_key = domain_key.ok_or_else(|| {
        format!("kv_store 未找到域 {} (尝试了: {:?})", domain, possible_keys)
    })?;

    let notes = load_notes_from_store(conn, &domain_key)?;
    compute_metrics_json(&domain, &domain_key, &notes)
}

/// 图指标计算（从 notes 切片出发），明文路径与加密路径共用同一算法，杜绝漂移。
fn compute_metrics_json(domain: &str, domain_key: &str, notes: &[NoteLite]) -> Result<String, String> {
    let g = build_graph_from_notes(notes);

    let n = g.total_nodes();
    let e = g.total_edges();
    let density = if n > 1 {
        2.0 * e as f64 / (n as f64 * (n as f64 - 1.0))
    } else {
        0.0
    };
    let avg_degree = if n > 0 { 2.0 * e as f64 / n as f64 } else { 0.0 };
    let (clusters, cluster_sizes) = connected_components(&g);
    let cc = clustering_coefficient(&g);

    // Top 10 度节点
    let top_deg = top_degree_nodes(&g, 10);
    let top_deg_json: Vec<serde_json::Value> = top_deg.into_iter().map(|(idx, deg)| {
        serde_json::json!({
            "node_id": g.nodes[idx],
            "degree": deg,
        })
    }).collect();

    // 桥接节点（介数中心性 Z > 1.5）
    let bridges = find_bridges(&g, 1.5);
    let bridges_json: Vec<serde_json::Value> = bridges.into_iter().map(|idx| {
        serde_json::json!({ "node_id": g.nodes[idx] })
    }).collect();

    // 最大的 5 个连通分量（按大小降序）
    let mut sorted_sizes = cluster_sizes.clone();
    sorted_sizes.sort_by(|a, b| b.cmp(a));
    let largest_components: Vec<serde_json::Value> = sorted_sizes.iter().take(5).map(|s| {
        serde_json::json!({ "size": s })
    }).collect();

    let result = serde_json::json!({
        "domain": domain,
        "domain_key": domain_key,
        "encrypted": false,
        "total_nodes": n,
        "total_edges": e,
        "density": (density * 1000.0).round() / 1000.0,
        "avg_degree": (avg_degree * 100.0).round() / 100.0,
        "connected_components": clusters,
        "largest_components": largest_components,
        "clustering_coefficient": (cc * 1000.0).round() / 1000.0,
        "top_degree_nodes": top_deg_json,
        "bridge_nodes": bridges_json,
    });

    serde_json::to_string(&result).map_err(|e| e.to_string())
}

// ============================================================
// B2 · 加密态图指标（不落盘明文）
// ------------------------------------------------------------
// 加密态下 schema:notes 明文域不存在（已归入信封密文）。这里解密到内存，
// 从 schema 的 notes/anchors 域解析出 NoteLite，复用同一 compute_metrics_json。
// `passphrase`：Some 非空 → primary；None/空 → device 兜底（锁定态）。
// ============================================================

#[tauri::command]
pub fn cmd_encrypted_graph_metrics(
    app: AppHandle,
    domain: String,
    passphrase: Option<String>,
) -> Result<String, String> {
    reject_envelope_domain(&domain)?;
    let schema = crate::encrypted_view::decrypted_schema_json(&app, passphrase.as_deref())?;
    // 支持 domain 直接为 notes/anchors，或 schema:notes 形式
    let bare = domain.strip_prefix("schema:").unwrap_or(&domain);
    let raw = crate::encrypted_view::domain_value(&schema, bare)
        .ok_or_else(|| format!("解密后的 schema 未找到域 {}", bare))?;

    // 复用与明文路径相同的 JSON→NoteLite 解析逻辑（抽出为纯函数避免复制）
    let notes = parse_notes_json(&raw)?;
    compute_metrics_json(&domain, &format!("schema:{}", bare), &notes)
}

/// 把域 JSON 解析为 NoteLite 列表（数组直取 / schema 对象取 notes/anchors/entries）。
/// 由 load_notes_from_store 与本命令共用。
fn parse_notes_json(value: &str) -> Result<Vec<NoteLite>, String> {
    let val: serde_json::Value = serde_json::from_str(value).map_err(|e| e.to_string())?;
    let arr: Vec<NoteLite> = if let Some(arr) = val.as_array() {
        arr.iter()
            .filter_map(|v| serde_json::from_value::<NoteLite>(v.clone()).ok())
            .filter(|n| n.deleted_at.is_none())
            .collect()
    } else if let Some(obj) = val.as_object() {
        let mut all = Vec::new();
        for key in ["notes", "anchors", "entries"] {
            if let Some(arr) = obj.get(key).and_then(|v| v.as_array()) {
                for v in arr {
                    if let Ok(n) = serde_json::from_value::<NoteLite>(v.clone()) {
                        if n.deleted_at.is_none() { all.push(n); }
                    }
                }
            }
        }
        if all.is_empty() {
            return Err(format!("域值未找到 notes/anchors/entries 数组"));
        }
        all
    } else {
        return Err("域值不是 JSON 对象或数组".to_string());
    };
    Ok(arr)
}

// ============================================================
// 单元测试（脱离 Tauri，直接调用纯函数）
// ============================================================

#[cfg(test)]
mod tests {
    use super::*;

    fn make_notes(ids: &[&str], tags_per_note: &[&[&str]]) -> Vec<NoteLite> {
        ids.iter().zip(tags_per_note.iter()).map(|(id, tags)| NoteLite {
            id: id.to_string(),
            tags: tags.iter().map(|s| s.to_string()).collect(),
            title: None,
            created_at: None,
            deleted_at: None,
        }).collect()
    }

    #[test]
    fn envelope_key_is_rejected_as_graph_domain() {
        let err = reject_envelope_domain(crate::storage::STORAGE_ENVELOPE_KEY).unwrap_err();
        assert!(err.contains("存储信封键不能作为图域解析"));
        assert!(reject_envelope_domain("schema:notes").is_ok());
        assert!(reject_envelope_domain("note").is_ok());
    }

    #[test]
    fn union_find_basic() {
        let mut d = DSU::new(5);
        d.union(0, 1);
        d.union(1, 2);
        d.union(3, 4);
        assert_eq!(d.find(0), d.find(2));
        assert_ne!(d.find(0), d.find(3));
        assert_eq!(d.find(3), d.find(4));
    }

    #[test]
    fn connected_components_full_graph() {
        let notes = make_notes(&["a", "b", "c"], &[&["x"], &["x"], &["x"]]);
        let g = build_graph_from_notes(&notes);
        let (clusters, sizes) = connected_components(&g);
        assert_eq!(clusters, 1);
        assert_eq!(sizes.iter().sum::<usize>(), 3);
    }

    #[test]
    fn connected_components_two_clusters() {
        let notes = make_notes(
            &["a", "b", "c", "d"],
            &[&["x"], &["x"], &["y"], &["y"]],
        );
        let g = build_graph_from_notes(&notes);
        let (clusters, _) = connected_components(&g);
        assert_eq!(clusters, 2);
    }

    #[test]
    fn density_formula() {
        let mut g = Graph::new(vec!["a".into(), "b".into(), "c".into()]);
        g.add_edge("a", "b");
        g.add_edge("b", "c");
        // 3 节点 2 边 → density = 2*2 / (3*2) = 0.666
        let d = 2.0 * g.total_edges() as f64 / (g.total_nodes() as f64 * (g.total_nodes() as f64 - 1.0));
        assert!((d - 2.0 / 3.0).abs() < 0.001);
    }

    #[test]
    fn clustering_coefficient_triangle() {
        // 三角形 a-b, b-c, a-c → 每个节点都 C=1.0
        let mut g = Graph::new(vec!["a".into(), "b".into(), "c".into()]);
        g.add_edge("a", "b");
        g.add_edge("b", "c");
        g.add_edge("a", "c");
        let cc = clustering_coefficient(&g);
        assert!((cc - 1.0).abs() < 0.01);
    }

    #[test]
    fn clustering_coefficient_star() {
        // 星型: 中心 a 连 b,c,d → 叶子节点不互相连 → 总 CC = 0
        let mut g = Graph::new(vec!["a".into(), "b".into(), "c".into(), "d".into()]);
        g.add_edge("a", "b");
        g.add_edge("a", "c");
        g.add_edge("a", "d");
        let cc = clustering_coefficient(&g);
        assert!((cc - 0.0).abs() < 0.01);
    }

    #[test]
    fn test_top_degree_nodes() {
        let mut g = Graph::new(vec!["a".into(), "b".into(), "c".into(), "d".into()]);
        g.add_edge("a", "b");
        g.add_edge("a", "c");
        g.add_edge("a", "d");
        let top = super::top_degree_nodes(&g, 2);
        assert_eq!(top[0].1, 3);  // a 度=3
        assert!(top[0].1 >= top[1].1);
    }

    #[test]
    fn betweenness_star_center_is_bridge() {
        // 星型：中心 a 的介数最高（所有最短路径都经过它）
        let mut g = Graph::new(vec!["a".into(), "b".into(), "c".into(), "d".into(), "e".into()]);
        g.add_edge("a", "b");
        g.add_edge("a", "c");
        g.add_edge("a", "d");
        g.add_edge("a", "e");
        let cb = betweenness_centrality(&g);
        // 中心 a 介数应显著高于叶子
        assert!(cb[0] > cb[1]);
        assert!(cb[0] > cb[2]);
    }

    #[test]
    fn parse_iso_ms_basic() {
        // ISO 格式：2025-10-19T12:34:56.789Z
        let ms = parse_iso_ms("2025-10-19T12:34:56.789Z");
        assert!(ms > 0, "ISO 解析应返回正毫秒");
        // 纯毫秒时间戳（走 parse_timestamp_ms 而非 parse_iso_ms）
        let ms2 = parse_timestamp_ms(Some("1760888096000"));
        assert!(ms2 > 0);
        // ISO 走完整路径
        let ms3 = parse_timestamp_ms(Some("2025-10-19T12:34:56.789Z"));
        assert!(ms3 > 0);
    }
}
