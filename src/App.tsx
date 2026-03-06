import { useState, useEffect, useRef, useCallback } from "react";

const VLANS = [
  { id: 10, name: "读者区", color: "#22d3ee", bg: "#083344" },
  { id: 20, name: "馆员办公", color: "#f59e0b", bg: "#3b1e00" },
  { id: 30, name: "服务器区", color: "#a78bfa", bg: "#2e1065" },
  { id: 40, name: "无线AP", color: "#34d399", bg: "#022c22" },
  { id: 99, name: "管理网络", color: "#f87171", bg: "#3b0000" },
];

const DEVICES = {
  internet: { id: "internet", label: "互联网", icon: "🌐", x: 500, y: 38, type: "cloud" },
  fw: {
    id: "fw", label: "出口路由器\nAR2220", icon: "🔥", x: 500, y: 115, type: "firewall",
    config: `# 出口路由器 AR2220 (华为 VRP)
<Huawei> system-view
[Huawei] sysname GW-AR2220

# WAN 口接 ISP
[GW-AR2220] interface GigabitEthernet 0/0/0
[GW-AR2220-GE0/0/0] ip address 203.0.113.1 255.255.255.252
[GW-AR2220-GE0/0/0] quit

# LAN 口接核心交换机
[GW-AR2220] interface GigabitEthernet 0/0/1
[GW-AR2220-GE0/0/1] ip address 192.168.1.1 255.255.255.252
[GW-AR2220-GE0/0/1] quit

# 默认路由 + 内网回程路由
[GW-AR2220] ip route-static 0.0.0.0 0.0.0.0 203.0.113.2
[GW-AR2220] ip route-static 192.168.10.0 255.255.255.0 192.168.1.2
[GW-AR2220] ip route-static 192.168.20.0 255.255.255.0 192.168.1.2
[GW-AR2220] ip route-static 192.168.30.0 255.255.255.0 192.168.1.2

# ACL 2000 定义内网流量（用于 NAT）
[GW-AR2220] acl number 2000
[GW-AR2220-acl-basic-2000] rule 5 permit source 192.168.0.0 0.0.255.255
[GW-AR2220-acl-basic-2000] quit

# NAT Outbound（PAT 地址转换）
[GW-AR2220] interface GigabitEthernet 0/0/0
[GW-AR2220-GE0/0/0] nat outbound 2000
[GW-AR2220-GE0/0/0] quit

# ACL 3001 安全策略
[GW-AR2220] acl number 3001
[GW-AR2220-acl-adv-3001] rule 5 deny ip source 192.168.10.0 0.0.0.255 destination 192.168.20.0 0.0.0.255
[GW-AR2220-acl-adv-3001] rule 100 permit ip
[GW-AR2220-acl-adv-3001] quit

# 验证
[GW-AR2220] display nat outbound
[GW-AR2220] display ip routing-table`
  },
  core: {
    id: "core", label: "核心交换机\nS5700", icon: "⬡", x: 500, y: 210, type: "core-switch",
    config: `# 核心交换机 S5700 (华为 VRP)
<Huawei> system-view
[Huawei] sysname Core-SW

# 创建所有 VLAN
[Core-SW] vlan batch 10 20 30 40 99

# 配置 SVI 网关 + DHCP 中继
[Core-SW] interface Vlanif 10
[Core-SW-Vlanif10] ip address 192.168.10.1 255.255.255.0
[Core-SW-Vlanif10] dhcp select relay
[Core-SW-Vlanif10] dhcp relay server-ip 192.168.30.10
[Core-SW-Vlanif10] quit

[Core-SW] interface Vlanif 20
[Core-SW-Vlanif20] ip address 192.168.20.1 255.255.255.0
[Core-SW-Vlanif20] dhcp select relay
[Core-SW-Vlanif20] dhcp relay server-ip 192.168.30.10
[Core-SW-Vlanif20] quit

[Core-SW] interface Vlanif 30
[Core-SW-Vlanif30] ip address 192.168.30.1 255.255.255.0
[Core-SW-Vlanif30] quit

[Core-SW] interface Vlanif 40
[Core-SW-Vlanif40] ip address 192.168.40.1 255.255.255.0
[Core-SW-Vlanif40] dhcp select relay
[Core-SW-Vlanif40] dhcp relay server-ip 192.168.30.10
[Core-SW-Vlanif40] quit

[Core-SW] interface Vlanif 99
[Core-SW-Vlanif99] ip address 192.168.99.1 255.255.255.0
[Core-SW-Vlanif99] quit

# 开启三层路由
[Core-SW] ip routing-enable

# STP 根桥
[Core-SW] stp enable
[Core-SW] stp mode rstp
[Core-SW] stp priority 4096

# ACL 3001 读者隔离
[Core-SW] acl number 3001
[Core-SW-acl-adv-3001] rule 5 deny ip source 192.168.10.0 0.0.0.255 destination 192.168.20.0 0.0.0.255
[Core-SW-acl-adv-3001] rule 10 deny ip source 192.168.10.0 0.0.0.255 destination 192.168.99.0 0.0.0.255
[Core-SW-acl-adv-3001] rule 100 permit ip
[Core-SW-acl-adv-3001] quit

[Core-SW] interface Vlanif 10
[Core-SW-Vlanif10] traffic-filter inbound acl 3001
[Core-SW-Vlanif10] quit

# 验证
[Core-SW] display vlan
[Core-SW] display ip interface brief
[Core-SW] display acl 3001`
  },
  dist1: {
    id: "dist1", label: "汇聚SW1\n(读者/无线)", icon: "▣", x: 260, y: 320, type: "dist-switch",
    config: `# 汇聚交换机 Dist-SW1 S3700 (读者/无线侧)
<Huawei> system-view
[Huawei] sysname Dist-SW1
[Dist-SW1] vlan batch 10 40 99

# 上行口接核心交换机
[Dist-SW1] interface GigabitEthernet 0/0/1
[Dist-SW1-GE0/0/1] port link-type trunk
[Dist-SW1-GE0/0/1] port trunk allow-pass vlan 10 40 99
[Dist-SW1-GE0/0/1] quit

# 下行接 Acc-SW1（阅览室）
[Dist-SW1] interface GigabitEthernet 0/0/2
[Dist-SW1-GE0/0/2] port link-type trunk
[Dist-SW1-GE0/0/2] port trunk allow-pass vlan 10 99
[Dist-SW1-GE0/0/2] quit

# 下行接 Acc-SW2（借阅台）
[Dist-SW1] interface GigabitEthernet 0/0/3
[Dist-SW1-GE0/0/3] port link-type trunk
[Dist-SW1-GE0/0/3] port trunk allow-pass vlan 10 99
[Dist-SW1-GE0/0/3] quit

# 下行接无线控制器 AC6005
[Dist-SW1] interface GigabitEthernet 0/0/4
[Dist-SW1-GE0/0/4] port link-type trunk
[Dist-SW1-GE0/0/4] port trunk allow-pass vlan 10 40 99
[Dist-SW1-GE0/0/4] quit

[Dist-SW1] stp enable
[Dist-SW1] stp mode rstp
[Dist-SW1] stp priority 8192

[Dist-SW1] display port vlan`
  },
  dist2: {
    id: "dist2", label: "汇聚SW2\n(馆员/服务器)", icon: "▣", x: 740, y: 320, type: "dist-switch",
    config: `# 汇聚交换机 Dist-SW2 S3700 (馆员/服务器侧)
<Huawei> system-view
[Huawei] sysname Dist-SW2
[Dist-SW2] vlan batch 20 30 99

[Dist-SW2] interface GigabitEthernet 0/0/1
[Dist-SW2-GE0/0/1] port link-type trunk
[Dist-SW2-GE0/0/1] port trunk allow-pass vlan 20 30 99
[Dist-SW2-GE0/0/1] quit

[Dist-SW2] interface GigabitEthernet 0/0/2
[Dist-SW2-GE0/0/2] port link-type trunk
[Dist-SW2-GE0/0/2] port trunk allow-pass vlan 20 99
[Dist-SW2-GE0/0/2] quit

[Dist-SW2] interface GigabitEthernet 0/0/3
[Dist-SW2-GE0/0/3] port link-type trunk
[Dist-SW2-GE0/0/3] port trunk allow-pass vlan 30 99
[Dist-SW2-GE0/0/3] quit

[Dist-SW2] stp enable
[Dist-SW2] stp mode rstp
[Dist-SW2] stp priority 8192`
  },
  acc1: {
    id: "acc1", label: "接入SW1\n(阅览室)", icon: "□", x: 120, y: 430, type: "access-switch",
    config: `# 接入交换机 Acc-SW1 S3700 (阅览室)
<Huawei> system-view
[Huawei] sysname Acc-SW1
[Acc-SW1] vlan batch 10 99

# 上行 Trunk 口
[Acc-SW1] interface GigabitEthernet 0/0/1
[Acc-SW1-GE0/0/1] port link-type trunk
[Acc-SW1-GE0/0/1] port trunk allow-pass vlan 10 99
[Acc-SW1-GE0/0/1] quit

# 读者接入端口批量配置
[Acc-SW1] port-group group-member Ethernet 0/0/1 to Ethernet 0/0/20
[Acc-SW1-port-group] port link-type access
[Acc-SW1-port-group] port default vlan 10
[Acc-SW1-port-group] stp edged-port enable
[Acc-SW1-port-group] storm-control broadcast min-rate 1000 max-rate 2000
[Acc-SW1-port-group] storm-control enable
[Acc-SW1-port-group] quit

[Acc-SW1] stp enable
[Acc-SW1] stp mode rstp
[Acc-SW1] display port vlan`
  },
  acc2: {
    id: "acc2", label: "接入SW2\n(借阅台)", icon: "□", x: 310, y: 430, type: "access-switch",
    config: `# 接入交换机 Acc-SW2 S3700 (借阅台)
<Huawei> system-view
[Huawei] sysname Acc-SW2
[Acc-SW2] vlan batch 10 99

[Acc-SW2] interface GigabitEthernet 0/0/1
[Acc-SW2-GE0/0/1] port link-type trunk
[Acc-SW2-GE0/0/1] port trunk allow-pass vlan 10 99
[Acc-SW2-GE0/0/1] quit

[Acc-SW2] port-group group-member Ethernet 0/0/1 to Ethernet 0/0/12
[Acc-SW2-port-group] port link-type access
[Acc-SW2-port-group] port default vlan 10
[Acc-SW2-port-group] stp edged-port enable
[Acc-SW2-port-group] quit

[Acc-SW2] stp enable
[Acc-SW2] stp mode rstp`
  },
  acc3: {
    id: "acc3", label: "接入SW3\n(办公室)", icon: "□", x: 680, y: 430, type: "access-switch",
    config: `# 接入交换机 Acc-SW3 S3700 (馆员办公室)
<Huawei> system-view
[Huawei] sysname Acc-SW3
[Acc-SW3] vlan batch 20 99

[Acc-SW3] interface GigabitEthernet 0/0/1
[Acc-SW3-GE0/0/1] port link-type trunk
[Acc-SW3-GE0/0/1] port trunk allow-pass vlan 20 99
[Acc-SW3-GE0/0/1] quit

[Acc-SW3] port-group group-member Ethernet 0/0/1 to Ethernet 0/0/12
[Acc-SW3-port-group] port link-type access
[Acc-SW3-port-group] port default vlan 20
[Acc-SW3-port-group] stp edged-port enable
[Acc-SW3-port-group] quit

# 馆员 → 服务器访问策略（应用在 Core-SW Vlanif20）
# acl number 3002
# rule 5 permit ip source 192.168.20.0 0.0.0.255 destination 192.168.30.0 0.0.0.255
# rule 10 deny ip source 192.168.20.0 0.0.0.255 destination 192.168.10.0 0.0.0.255

[Acc-SW3] stp enable
[Acc-SW3] stp mode rstp`
  },
  serversw: {
    id: "serversw", label: "服务器SW\nSrv-SW", icon: "▦", x: 890, y: 430, type: "server-switch",
    config: `# 服务器交换机 Srv-SW S3700
<Huawei> system-view
[Huawei] sysname Srv-SW
[Srv-SW] vlan batch 30 99

[Srv-SW] interface GigabitEthernet 0/0/1
[Srv-SW-GE0/0/1] port link-type trunk
[Srv-SW-GE0/0/1] port trunk allow-pass vlan 30 99
[Srv-SW-GE0/0/1] quit

# DHCP+DNS 服务器接口
[Srv-SW] interface Ethernet 0/0/1
[Srv-SW-Eth0/0/1] port link-type access
[Srv-SW-Eth0/0/1] port default vlan 30
[Srv-SW-Eth0/0/1] quit

# OPAC Web 服务器接口
[Srv-SW] interface Ethernet 0/0/2
[Srv-SW-Eth0/0/2] port link-type access
[Srv-SW-Eth0/0/2] port default vlan 30
[Srv-SW-Eth0/0/2] quit

# FTP 资源库服务器接口
[Srv-SW] interface Ethernet 0/0/3
[Srv-SW-Eth0/0/3] port link-type access
[Srv-SW-Eth0/0/3] port default vlan 30
[Srv-SW-Eth0/0/3] quit`
  },
  wlc: {
    id: "wlc", label: "无线控制器\nAC6005", icon: "📡", x: 180, y: 545, type: "wireless",
    config: `# 无线控制器 AC6005 (华为 VRP)
<Huawei> system-view
[Huawei] sysname AC6005

# 上行 Trunk 口
[AC6005] interface GigabitEthernet 0/0/1
[AC6005-GE0/0/1] port link-type trunk
[AC6005-GE0/0/1] port trunk allow-pass vlan 10 40 99
[AC6005-GE0/0/1] quit

# 创建 AP 组
[AC6005] wlan
[AC6005-wlan-view] ap-group name library-aps

# SSID 模板：读者（Library-Public）
[AC6005-wlan-view] ssid-profile name Library-Public
[AC6005-wlan-ssid-prof-Library-Public] ssid Library-Public
[AC6005-wlan-ssid-prof-Library-Public] quit

# 安全模板：读者 WPA2-PSK
[AC6005-wlan-view] security-profile name sec-public
[AC6005-wlan-sec-prof-sec-public] security wpa2 psk pass-phrase LibGuest2026 aes
[AC6005-wlan-sec-prof-sec-public] quit

# SSID 模板：馆员（Library-Staff）
[AC6005-wlan-view] ssid-profile name Library-Staff
[AC6005-wlan-ssid-prof-Library-Staff] ssid Library-Staff
[AC6005-wlan-ssid-prof-Library-Staff] quit

# VAP 模板：读者绑定 VLAN10
[AC6005-wlan-view] vap-profile name vap-readers
[AC6005-wlan-vap-prof-vap-readers] forward-mode tunnel
[AC6005-wlan-vap-prof-vap-readers] service-vlan vlan-id 10
[AC6005-wlan-vap-prof-vap-readers] ssid-profile Library-Public
[AC6005-wlan-vap-prof-vap-readers] security-profile sec-public
[AC6005-wlan-vap-prof-vap-readers] quit

# AP 免认证上线
[AC6005-wlan-view] ap auth-mode no-auth
[AC6005-wlan-view] quit

# 验证
[AC6005] display ap all
[AC6005] display vap all`
  },
  ap1: { id: "ap1", label: "AP-1\n一楼大厅", icon: "◎", x: 80, y: 640, type: "ap" },
  ap2: { id: "ap2", label: "AP-2\n二楼阅览", icon: "◎", x: 190, y: 640, type: "ap" },
  ap3: { id: "ap3", label: "AP-3\n三楼自习", icon: "◎", x: 300, y: 640, type: "ap" },
  dhcpdns: {
    id: "dhcpdns", label: "DHCP+DNS\n.30.10", icon: "🖥", x: 810, y: 545, type: "server",
    config: `# DHCP+DNS 服务器 (eNSP Server, IP: 192.168.30.10)
# 在 eNSP 中双击 Server → 服务器信息 标签页配置

静态 IP 设置：
  IP 地址  : 192.168.30.10
  子网掩码 : 255.255.255.0
  网关     : 192.168.30.1

DHCP 服务（Server → DHCP 标签）：
  地址池1 - 读者区 VLAN10：
    起始IP : 192.168.10.21
    结束IP : 192.168.10.200
    掩码   : 255.255.255.0
    网关   : 192.168.10.1
    DNS    : 192.168.30.10
    租约   : 8小时

  地址池2 - 馆员区 VLAN20：
    起始IP : 192.168.20.21
    结束IP : 192.168.20.100
    掩码   : 255.255.255.0
    网关   : 192.168.20.1
    DNS    : 192.168.30.10

  地址池3 - 无线区 VLAN40：
    起始IP : 192.168.40.21
    结束IP : 192.168.40.150
    掩码   : 255.255.255.0
    网关   : 192.168.40.1

DNS 服务（Server → DNS 标签）：
  library.local        → 192.168.30.11
  opac.library.local   → 192.168.30.11
  ftp.library.local    → 192.168.30.12`
  },
  web: {
    id: "web", label: "OPAC Web\n.30.11", icon: "🌐", x: 910, y: 545, type: "server",
    config: `# OPAC Web 服务器 (eNSP Server, IP: 192.168.30.11)
# 在 eNSP 中双击 Server → 服务器信息 标签页配置

静态 IP 设置：
  IP 地址  : 192.168.30.11
  子网掩码 : 255.255.255.0
  网关     : 192.168.30.1

开启 HTTP 服务：
  Server → HTTPServer 标签
  → 勾选「启动」
  → 文件根目录使用默认或自定义

访问验证：
  读者PC 浏览器输入：
    http://192.168.30.11
    http://library.local（需 DNS 正常）
  预期结果：返回网页内容，状态 200 OK

访问控制：
  仅允许 192.168.10.0/24（读者）
  和    192.168.20.0/24（馆员）访问
  外网访问由防火墙 AR2220 阻断`
  },
  ftp: {
    id: "ftp", label: "FTP 资源库\n.30.12", icon: "💾", x: 1010, y: 545, type: "server",
    config: `# FTP 资源库服务器 (eNSP Server, IP: 192.168.30.12)
# 在 eNSP 中双击 Server → 服务器信息 标签页配置

静态 IP 设置：
  IP 地址  : 192.168.30.12
  子网掩码 : 255.255.255.0
  网关     : 192.168.30.1

开启 FTP 服务：
  Server → FtpServer 标签
  → 勾选「启动」
  → 设置共享文件目录
  → 用户名 : ftpuser
  → 密码   : Library2026
  → 权限   : 只读（Read Only）

访问验证：
  读者PC 命令行输入：
    ftp 192.168.30.12
  或浏览器输入：
    ftp://ftp.library.local
  预期：列出文件目录，可下载文件`
  },
  reader1: { id: "reader1", label: "读者PC", icon: "💻", x: 80, y: 540, type: "endpoint" },
  reader2: { id: "reader2", label: "读者手机\n(无线)", icon: "📱", x: 310, y: 710, type: "endpoint" },
  staff1: { id: "staff1", label: "馆员PC", icon: "🖥", x: 620, y: 540, type: "endpoint" },
};

