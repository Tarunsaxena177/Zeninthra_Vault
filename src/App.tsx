import React, { useState, useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { 
  Shield, Activity, Cpu, Server, Send, AlertCircle, CheckCircle2, 
  Lock, Unlock, Database, Wifi, LayoutDashboard, Radio, Box, 
  Key, FileText, Settings, Bell, Search, User, Play, Square, 
  Pause, RotateCcw, Terminal, ChevronRight, Zap, Globe
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { BarChart, Bar, ResponsiveContainer, Cell } from 'recharts';
import { createPacket, validatePacket, SecurePacket } from './lib/networking';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function App() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [activeTab, setActiveTab] = useState('Dashboard');
  const [isSecure, setIsSecure] = useState(true);
  const [showLogsModal, setShowLogsModal] = useState(false);
  const [commandInput, setCommandInput] = useState('');
  const [notifications, setNotifications] = useState<string[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [senderId] = useState(`Device-01`);
  const [seq, setSeq] = useState(0);
  
  // Stats
  const [packetsSent, setPacketsSent] = useState(0);
  const [packetsReceived, setPacketsReceived] = useState(0);
  const [errors, setErrors] = useState(0);
  const [integrity, setIntegrity] = useState(100);
  
  // Logs and Console
  const [consoleLogs, setConsoleLogs] = useState<{ text: string; type: 'info' | 'success' | 'error' }[]>([
    { text: 'System Initialized...', type: 'info' },
    { text: 'Connecting to Network...', type: 'info' },
  ]);
  const [fullLogs, setFullLogs] = useState<any[]>([]);
  
  // Simulated Media Source
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [lastFrame, setLastFrame] = useState<string | null>(null);
  const [receivedFrame, setReceivedFrame] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(new Date().toLocaleTimeString());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date().toLocaleTimeString()), 1000);
    return () => clearInterval(timer);
  }, []);

  const [networkStats, setNetworkStats] = useState({ latency: 24, throughput: 8.6, loss: 0.2 });
  const [healthBars, setHealthBars] = useState<number[]>([]);

  useEffect(() => {
    setHealthBars([...Array(20)].map(() => 20 + Math.random() * 60));
    const interval = setInterval(() => {
      setNetworkStats({
        latency: Math.floor(20 + Math.random() * 10),
        throughput: parseFloat((8 + Math.random() * 2).toFixed(1)),
        loss: parseFloat((Math.random() * 0.5).toFixed(1))
      });
      setHealthBars(prev => {
        const next = [...prev.slice(1), 20 + Math.random() * 60];
        return next;
      });
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const newSocket = io();
    setSocket(newSocket);

    newSocket.on('connect', () => {
      setConsoleLogs(prev => [...prev, { text: 'Connecting... [OK]', type: 'success' }]);
      setConsoleLogs(prev => [...prev, { text: 'Handshake Complete', type: 'success' }]);
      setConsoleLogs(prev => [...prev, { text: 'Encryption Enabled', type: 'info' }]);
    });

    newSocket.on('receive', (packet: SecurePacket) => {
      const result = validatePacket(packet);
      
      setFullLogs(prev => [{ id: Date.now(), packet, result }, ...prev].slice(0, 100));

      if (result.isValid && result.decryptedData) {
        setPacketsReceived(prev => prev + 1);
        setReceivedFrame(result.decryptedData);
        setConsoleLogs(prev => {
          const newLogs = [...prev, { text: `Receiving Frame #${packet.header.seq}`, type: 'info' }];
          if (newLogs.length > 50) newLogs.shift();
          return newLogs;
        });
      } else {
        setErrors(prev => prev + 1);
        setConsoleLogs(prev => [...prev, { text: `Integrity Failed: ${result.error}`, type: 'error' }]);
        setNotifications(prev => [`Security Alert: Integrity breach detected on sequence #${packet.header.seq}`, ...prev]);
      }
    });

    return () => {
      newSocket.disconnect();
    };
  }, []);

  const handleCommand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commandInput.trim()) return;

    const cmd = commandInput.toLowerCase().trim();
    let response: { text: string; type: 'info' | 'success' | 'error' } = { text: `Unknown command: ${cmd}`, type: 'error' };

    if (cmd === '/clear') {
      setConsoleLogs([]);
      setCommandInput('');
      return;
    } else if (cmd === '/status') {
      response = { text: `Status: ${isStreaming ? 'Streaming' : 'Idle'} | Packets: ${packetsSent} sent, ${packetsReceived} received`, type: 'info' };
    } else if (cmd === '/help') {
      response = { text: 'Available: /clear, /status, /help, /reset', type: 'info' };
    } else if (cmd === '/reset') {
      handleReset();
      response = { text: 'System reset initiated', type: 'success' };
    }

    setConsoleLogs(prev => [...prev, { text: `> ${commandInput}`, type: 'info' }, response]);
    setCommandInput('');
  };

  const handleReset = () => {
    setPacketsSent(0);
    setPacketsReceived(0);
    setErrors(0);
    setSeq(0);
    setIntegrity(100);
    setConsoleLogs(prev => [...prev, { text: 'System Reset Successful', type: 'success' }]);
  };

  // Security Alert for Unencrypted Stream
  useEffect(() => {
    if (isStreaming && !isSecure) {
      const interval = setInterval(() => {
        setNotifications(prev => [`Security Alert: Unencrypted data stream detected!`, ...prev].slice(0, 10));
        setConsoleLogs(prev => [...prev, { text: 'CRITICAL: Unencrypted stream detected', type: 'error' }]);
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [isStreaming, isSecure]);

  // Frame Generation Loop
  useEffect(() => {
    if (!isStreaming || isPaused) return;

    const interval = setInterval(() => {
      if (!canvasRef.current || !socket) return;
      
      const ctx = canvasRef.current.getContext('2d');
      if (!ctx) return;

      // Draw dynamic city-like scene
      ctx.fillStyle = '#050505';
      ctx.fillRect(0, 0, 400, 225);
      
      // Road
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.moveTo(150, 225);
      ctx.lineTo(250, 225);
      ctx.lineTo(210, 100);
      ctx.lineTo(190, 100);
      ctx.fill();

      // Cars (moving lights)
      const time = Date.now() / 1000;
      for (let i = 0; i < 10; i++) {
        const y = ((time * 50 + i * 30) % 125) + 100;
        const x = 200 + (y - 100) * (i % 2 === 0 ? 0.4 : -0.4);
        ctx.fillStyle = i % 2 === 0 ? '#ff4444' : '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      const frameData = canvasRef.current.toDataURL('image/webp', 0.4);
      setLastFrame(frameData);

      // Create and Transmit Packet
      let packet = createPacket(senderId, seq, frameData);
      
      // Simulate random errors (1% chance)
      if (Math.random() < 0.01) {
        packet.payload += 'corrupted';
      }

      socket.emit('transmit', packet);
      
      setPacketsSent(prev => prev + 1);
      setSeq(s => s + 1);
      
      // Update integrity stat
      if (packetsSent > 0) {
        setIntegrity(Math.floor(((packetsSent - errors) / packetsSent) * 100));
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isStreaming, isPaused, socket, seq, senderId]);

  const statsData = [
    { name: 'Sent', value: packetsSent, color: '#3b82f6' },
    { name: 'Received', value: packetsReceived, color: '#10b981' },
    { name: 'Errors', value: errors, color: '#f59e0b' },
    { name: 'Integrity', value: integrity, color: '#10b981' },
  ];

  return (
    <div className="flex h-screen bg-[#05070a] text-zinc-400 font-sans overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 border-r border-white/5 bg-[#080a0f] flex flex-col">
        <div className="p-6 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center border border-blue-500/20 shadow-[0_0_15px_rgba(59,130,246,0.2)]">
            <Shield className="w-6 h-6 text-blue-500" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-white leading-tight">SecureMediaNet</h1>
            <p className="text-[10px] text-blue-500 font-bold uppercase tracking-widest">Enterprise v2.0</p>
          </div>
        </div>

        <nav className="flex-1 px-4 py-4 space-y-1">
          {[
            { icon: LayoutDashboard, label: 'Dashboard' },
            { icon: Radio, label: 'Sender Device' },
            { icon: Server, label: 'Receiver Unit' },
            { icon: Box, label: 'Packet Monitor' },
            { icon: Key, label: 'Encryption' },
            { icon: FileText, label: 'Logs & Reports' },
            { icon: Settings, label: 'Settings' },
          ].map((item) => (
            <button 
              key={item.label}
              onClick={() => setActiveTab(item.label)}
              className={cn(
                "w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all duration-200 group",
                activeTab === item.label ? "bg-blue-500/10 text-blue-500 border border-blue-500/20" : "hover:bg-white/5 text-zinc-500"
              )}
            >
              <div className="flex items-center gap-3">
                <item.icon className={cn("w-5 h-5", activeTab === item.label ? "text-blue-500" : "text-zinc-500 group-hover:text-zinc-300")} />
                <span className="text-sm font-medium">{item.label}</span>
              </div>
              {activeTab !== item.label && <ChevronRight className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity" />}
            </button>
          ))}
        </nav>

        {/* Network Health Card */}
        <div className="p-4 mt-auto">
          <div className="bg-[#0c0f16] border border-white/5 rounded-2xl p-4 space-y-4">
            <h3 className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Network Health</h3>
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-xs">Latency:</span>
                <span className="text-xs text-emerald-500 font-mono">{networkStats.latency} ms</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-xs">Throughput:</span>
                <span className="text-xs text-emerald-500 font-mono">{networkStats.throughput} Mbps</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-xs">Loss:</span>
                <span className="text-xs text-amber-500 font-mono">{networkStats.loss}%</span>
              </div>
            </div>
            <div className="h-12 w-full bg-black/40 rounded-lg overflow-hidden relative">
              <div className="absolute inset-0 flex items-end gap-0.5 px-1">
                {healthBars.map((height, i) => (
                  <motion.div 
                    key={i} 
                    initial={{ height: 0 }}
                    animate={{ height: `${height}%` }}
                    className="flex-1 bg-emerald-500/40 rounded-t-sm" 
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="h-20 border-b border-white/5 bg-[#080a0f]/80 backdrop-blur-md px-8 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">{activeTab}</h2>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs text-blue-500 font-medium">Internship Challenge</span>
              <span className="text-zinc-600">—</span>
              <span className="text-xs text-zinc-500">Remote Device to Central Processing Unit</span>
            </div>
          </div>
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-zinc-900/50 border border-white/5">
              <span className="text-[10px] text-zinc-500 uppercase font-bold tracking-wider">System Status:</span>
              <div className={cn("w-2 h-2 rounded-full shadow-[0_0_8px]", isStreaming ? "bg-emerald-500 shadow-emerald-500" : "bg-zinc-500 shadow-zinc-500")} />
              <span className={cn("text-[10px] uppercase font-bold tracking-wider", isStreaming ? "text-emerald-500" : "text-zinc-500")}>
                {isStreaming ? 'Online' : 'Idle'}
              </span>
            </div>
            <div className="flex items-center gap-4">
              <div className="relative">
                <button 
                  onClick={() => setShowNotifications(!showNotifications)}
                  className="p-2 text-zinc-500 hover:text-white transition-colors relative"
                >
                  <Bell className="w-5 h-5" />
                  {notifications.length > 0 && (
                    <div className="absolute top-2 right-2 w-2 h-2 bg-blue-500 rounded-full border-2 border-[#080a0f]" />
                  )}
                </button>
                
                <AnimatePresence>
                  {showNotifications && (
                    <motion.div 
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      className="absolute right-0 mt-2 w-80 bg-[#0c0f16] border border-white/10 rounded-2xl shadow-2xl z-50 overflow-hidden"
                    >
                      <div className="p-4 border-b border-white/5 flex justify-between items-center bg-white/5">
                        <span className="text-xs font-bold text-white uppercase tracking-widest">Alerts</span>
                        <button onClick={() => setNotifications([])} className="text-[10px] text-zinc-500 hover:text-white uppercase font-bold">Clear</button>
                      </div>
                      <div className="max-h-64 overflow-y-auto custom-scrollbar">
                        {notifications.length === 0 ? (
                          <div className="p-8 text-center text-zinc-500 text-xs italic">No active security alerts</div>
                        ) : (
                          notifications.map((note, i) => (
                            <div key={i} className="p-4 border-b border-white/5 hover:bg-white/5 transition-colors text-xs text-zinc-300 flex gap-3">
                              <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                              <span>{note}</span>
                            </div>
                          ))
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <button className="p-2 text-zinc-500 hover:text-white transition-colors">
                <Settings className="w-5 h-5" />
              </button>
              <div className="w-10 h-10 rounded-full bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-500 font-bold">
                A
              </div>
            </div>
          </div>
        </header>

        {/* Dashboard Grid */}
        <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
          {activeTab === 'Dashboard' ? (
            <div className="grid grid-cols-12 gap-6 max-w-[1600px] mx-auto">
              
              {/* Top Row: Live Transmission */}
              <div className="col-span-8 bg-[#0c0f16] border border-white/5 rounded-3xl p-6 relative overflow-hidden">
                <div className="flex items-center justify-between mb-8">
                  <div className="flex items-center gap-3">
                    <div className={cn("w-2 h-2 rounded-full", isStreaming ? "bg-emerald-500" : "bg-zinc-500")} />
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider">Live Transmission</h3>
                    <span className={cn(
                      "px-2 py-0.5 rounded text-[10px] font-bold uppercase",
                      isSecure ? "bg-emerald-500/10 text-emerald-500" : "bg-red-500/10 text-red-500"
                    )}>
                      {isSecure ? 'Secure' : 'Unencrypted'}
                    </span>
                  </div>
                  <button 
                    onClick={() => setIsStreaming(!isStreaming)}
                    className="px-4 py-2 rounded-xl bg-red-500/10 text-red-500 border border-red-500/20 text-xs font-bold hover:bg-red-500/20 transition-all"
                  >
                    {isStreaming ? 'Stop Transmission' : 'Start Transmission'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-8 relative">
                  {/* Sender */}
                  <div className="flex-1 space-y-4">
                    <div className="bg-black/40 border border-white/5 rounded-2xl p-4 text-center">
                      <p className="text-xs text-zinc-500 mb-3">Sender (Device-01)</p>
                      <div className="aspect-video bg-black rounded-xl overflow-hidden border border-white/10">
                        <canvas ref={canvasRef} width={400} height={225} className="hidden" />
                        {lastFrame ? (
                          <img src={lastFrame} className="w-full h-full object-cover" alt="Sender" referrerPolicy="no-referrer" />
                        ) : (
                          <div className="h-full flex items-center justify-center text-zinc-800">
                            <Wifi className="w-12 h-12 opacity-20" />
                          </div>
                        )}
                      </div>
                      <p className="text-[10px] font-mono text-zinc-500 mt-3">Time: {currentTime}</p>
                    </div>
                  </div>

                  {/* Encrypted Channel */}
                  <div className="flex flex-col items-center gap-4 z-10">
                    <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Encrypted Channel</p>
                    <div className="relative">
                      <div className="w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shadow-[0_0_30px_rgba(16,185,129,0.1)]">
                        <Lock className="w-8 h-8 text-emerald-500" />
                      </div>
                      {/* Animated lines */}
                      <div className="absolute top-1/2 -left-20 w-20 h-px bg-gradient-to-r from-transparent to-emerald-500/50 dashed-line" />
                      <div className="absolute top-1/2 -right-20 w-20 h-px bg-gradient-to-l from-transparent to-emerald-500/50 dashed-line" />
                    </div>
                  </div>

                  {/* Receiver */}
                  <div className="flex-1 space-y-4">
                    <div className="bg-black/40 border border-emerald-500/20 rounded-2xl p-4 text-center shadow-[0_0_40px_rgba(16,185,129,0.05)]">
                      <p className="text-xs text-zinc-500 mb-3">Central Receiver</p>
                      <div className="aspect-video bg-black rounded-xl overflow-hidden border border-emerald-500/30">
                        {receivedFrame ? (
                          <img src={receivedFrame} className="w-full h-full object-cover" alt="Receiver" referrerPolicy="no-referrer" />
                        ) : (
                          <div className="h-full flex items-center justify-center text-zinc-800">
                            <Server className="w-12 h-12 opacity-20" />
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-center gap-2 mt-3">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest">Connected</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Security & Logs */}
              <div className="col-span-4 space-y-6">
                <div className="bg-[#0c0f16] border border-white/5 rounded-3xl p-6">
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-6">Security & Logs</h3>
                  <div className="space-y-4">
                    {[
                      { label: 'Device Authenticated', status: 'success' },
                      { label: 'Channel Encrypted', status: 'success' },
                      { label: 'Packet Verified', status: 'success', check: true },
                      { label: `Frame Received (${packetsReceived})`, status: 'success', check: true },
                      { label: 'No Packet Loss', status: 'success', check: true },
                    ].map((item, i) => (
                      <div key={i} className="flex items-center justify-between group">
                        <div className="flex items-center gap-3">
                          <div className="w-5 h-5 rounded-full bg-emerald-500/20 flex items-center justify-center">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          </div>
                          <span className="text-xs text-zinc-300">{item.label}</span>
                        </div>
                        {item.check && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                      </div>
                    ))}
                  </div>
                  <button 
                    onClick={() => setShowLogsModal(true)}
                    className="w-full mt-8 py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-zinc-400 hover:text-white hover:bg-white/10 transition-all"
                  >
                    View Full Logs
                  </button>
                </div>
              </div>

              {/* Middle Row: Packet Structure */}
              <div className="col-span-8 bg-[#0c0f16] border border-white/5 rounded-3xl p-6">
                <div className="flex items-center gap-3 mb-8">
                  <div className="w-2 h-2 rounded-full bg-blue-500" />
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">Packet Structure</h3>
                </div>
                
                <div className="flex items-center justify-between px-4">
                  {[
                    { label: 'Header', sub: 'ID + Meta', color: 'zinc' },
                    { label: 'Auth Token', sub: 'HMAC-SHA256', color: 'blue' },
                    { label: 'Payload', sub: 'Video Frame', color: 'emerald' },
                    { label: 'Integrity', sub: 'Checksum', color: 'amber' },
                    { label: 'Footer', sub: 'End', color: 'purple' },
                  ].map((item, i, arr) => (
                    <React.Fragment key={i}>
                      <div className={cn(
                        "flex-1 max-w-[140px] p-4 rounded-xl border text-center transition-all duration-300",
                        item.color === 'zinc' && "bg-zinc-500/5 border-zinc-500/20 text-zinc-400",
                        item.color === 'blue' && "bg-blue-500/10 border-blue-500/30 text-blue-500 shadow-[0_0_20px_rgba(59,130,246,0.1)]",
                        item.color === 'emerald' && "bg-emerald-500/5 border-emerald-500/20 text-emerald-500",
                        item.color === 'amber' && "bg-amber-500/5 border-amber-500/20 text-amber-500",
                        item.color === 'purple' && "bg-purple-500/5 border-purple-500/20 text-purple-500",
                      )}>
                        <p className="text-xs font-bold mb-1">{item.label}</p>
                        <p className="text-[10px] opacity-60 font-mono">{item.sub}</p>
                      </div>
                      {i < arr.length - 1 && (
                        <div className="flex-1 flex items-center justify-center">
                          <div className="w-full h-px bg-gradient-to-r from-transparent via-zinc-800 to-transparent relative">
                            <ChevronRight className="w-3 h-3 text-zinc-700 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
                          </div>
                        </div>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              {/* Middle Row Right: Receiver Console */}
              <div className="col-span-4 bg-[#0c0f16] border border-white/5 rounded-3xl p-6 flex flex-col h-[300px]">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4">Receiver Console</h3>
                <div className="flex-1 bg-black/60 rounded-2xl p-4 font-mono text-[10px] overflow-y-auto custom-scrollbar space-y-1.5">
                  {consoleLogs.map((log, i) => (
                    <div key={i} className="flex gap-2">
                      <span className="text-zinc-600 shrink-0">&gt;</span>
                      <span className={cn(
                        log.type === 'success' ? "text-emerald-500" : 
                        log.type === 'error' ? "text-red-500" : "text-zinc-400"
                      )}>
                        {log.text}
                      </span>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleCommand} className="mt-4 relative">
                  <input 
                    type="text" 
                    value={commandInput}
                    onChange={(e) => setCommandInput(e.target.value)}
                    placeholder="Type command (/help)..." 
                    className="w-full bg-black/40 border border-white/5 rounded-xl px-4 py-2.5 text-xs font-mono focus:outline-none focus:border-blue-500/50 transition-colors"
                  />
                  <button type="submit" className="absolute right-3 top-1/2 -translate-y-1/2">
                    <Send className="w-4 h-4 text-blue-500" />
                  </button>
                </form>
              </div>

              {/* Bottom Row: Encryption Status */}
              <div className="col-span-4 bg-[#0c0f16] border border-white/5 rounded-3xl p-6">
                <div className="flex items-center gap-3 mb-8">
                  <div className={cn("w-2 h-2 rounded-full", isSecure ? "bg-emerald-500" : "bg-red-500")} />
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">Encryption Status</h3>
                </div>
                <div className="flex items-center justify-between">
                  <div className="space-y-6">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center">
                        <Lock className={cn("w-5 h-5", isSecure ? "text-emerald-500" : "text-red-500")} />
                      </div>
                      <div>
                        <p className="text-[10px] text-zinc-500 uppercase font-bold tracking-widest">Algorithm:</p>
                        <p className={cn("text-xs font-bold", isSecure ? "text-emerald-500" : "text-red-500")}>
                          {isSecure ? 'AES-256-CBC' : 'PLAINTEXT'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center">
                        <Key className="w-5 h-5 text-zinc-500" />
                      </div>
                      <div>
                        <p className="text-[10px] text-zinc-500 uppercase font-bold tracking-widest">Key Exchange:</p>
                        <p className="text-xs text-emerald-500 font-bold">RSA-2048</p>
                      </div>
                    </div>
                    <button 
                      onClick={() => setIsSecure(!isSecure)}
                      className={cn(
                        "flex items-center gap-4 w-full text-left p-2 rounded-xl transition-colors",
                        isSecure ? "hover:bg-red-500/5" : "hover:bg-emerald-500/5"
                      )}
                    >
                      <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center">
                        <Activity className="w-5 h-5 text-zinc-500" />
                      </div>
                      <div>
                        <p className="text-[10px] text-zinc-500 uppercase font-bold tracking-widest">Security Override:</p>
                        <p className={cn("text-xs font-bold", isSecure ? "text-zinc-400" : "text-emerald-500")}>
                          {isSecure ? 'Disable Encryption' : 'Enable Encryption'}
                        </p>
                      </div>
                    </button>
                  </div>
                  <div className="relative">
                    <div className={cn(
                      "w-32 h-32 rounded-full border-2 flex items-center justify-center relative transition-colors duration-500",
                      isSecure ? "border-emerald-500/20" : "border-red-500/20"
                    )}>
                      <div className={cn(
                        "absolute inset-0 rounded-full border-t-2 animate-[spin_3s_linear_infinite]",
                        isSecure ? "border-emerald-500" : "border-red-500"
                      )} />
                      <div className="text-center">
                        {isSecure ? (
                          <Lock className="w-8 h-8 text-emerald-500 mx-auto mb-1" />
                        ) : (
                          <Unlock className="w-8 h-8 text-red-500 mx-auto mb-1" />
                        )}
                        <span className={cn(
                          "text-[10px] font-bold uppercase tracking-widest",
                          isSecure ? "text-emerald-500" : "text-red-500"
                        )}>
                          {isSecure ? 'Secure' : 'Breach'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Row: Statistics */}
              <div className="col-span-4 bg-[#0c0f16] border border-white/5 rounded-3xl p-6">
                <div className="flex items-center gap-3 mb-8">
                  <div className="w-2 h-2 rounded-full bg-blue-500" />
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">Statistics</h3>
                </div>
                <div className="space-y-6">
                  {statsData.map((stat, i) => (
                    <div key={i} className="space-y-2">
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: stat.color }} />
                          <span className="text-xs text-zinc-400">Packets {stat.name}:</span>
                          <span className="text-xs text-white font-bold">{stat.value}{stat.name === 'Integrity' ? '%' : ''}</span>
                        </div>
                        <div className="w-32 h-4">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={[...Array(12)].map(() => ({ v: Math.random() * 100 }))}>
                              <Bar dataKey="v" radius={[2, 2, 0, 0]}>
                                {[...Array(12)].map((_, j) => (
                                  <Cell key={j} fill={stat.color} fillOpacity={0.3 + (j / 12) * 0.7} />
                                ))}
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                      <div className="h-1 w-full bg-white/5 rounded-full overflow-hidden">
                        <motion.div 
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.min(100, (stat.value / (packetsSent || 1)) * 100)}%` }}
                          className="h-full rounded-full"
                          style={{ backgroundColor: stat.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bottom Row Right: Transmission Control */}
              <div className="col-span-4 bg-[#0c0f16] border border-white/5 rounded-3xl p-6">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-8">Transmission Control</h3>
                <div className="grid grid-cols-2 gap-4">
                  <button 
                    onClick={() => { setIsStreaming(true); setIsPaused(false); }}
                    className="flex items-center justify-center gap-3 py-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 hover:bg-emerald-500/20 transition-all group"
                  >
                    <Play className="w-5 h-5 fill-current group-hover:scale-110 transition-transform" />
                    <span className="text-sm font-bold uppercase tracking-widest">Start</span>
                  </button>
                  <button 
                    onClick={() => setIsStreaming(false)}
                    className="flex items-center justify-center gap-3 py-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 hover:bg-red-500/20 transition-all group"
                  >
                    <Square className="w-5 h-5 fill-current group-hover:scale-110 transition-transform" />
                    <span className="text-sm font-bold uppercase tracking-widest">Stop</span>
                  </button>
                  <button 
                    onClick={() => setIsPaused(!isPaused)}
                    className="flex items-center justify-center gap-3 py-4 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-500 hover:bg-blue-500/20 transition-all group"
                  >
                    <Pause className="w-5 h-5 fill-current group-hover:scale-110 transition-transform" />
                    <span className="text-sm font-bold uppercase tracking-widest">{isPaused ? 'Resume' : 'Pause'}</span>
                  </button>
                  <button 
                    onClick={() => { setPacketsSent(0); setPacketsReceived(0); setErrors(0); setSeq(0); }}
                    className="flex items-center justify-center gap-3 py-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 hover:bg-amber-500/20 transition-all group"
                  >
                    <RotateCcw className="w-5 h-5 group-hover:rotate-180 transition-transform duration-500" />
                    <span className="text-sm font-bold uppercase tracking-widest">Reset</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-center space-y-6">
              <div className="w-24 h-24 rounded-3xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
                <Activity className="w-12 h-12 text-blue-500 animate-pulse" />
              </div>
              <div>
                <h3 className="text-2xl font-bold text-white mb-2">{activeTab} Module</h3>
                <p className="text-zinc-500 max-w-md">
                  This module is currently being provisioned. Advanced networking features for {activeTab.toLowerCase()} will be available in the next system update.
                </p>
              </div>
              <button 
                onClick={() => setActiveTab('Dashboard')}
                className="px-6 py-3 bg-blue-500 text-black font-bold rounded-xl hover:bg-blue-400 transition-colors"
              >
                Return to Dashboard
              </button>
            </div>
          )}
        </div>
      </main>

      {/* Logs Modal */}
      <AnimatePresence>
        {showLogsModal && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/80 backdrop-blur-sm"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="w-full max-w-4xl bg-[#0c0f16] border border-white/10 rounded-3xl shadow-2xl flex flex-col max-h-[80vh]"
            >
              <div className="p-6 border-b border-white/5 flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <FileText className="w-5 h-5 text-blue-500" />
                  <h3 className="text-lg font-bold text-white">System Transmission Logs</h3>
                </div>
                <button 
                  onClick={() => setShowLogsModal(false)}
                  className="p-2 hover:bg-white/5 rounded-full transition-colors"
                >
                  <RotateCcw className="w-5 h-5 rotate-45" />
                </button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
                <table className="w-full text-left text-xs">
                  <thead className="text-zinc-500 uppercase tracking-widest font-bold">
                    <tr>
                      <th className="pb-4">Timestamp</th>
                      <th className="pb-4">Seq</th>
                      <th className="pb-4">Status</th>
                      <th className="pb-4">Payload (Size)</th>
                      <th className="pb-4">Integrity Hash</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono">
                    {fullLogs.map((log) => (
                      <tr key={log.id} className="border-t border-white/5 hover:bg-white/5 transition-colors">
                        <td className="py-3 text-zinc-400">{new Date(log.id).toLocaleTimeString()}</td>
                        <td className="py-3 text-blue-500">#{log.packet.header.seq}</td>
                        <td className="py-3">
                          <span className={cn(
                            "px-2 py-0.5 rounded text-[10px] font-bold uppercase",
                            log.result.isValid ? "bg-emerald-500/10 text-emerald-500" : "bg-red-500/10 text-red-500"
                          )}>
                            {log.result.isValid ? 'Valid' : 'Corrupt'}
                          </span>
                        </td>
                        <td className="py-3 text-zinc-500">
                          {Math.round(log.packet.payload.length / 1024)} KB
                        </td>
                        <td className="py-3 text-zinc-600 truncate max-w-[150px]">
                          {log.packet.integrity.hash}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {fullLogs.length === 0 && (
                  <div className="py-20 text-center text-zinc-600 italic">No logs recorded yet. Start transmission to see data.</div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #1a1f2e;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #2d364d;
        }
        .dashed-line {
          background-image: linear-gradient(to right, #10b981 50%, transparent 50%);
          background-size: 8px 1px;
          animation: dash 20s linear infinite;
        }
        @keyframes dash {
          to { background-position: 100% 0; }
        }
      `}</style>
    </div>
  );
}
