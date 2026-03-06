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
    id: "fw", label: "防火墙\nFW-01", icon: "🔥", x: 500, y: 115, type: "firewall",
    config: `! 防火墙 FW-01 (NAT + ACL)
ip access-list extended READER_BLOCK
 deny ip 192.168.10.0 0.0.0.255 192.168.20.0 0.0.0.255
 deny ip 192.168.10.0 0.0.0.255 192.168.30.0 0.0.0.255
 permit ip any any
!
interface GigabitEthernet0/0
 description WAN_to_ISP
 ip address 203.0.113.1 255.255.255.252
 ip nat outside
!
interface GigabitEthernet0/1
 description LAN_to_Core
 ip address 192.168.1.1 255.255.255.252
 ip nat inside
 ip access-group READER_BLOCK in
!
ip nat inside source list 1 int Gi0/0 overload
access-list 1 permit 192.168.0.0 0.0.255.255`
  },
  core: {
    id: "core", label: "核心交换机\nCore-SW", icon: "⬡", x: 500, y: 210, type: "core-switch",
    config: `! 核心交换机 Core-SW (L3 路由 + SVI)
vlan 10
 name READERS
vlan 20
 name STAFF
vlan 30
 name SERVERS
vlan 40
 name WIRELESS
vlan 99
 name MANAGEMENT
!
interface Vlan10
 ip address 192.168.10.1 255.255.255.0
 ip helper-address 192.168.30.10
!
interface Vlan20
 ip address 192.168.20.1 255.255.255.0
!
interface Vlan30
 ip address 192.168.30.1 255.255.255.0
!
interface Vlan40
 ip address 192.168.40.1 255.255.255.0
!
spanning-tree vlan 10,20,30,40 priority 4096
ip routing`
  },
  dist1: {
    id: "dist1", label: "汇聚SW1\n(读者/无线)", icon: "▣", x: 260, y: 320, type: "dist-switch",
    config: `! 汇聚交换机 Dist-SW1
interface GigabitEthernet0/1
 description Uplink_Core
 switchport mode trunk
 switchport trunk allowed vlan 10,40,99
!
interface GigabitEthernet0/2
 description To_Acc-SW1
 switchport mode trunk
 switchport trunk allowed vlan 10,99
!
interface GigabitEthernet0/3
 description To_WLC
 switchport mode trunk
 switchport trunk allowed vlan 40,99
!
spanning-tree vlan 10,40 priority 8192`
  },
  dist2: {
    id: "dist2", label: "汇聚SW2\n(馆员/服务器)", icon: "▣", x: 740, y: 320, type: "dist-switch",
    config: `! 汇聚交换机 Dist-SW2
interface GigabitEthernet0/1
 description Uplink_Core
 switchport mode trunk
 switchport trunk allowed vlan 20,30,99
!
interface GigabitEthernet0/2
 description To_Staff_SW
 switchport mode trunk
 switchport trunk allowed vlan 20,99
!
interface GigabitEthernet0/3
 description To_Server_SW
 switchport mode trunk
 switchport trunk allowed vlan 30,99
!
spanning-tree vlan 20,30 priority 8192`
  },
  acc1: {
    id: "acc1", label: "接入SW1\n(阅览室)", icon: "□", x: 120, y: 430, type: "access-switch",
    config: `! 接入交换机 Acc-SW1 (阅览室)
interface range FastEthernet0/1-20
 switchport mode access
 switchport access vlan 10
 spanning-tree portfast
 storm-control broadcast level 20
!
interface GigabitEthernet0/1
 switchport mode trunk
 switchport trunk allowed vlan 10,99`
  },
  acc2: {
    id: "acc2", label: "接入SW2\n(借阅台)", icon: "□", x: 310, y: 430, type: "access-switch",
    config: `! 接入交换机 Acc-SW2 (借阅台)
interface range FastEthernet0/1-12
 switchport mode access
 switchport access vlan 10
 spanning-tree portfast
!
interface GigabitEthernet0/1
 switchport mode trunk
 switchport trunk allowed vlan 10,99`
  },
  acc3: {
    id: "acc3", label: "接入SW3\n(办公室)", icon: "□", x: 680, y: 430, type: "access-switch",
    config: `! 接入交换机 Acc-SW3 (馆员办公)
interface range FastEthernet0/1-12
 switchport mode access
 switchport access vlan 20
 spanning-tree portfast
!
interface GigabitEthernet0/1
 switchport mode trunk
 switchport trunk allowed vlan 20,99
!
! STAFF → SERVER 访问控制
ip access-list extended STAFF_POLICY
 permit tcp 192.168.20.0 0.0.0.255 192.168.30.0 0.0.0.255 established
 permit ip 192.168.20.0 0.0.0.255 192.168.30.0 0.0.0.255`
  },
  serversw: {
    id: "serversw", label: "服务器SW\nSrv-SW", icon: "▦", x: 890, y: 430, type: "server-switch",
    config: `! 服务器交换机 Srv-SW
interface FastEthernet0/1
 description DHCP_DNS_Server
 switchport access vlan 30
!
interface FastEthernet0/2
 description Web_OPAC
 switchport access vlan 30
!
interface FastEthernet0/3
 description FTP_Server
 switchport access vlan 30
!
interface GigabitEthernet0/1
 switchport mode trunk
 switchport trunk allowed vlan 30,99`
  },
  wlc: {
    id: "wlc", label: "无线控制器\nWLC", icon: "📡", x: 180, y: 545, type: "wireless",
    config: `! 无线控制器 WLC
wlan Library-Public 1
 client vlan 10
 security wpa2 psk ascii LibGuest2026
 broadcast-ssid enable
 band-select enable
!
wlan Library-Staff 2
 client vlan 20
 security wpa2 enterprise
 broadcast-ssid disable
!
ap dot11 24ghz channel least-congested
ap dot11 5ghz channel dca`
  },
  ap1: { id: "ap1", label: "AP-1\n一楼大厅", icon: "◎", x: 80, y: 640, type: "ap" },
  ap2: { id: "ap2", label: "AP-2\n二楼阅览", icon: "◎", x: 190, y: 640, type: "ap" },
  ap3: { id: "ap3", label: "AP-3\n三楼自习", icon: "◎", x: 300, y: 640, type: "ap" },
  dhcpdns: {
    id: "dhcpdns", label: "DHCP+DNS\n.30.10", icon: "🖥", x: 810, y: 545, type: "server",
    config: `! DHCP + DNS 服务器 (192.168.30.10)
ip dhcp pool READERS
 network 192.168.10.0 255.255.255.0
 default-router 192.168.10.1
 dns-server 192.168.30.10
 lease 0 8
!
ip dhcp pool STAFF
 network 192.168.20.0 255.255.255.0
 default-router 192.168.20.1
 dns-server 192.168.30.10
 lease 1
!
ip dhcp excluded-address 192.168.10.1 192.168.10.20
ip dhcp excluded-address 192.168.20.1 192.168.20.20
!
dns-zone library.local
 A library.local          192.168.30.11
 A ftp.library.local      192.168.30.12
 A opac.library.local     192.168.30.11`
  },
  web: {
    id: "web", label: "OPAC Web\n.30.11", icon: "🌐", x: 910, y: 545, type: "server",
    config: `! OPAC Web Server (192.168.30.11)
server {
  listen 80;
  listen 443 ssl;
  server_name library.local opac.library.local;
  ssl_certificate  /etc/ssl/library.crt;
  ssl_certificate_key /etc/ssl/library.key;

  # HTTP → HTTPS
  if ($scheme = http) {
    return 301 https://$host$request_uri;
  }
  root /var/www/opac;
  index index.html;

  # 仅允许内网
  allow 192.168.10.0/24;
  allow 192.168.20.0/24;
  deny  all;
}`
  },
  ftp: {
    id: "ftp", label: "FTP 资源库\n.30.12", icon: "💾", x: 1010, y: 545, type: "server",
    config: `! FTP Server (192.168.30.12) vsftpd
anonymous_enable=NO
local_enable=YES
write_enable=NO
xferlog_enable=YES
pasv_enable=YES
pasv_min_port=30000
pasv_max_port=31000
tcp_wrappers=YES

# 内网白名单
/etc/hosts.allow:
vsftpd: 192.168.10. 192.168.20.

local_root=/srv/ftp/library-resources`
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
        <div style={{fontSize:10,color:"#334155"}}>重庆移通学院 · 图书馆网络方案仿真 · 2026届毕业设计</div>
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
                  点击拓扑图中任意有配置的<br/>设备查看Cisco配置脚本
                </div>
              </div>
            )}
          </div>

          {/* Stats */}
          <div style={{padding:10,borderTop:"1px solid #0f2030",fontSize:8.5,color:"#334155"}}>
            {[["三层架构","核心+汇聚+接入"],["VLAN数","5个 (10/20/30/40/99)"],["IP规划","192.168.{10-40}.0/24"],["仿真工具","Cisco Packet Tracer"],["路由协议","OSPF / STP / RSTP"],["安全机制","ACL + NAT + WPA2-Ent"]].map(([k,v])=>(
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