const LINKS = [
  { from: "internet", to: "fw", color: "#475569" },
  { from: "fw", to: "core", color: "#94a3b8" },
  { from: "core", to: "dist1", color: "#22d3ee" },
  { from: "core", to: "dist2", color: "#f59e0b" },
  { from: "dist1", to: "acc1", color: "#22d3ee" },
  { from: "dist1", to: "acc2", color: "#22d3ee" },
  { from: "dist1", to: "wlc", color: "#34d399" },
  { from: "dist2", to: "acc3", color: "#f59e0b" },
  { from: "dist2", to: "serversw", color: "#a78bfa" },
  { from: "wlc", to: "ap1", color: "#34d399" },
  { from: "wlc", to: "ap2", color: "#34d399" },
  { from: "wlc", to: "ap3", color: "#34d399" },
  { from: "serversw", to: "dhcpdns", color: "#a78bfa" },
  { from: "serversw", to: "web", color: "#a78bfa" },
  { from: "serversw", to: "ftp", color: "#a78bfa" },
  { from: "acc1", to: "reader1", color: "#22d3ee" },
  { from: "acc3", to: "staff1", color: "#f59e0b" },
  { from: "ap2", to: "reader2", color: "#34d399", wireless: true },
];

const SCENARIOS = [
  { id: "dhcp", label: "📋 DHCP分配IP", color: "#22d3ee", path: ["reader1","acc1","dist1","core","dist2","serversw","dhcpdns"], result: "✅ 读者PC 获得 IP: 192.168.10.45\n网关: 192.168.10.1 | DNS: 192.168.30.10\n租约: 8小时" },
  { id: "opac", label: "📚 OPAC图书检索", color: "#22d3ee", path: ["reader1","acc1","dist1","core","dist2","serversw","web"], result: "✅ HTTPS连接成功\nhttps://opac.library.local → 200 OK\n响应时间: 11ms" },
  { id: "ftp", label: "📥 电子资源下载", color: "#22d3ee", path: ["reader1","acc1","dist1","core","dist2","serversw","ftp"], result: "✅ FTP连接建立 (PASV模式)\n文件: academic_2024.pdf\n速率: 45 Mbps" },
  { id: "internet", label: "🌍 NAT上网", color: "#94a3b8", path: ["reader1","acc1","dist1","core","fw","internet"], result: "✅ NAT转换成功\n192.168.10.45 → 203.0.113.1\n目标: www.cnki.net" },
  { id: "acl", label: "🚫 ACL隔离测试", color: "#f87171", path: ["reader1","acc1","dist1","core"], blocked: true, result: "🚫 访问被ACL拒绝!\n源: 192.168.10.45 → 目标: 192.168.20.x\n规则: deny ip 192.168.10.0/24 192.168.20.0/24\n✅ 读者/馆员隔离验证通过" },
  { id: "wireless", label: "📶 无线漫游", color: "#34d399", path: ["reader2","ap2","wlc","dist1","core","dist2","serversw","web"], result: "✅ 关联AP-2 (5GHz 信道36)\nSSID: Library-Public | IP: 192.168.10.67\n漫游至AP-3: 无中断切换" },
  { id: "staff", label: "👩‍💼 馆员管理", color: "#f59e0b", path: ["staff1","acc3","dist2","serversw","web"], result: "✅ 馆员访问管理后台\nVLAN20 → VLAN30 (已授权)\nhttps://library.local/admin → 200 OK" },
];

function getDevColor(type) {
  return { "core-switch":"#7c3aed","dist-switch":"#1d4ed8","access-switch":"#0e7490","server-switch":"#6d28d9",server:"#581c87",firewall:"#991b1b",wireless:"#065f46",ap:"#065f46",endpoint:"#1e293b",cloud:"#0f172a" }[type] || "#1e293b";
}

export default function App() {
  const [selected, setSelected] = useState(null);
  const [scenario, setScenario] = useState(null);
  const [step, setStep] = useState(-1);
  const [done, setDone] = useState(false);
  const [tab, setTab] = useState("topology");
  const timerRef = useRef(null);

  const run = useCallback((sc) => {
    if (timerRef.current) clearInterval(timerRef.current);
    setScenario(sc); setStep(0); setDone(false);
    let s = 0;
    timerRef.current = setInterval(() => {
      s++;
      setStep(s);
      if (s >= sc.path.length - 1) { clearInterval(timerRef.current); setDone(true); }
    }, 430);
  }, []);

  useEffect(() => () => timerRef.current && clearInterval(timerRef.current), []);

  const pathActive = (a, b) => {
    if (!scenario || step < 0) return false;
    for (let i = 0; i < Math.min(step, scenario.path.length - 1); i++)
      if ((scenario.path[i]===a && scenario.path[i+1]===b)||(scenario.path[i]===b && scenario.path[i+1]===a)) return true;
    return false;
  };
  const nodeActive = (id) => scenario && step >= 0 && scenario.path.slice(0, step+1).includes(id);

  const selDev = selected ? DEVICES[selected] : null;

  return (
    <div style={{fontFamily:"'IBM Plex Mono',monospace",background:"#02060d",minHeight:"100vh",color:"#e2e8f0",display:"flex",flexDirection:"column"}}>
      {/* Header */}
      <div style={{background:"linear-gradient(90deg,#0f172a,#1a1040)",borderBottom:"1px solid #1e3a5f",padding:"10px 20px",display:"flex",alignItems:"center",gap:12}}>
        <div style={{fontSize:18,fontWeight:900,color:"#38bdf8",letterSpacing:2}}>📚 LIBNET-SIM</div>
        <div style={{fontSize:10,color:"#334155"}}>重庆移通学院 · 图书馆网络方案仿真 · eNSP华为版 · 2026届毕业设计</div>
        <div style={{marginLeft:"auto",display:"flex",gap:6}}>
          {[["topology","🗺 拓扑图"],["scenarios","⚡ 仿真场景"]].map(([t,l])=>(
            <button key={t} onClick={()=>setTab(t)} style={{padding:"3px 12px",borderRadius:3,border:"1px solid",borderColor:tab===t?"#38bdf8":"#1e3a5f",background:tab===t?"#0c2a3f":"transparent",color:tab===t?"#38bdf8":"#64748b",cursor:"pointer",fontSize:10,fontFamily:"inherit"}}>{l}</button>
          ))}
        </div>
      </div>

      {/* VLAN Legend */}
      <div style={{display:"flex",gap:6,padding:"6px 16px",background:"#030810",borderBottom:"1px solid #0f2030",flexWrap:"wrap",alignItems:"center"}}>
        {VLANS.map(v=>(
          <div key={v.id} style={{display:"flex",alignItems:"center",gap:4,background:v.bg,border:`1px solid ${v.color}`,borderRadius:3,padding:"2px 7px",fontSize:9}}>
            <div style={{width:7,height:7,borderRadius:"50%",background:v.color}}/>
            <span style={{color:v.color}}>VLAN{v.id}</span>
            <span style={{color:"#94a3b8"}}>{v.name}</span>
          </div>
        ))}
        <div style={{marginLeft:"auto",fontSize:9,color:"#1e3a5f"}}>点击设备查看配置 | 点击场景运行仿真</div>
      </div>

      <div style={{display:"flex",flex:1,overflow:"hidden"}}>
        {/* Main area */}
        <div style={{flex:1,overflow:"auto"}}>
          {tab==="topology" ? (
            <svg viewBox="0 0 1100 760" style={{width:"100%",maxHeight:"calc(100vh - 100px)"}}>
              <defs>
                <filter id="glow"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
                <filter id="glow2"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
                <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path d="M40 0 L0 0 0 40" fill="none" stroke="#0a1420" strokeWidth="0.5"/>
                </pattern>
              </defs>
              <rect width="1100" height="760" fill="#02060d"/>
              <rect width="1100" height="760" fill="url(#grid)"/>
              {/* Layer bands */}
              {[[20,75,"互联网边界","#140303"],[95,85,"核心层 Core","#0d0420"],[195,90,"汇聚层 Distribution","#040e20"],[300,90,"接入层 Access","#030c1a"],[410,340,"终端 / 无线 / 服务器","#020810"]].map(([y,h,lbl,bg])=>(
                <g key={y}><rect x={8} y={y} width={1084} height={h} rx={3} fill={bg}/><text x={16} y={y+13} fontSize={9} fill="#1a3050" fontFamily="inherit">{lbl}</text></g>
              ))}
              {/* Links */}
              {LINKS.map((lk,i)=>{
                const f=DEVICES[lk.from],t=DEVICES[lk.to];
                if(!f||!t) return null;
                const act=pathActive(lk.from,lk.to);
                const blk=act&&scenario?.blocked;
                const col=act?(blk?"#f87171":scenario.color):lk.color;
                return (
                  <g key={i}>
                    <line x1={f.x} y1={f.y} x2={t.x} y2={t.y} stroke={col} strokeWidth={act?3:1.5} strokeDasharray={lk.wireless?"5,5":"none"} opacity={act?1:0.35} filter={act?"url(#glow)":undefined}/>
                    {act&&!blk&&(
                      <circle r={5} fill={scenario.color} filter="url(#glow2)">
                        <animateMotion dur="0.45s" repeatCount="indefinite" path={`M${f.x},${f.y} L${t.x},${t.y}`}/>
                      </circle>
                    )}
                  </g>
                );
              })}
              {/* Nodes */}
              {Object.values(DEVICES).map(dev=>{
                const act=nodeActive(dev.id);
                const sel=selected===dev.id;
                const blk=act&&scenario?.blocked&&dev.id===scenario.path[scenario.path.length-1];
                const bc=sel?"#38bdf8":act?(blk?"#f87171":scenario?.color||"#38bdf8"):"#1e3a5f";
                const r=dev.type==="core-switch"?30:["dist-switch","server-switch"].includes(dev.type)?24:["access-switch","firewall"].includes(dev.type)?20:17;
                return (
                  <g key={dev.id} style={{cursor:dev.config?"pointer":"default"}} onClick={()=>dev.config&&setSelected(sel?null:dev.id)}>
                    {(sel||act)&&<circle cx={dev.x} cy={dev.y} r={r+8} fill="none" stroke={bc} strokeWidth={1.5} opacity={0.35} filter="url(#glow)"/>}
                    <circle cx={dev.x} cy={dev.y} r={r} fill={act?"#0a1628":getDevColor(dev.type)} stroke={bc} strokeWidth={sel?2:1} filter={act?"url(#glow)":undefined}/>
                    <text x={dev.x} y={dev.y+5} textAnchor="middle" fontSize={13} fill="#e2e8f0">{dev.icon}</text>
                    {dev.label.split("\n").map((ln,li)=>(
                      <text key={li} x={dev.x} y={dev.y+r+13+li*11} textAnchor="middle" fontSize={8.5} fill={act?scenario?.color:sel?"#38bdf8":"#64748b"} fontFamily="inherit">{ln}</text>
                    ))}
                    {blk&&done&&<text x={dev.x+20} y={dev.y-20} fontSize={18} fill="#f87171" filter="url(#glow2)">🚫</text>}
                  </g>
                );
              })}
            </svg>
          ) : (
            /* Scenario panel */
            <div style={{padding:20}}>
              <div style={{fontSize:11,color:"#64748b",marginBottom:12}}>选择场景后将自动跳转至拓扑图并播放动画</div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(260px,1fr))",gap:10}}>
                {SCENARIOS.map(sc=>(
                  <button key={sc.id} onClick={()=>{setTab("topology");run(sc);}} style={{background:"#060e1a",border:`1px solid ${sc.color}30`,borderRadius:6,padding:"14px 16px",textAlign:"left",cursor:"pointer",color:"#e2e8f0",fontFamily:"inherit",transition:"border-color 0.2s"}} onMouseEnter={e=>e.currentTarget.style.borderColor=sc.color} onMouseLeave={e=>e.currentTarget.style.borderColor=sc.color+"30"}>
                    <div style={{fontSize:13,fontWeight:700,color:sc.color,marginBottom:6}}>{sc.label}</div>
                    <div style={{fontSize:10,color:"#64748b",lineHeight:1.5,marginBottom:8}}>路径: {sc.path.join(" → ")}</div>
                    <div style={{fontSize:10,color:"#475569",whiteSpace:"pre-line",background:"#020810",padding:"6px 8px",borderRadius:3}}>{sc.result}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right panel */}
        <div style={{width:300,borderLeft:"1px solid #0f2030",display:"flex",flexDirection:"column",background:"#020810",flexShrink:0}}>
          {/* Scenario result */}
          {scenario&&(
            <div style={{padding:12,borderBottom:"1px solid #0f2030"}}>
              <div style={{fontSize:10,color:"#475569",marginBottom:4}}>▶ 运行中</div>
              <div style={{fontSize:12,fontWeight:700,color:scenario.color,marginBottom:6}}>{scenario.label}</div>
              <div style={{display:"flex",gap:4,flexWrap:"wrap",marginBottom:8}}>
                {scenario.path.map((id,i)=>(
                  <span key={i} style={{fontSize:8,padding:"2px 5px",borderRadius:2,background:i<=step?scenario.color+"15":"#0a1020",border:`1px solid ${i<=step?scenario.color:"#1e3a5f"}`,color:i<=step?scenario.color:"#334155"}}>{id}</span>
                ))}
              </div>
              {done&&(
                <div style={{background:scenario.blocked?"#1a0505":"#031509",border:`1px solid ${scenario.blocked?"#f87171":"#22c55e"}`,borderRadius:4,padding:"8px",fontSize:9.5,color:scenario.blocked?"#f87171":"#4ade80",whiteSpace:"pre-line",lineHeight:1.7}}>{scenario.result}</div>
              )}
            </div>
          )}

          {/* Device config */}
          <div style={{flex:1,overflow:"auto",padding:12}}>
            {selDev ? (
              <>
                <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:10}}>
                  <span style={{fontSize:18}}>{selDev.icon}</span>
                  <div>
                    <div style={{fontSize:11,fontWeight:700,color:"#38bdf8"}}>{selDev.label.replace(/\n/g," ")}</div>
                    <div style={{fontSize:8,color:"#334155"}}>{selDev.type} · 点击空白取消</div>
                  </div>
                  <button onClick={()=>setSelected(null)} style={{marginLeft:"auto",background:"none",border:"none",color:"#475569",cursor:"pointer",fontSize:16}}>×</button>
                </div>
                <pre style={{background:"#020d18",border:"1px solid #1e3a5f",borderRadius:4,padding:10,fontSize:9,color:"#7dd3fc",overflowX:"auto",whiteSpace:"pre-wrap",lineHeight:1.6,margin:0}}>{selDev.config}</pre>
              </>
            ) : (
              <div>
                <div style={{fontSize:10,color:"#475569",marginBottom:10}}>📋 功能模块</div>
                {[
                  ["🔍","图书检索(OPAC)","Web · HTTP/HTTPS · VLAN30","#a78bfa"],
                  ["📥","电子资源下载","FTP · .30.12 · VLAN30","#a78bfa"],
                  ["🔤","域名解析","DNS · library.local · VLAN30","#a78bfa"],
                  ["🚫","读者/馆员隔离","ACL · VLAN10 deny VLAN20","#f87171"],
                  ["📡","自动获取IP","DHCP · 双地址池 · VLAN30","#22d3ee"],
                  ["🌍","互联网访问","NAT PAT · 防火墙出口","#64748b"],
                  ["📶","无线覆盖","WLC + 3×AP · SSID双频","#34d399"],
                ].map(([ic,t,d,c])=>(
                  <div key={t} style={{borderLeft:`2px solid ${c}`,padding:"5px 8px",marginBottom:8,background:"#030d1a",borderRadius:"0 3px 3px 0"}}>
                    <div style={{fontSize:10,fontWeight:700,color:c}}>{ic} {t}</div>
                    <div style={{fontSize:8,color:"#475569",marginTop:2}}>{d}</div>
                  </div>
                ))}
                <div style={{marginTop:12,fontSize:8,color:"#1e3a5f",lineHeight:1.7}}>
                  点击拓扑图中任意有配置的<br/>设备查看华为VRP配置脚本
                </div>
              </div>
            )}
          </div>

          {/* Stats */}
          <div style={{padding:10,borderTop:"1px solid #0f2030",fontSize:8.5,color:"#334155"}}>
            {[["三层架构","核心+汇聚+接入"],["VLAN数","5个 (10/20/30/40/99)"],["IP规划","192.168.{10-40}.0/24"],["仿真工具","华为 eNSP"],["核心设备","S5700 / S3700 / AR2220"],["安全机制","ACL + NAT + WPA2"]].map(([k,v])=>(
              <div key={k} style={{display:"flex",justifyContent:"space-between",marginBottom:3}}>
                <span style={{color:"#1e3a5f"}}>{k}</span>
                <span style={{color:"#475569"}}>{v}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom quick bar */}
      <div style={{position:"fixed",bottom:12,left:"50%",transform:"translateX(-50%)",display:"flex",gap:5,background:"#060e1add",border:"1px solid #1e3a5f",borderRadius:6,padding:"5px 10px",backdropFilter:"blur(10px)"}}>
        <span style={{fontSize:9,color:"#334155",alignSelf:"center",marginRight:4}}>快速仿真</span>
        {SCENARIOS.map(sc=>(
          <button key={sc.id} onClick={()=>{setTab("topology");run(sc);}} style={{padding:"2px 9px",fontSize:9,borderRadius:2,cursor:"pointer",border:`1px solid ${sc.color}40`,background:scenario?.id===sc.id?sc.color+"15":"transparent",color:scenario?.id===sc.id?sc.color:"#475569",fontFamily:"inherit"}}>{sc.label}</button>
        ))}
      </div>
    </div>
  );
}